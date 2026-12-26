#pragma once
// Copy Secrets.example.h to Secrets.h only for a deliberate, private Wi-Fi build.
#if __has_include("Secrets.h")
#include "Secrets.h"
#else
#include "Secrets.example.h"
#endif

constexpr int LCD_RS=13, LCD_EN=12, LCD_D4=14, LCD_D5=27, LCD_D6=26, LCD_D7=25;
constexpr int DHT_DATA=19, GAS_ADC=39, FLOW_IN=36, TRIGGER_PIN=5, ECHO_PIN=18;
constexpr unsigned SAMPLE_MS=5000;
constexpr double PULSES_PER_LITRE=0.0; // 0 disables conversion until measured.
constexpr double MOUNT_CM=0.0; // Leave zero to display air gap.
constexpr double MAX_DEPTH_CM=0.0; // Local LCD alarm. Match the server manually.
constexpr bool ECHO_VERIFIED=false; // Verify levels, range and geometry before enabling rules.
// The report-only devices are physically unconfirmed. No pins are driven.
constexpr bool RAIN_ENABLED=false, FLAME_ENABLED=false, VIBRATION_ENABLED=false;
constexpr bool GPS_ENABLED=false, GSM_ENABLED=false, LED_ENABLED=false, BUZZER_ENABLED=false;
static_assert(!(RAIN_ENABLED||FLAME_ENABLED||VIBRATION_ENABLED||GPS_ENABLED||GSM_ENABLED||LED_ENABLED||BUZZER_ENABLED),
              "Install and bench-test a separate driver before enabling extended hardware.");
