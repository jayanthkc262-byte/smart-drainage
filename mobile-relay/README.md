# Mobile relay source

The online dashboard handles simulated station alerts only. The relay uses a Cloudflare Worker and a D1 binding named DB. The browser code is in ../DrainWatch/mobile.js and ../DrainWatch/notice-sw.js. No production credentials are included.

To check the package with Node.js 24, open a terminal in mobile-relay and run these commands.

```sh
node build.mjs
node checks/validate-artifact.mjs
node checks/relay.mjs
node checks/alerts.mjs
```

The build copies ../DrainWatch to dist/client and combines the Worker modules into dist/server/index.js. The test runs against in-memory SQLite with a mocked push provider. It checks one-time use, expiry, authorisation, station scope, limit validation, cooldowns, revocation, VAPID signature verification, authenticated encryption and a matching receiver event. It also checks renewal, per-category opt-in, acknowledgements, retained alarms, deduplication, interruption recovery and the projection chart. The tests never send actual alerts.

For an independent host, set the canonical HTTPS origin in ../DrainWatch/mobile.js and the VAPID contact URI in worker/push.mjs. Apply `drizzle/0000_phone_links.sql` and then `drizzle/0001_alarm_journal.sql` to a fresh D1 database. An existing installation with the first migration needs only the second. Set the sender origin in `../station-watch.mjs` as well. Bind DB and serve dist/client at the same origin, routing /api/phone/* to the Worker. Store these settings only in the hosting provider’s secret manager.

| Key | Format |
| --- | --- |
| DW_SIGNING_KEY | Private ECDSA P-256 JWK as JSON for VAPID |
| DW_PUSH_PUBLIC | Matching uncompressed public point in URL-safe Base64 without padding |
| DW_STORAGE_KEY | Independent random 32-byte AES key in URL-safe Base64 without padding |

Generate fresh keys for a new installation. Without them the server supports foreground delivery only. Key rotation requires re-pairing. Test on a physical phone with notifications allowed. A public demonstration has a bounded link count. Before wider deployment add per-source abuse controls, operational monitoring and managed data retention. This relay deliberately accepts no arbitrary titles, device names or URLs for push delivery beyond the permitted push services.
