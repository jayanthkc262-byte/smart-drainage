# Experimental model card

The classifier scores three-observation windows for a synthetic restriction. It does not predict a real-world flood probability. Both dashboards keep deterministic criteria in charge of alarms. The 15 supplied replay observations are integration data only.

The live simulation checks 11 consecutive one-second observations with valid flow and depth. It sends the first, middle and last samples to the forest on each update. Missing observations suspend scoring until a complete window returns. The ranking is a snapshot at question time. Alarms remain independent of the classifier. The assistant selects supported comparisons, station lookups, trend and incident explanations locally. It does not dispatch crews or update controls.

Run `python -m ml.train` from the project root with requirements-dev.txt installed. It rewrites ml/forest.json, ml/evaluation.json and DrainWatch/model.js. No external API or private data is required. The generator creates 18 samples per run at five-second intervals. It varies onset, initial conditions, slopes and noise. Cases cover normal, dry, surge, flow bias, noisy, dropout, restriction, slow restriction and transient pump stop. Only restriction and slow restriction after onset are positive. Labels represent generator state.

Seeds 0–539 form 540 fitting runs. Seeds 9000–9179 form 180 separate evaluation runs. Each yields 16 overlapping windows for 2,880 test windows. Splitting by run prevents windows from a single run crossing both sets. All runs still share a synthetic generator.

A 24-tree random forest of depth at most 6 uses latest flow, mean flow, first-to-last valid gap drop, minimum valid gap and missing-gap fraction. The decision cutoff is 0.5. Empty windows receive neutral gap features during training. The dashboards suppress inference during missing or stale periods. The simple comparator requires all three rates at most 1 L/min and at least 5 cm rise over the three complete samples. This pointwise comparator does not include the operational incident latch or its longer lookback.

| Synthetic evaluation | Precision | Recall | False-positive windows / negatives | Mean first detection delay |
|---|---:|---:|---:|---:|
| Random forest | 84.74% | 88.19% | 78 / 2,389 (3.26%) | 2.125 s across 40 detected runs |
| Three-sample comparator | 88.89% | 9.78% | 6 / 2,389 (0.25%) | 21.765 s across 17 detected runs |

Window accuracy was **95.28%** and F1 was **86.43%** at the 0.5 cutoff. The forest made 433 true-positive, 2,311 true-negative, 78 false-positive and 58 false-negative predictions. The exported JSON is 29,942 bytes and the JavaScript predictor including its model is 30,350 bytes.

Run `node research/benchmark.cjs` to measure scoring on this machine. In one Linux x64 run on Node.js 24.24.0, the median of 21 batch means was 9.132 microseconds per prediction. Each batch contained all 2,880 held-out windows after one warmup pass. Timing excludes file access, window assembly, sensor sampling, application rendering and alert transport. It does not describe ESP32 execution or end-to-end alert latency.

Delay is measured from simulated onset to the first positive prediction during a positive run. Missed runs are excluded from this average. Overlapping windows are correlated. The classifier trades extra false positives for sensitivity. For example, seed 9003 produces a false positive during sensor bias, and seed 9006 misses a restriction at onset when a gap is absent. See the raw [evaluation](../ml/evaluation.json) for full counts and examples.

The simulation and reference replay also project depth 10 seconds ahead by extending the latest valid ten-second change and bounding by the container. This estimate has no validated forecasting error. Isolation Forest could be explored on real normal-only logs. With explicit synthetic labels, a supervised comparator was easier to audit. Regression beyond the short linear extrapolation has no measured basis here. Next validation needs independently labelled physical runs, calibration records, weather and site variation, and held-out devices. No field results are claimed.
