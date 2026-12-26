# Smart City Drainage Monitoring System with Real-Time Blockage Detection Using IoT and Multi-Sensor Fusion | Data dictionary

The project contains **20 data files** plus this guide and a machine-readable manifest. All simulated readings, map points and network links are illustrative. No municipal inventory or ESP32 field measurements were supplied. Use the data for engineering exercises and software testing. Field decisions require calibrated sensors and independent validation.

## Select the correct data

| Goal | Files | Join or scope |
|---|---|---|
| Inspect a ten-minute run | telemetry.csv, events.csv, controls.csv | station_id and elapsed_s |
| Inspect station details | stations.csv, stations.geojson | station_id |
| Follow a route | districts.csv, routes.csv, links.csv | district, route_id and station IDs |
| Read simulation settings | assets.csv, materials.csv, water_modes.csv | asset_type, material or water_mode |
| Train and test | ml_train.csv, ml_test.csv, ml_samples.csv | run_seed and relative time |
| Check the saved classifier | ml_predictions.csv, ml_metrics.csv | run_seed and end_s, then aggregate by method |
| Try example inputs | replay.csv, incident_example.csv, esp32_simulator.jsonl | separate examples with their own clocks |
| Add future device records | esp32_template.csv | empty USB export schema |

Files use UTF-8. Row counts exclude headers. Empty CSV cells represent missing values. Zero flow is a valid reading. The manifest records row counts, columns, file sizes and SHA-256 checksums. Keep these originals unchanged and make copies for experiments.

## Network and hydraulic data

- The 180 illustrative stations are grouped into 36 five-site routes in 31 Karnataka district scenarios. The 144 directed links connect neighbouring sites within the same route. A GeoJSON point is ordered longitude then latitude. The CSV has named latitude and longitude columns. Positions are teaching examples.
- Station IDs match the dashboard, including the leading zero in DN-04. Route positions run from 1 to 5. Each route covers a road culvert, manhole, tunnel sump, trunk drain and outfall. The display height is an illustrative metre scale. The simulation uses a 50 cm bench model.
- The network file contains 108,000 rows, sampled at 1 Hz from second 1 to 600. The deterministic run uses seed 251226, with a 90-second warm-up excluded. Time is elapsed simulation time. The live dashboard starts a different run and maintains its own clock.
- Each site receives one planned 43-second obstruction with 95 mm/h simulated rain. The route and position stagger start times. A later rain period covers the network. Selected stations experience missing echo, connection loss or elevated raw ADC values. This is a stress test with intentionally frequent events. Do not infer real incident prevalence.
- Controls apply before the stated sample. The parameter target is requested obstruction in percent. Rain is mm/h. Water is a visual preset. Link, echo and gasTest are binary switches. The actual blockage percentage evolves according to the material build and clearance rates in percentage points per second. The exponent controls flow reduction.
- Depth and air gap are centimetres and sum to 50 when available. Tail depth is the second storage level. Inflow, screen flow, discharge to the next reach and spill rate are in L/min. Rain is an input, blockage_pct is a simulated condition, gas_adc is a raw count, humidity_pct is relative humidity and temp_c is in degrees Celsius. Gas concentration cannot be inferred from these counts.
- link_ok and echo_ok represent signal availability. Missing sensor readings stay blank. Model controls, spill estimates and latched alarm flags may remain visible during signal loss. These fields are simulation state. Do not use the obstruction target, alert indicators or control flags as predictor inputs when evaluating detection.
- The 1,326 event rows include openings and recoveries. Event types are block, level, spill, echo, offline and gas. A suffix of _ok indicates a recovery. An event count differs from the number of incidents. A level alarm opens at 45 cm and clears at or below 42 cm. The model reaches capacity at 50 cm. The blockage rule requires ten seconds of sustained low flow and a rise of at least 5 cm.
- In this file DN-04 reaches its first level alarm at 125 s with 46.1 cm. It reaches 50 cm at 129 s. The level recovers at 153 s. Click those events in the local explorer to inspect each reading.

## AI training and evaluation

The network file and the classifier training examples are separate simulations. The classifier uses nine generated scenarios. The raw ML file contains 720 runs of 18 samples each at five-second intervals. Missing gap values can occur. The generator uses nominal onset_s even for negative scenarios. A positive label requires the restriction or slow scenario at or after onset.

Training uses seeds 0 through 539 and contains 8,640 three-sample windows. Testing uses seeds 9000 through 9179 and contains 2,880 windows. Keep the runs disjoint. Adjacent windows share observations, so a random row split can leak data. Select these five model features in this exact order.

| Feature | Meaning |
|---|---|
| latest_flow | Last flow measurement in L/min |
| mean_flow | Mean of three flows in L/min |
| gap_drop | First available gap minus last available gap, cm. Defaults to zero if all are missing |
| min_gap | Smallest available gap in cm. Defaults to 50 if all are missing |
| missing_fraction | Fraction of the three gaps that are missing |

Use label as the target. Exclude the seed, scenario and end time from model features. forest_score is an experimental model score. The saved forest uses a cutoff of 0.5. The rule column is a separate three-sample baseline. The held-out results describe only synthetic windows. The live alarm rule runs separately from this classifier.

## Examples, hardware and reuse

The replay has eight sites, with negative time values for warm-up. The 85-row example incident uses an earlier synthetic run with IST timestamps. The JSON Lines file contains eleven simulator frames, including quality indicators. The template contains only headers. In real USB exports depth is in cm, total_l is litres and timestamps are IST. Save real captures in a separate private folder.

Run the full project's localhost.py and open the Datasets link to browse data. For a local SQLite copy, run `python tools/dataset_db.py`. The file appears at `var/drainage-datasets.sqlite` with the 18 CSV tables and a peaks view. GeoJSON and JSON Lines stay in their original formats.

For reproducibility, the full project's `python tools/build_data.py` regenerates the 20 data files from the source generators and saved model using Python and Node.js 24. This overwrites the generated files. Work in a copy. The standard local dashboard uses the included files directly.
