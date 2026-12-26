# Demonstration walkthrough

Open the [public simulation](https://drainwatch-network.flatpike129.chatgpt.site/) or run `python localhost.py`. The screenshots here came from the packaged website. The public deployment is managed separately.

1. Choose **Bengaluru Urban**, then **DN-04 · Koramangala**. Compare inflow and outlet flow. Turn off **Auto debris** at this station for manual control. If a restriction has already begun, clear it and wait for flow to recover.
2. Select muddy runoff and bottles and bags. Click **Block outlet**. Check the station on the map and return to Overview. Depth builds upstream as outlet flow falls.
3. Watch for **Possible blockage**. The rule requires a sustained low rate and a rise. To observe the separate maximum-level event, leave the restriction in place until depth reaches 45 cm. Alert settings also provide a [simulated level test](MOBILE.md).
4. Open **Analytics** and hover over the chart. Try **Compare DN-04 and DN-07** in the assistant. The selected sites share an illustrative route.
5. Choose **Export report** and try CSV or PDF. Acknowledge the incident, then choose **Clear debris**. Acknowledgement records review. Only recovery conditions close the incident.
6. Compare a gradual silt obstruction against a tyre. Search the map for `Mysuru tunnel`. The location markers and road network illustrate the demonstration.
7. Open **ESP32 monitor**. Without a compatible board, there are no physical readings. For fixed examples, use the separate **Reference replay**.

![Depth climbs as outlet flow falls in the analytics panel](../screenshots/Smart-City-Drainage-Analytics.jpg)

For an interview, show the blockage warning separately from the maximum-depth warning. Explain why an interrupted pump can fool the classifier. See [presentation notes](PRESENTATION.md).
