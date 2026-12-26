# Smart City Drainage Monitoring System with Real-Time Blockage Detection Using IoT and Multi-Sensor Fusion

**[Open interactive demo ↗](https://drainwatch-network.flatpike129.chatgpt.site/)** · [Guided demo](docs/DEMO.md) · [Engineering notes](TECHNICAL.md) · [Datasets](datasets/README.md) · [Automated checks](https://github.com/jayanthkc262-byte/smart-drainage/actions/workflows/ci.yml)

![ESP32](https://img.shields.io/badge/ESP32-Arduino_C%2B%2B-125949) ![Python](https://img.shields.io/badge/Python-3.12-306998) ![FastAPI](https://img.shields.io/badge/API-FastAPI-00796B) ![SQLite](https://img.shields.io/badge/Database-SQLite-295168) ![scikit-learn](https://img.shields.io/badge/scikit--learn-Random_Forest-995613)

A slow outlet can mean a dry channel or an obstruction. This system compares **outlet flow with rising water depth** to tell those situations apart. You can block a simulated drain, follow water along its route, inspect the alert and watch the level recover after clearance.

[![Smart City Drainage overview showing normal flow at the Koramangala demonstration manhole](screenshots/Smart-City-Drainage-Overview.jpg)](https://drainwatch-network.flatpike129.chatgpt.site/)

**180 simulated stations** · **36 routes** · **31 Karnataka districts** · **1-second updates** · **7 debris types**

> The clock shows Indian Standard Time. The city network generates synthetic readings. The map uses illustrative locations. The separate USB page requires a compatible ESP32. No physical station or municipal feed was connected for these results.

## Follow one blockage

At **DN-04, Koramangala**, bottles and bags collected at the screen. The map showed 13.8 L/min entering and just 2.2 L/min leaving. Eleven seconds later the simulation reported zero outlet flow. Water depth had climbed from 20.5 to 35.1 cm over the preceding ten seconds. That triggered a blockage alert **before** the separate 45 cm high-water threshold.

| A restricted outlet on the map | The resulting incident |
| --- | --- |
| [![Station map with 72 percent obstruction](screenshots/Smart-City-Drainage-Map.jpg)](screenshots/Smart-City-Drainage-Map.jpg) | [![Blockage alert as the upstream depth rises](screenshots/Smart-City-Drainage-Blockage.jpg)](screenshots/Smart-City-Drainage-Blockage.jpg) |

[Repeat the experiment](docs/DEMO.md) with a tyre, silt or construction debris. Each material has a different accumulation rate, clearance rate and effect on the opening.

## Run locally

In VS Code, use **File → Open Folder** on the extracted `smart-drainage` folder. Start the dashboard with **Ctrl+Shift+B**, double-click `Start-Windows.cmd`, or run the following in PowerShell.

```powershell
python localhost.py
```

Open [http://localhost:8000/](http://localhost:8000/) and [the dataset explorer](http://localhost:8000/data/). Stop the server with **Ctrl+C**. Python 3.9 or later with SQLite works for this path. Use Python 3.12 for the backend and ML environment. The dashboard has no package installation step. For a repeatable teaching sequence, choose **Reference replay** in the footer.

### Test the private API with simulated input

Use the Windows Python launcher in the project root. The following creates a separate Python environment. Keep the console running.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt -c requirements-lock.txt
.\.venv\Scripts\python.exe manage.py local
```

Open [the loopback console](http://127.0.0.1:8765/). On first launch, the service creates a local owner and device SIM-01. Keep the key from `var/owner.key` private. In a second terminal run `.\.venv\Scripts\python.exe manage.py simulate` to send 11 synthetic frames. Choose SIM-01 and review its event history. The test delivery setting makes no external notification requests.

### Connect a bench device

Check the [hardware and calibration guide](hardware/README.md) first. The ESP32 times an echo to measure air gap, counts flow pulses and samples a raw MQ-series signal and DHT11 temperature and humidity. The LCD shows local readings. Depth requires a measured mounting height and a verified echo. Flow requires calibration in pulses per litre.

Open the `hardware` folder with PlatformIO and select **Build** for `esp32dev`. The [updated firmware](hardware/DrainNode/DrainNode.ino) defaults to USB at 115200 baud. Use **ESP32 monitor** with a compatible connected device. The USB page reads locally. The optional gateway and direct HTTPS transport send authenticated frames to a separately configured private API. See [original interface and migration notes](hardware/HISTORY.md).

## Repository guide

| Path | Purpose |
| --- | --- |
| [DrainWatch/](DrainWatch/) | HTML, CSS, JavaScript, canvas views, offline assets, USB reader and fixed replay |
| [api/](api/) and [migrations/](migrations/) | FastAPI, Pydantic, SQLite, incident tracking, event streams and ReportLab exports |
| [hardware/](hardware/) | ESP32 Arduino C++, PlatformIO, serial and TCP gateway, simulator |
| [ml/](ml/) and [research/](research/) | scikit-learn training, exported forest and independent browser evaluation |
| [datasets/](datasets/) and [tools/](tools/) | 20 teaching datasets, checksums, generators and local explorer |
| [mobile-relay/](mobile-relay/) | Optional Worker, D1 schema and simulated station notification delivery |
| [docs/](docs/) and [screenshots/](screenshots/) | Demonstration, hardware workflow, project presentation and dashboard captures |
| [tests/](tests/) and [.github/workflows/](.github/workflows/) | Python, Node.js and C++ tests with a separate firmware build |

The API accepts device data through `POST /v1/frames`. Owners can list devices with `GET /v1/devices`, subscribe to `GET /v1/devices/{id}/events` and download reports. [Endpoint and database reference](TECHNICAL.md#backend-storage-and-apis) · [Private deployment](docs/PRIVATE.md) · [Phone alerts](docs/MOBILE.md)

## How it works

```mermaid
flowchart TD
  A[Rainfall and debris settings] --> B[Connected storage model]
  B --> C[Simulated depth and outlet flow]
  C --> D[Incident rules]
  C --> E[Random forest score]
  D --> F[Map, alert centre and reports]
  E --> G[Station rankings and explanations]
  H[Optional ESP32 via USB] --> I[Packet and quality checks]
  I --> J[Separate bench monitor]
  H --> K[Gateway or direct HTTPS]
  K --> L[FastAPI validation]
  L --> M[SQLite, evidence and owner reports]
```

| Layer | What to inspect |
| --- | --- |
| Network | A road culvert, manhole, tunnel sump, trunk drain and outfall form each [simulated route](DrainWatch/hydraulics.js). |
| Detection | Depth, flow and duration determine incidents. The time estimate uses a [short trend](DrainWatch/operations.js) and can be unavailable. |
| Interface | [Map](DrainWatch/map.js), animated cutaway, incident review, guided questions, CSV and PDF exports. |
| Hardware | The [USB reader](DrainWatch/sensor-core.js) validates ESP32 packets. The academic prototype uses ultrasonic, pulse flow, MQ-series and DHT11 sensors with a 16 × 2 LCD. |
| Notifications | In-page alerts work during simulation. Desktop notifications require permission. Phone pairing needs the hosted relay and a compatible device. |

## What the model gets wrong

A 24-tree random forest scored **2,880 overlapping windows from 180 held-out synthetic runs**. The comparison uses the same three samples for both methods.

| Method | Precision | Recall | False positives | Missed positive windows |
| --- | ---: | ---: | ---: | ---: |
| Random forest | 84.74% | 88.19% | 78 | 58 |
| Three-sample rule | 88.89% | 9.78% | 6 | 443 |

The forest caught more restrictions but misclassified 48 windows during simulated pump stops. A stopped pump can look like trapped debris when the only evidence is a rising level and falling flow. This is one reason the interface says **possible blockage**. The alert rules run independently of the model.

See the [evaluation design and limitations](TECHNICAL.md#model-evaluation). These results describe the synthetic benchmark only. Field calibration, real device testing and independent site validation remain open.

## Configuration and deployment

Serve only the contents of [DrainWatch/](DrainWatch/) for a static demo. The optional [private API](docs/PRIVATE.md) runs separately. Copy [.env.example](.env.example) to a private configuration outside any public folder. Compose reads the local .env file. Keep external delivery and model calls disabled during local testing. The [Compose definition](compose.yaml) and [Dockerfile](Dockerfile) describe the private service, with Caddy terminating HTTPS. CI checks the software without deploying the site.

## Verify the project

With Node.js 24, run each command in the repository folder. Both use only built-in modules.

```powershell
node test.cjs
node research/evaluate.cjs
```

The [checks](.github/workflows/ci.yml) cover links and station data, fixed replay, hydraulic balance, map queries, street animation logic, debris, USB parsing, flood outlook and model results. The second command prints a breakdown by scenario.

Local verification covered **44 Python tests**, **ten Node.js suites**, a Chromium dashboard walkthrough, an ESP32 firmware build, the C++ measurement calculations, a separate 11-frame API run and simulated relay delivery. See the [test protocol](docs/TESTS.md) for exact commands and boundaries. The workflow status belongs to the repository after upload.

## Next engineering steps

Validate depth and flow against calibrated references, record independently labelled restrictions on separate devices, and measure detection delay over repeated trials. Confirm push receipt on physical phones before extending the pairing workflow. Additional field data is needed to distinguish pump stops from debris more reliably.

## Project scope and credits

[Jayanth K C](https://github.com/jayanthkc262-byte) and the original academic project team at JAIN University developed the underlying prototype. The public implementation and illustrative cutaways were developed with AI assistance. The repository includes the simulation, synthetic datasets, updated firmware, gateway, backend and relay implementation. The team's unpublished firmware, private research documents, calibration records, device captures and relay credentials remain outside this release.

The [scenario lab](demo.html) preserves the original two sliders and adds four presets, an animated cross-section and an explanation for each result. Run it at [localhost:8000/demo.html](http://localhost:8000/demo.html) or open the file directly. The [current dashboard](DrainWatch/index.html) is the main application. Publishing the repository does not update the separately hosted demo, which runs independently. See the [attribution notes](NOTICE.md).

The optional street layer uses © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). See the [font notices](DrainWatch/fonts/) and [QR library notice](DrainWatch/QR-LICENSE.txt). These notices apply to their respective assets. No field deployment, emergency warning capability or municipal endorsement is claimed.
