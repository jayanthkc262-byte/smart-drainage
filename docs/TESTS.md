# Verification protocol

Run these checks in a clean checkout. A green GitHub status is only established after the workflow runs on GitHub. Local results refer to the development environment on Linux.

| Check | What was verified |
| --- | --- |
| Python 3.12 | 44 tests covering API boundaries, data validation, incident handling, storage, reports, gateway parsing, timing contracts and model parity. |
| Local service | 11 synthetic frames streamed to a loopback FastAPI instance. The client received SSE state, five incident recoveries and a PDF. |
| Node.js 24 | Ten suites for legacy controls, relative files, replay, network balance, navigation logic, map search, debris, USB, risk and model results. |
| ESP32 build | PlatformIO 6.2.0 built the default USB firmware for esp32dev. The build used 22,240 bytes of RAM and 304,953 bytes of flash. |
| C++ host test | Pulse volume integration, variable sample duration, missing echo, invalid geometry and level conversion. |
| Chromium | Local repository redirect, overview, map, blockage notification, analytics, station comparison, CSV and PDF downloads, outlook, clearance control and 390 px viewport width. |
| Mobile relay | Build, server module validation, pairing, expiry, acknowledgment and retries using local fixtures and a mocked provider. |
| Data parity | Regeneration of the browser model and the 20-file teaching dataset using the synthetic generator. Original incident and JSONL fixtures are retained inputs. |

## Commands

Use Python 3.12 inside an isolated environment and Node.js 24 from the repository root. The Python lock file captures the tested dependency set. The browser application uses native scripts and has no separate bundle step.

```sh
python -m pip install -r requirements-dev.txt -r requirements-push.txt -c requirements-lock.txt
python -m pip check
python -m compileall -q api ml tools tests hardware localhost.py manage.py
python -m unittest discover -s tests -v
python tests/smoke.py
python -m pip install -r requirements-browser.txt
python -m playwright install chromium
python tests/browser_smoke.py
npm ci --ignore-scripts
node test.cjs
node research/evaluate.cjs
node research/benchmark.cjs
node station-watch.mjs --self-test
npm run test:relay
```

The smoke test uses port 8765. Close any previous instance first. The simulated gateway retry test deliberately prints a retry message. Check the final test status. The relay build writes only to `mobile-relay/dist/`.

Use a C++ compiler for `g++ -std=c++11 tests/measurements.cpp -o measurements`, then run the resulting executable. Use a separate PlatformIO installation to run `pio run -d hardware` without flashing. Successful compilation does not exercise a physical board.

To reproduce the experiment in a disposable copy, run `python -m ml.train` followed by `python tools/build_data.py`. These commands overwrite the trained exports and generated data. Re-run the tests before accepting changed results.

With Docker installed, run `docker build --tag smart-drainage-check .` to test the private service image. The workflow includes this step. The local verification machine had no Docker engine.

## Pending external checks

No physical ESP32 or sensors were available. Confirm timing, electrical interfaces, echo geometry, pulses per litre, missed packets, LCD behaviour and alarm delivery in a supervised bench session. Windows launchers, production mail, background phone receipt, hosted private API and Docker deployment require separate validation. The dashboard is an educational simulation.
