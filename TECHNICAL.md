# Smart City Drainage Monitoring System with Real-Time Blockage Detection Using IoT and Multi-Sensor Fusion

[Dashboard](https://drainwatch-network.flatpike129.chatgpt.site/) · [Setup](README.md#run-locally) · [Data dictionary](datasets/README.md) · [Hardware notes](hardware/README.md) · [Test protocol](docs/TESTS.md)

## What a reading represents

| Path | Input and time base | Output |
| --- | --- | --- |
| Public dashboard | Browser simulation sampled each second, local system clock displayed in IST | In-browser map, charts, alerts, outlook, PDF and CSV |
| Reference replay | Fixed synthetic records with a relative timeline | Repeatable transitions and examples |
| Direct USB | User-selected serial port, one local device | Session chart, quality flags, local alerts and CSV |
| Private API | Authenticated hardware, gateway or simulator frames with separate source IDs | SQLite history, authenticated event stream and reports |
| Optional mobile relay | Paired browser or terminal sender, one simulated site | Per-link alert history and optional browser push |

Each live simulation is independent. The fixed replay, exported training windows and simulated district network answer different questions. None represents city telemetry. See the [service boundaries](docs/ARCHITECTURE.md) and [signal provenance](docs/LIVE.md).

## Device and communication

```mermaid
flowchart LR
  A[Ultrasonic echo] --> E[ESP32]
  B[Flow pulses] --> E
  C[Gas ADC] --> E
  D[DHT11] --> E
  E --> L[Local LCD]
  E --> U[USB JSON lines]
  U --> R[Browser reader]
  U --> G[Python gateway]
  E --> Q[Optional Wi-Fi queue]
  G --> P[HTTPS ingestion]
  Q --> P
```

This is a signal diagram. The actual module revisions, supply, level shifting and calibration must be confirmed on a bench. The [updated sketch](hardware/DrainNode/DrainNode.ino) targets the classic ESP32 Dev Module. The assignment comes from the project material and [Config.h](hardware/DrainNode/Config.h).

| Component | Signal / GPIO | Treatment |
| --- | --- | --- |
| LCD 16 × 2 | RS 13, EN 12, D4–D7 14 / 27 / 26 / 25 | Parallel output. Check GPIO 12 boot strapping. |
| Ultrasonic | Trigger 5, echo 18 | LOW 3 µs, HIGH 10 µs, then LOW. Echo timeout 30,000 µs. |
| Pulse flow | Rising edge on 36 | Interrupt counter and elapsed milliseconds. GPIO 36 is input only. |
| MQ-series | ADC on 39 | 12-bit raw count, 0–4095. No gas identity, concentration or safe range inferred. |
| DHT11 | Data 19 | Temperature in °C and relative humidity in percent. Invalid measurements are flagged. |
| Serial | USB, 115200 baud | One JSON record per line at roughly five seconds. Debug lines begin with `#`. |

The original bench design used LCD output and Wi-Fi text. In legacy messages `Water Level` is air gap, `Water Flow` may be cumulative litres and `Flow` is the separate rate. The [gateway](hardware/gateway.py) preserves these distinctions. Undelimited fields cannot always be recovered. The optional report-only peripherals stay disabled. See [firmware provenance](hardware/HISTORY.md).

### Measurement and calibration

Given round-trip pulse duration in microseconds, `gap_cm = duration_us × 0.0343 / 2`. A timeout or a computed gap above 600 cm produces a missing result. The conversion assumes constant sound speed. With verified echo and measured mounting height H, depth is `H − gap`. A gap beyond H is invalid. Verify the usable distance range and installation geometry before enabling the echo flag.

Measure K in pulses per litre over repeated known volumes. For N pulses over T milliseconds, `ΔV = N / K` litres and `Q = 60000 × ΔV / T` L/min. The counter resets atomically between samples. Accumulated litres restart at boot. Missing calibration disables conversion. Zero pulses can mean stopped water or a disconnected lead. The updated sketch flags that distinction. See [measurement helpers](hardware/DrainNode/Measurements.h) and [host-side tests](tests/measurements.cpp).

The LCD uses an independent, locally configured maximum depth with a 3 cm recovery margin. The multi-sample blockage rule runs in the USB monitor and backend. No board or module was connected for software verification.

### Transport and identity

The default sketch operates over USB without Wi-Fi. Optional direct upload uses a separate task, an in-memory queue of 48 records, a configured TLS root certificate, time synchronization and device bearer authentication. At nominal cadence the queue covers about four minutes. When full, old queued readings may be dropped. Power loss clears RAM. A separate gateway can read legacy TCP or serial data. Keep the legacy stream isolated. Do not publish captures, provisioned configuration or keys.

## Incident logic

The [simulation](DrainWatch/hydraulics.js) checks 11 consecutive one-second observations. Every outlet rate must be at most 1 L/min, depth must be available and the net rise must reach 5 cm over ten seconds. It clears the restriction after five seconds at or above 4 L/min with gap at least 8 cm. Acknowledgement records review while the underlying condition remains active.

The [private rules](api/rules.py) use at least three consecutive valid low-flow records spanning 10–15 seconds in the same boot. Gaps above seven seconds or discontinuous sequence numbers break the window. At the defaults, the first-to-last gap decrease must reach 5 cm. The [direct reader](DrainWatch/sensor-core.js) also checks timing and excludes ambiguous zero rates. Simulated zero flow is known by construction.

| Signal | Opens | Recovery |
| --- | --- | --- |
| Maximum depth | Valid depth ≥ limit, default simulation limit 45 cm | Depth ≤ limit − 3 cm |
| Simulation overflow | Depth ≥ 50 cm | Depth ≤ 47 cm |
| Private overflow risk | Verified gap < 5 cm | Gap ≥ 8 cm |
| ADC anomaly | Raw count > 2500 | Raw count ≤ 2200 |
| Link loss | 30 seconds without a current reading after activity | Fresh packet |

Missing depth cannot clear a high-water incident. The private API evaluates maximum depth only with a configured height and limit. All thresholds are demonstration values. A restriction can have several causes and requires independent confirmation.

## Hydraulics, map and outlook

Each illustrative route passes through five assets. Each asset has upstream and downstream storage. Five 0.2-second integration steps produce a one-second reading. For each store, volume change equals (inflow minus outflow) × elapsed seconds / 60, minus spill. Screen opening scales with `(1 − blockedFraction)^exponent`. Each [material](datasets/materials.csv) has its own exponent and build and clearing rates. Water colour changes appearance. Neither the material nor the weather comes from real sensors.

The model uses a 50 cm bench vessel. The asset illustrations convey context and cannot be used for engineering dimensions. The [map](DrainWatch/map.js) projects illustrative positions. The optional street layer requests map tiles externally. Full map navigation also works with the bundled plan.

The ten-second depth projection extrapolates the last ten seconds of change, clamped to 0–50 cm. Separately, [Flood outlook](DrainWatch/operations.js) fits a line to eleven consecutive depth readings. It reports a future crossing only when slope is at least 0.06 cm/s, current depth exceeds the midpoint, inflow exceeds outlet flow, RMS residual is below 1.2 cm and the crossing is within 60 seconds. Reached thresholds show zero. Missing input is marked unavailable. A valid level incident is critical. A blockage, estimated crossing or depth at least 75% of the configured limit can produce a warning. These short trend estimates lack measured field forecasting error.

## Model evaluation

[Training code](ml/train.py) generates 540 fitting runs and 180 disjoint evaluation runs. Every run has 18 observations at five-second intervals. Each sliding group of three gives one labelled example. A positive example requires a restriction or slow restriction at or after onset. The nine scenarios include dry channels, surges, noise, missing echoes, bias and pump stops.

A 24-tree random forest with maximum depth 6, minimum leaf size 8 and seed 73 uses latest and mean flow, gap drop, minimum gap and missing-gap fraction. A score of at least 0.5 counts as positive in the benchmark. The browser uses the first, middle and last readings of a complete eleven-second-sample window. The API instead requires three eligible records 4–6 seconds apart. Scores guide review. The deterministic incident logic is independent. The assistant uses local queries and explanations. Optional external explanations on the private API require separate configuration.

| Held-out windows | TP | FP | TN | FN | Precision | Recall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Forest | 433 | 78 | 2,311 | 58 | 84.74% | 88.19% |
| Three-sample comparator | 48 | 6 | 2,383 | 443 | 88.89% | 9.78% |

Run `node research/evaluate.cjs` to recompute the counts from [raw synthetic samples](datasets/ml_samples.csv) with the [browser model](DrainWatch/model.js). The baseline needs three complete low-rate samples and at least 5 cm rise. It has no incident state. Of 78 false-positive forest windows, 48 were pump stops, 19 sensor bias and 11 noise. The shared synthetic generator and overlapping windows limit generalisation. See the [model card](docs/MODEL.md) and [evaluation export](ml/evaluation.json).

## Backend, storage and APIs

[FastAPI](api/main.py) accepts structured frames via Pydantic. A device key must match the device and its provisioned source. Send one JSON object from the [example schema](datasets/esp32_simulator.jsonl) per request. Each frame carries device, boot, sequence, event time or null, uptime, values and channel quality. Historical fixtures are stale by design. Use `python manage.py simulate` for fresh test events.

For example, send the following archived fixture as the body of `POST /v1/frames` with `Content-Type: application/json` and `Authorization: Bearer <device-key>`. Use a provisioned simulator identity and a test database.

```json
{"v": 1, "source": "simulator", "device": "SIM-01", "boot": "b71ee62f437f4dafa514af150c920eaa", "seq": 0, "ts": 1798013465, "uptime_ms": 0, "gap_cm": 35, "flow_lpm": 11, "temp_c": 26, "humidity_pct": 67, "gas_adc": 540, "q": {"gap_cm": "ok", "flow_lpm": "ok", "gas_adc": "uncalibrated", "temp_c": "ok", "humidity_pct": "ok"}}
```

On first insertion of this old sample the API returns `{"accepted":true,"current":false}`. Resending it returns `{"accepted":true,"duplicate":true}`. A new, ordered frame with a fresh timestamp can return `{"accepted":true,"current":true}`. An example healthy response from `GET /health` is `{"db":"ok","scheduler":true}`. A healthy scheduler does not guarantee a current sensor reading.

| Method and path | Access and function |
| --- | --- |
| GET `/health` | Database and scheduler state, no readings |
| POST `/v1/frames` | Device bearer key, idempotent ingestion |
| GET `/v1/devices` | Owner bearer key, visible devices |
| GET `/v1/devices/{id}` | Device snapshot, current history and incidents |
| GET `/v1/devices/{id}/events` | Authenticated server-sent events |
| PUT `/v1/devices/{id}/settings` | Configure low rate, rise, mounting height, maximum depth and inspection due time |
| POST `/v1/devices/{id}/ack/{incident}` | Record acknowledgement |
| GET `/v1/devices/{id}/report/{fmt}` | CSV or PDF, optional period and end parameters |
| POST `/v1/devices/{id}/ask` | Read-only question with text and optional explain flag |
| GET `/v1/preferences` and PUT `/v1/preferences/{channel}` | Owner consent for email or push |

Owner-only endpoints require `Authorization: Bearer <owner key>`. Device keys cannot access owner views. The API rejects events over five seconds ahead, archives delayed or clockless frames and de-duplicates by device, boot and sequence. Validation failures return 422. The service enforces request size and rate limits.

[SQLite migrations](migrations/) create owners and devices with credential digests, readings with event and receipt times, incidents with one open record per device and kind, audit entries, reports, jobs, subscriptions and a retry outbox. The second migration adds the maximum-level setting. One API process runs a periodic scheduler. The [private service guide](docs/PRIVATE.md) covers setup, key rotation, backups, HTTPS and delivery. The [mobile relay](mobile-relay/README.md) has a separate Worker and D1 schema. Its tests use a mock provider.

## Release boundaries

Serve only `DrainWatch/` as the static dashboard. The root index is a convenience redirect for a repository-based preview. The existing HTTPS demonstration is a separate deployment. Localhost serves the dashboard and synthetic dataset explorer. Keep private service data outside any static root. The optional Compose deployment places Caddy in front of the backend. Its fixed container network is a sample bridge for proxy trust. The private API, relay, hosted dashboard and desktop browser have separate settings and credentials.

Before wider use, validate electrical interfaces, site geometry, clock synchronization, sensor drift and alert delivery. Benchmark with independently labelled physical runs, held-out devices and weather conditions. Test concurrent writes, recovery from outages and retention limits before scaling beyond the bench.
