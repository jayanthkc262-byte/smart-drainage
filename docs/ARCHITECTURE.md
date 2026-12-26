# System architecture

```mermaid
flowchart TD
  subgraph Public["Public simulator"]
    D["Runoff and screen controls"] --> R["180 simulated reaches and rules"]
    F["Reference fixture"] --> Y["Optional replay"]
    R --> UI["Map, cross section and timeline"]
    R --> C["Model scores for valid windows"]
    C --> UI
    R --> N["Local notifications"]
    N -->|Optional threshold alert| PR["Hosted phone relay for one synthetic site"]
    PR --> FON["Paired browser or its push service"]
    R --> E["PDF and CSV"]
  end
  subgraph Browser["Local USB page"]
    Q["User-selected serial port"] --> W["Validate quality and timestamps"]
    W --> M["Session chart, CSV and local alarms"]
  end
  subgraph Private["Private service"]
    A["ESP32"] --> L["Local LCD and queue"]
    A --> G["USB gateway"]
    O["Legacy text"] --> G
    L --> H["Authenticated ingestion"]
    G --> H
    S["Dedicated simulator ID"] --> H
    H --> B["SQLite observations"]
    B --> I["Evidence and incident state"]
    I --> J["Scheduler and outbox"]
    J --> P["Reports and opt-in delivery"]
    B --> V["Owner API and event stream"]
    I --> V
    V --> PC["Private console"]
  end
```

## Contract

USB emits one JSON object followed by LF. HTTPS accepts exactly one object per POST /v1/frames with Authorization Bearer device key. See [example frames](../datasets/esp32_simulator.jsonl). Version 1 includes source, device, boot ID, sequence, Unix seconds or null, monotonic milliseconds, gap in cm, flow in L/min, gas ADC, temperature in °C, relative humidity in %, and a quality flag per channel. Pulse count, integration interval and cumulative litres are optional. Accepted sources are hardware, legacy and simulator. The device's provisioned source must match. Device IDs are unique across owners. A successful duplicate receipt is idempotent. Missing physical channels are never synthesized.

Rows arriving over 5 s ahead are rejected. Clockless, old, retired-boot, repeated-time and out-of-order samples are excluded from current rules. Nonduplicate late samples are retained. Fresh evidence must have consecutive sequences within a boot, no intersample gap above 7 s, and valid channel flags. Known zero pulses are ambiguous and stay outside the hydraulic rule. A 30 s silence opens a communications incident. Geometry and air gap are independent of the uncalibrated ADC. The maximum-level alarm requires only a configured level and a verified depth. It cannot establish obstruction. Changing geometry resets the corresponding alarm evaluation. Statistics use accepted event time.

| Owner route | Purpose |
|---|---|
| GET /v1/devices | Visible devices only |
| GET /v1/devices/{id} | Last 90 current rows, incidents, notification history and configuration |
| GET /v1/devices/{id}/events | Authenticated SSE with changed snapshots and heartbeats. Browser reconnects after stream rollover. |
| PUT /v1/devices/{id}/settings | Server-side evaluation limits and inspection deadline |
| POST /v1/devices/{id}/ack/{incident} | Record review of an active case |
| GET /v1/devices/{id}/report/pdf or /csv | Rolling 24 h export. Use period and end for archived PDF. |
| POST /v1/devices/{id}/ask | Read-only evidence lookup. Optional external summary. |
| GET /v1/preferences and PUT /v1/preferences/{channel} | Owner-specific email and push consent |

The health route returns database and scheduler status without measurements. Remote HTTP is rejected by default. The reverse proxy is the only published container. The in-process IP limiter is suitable for a small bench. Add upstream controls before multi-site use. Backups, records and queued notifications may contain private information.

## Why these choices

The static homepage runs a browser water-balance simulation without Node or credentials. The USB page loads a separate reader without the simulation scripts. See [live operation](LIVE.md). The Python service uses relational constraints, transactions and one scheduled worker to keep incident updates consistent. SQLite suits the single-host demonstration. A replicated installation would require shared scheduling, a managed database and operational review. A tree ensemble supplements explicit rules and can fail independently. No model changes device configuration.
