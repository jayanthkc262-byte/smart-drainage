# Phone alerts

## Demonstrate maximum-level detection

The [published simulator](https://drainwatch-network.flatpike129.chatgpt.site/#alerts) supports local notification tests and a paired receiving phone. The local copy in DrainWatch can also show an in-page pop-up. Tap **Mobile alerts** beside the district selector. The bell and **Alert settings** lead to the same controls.

**Test pop-up** displays a labelled sample on the device you are holding. It never creates an incident. **Enable notifications** requests system permission. If permission is blocked, check site permissions and your device’s notification settings. Use a regular browser window. On iOS or iPadOS 16.4 or later, install the site on your Home Screen, launch it from the icon and enable notifications there. See [WebKit’s documentation](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).

**Send phone test** checks the online link between two devices. On the laptop close the panel, select a station, then choose **Mobile alerts → Pair phone → Create pairing code**. On the phone open the same site, choose **Pair phone**, type the code and confirm. A QR scan opens the pairing form with the code filled in. Enter the code by hand when using an iPhone Home Screen installation. Only pair devices you control. Keep the one-time code private. It lasts five minutes. The resulting link lasts 24 hours and stays on its original station when you browse others. To change stations, disconnect and pair again. Wait eight seconds between manual tests.

**Run maximum-level test** closes the chosen outlet and increases rainfall. Choose it in **This device** on the sending laptop. A first valid depth at or above the saved limit opens an alarm. The default demonstration limit is 45 cm with a reset at 42 cm. Use **Clear debris** and allow water to fall before repeating. System alerts have a 30-second cooldown per station and category. Return the rain control to 12 mm/h to restore the starting value. All measurements, station names and scenarios here are illustrative. The limit is a bench demonstration setting.

## Select alerts and review history

On the phone, leave **Include blockages, overflow, sensor faults and recoveries** checked to receive all categories. Clear it for maximum-level alarms only. An existing receiver can use **Paired devices → Include all categories**. The **Only maximum level** button switches back. Renew with **Renew for 24 hours** on the receiver before the current link expires. If expired, pair again.

The sender and receiver can inspect station history in **Paired devices**. Select **Acknowledge** on the phone. The sender shows **Seen** with the review time after synchronisation. An acknowledgement confirms a user action only. Wait for a separate recovery event. A phone test is labelled separately and leaves earlier alarms intact.

**Alert centre** shows up to 300 local simulation events on the sender or the latest 100 available relay events on the receiver. Use the filter and search fields before exporting. CSV times use UTC, while displayed times use IST. The server keeps up to 60 events per category and five tests per link. Repeat pushes in the same category are quiet for 30 seconds. Network errors between sender and relay trigger a retry with the same event ID. A failed push after relay acceptance stays in the history. There is no guarantee a device received a banner.

## Run the sender without an open browser

This option uses a separate simulation. A browser and the terminal do not control each other. Choose one sender per phone. Use the full project, install Node.js 24 and run **Start-Station-Watch.cmd** on Windows, or use `node station-watch.mjs 4` in the project folder. Choose a station from 1 to 180 by changing the number. Only the selected station's synthetic events go to the published relay after pairing.

Enter the terminal code in the online site's **Pair phone** form. The simulation starts once the phone joins. Leave the terminal running and the host awake with internet access. In the terminal, type a command and press Enter. Use **b** for blockage with heavy rain, **c** for clearance, **a** to resume automatic debris, **t** for a test and **q** for a clean disconnect. Press Enter alone for current depth, flow and pending event count. The terminal retains at most 300 pending events in memory. A long sleep or restart interrupts the simulation. Restart it and pair again. An unattended computer needs its own uptime management. No hosted scheduler is included.

## What the status means

- **Page only** uses the visible receiver page to collect the latest event, normally every few seconds. Keep it open and awake. Try **Enable notifications** or **Enable background push** to upgrade delivery.
- **Background push enabled** means a push subscription was stored. The browser’s push provider and device still control delivery, sound and banners. Send a test with the receiving screen locked before presenting it. Provider acceptance does not prove display. Network delays, Do Not Disturb, battery settings, unsupported browsers and blocked permissions can prevent delivery.
- For the browser sender the laptop must stay awake with this simulation running, preferably in the foreground. Its readings originate in that page. A short pause can be replayed by the model for up to five minutes. Closing the tab or navigating away stops new events. Closing both dashboards does not start a cloud simulation.
- Paired mode shows the latest laptop alarm on the phone. Other simulated readings on the phone remain its separate local session. Disconnect to resume local alarms.
- The public relay handles the chosen simulator station only. It does not forward personal phone numbers or physical ESP32 readings. It sends no SMS or WhatsApp messages. For separate authenticated hardware delivery and always-on monitoring, see [the private service](PRIVATE.md).

## Data and verification

The server stores hashes of the single-use code and device authorisation tokens, the selected station number, bounded synthetic event history, acknowledgements, delivery status and expiry. A push subscription, if supplied, is encrypted before storage. The receiving device caches the paired history. The sender stores its local history and any pending alerts in browser storage. Clearing site data after disconnecting removes local copies. Select **Disconnect** before clearing browser data to remove the server record. Expired rows stop working immediately and are cleaned on later creation or disconnection. A browser may retain its notification permission until revoked. Device settings are independent.

The public host runs the relay separately from the private Python project. See [the relay source](../mobile-relay/README.md). The automated provider test uses in-memory fixtures. The published relay was also tested by pairing two browser sessions, sending a manual test and observing an automatic Koramangala alarm when the depth crossed 45 cm. A physical lock-screen test needs permission and a compatible phone. This academic demonstration is unsuitable for emergency dispatch.
