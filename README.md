# Smart city drainage monitoring
**ESP32 · Embedded C++ · Environmental sensing**

Our academic team developed a drainage monitoring prototype to explore how changes in flow and water level can help flag possible blockages. The bench setup also observes gas sensor readings, temperature and humidity.

## Reproduce the demonstration
Open [demo.html](demo.html) locally after downloading it. Adjust the clearance and flow controls independently. A smaller clearance means the water surface is closer to the sensor. Compare a restriction with a change in water level alone.

## What the prototype measures
| Signal | Interpretation |
|---|---|
| Ultrasonic distance | Clearance above the water surface |
| Flow pulses | Flow estimate after calibration |
| Gas sensor | Relative sensor response |
| DHT11 | Air temperature and humidity |

The prototype uses a local LCD and Wi-Fi communication. This public case study includes an independent simulation with synthetic values and illustrative rules. It does not reproduce the team's unpublished firmware, research documents or calibration data. No physical sensor or notification service is connected. The demo is unsuitable for operational flood or gas warnings.
