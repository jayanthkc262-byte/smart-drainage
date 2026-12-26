# Hardware provenance and compatibility

The academic project described a bench unit with an ESP32, a parallel LCD, DHT11, flow pulse input, raw gas ADC and an ultrasonic transducer. The pin table in the [hardware guide](README.md) records the documented assignments. Physical operation has not been reverified.

| Evidence | Preserved behaviour and boundary |
| --- | --- |
| Basic bench implementation | USB debugging at 9600 baud and a client-driven Wi-Fi TCP text stream on port 80. The legacy input decoder recognises the original labels. |
| Extended report variant | Describes 115200 baud output and additional modules. Presence of the optional hardware is unconfirmed. |
| [Updated ESP32 code](DrainNode/DrainNode.ino) | Interrupt-based counting, measured time intervals, bounded echo, quality flags, LCD threshold, USB records and optional authenticated Wi-Fi posting. |

The standalone original source sketch was unavailable. A private report transcription is a different variant. Its original documents, installation credentials, photos and wiring references are excluded. The updated sketch is a migration, not a byte-for-byte archive of the original. Retain a backup of the bench firmware before any device changes.

## Reading historic output

A synthetic example of the concatenated labels is `Gas:480Water Level:32Temperature:27.00CHumidity:61.00%Water Flow:1.42`. The final value is accumulated volume in litres. The raw clearance is 32 cm. Neither value alone identifies a restriction. Use [gateway diagnostics](gateway.py) in legacy mode to inspect a stream. Empty, ambiguous or unverified fields must stay unavailable for alarm decisions.

The migration ends the trigger pulse LOW and measures the interval between counter snapshots. A small accumulated lifetime volume near startup no longer drives a blockage alarm. The server and USB reader compare changes over time. A high raw ADC value cannot identify a gas. No SMS, GPS, flame, rain or vibration hardware is assumed.
