# Funscript telemetry

Send batches to `POST /telemetry` using `telemetry.schema.json`. For a browser beacon, pass `JSON.stringify(batch)` to `navigator.sendBeacon`. A `204` response means D1 accepted the batch, including any previously recorded event IDs. The Worker accepts up to 64 KiB per request and stores filenames and error messages as submitted within the schema.

For each batch, the Worker records the country code, continent code, and region name from Cloudflare's `request.cf` metadata. Missing values are stored as `NULL`. [Cloudflare request metadata](https://developers.cloudflare.com/workers/runtime-apis/request/#incomingrequestcfproperties)

## D1 setup

Start the local Worker with `npm run dev`. For the project's name-only D1 binding, run the initial migration once on a fresh local database. If your local database already has the telemetry tables and geography columns, you can use it directly. The commands below use PowerShell.

```powershell
$initial = (Get-Content migrations/0001_telemetry.sql) -join ' '
npx cf d1 raw DB-funscript-telemetry --local --sql $initial
```

Before the first deployment, apply the migration to production D1 with `npx cf d1 migrations apply DATABASE_UUID` using the UUID of `funscript-telemetry-db`.

## Startup success rate

Emit `startup_attempt` from the JavaScript collector before starting Blazor, and reuse its `pageLoadId` when reporting the outcome. The query counts each observed attempt once, credits a success from any batch for that page load, and returns `NULL` when the cohort has zero attempts.

Run the query with an inclusive start and exclusive end in Unix milliseconds. The third and fourth parameters filter by app version and browser family at the time of the first attempt. Use empty strings to include all versions and browsers. Choose an end time that gives recent attempts time to report their outcomes.

```powershell
$fromMs = [DateTimeOffset]::UtcNow.AddDays(-7).ToUnixTimeMilliseconds()
$toMs = [DateTimeOffset]::UtcNow.AddHours(-1).ToUnixTimeMilliseconds()
$query = (Get-Content queries/startup-success-rate.sql | Where-Object { $_ -notmatch '^\s*--' }) -join ' '
npx cf d1 raw DB-funscript-telemetry --local --sql $query --params $fromMs $toMs '2.4' 'safari'
```

## Dashboard

Open `/dashboard` for 7- and 30-day summaries of observed page loads, received events, errors, startup success, and tool runs. Event activity uses server receipt time in UTC. The startup rate uses attempt time and omits attempts made in the last hour. The Worker serves the page and its Chart.js assets under `/dashboard`.

Choose **Recent batches** to see the latest 25 batches by receipt time. Expand a row's event count to view its events in capture order, including stored filenames and error messages.

1. In Cloudflare Zero Trust, create a self-hosted Access application for your Worker's dashboard hostname and `/dashboard` path. Cover `/dashboard` and all `/dashboard/*` resources with the same application and add an Allow policy for the people who should see the dashboard. Leave `/telemetry` outside that application so the browser can submit beacons. [Workers Access path setup](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#protect-a-specific-hostname-custom-domain-or-path)
2. Set `CF_ACCESS_AUD` to the dashboard application's AUD tag in the Worker's Variables and Secrets settings. [Find the application's AUD tag](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/#get-your-aud-tag)
3. Visit `/dashboard` on the protected hostname and sign in through Access. The Worker requires native `ctx.access` with the configured audience on each dashboard request, including Chart.js and CSS. A missing context or a different audience returns `403`. [Workers Access context](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#read-authenticated-user-identity-with-ctxaccess)

The integration tests simulate matching, missing, and mismatched Access contexts. To exercise the real sign-in flow, open the dashboard through its Access-protected hostname.
