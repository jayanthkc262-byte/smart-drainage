// Smart City Drainage Monitoring System with Real-Time Blockage Detection Using IoT and Multi-Sensor Fusion
// Optional classic ESP32 migration. Default output is USB JSON Lines, 115200.
// No legacy sketch, credentials or report-only devices are modified.
#include <Arduino.h>
#include <ArduinoJson.h>
#include <LiquidCrystal.h>
#include <DHT.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <esp_timer.h>
#include "Config.h"
#include "Measurements.h"

LiquidCrystal lcd(LCD_RS,LCD_EN,LCD_D4,LCD_D5,LCD_D6,LCD_D7);
DHT climate(DHT_DATA,DHT11);
portMUX_TYPE mux=portMUX_INITIALIZER_UNLOCKED;
volatile uint32_t ticks=0;
Volume volume;
uint32_t lastSample=0, sequenceNo=0;
char bootId[20];
struct Record { char line[640]; };
QueueHandle_t pending=nullptr;

void IRAM_ATTR pulse() {
  portENTER_CRITICAL_ISR(&mux);
  ++ticks;
  portEXIT_CRITICAL_ISR(&mux);
}

void sender(void*) {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_NAME,WIFI_PASSWORD);
  configTime(0,0,"pool.ntp.org","time.google.com");
  Record r;
  uint32_t retry=1000;
  for (;;) {
    if (WiFi.status()!=WL_CONNECTED || time(nullptr)<1700000000) {
      if (WiFi.status()!=WL_CONNECTED) WiFi.reconnect();
      vTaskDelay(pdMS_TO_TICKS(7000));
      continue;
    }
    if (!xQueueReceive(pending,&r,pdMS_TO_TICKS(500))) continue;
    JsonDocument frame;
    if (deserializeJson(frame,r.line)) continue;
    if (frame["ts"].isNull()) {
      // Same boot, before NTP. Reconstruct UTC from that boot's monotonic clock.
      int64_t elapsed=esp_timer_get_time()/1000-frame["uptime_ms"].as<int64_t>();
      frame["ts"]=(int64_t)time(nullptr)-elapsed/1000;
    }
    String body;
    serializeJson(frame,body);
    for (;;) {
      int result=-1;
      if (WiFi.status()==WL_CONNECTED) {
        WiFiClientSecure tls;
        tls.setCACert(ROOT_CA);
        HTTPClient http;
        http.setConnectTimeout(5000);
        http.setTimeout(5500);
        if (http.begin(tls,ENDPOINT)) {
          http.addHeader("Content-Type","application/json");
          http.addHeader("Authorization",String("Bearer ")+DEVICE_TOKEN);
          result=http.POST(body);
          http.end();
        }
      } else WiFi.reconnect();
      if (result>=200 && result<300) { retry=1000; break; }
      Serial.printf("# HTTPS %d\n",result);
      if (result==400 || result==413 || result==422) break;
      vTaskDelay(pdMS_TO_TICKS(retry));
      retry=retry>=30000?60000:retry*2;
    }
  }
}
void setup() {
  Serial.begin(115200);
  lcd.begin(16,2);
  lcd.print("SMART DRAINAGE");
  climate.begin();
  pinMode(TRIGGER_PIN,OUTPUT);
  digitalWrite(TRIGGER_PIN,LOW);
  pinMode(ECHO_PIN,INPUT);
  pinMode(FLOW_IN,INPUT);
  pinMode(GAS_ADC,INPUT);
  analogReadResolution(12);
  snprintf(bootId,sizeof bootId,"%08lx%08lx",(unsigned long)esp_random(),(unsigned long)esp_random());
  lastSample=millis();
  attachInterrupt(digitalPinToInterrupt(FLOW_IN),pulse,RISING);
  if (DIRECT_HTTPS && String(ENDPOINT).startsWith("https://") &&
      strlen(DEVICE_TOKEN)>=32 && strlen(ROOT_CA)>100 && strlen(WIFI_NAME)) {
    pending=xQueueCreate(48,sizeof(Record));
    if (!pending || xTaskCreate(sender,"upload",12288,nullptr,1,nullptr)!=pdPASS) {
      if(pending) vQueueDelete(pending);
      pending=nullptr;
      Serial.println("# USB only: sender unavailable");
    }
  } else Serial.println("# USB only");
}
void loop() {
  if (uint32_t(millis()-lastSample)<SAMPLE_MS) {delay(5);return;}
  portENTER_CRITICAL(&mux);
  uint32_t now=millis(), count=ticks;
  ticks=0;
  portEXIT_CRITICAL(&mux);
  uint32_t elapsed=now-lastSample;
  lastSample=now;
  double rate=volume.update(count,elapsed,PULSES_PER_LITRE);
  digitalWrite(TRIGGER_PIN,LOW);delayMicroseconds(3);
  digitalWrite(TRIGGER_PIN,HIGH);delayMicroseconds(10);
  digitalWrite(TRIGGER_PIN,LOW);
  double gap=airGap(pulseIn(ECHO_PIN,HIGH,30000UL));
  double depth=depthCm(MOUNT_CM,gap);
  float temp=climate.readTemperature(),rh=climate.readHumidity();
  int adc=analogRead(GAS_ADC);
  JsonDocument f;
  f["v"]=1; f["source"]="hardware"; f["device"]=DEVICE_ID; f["boot"]=bootId; f["seq"]=sequenceNo++;
  f["uptime_ms"]=esp_timer_get_time()/1000;
  time_t stamp=time(nullptr);
  if(stamp>1700000000) f["ts"]=(int64_t)stamp; else f["ts"]=nullptr;
  f["pulses"]=count; f["interval_ms"]=elapsed;
  JsonObject q=f["q"].to<JsonObject>();
  if(isfinite(gap)) f["gap_cm"]=gap; else f["gap_cm"]=nullptr;
  q["gap_cm"]=!isfinite(gap)?"missing":ECHO_VERIFIED?"ok":"unverified";
  if(isfinite(rate)) {
    f["flow_lpm"]=rate;
    f["total_l"]=volume.litres;
    q["flow_lpm"]=count?"ok":"no_pulses";
  } else {
    f["flow_lpm"]=nullptr;f["total_l"]=nullptr;q["flow_lpm"]="uncalibrated";
  }
  f["gas_adc"]=adc;q["gas_adc"]="uncalibrated";
  if(isfinite(temp)&&temp>=-50&&temp<=100) {f["temp_c"]=temp;q["temp_c"]="ok";}
  else {f["temp_c"]=nullptr;q["temp_c"]="missing";}
  if(isfinite(rh)&&rh>=0&&rh<=100) {f["humidity_pct"]=rh;q["humidity_pct"]="ok";}
  else {f["humidity_pct"]=nullptr;q["humidity_pct"]="missing";}
  Record r={};
  if (!f.overflowed() && measureJson(f)<sizeof r.line) {
    serializeJson(f,r.line,sizeof r.line);
    Serial.println(r.line);
    if (pending && !xQueueSend(pending,&r,0)) {
      Record old;
      xQueueReceive(pending,&old,0);
      xQueueSend(pending,&r,0);
      Serial.println("# dropped oldest queued record");
    }
  } else Serial.println("# record too large");
  lcd.clear();
  static bool high=false;
  if(ECHO_VERIFIED && MAX_DEPTH_CM>3 && MAX_DEPTH_CM<=MOUNT_CM && isfinite(depth)) {
    if(depth>=MAX_DEPTH_CM) high=true;
    else if(depth<=MAX_DEPTH_CM-3) high=false;
  }
  if(high) lcd.print(isfinite(depth)?"MAX WATER LEVEL":"HIGH? NO ECHO");
  else if(!isfinite(gap)) lcd.print("Echo missing");
  else {
    lcd.print(isfinite(depth)?"Depth ":"Gap ");
    lcd.print(isfinite(depth)?depth:gap,1);lcd.print("cm");
  }
  lcd.setCursor(0,1);
  if(!isfinite(rate)) {lcd.print(count);lcd.print(" pulses");}
  else if(!count) lcd.print("No pulses ?");
  else {lcd.print(rate,2);lcd.print(" L/min");}
}
