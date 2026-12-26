# Real-time operation and data provenance

The current date and time follow the computer clock and use India Standard Time. Keep automatic time synchronisation enabled. No fixed date is built into a running session.

| View | Data | Time | Storage |
|---|---|---|---|
| Live monitor | 180 synthetic sites on 36 illustrative routes | A new observation each second | Rolling five minutes per area and up to 800 network events |
| Connect ESP32 | The selected USB port on this computer | ESP32 Unix timestamp when present, plus laptop receipt time | 720 packets and 150 events in this tab |
| Private console | Authenticated device or isolated simulator | Server-validated Unix time, dashboard in IST | Local or private SQLite database |
| Reference replay | A short fixed synthetic exercise | Elapsed scenario time | Static fixture |

## Network layout and interpretation

Bengaluru Urban has six independent routes with 30 example sites. Each of the other 30 district scenarios has one five-site route. These diagrams illustrate connectivity. No site location, weather, inspection record or sensor reading comes from a municipal feed.

| Asset in route order | Example height | Relative upstream storage |
|---|---:|---:|
| Road culvert | 1.5 m | 0.90 |
| Manhole | 3 m | 1.00 |
| Tunnel sump | 2.5 m | 1.16 |
| Trunk drain | 4 m | 1.25 |
| Outfall | 3.5 m | 1.08 |

The animation, rule thresholds and report use a 50 cm bench channel. Sensor analysis multiplies the fill fraction by the example height to illustrate scale. This conversion gives no field calibration. Flow uses bench units throughout. The overview averages available upstream depths and sums available discharges at the 36 terminal outfalls. The district map shows only that district. Click a summary value to inspect coverage.

## USB on Windows

1. Keep the existing sketch backed up. Check [hardware setup](../hardware/README.md) with your lab supervisor. The direct reader is read only. It cannot flash or calibrate your board.
2. For the optional supplied sketch, use **ESP32 JSON · 115200 baud**. The sketch emits a JSON line every five seconds. It starts with echo verification disabled and no pulse conversion. In the board's Config.h set ECHO_VERIFIED only after validating the echo, and set PULSES_PER_LITRE after physical calibration. Match MOUNT_CM and MAX_DEPTH_CM to your bench for the LCD. These changes require a local build and upload.
3. Close other serial tools. Open **Connect-ESP32.cmd** or use the **Open ESP32 USB monitor** task in VS Code. On desktop Chrome choose **Connect ESP32** and select the correct port. See [Web Serial](https://developer.chrome.com/docs/capabilities/serial). If the browser blocks USB on the hosted site, use the local launcher with Python 3 installed. Alternatively use the Windows gateway and private service. The port can have only one active reader.
4. For raw readings leave both numbers blank. For depth enter the measured distance between the transducer face and channel floor. To enable the maximum warning add a limit above 3 cm and within the verified measurable range. Enter these values before opening the port. They apply only to this session. The page cannot configure the board remotely.
5. Inspect sample time, receipt time, age, quality and raw readings. Export the CSV before starting another connection. The browser page sends no readings to the public site. It has no cloud history. If notifications are wanted, select the local desktop option and grant permission. Keep the page open. A suspended or closed browser cannot be relied upon for delivery.
6. With the legacy sketch select the matching text speed. A group starts at Gas or Gas Value and completes at the next header. The USB output may omit flow entirely. Water Level means air gap and Water Flow is accumulated volume. Unverified legacy values do not drive depth alarms. Use the [private gateway](../hardware/README.md) for older firmware that requires a TCP client.

## Reading quality and alert semantics

The USB reader accepts hardware JSON v1 or explicitly selected legacy text. The source label alone cannot prove a physical origin. Use a trusted bench and the private authenticated service for retained multi-device monitoring. A packet without ESP32 UTC is timed at receipt and labelled accordingly. USB delay can affect receipt times. Device packets at least 30 seconds old or more than five seconds ahead, duplicate sequences and retired boots are rejected. After a 30-second gap the current readings go blank. No graph is extrapolated over missing measurements.

For a verified echo, depth equals mount height minus air gap. Invalid geometry or an unknown echo inhibits depth evaluation. A depth reaching the configured limit raises the high-water warning. A reading at least 3 cm below the limit resets it. Acknowledging a simulated case only records review. A missing observation cannot clear a physical warning.

The direct reader requires at least three consecutive verified observations spanning 10 to 15 seconds, positive flow at most 1 L/min and a depth rise of at least 5 cm for a possible blockage. It clears after at least 5 seconds with flow at least 4 L/min and gap at least 8 cm. Zero counted pulses are ambiguous. The simulator knows the actual computed flux and can use zero flow. Flow arrows show direction and relative speed, without a calibrated velocity scale.

## Simulation equations

Two stores represent the upstream and downstream sides of each screen. The update interval is 0.2 seconds. Rates are in litres per minute. At each substep, all transfers use the same starting state. Each internal exit is credited to the next site once. The 36 boundary outflows leave the system.

- Upstream volume change equals (local runoff + previous exit − screen flow) × 0.2 / 60.
- Downstream volume change equals (screen flow − exit) × 0.2 / 60.
- The stores have fixed litres per cm per site. Water above the 50 cm crest is counted as spill.
- Screen capacity scales with the open fraction raised to a material-specific exponent and relative depth raised to 1.4. A downstream head factor reduces transfer. A similar relation sets the discharge. Flow cannot exceed available storage within a step.
- Rainfall changes the site's synthetic runoff. Automatic disruptions select eligible sites and later clear them. Manual settings override that outlet. The model settles before logging begins. Reloading starts a fresh run. After a prolonged suspension the previous hydraulic state resumes with a fresh chart.

These are uncalibrated bench assumptions. The neighbourhood labels give context to the example. The routes have no surveyed municipal geometry. The data cannot establish a flood, a gas concentration, field performance or safety.

## Material scenarios

Each row in `areaPresets` in `DrainWatch/hydraulics.js` assigns five different materials, one for each station in route order. The 36 patterns are distinct. These are design choices for demonstrations. They are independent of field observations, and no sensor here identifies objects or measures turbidity.

| Material | Buildup in percentage points/s | Clearance in percentage points/s | Exponent |
|---|---:|---:|---:|
| Bottles and bags | 24 | 50 | 1.55 |
| Tyres and scrap | 60 | 22 | 1.34 |
| Logs and branches | 38 | 19 | 1.17 |
| Bricks and concrete | 16 | 13 | 1.31 |
| Silt and gravel | 5 | 9 | 1.82 |
| Cloth and sacks | 29 | 27 | 2.25 |
| Leaves and twigs | 10 | 45 | 1.68 |

The target and actual obstruction differ while the material collects or clears. Switching material preserves the current obstruction and changes the subsequent rate and flow resistance. The model represents debris through screen capacity. The depicted material does not displace a separately calculated volume of water.

Muddy runoff is the default. It uses a darker palette with silt or heavy rain. Explicit clay, dark silt and clear modes override colour only. The station CSV records the preset for each sample in `water_scenario` and `debris_scenario`. Read `block_percent` to tell whether any debris is actually obstructing flow.
