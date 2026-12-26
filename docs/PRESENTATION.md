# Demo script and interview notes

## Live demonstration

1. Open [the live simulation](https://drainwatch-network.flatpike129.chatgpt.site/). Identify the current date, IST time and simulation label. Each of the 36 fictional routes has five sites. The app calculates new readings every second while open.
2. Select DN-04 Koramangala. Choose **Block outlet** or watch the first automatic disturbance. Water accumulates on the left as flow through the screen slows. The right-hand store continues to drain. Compare the downstream HSR Layout site in the connected strip.
3. Raise local rainfall and watch the depth slope change. A sustained rise with low flow can generate a possible blockage warning. A level crossing triggers an independent maximum alarm. Click **Set alert** and **Run maximum-level test** to hold the outlet shut with strong local rain. Report the actual threshold crossing shown on screen. It changes between runs.
4. Open **Incidents** and acknowledge a warning. Select the station again, click **Clear debris** and observe the discharge surge. Acknowledgement and recovery are separate. Choose **Export report** to export the network events and station data.
5. Open **Connect ESP32** on the connected laptop to demonstrate the distinct measurement path. Before connection the fields remain blank. Explain the difference between the device clock and laptop receipt time. Use the measured mounting height, verified echo and calibrated flow settings for a physical demonstration.
6. The **Reference replay** link at the bottom retains a deterministic teaching exercise. Only that page uses the old 15-record timeline. A separate private test sender runs under its own SIM-01 identity.

## Street and components demonstration

Open **Project & components** at the bottom of the sidebar. Expand the firmware details of the ultrasonic sensor and flow sensor to explain their roles. Choose **Run simulation**, then **Block outlet**. Pause street activity and show that water and alarms continue. Use **Clear debris** and **Play street**. Explain why a traffic illustration cannot be used as a measurement.

## District demonstration

Choose **Mysuru** and select the **Tunnel sump** pin. Show how the manhole feeds DN-138 and how the trunk drain receives its discharge. Use **Ask AI** to request **Highest tunnel levels**, **Explain DN-138** and **Top model scores**. Show the timestamp on each answer. Disable the echo under **Simulate sensor faults**. After the next update the model omits this site until it has 11 consecutive good observations again. Explain why a missing reading must never count as recovery.

## Interview questions

**Why combine signals?** Low flow also occurs in a dry channel. Rising water with persistent low flow provides stronger evidence. A high level can be important even when the flow signal is missing, so a verified maximum has a separate rule.

**How is depth derived?** Subtract a valid air gap from a measured mounting height. With unknown geometry, present distance. Reject impossible geometry.

**Why use interrupts?** The edge counter accumulates pulses while other work continues. A short protected snapshot captures the count and interval. The conversion uses elapsed time and measured pulses per litre.

**What if the sensor disconnects?** A missing echo is unknown. No pulses can mean stopped flow or a signal fault. Neither case clears a latched incident without new recovery evidence.

**How do you avoid duplicate alerts?** Unique device, boot and sequence tuples prevent re-ingestion. SQLite permits one unresolved incident per type and device. The outbox applies cooldown and retries.

**How does it run without a laptop?** A provisioned ESP32 posts directly over authenticated HTTPS from an upload task. The LCD and sensing remain local. A continuously available server is required for remote monitoring.

**Where does ML help?** The experimental forest scores patterns that a strict threshold may miss. Synthetic false positives prevent treating that score as a validated alarm. The deterministic rule remains available independently.

**How was leakage reduced?** The experiment separates entire runs before window extraction. The supplied replay is excluded from fitting and evaluation. Physical generalisation is unmeasured.

**What are the deployment limits?** A single Python process and SQLite suit a low-rate bench. A larger network needs managed identity, shared state, load testing, fault-tolerant storage, operational monitoring and independently validated instruments.

## Résumé wording

Use only statements that match your own contribution and retain team credit.

- Developed an academic IoT drainage-monitoring prototype with an ESP32 integration path, time-windowed flow and water-level rules, and a coupled 180-site hydraulic simulation and a local USB reader.
- Implemented an authenticated Python telemetry service with SQLite, server-sent events, incident acknowledgement and PDF/CSV reporting. Tested ingestion using a synthetic sensor sender.
- Evaluated a random forest against a rule baseline across 180 held-out synthetic runs and documented false positives, missed detections and detection delays.

