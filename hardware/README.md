# Smart City Drainage Monitoring System with Real-Time Blockage Detection Using IoT and Multi-Sensor Fusion

## Hardware integration

This is an optional migration. Save your working source separately. The migration was written for a classic ESP32 Dev Module. Verify the actual board before flashing. No hardware connected to the development machine. The photograph and sketch establish probable parts and signal assignments only.

| Part | GPIO or role | Bench review |
|---|---|---|
| 16×2 LCD | RS 13, EN 12, D4–D7 14, 27, 26, 25 | Confirm pin order, RW, logic levels and GPIO12 reset strapping. |
| DHT11 | 19 | Check the module's pull-up voltage and timing. |
| Flow input | 36 | Input only, no internal pull-up. Identify the output circuit, verify the idle state and measure the actual pulse waveform. |
| MQ module | 39 | Input only. Check output voltage before connection. The result is an uncalibrated ADC count. |
| Ultrasonic | trigger 5, echo 18 | Check startup levels, echo voltage, transducer dead zone and alignment. An absent echo is unknown. |
| USB | 115200 baud in migration | Original debug was described as 9600. The report variant uses 115200. |

Confirm the level compatibility of **every** module with the exact ESP32 board. Do not route a 5 V echo or analog output directly into an ESP32 GPIO. Have a qualified lab supervisor check supply, grounding, boot state, battery protection and appropriate level conversion before applying power. Keep electronics away from water. Never enter a drain, use hazardous gas, or rely on this bench system for personnel protection.

Relevant ESP32 references: [GPIO restrictions](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gpio.html), [boot strapping](https://docs.espressif.com/projects/esptool/en/latest/esp32/advanced-topics/boot-mode-selection.html), [ADC API](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/adc.html), [Arduino core setup](https://docs.espressif.com/projects/arduino-esp32/en/latest/installing.html). Obtain the actual sensor and power-module data sheets before wiring. The schematic did not identify all revisions.

For a read-only browser session see [the live USB guide](../docs/LIVE.md). Use one serial reader at a time.

## Bring-up sequence

1. Inspect your board and preserve existing firmware. Start with USB diagnostic capture on your existing firmware. If the sketch only polls when a client is connected, open its raw TCP stream on the same trusted LAN. Port 80 here carries text, not HTTP. Do not expose it to the internet.
2. To build the optional sketch in VS Code, install PlatformIO IDE. Open the folder containing `platformio.ini`, select esp32dev and run **Build**. Alternatively install PlatformIO into Python 3.12 and use `pio run` from this directory. The target is espressif32 6.10.0, Arduino framework, LiquidCrystal 1.0.7, DHT sensor library 1.4.6, Adafruit Unified Sensor 1.1.15 and ArduinoJson 7.3.1. Use the firmware job to verify these build targets. Arduino IDE users can open `DrainNode/DrainNode.ino` and select ESP32 Dev Module.
3. Leave `DIRECT_HTTPS` false. Only after checking the board and saving a restorable backup, use **Upload** for the correct board port. Inspect USB output at 115200. A record appears around every five seconds regardless of Wi-Fi. Debug lines begin with #. The report-only switches deliberately block builds if enabled without a reviewed driver. There is no active GSM, GPS, rain, flame, vibration, LED or buzzer code.
4. Keep `ECHO_VERIFIED=false` until you have checked multiple known distances including near the planned alarm height. Measure `MOUNT_CM` from sensor face to channel floor, perpendicular to the surface. Depth = mount − air gap. A gap exceeding mounting height yields no valid derived depth. Set `MAX_DEPTH_CM` to your chosen bench threshold, above 3 cm and within sensor range. Set the same height and limit in the private dashboard. The LCD settings are compiled locally. Dashboard controls do not write to the ESP32.
5. For flow, use a controlled bench fixture to record pulses for a known volume. Repeat at several rates. Calculate pulses per litre as counted pulses divided by measured litres. Record uncertainty, repeatability and usable range. Set `PULSES_PER_LITRE` only after calibration. Each interval adds count divided by pulses per litre. Rate = that interval volume × 60000 / measured milliseconds. The total restarts on reboot. With zero pulses the rate is flagged ambiguous. Dry pipes, stopped flow and a disconnected signal can look identical. Do not approve a blockage conclusion from that signal alone.
6. Rebuild for approved changes. USB and HTTPS carry the same schema. Choose one sender path per board to avoid redundant transport.

## Private Windows gateway

Use the full project's private console. First start it once to provision the owner. In the full project root, in PowerShell, create a device and keep its returned device key private.

```powershell
.\.venv\Scripts\python.exe manage.py add local BENCH-01 --source hardware
.\.venv\Scripts\python.exe manage.py add local OLD-01 --source legacy
```

Run the following from the hardware folder. The private service runs separately in the repository root.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe gateway.py --usb COM4 --baud 9600 --mode legacy --device OLD-01 --capture capture.jsonl
.\.venv\Scripts\python.exe gateway.py --tcp YOUR_ESP32_LAN_IP --port 80 --device OLD-01 --mode legacy
.\.venv\Scripts\python.exe gateway.py --usb COM4 --device BENCH-01
```

Each command runs until Ctrl+C. Replace COM4 and the LAN address with your values. Close other serial monitors first. **Start-Gateway.cmd** offers a one-click USB preview for the default migrated board. Captures contain base64 raw bytes, possibly GPS or other sensitive details. Keep them private. Capture never forwards.

For forwarding, run one source at a time. Use a device key matching the provisioned source.

```powershell
$env:DW_URL = "http://127.0.0.1:8765"
$env:DW_DEVICE_KEY = [System.Net.NetworkCredential]::new("",(Read-Host "Device key" -AsSecureString)).Password
.\.venv\Scripts\python.exe gateway.py --usb COM4 --device BENCH-01 --send
Remove-Item Env:DW_DEVICE_KEY
```

For legacy TCP use the previous TCP command with `--send` and the OLD-01 key. The Windows gateway requires the laptop to stay on. It spools decoded rows to a private SQLite queue under the user home, retries with backoff, and quarantines invalid frames. A capture or preview writes no outgoing messages. A blocking transport attempt can delay capture. Validate throughput before leaving it unattended.

Legacy example: `Gas:480Water Level:32Temperature:27.00CHumidity:61.00%Water Flow:1.42`. The last number is 1.42 L accumulated. The legacy report variant's separate `Flow:` is a rate. The label `Water Level` is air gap. Partial and concatenated chunks are buffered until the next Gas boundary. The final unterminated group is discarded. Absent fields remain null. The original sample instant, pulse calibration, lost boundaries and true rates cannot be recovered from these totals. Legacy USB output may omit flow. These readings stay unverified and cannot independently open a depth or blockage incident. Use the migration to enable verified quality.

## Direct HTTPS without a laptop

Provision a hardware device on the separately hosted private API. Copy `DrainNode/Secrets.example.h` to `DrainNode/Secrets.h`. Set DIRECT_HTTPS true, DEVICE_ID, Wi-Fi SSID/password, the matching DEVICE_TOKEN, a valid PEM trust root in ROOT_CA, and ENDPOINT ending in /v1/frames. Use the HTTPS host of the **private API**. Never use the public dashboard URL. Rebuild, upload and verify TLS, time sync and fresh samples. Keep credentials out of commits and rotate a key after any exposure.

Acquisition runs independently of the uploader. A 48-record RAM FIFO covers about four minutes at nominal cadence before dropping oldest data. It does not survive power loss. The sender retries transient failures, reconstructs same-boot UTC from uptime after sync, and drops malformed payloads with a diagnostic. USB timestamps missing UTC at receipt. The server deduplicates device, boot and sequence. Clockless and delayed data are archived without driving fresh alarms. See `example.jsonl` for explicitly simulated frames. No synthetic substitution occurs in the migration.

## Acceptance checklist

- [ ] Verify board revision, pin continuity, reset state, voltage levels and calibration log.
- [ ] Confirm LCD and USB continue without a TCP client, with the access point off, and during retry.
- [ ] Compare depth and pulses to independent measurements. Confirm missing echo becomes null and zero pulses remain ambiguous.
- [ ] Test just below, exactly at and above maximum. Hold the alarm through a missing echo, rearm 3 cm below the limit and repeat.
- [ ] Run sustained low-flow and rising-level samples, acknowledge and verify separate recovery. Compare dry, noisy and disconnected cases.
- [ ] Disconnect Wi-Fi for over 30 seconds. Verify stale state, reconnect, inspect queued delivery and check duplicate rejection.
- [ ] Reboot and confirm a new boot ID. Test wrong device key, invalid CA, clock drift, owner isolation and report output.
- [ ] Use test-only notifications. Record browser/OS permission results and verify real delivery separately only after consent.
