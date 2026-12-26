# Private service and automation

## What is online

The public host serves the simulation, the reference replay and a separate client-side USB reader. The reader has no telemetry upload code. The public server receives no API keys, coordinates, raw captures, academic reports or hardware frames. The FastAPI service below is packaged for a separate deployment. There is no external database, mail account, VAPID key, production LLM or hardware connection configured. 

## Windows and VS Code

Use the [quick start](../README.md). To run from a PowerShell terminal in the extracted project root:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe manage.py local
```

Keep the terminal running. Open a second terminal in the same folder.

```powershell
.\.venv\Scripts\python.exe manage.py simulate
```

The first local run creates SIM-01, a local owner, and two private key files under var. Local simulation uses explicit simulator credentials and origin. Keep device keys separate from the owner key. The local server opens only on 127.0.0.1 and restricts outbound delivery to test mode. It does not read .env automatically. Supply environment variables in your shell or use Compose. The static site opens without the API. Opening the HTML file permits in-page alarms. Use the HTTPS demo for browser notifications.

## Self-hosted HTTPS deployment

Use a dedicated hostname on an authorised, persistent Linux host with Docker Compose and a protected volume. A direct ESP32 deployment requires a reachable TLS endpoint and working DNS. Use a separate storage directory from local testing. The supplied configuration runs one application process behind Caddy. DNS must point to the host. Allow inbound HTTPS and the Caddy certificate challenge on ports 443 and 80. Keep 8765 private. Inspect host firewall and proxy routing before use.

```sh
cp .env.example .env
# Edit .env locally. Set DOMAIN to the bare private API host name.
# Leave DW_DELIVERY=test and DW_ALLOW_LLM=0 during setup.
docker compose config --quiet
docker compose build
docker compose run --rm backend python manage.py add operator BENCH-01 --source hardware
docker compose up -d
docker compose ps
```

The add command prints the owner key once for a new owner and a distinct device key once. Store them privately. If an existing owner adds another board, reuse that owner's original key. Open https://YOUR-HOST/health to check database and scheduling status after startup. Open the root of the same host for the authenticated console. The public shell contains no readings. Use the issued owner key. Select BENCH-01, enter measured mounting height, maximum depth, acceptable minimum flow and minimum rise. Set an inspection date if needed. Only validated frames from the correct source enter rules.

To revoke and replace a key, run `docker compose exec backend python manage.py rotate device BENCH-01` or `docker compose exec backend python manage.py rotate owner operator`. Update the client privately. On local machines also update the appropriate private key file if rotating the local defaults. A new key invalidates the previous one. Device tokens are high-entropy credentials stored as digests on the server. Browser owner keys are memory-only. This is a prototype with a single owner role, no managed identity provider and no tamper-proof audit store. Review access, isolation, traffic limits, data protection, monitoring and retention before production.

### Notification channels

| Channel | Default | To enable |
|---|---|---|
| Dashboard | On | Current maximum stays latched on echo loss. Review the incident log after reset. Acknowledge records review only. |
| Browser simulation | In-page | **Set alert** → **Enable notifications** → allow browser permission → **Test pop-up**. Optional local tone. The hosted simulator has a separate [phone relay](MOBILE.md). |
| Private push | Test mode | Supply an operator-owned VAPID private key, matching URL-safe public key and contact. Set DW_VAPID_KEY, DW_VAPID_PUBLIC and DW_VAPID_CONTACT. The Docker image includes pywebpush. Use an HTTPS browser with Push support and allow notifications. On supported mobile devices install the web app if the platform requires it. The current service stores one subscription per owner. |
| Private email | Test mode | Configure DW_MAIL_OWNER, DW_MAIL_FROM, DW_MAIL_TO, DW_SMTP_HOST, DW_SMTP_USER and DW_SMTP_PASSWORD for one authorised owner and recipient. Uses implicit TLS on port 465. |
| SMS | Simulated | Never dispatched. No GSM driver enabled. |

For actual delivery perform a separate consent and destination review. Disable test subscriptions before changing DW_DELIVERY to enabled, recreate the backend, then opt in again on the target browser. Confirm proper browser permission and OS settings. **Local test** displays a benign local notification on supported devices. A denied permission leaves the incident history available. Push endpoints are restricted to an allowlist in api/jobs.py. Unsupported providers require reviewed integration. Server events are deduplicated with a five-minute per-message cooldown. Failed deliveries are retried up to four total attempts and the console shows results. External delivery was not exercised.

The optional language model is off by default. In a controlled deployment provide DW_ALLOW_LLM=1, a trusted chat-completions-compatible HTTPS endpoint in DW_LLM_URL, DW_LLM_MODEL and DW_LLM_KEY. The optional checkbox authorises sending a bounded evidence summary for that request. It can contain a device identifier and timestamps. No hardware actuator or alert-dispatch tool is exposed to the model. The original local answer remains visible if the provider fails. Check provider privacy and cost first.

### Scheduling and operating limits

The active process checks stale status and due maintenance approximately every 3 s, escalates unacknowledged incidents after 300 s and constructs PDFs for the last completed daily and seven-day UTC blocks. Seven-day blocks are aligned to Unix epoch boundaries. It makes a daily SQLite backup on the same volume and retains seven copies. Backups start at the first tick after the day changes. There is no automatic backfill of all missed days after long downtime. Protect and copy snapshots off-host separately. To restore, stop the backend, preserve the existing database and WAL files together, restore the chosen backup as drain.db in a clean volume, verify file ownership, run migrations and check the latest rows before resuming writers.

The prototype uses SQLite WAL and a single scheduler. Avoid multiple replicas against the same volume. Budget for persistent storage, backups, domain, traffic, push and mail services. No paid resources were purchased. A sleeping or ephemeral host will interrupt stale checks and may lose local files. For example, [Render's free-service guide](https://render.com/docs/free) documents idle shutdown after 15 minutes and local filesystem restrictions. See [FastAPI HTTPS](https://fastapi.tiangolo.com/deployment/https/) and [Web Push](https://developer.mozilla.org/en-US/docs/Web/API/Push_API). Do not depend on an idle free instance for uninterrupted alarms.

