# bbqweer.eu

## What is this?
Public KNMI weather data platform — a standalone website spun out of wo-ict.nl.
Goal: expose KNMI weather data, forecasts, and charts publicly at bbqweer.eu.

## Status: live in production
Running locally and deployed to Hetzner VPS at https://bbqweer.eu (HTTPS, Let's Encrypt). KNMI data sync completed. Frontend live via nginx.

## Critical Workflow Rules

- **Propose before touching**: describe the change and wait for explicit approval before writing any code — no exceptions, not even for small fixes. Proposal and implementation are always separate responses.
- **Stop after coding**: tell the user to test in the browser/app. Do not proceed to committing or further changes until the user has tested and explicitly approved. A clean build is not approval.
- **Commit only after approval**: never suggest or initiate a commit/push unprompted — the user decides when.
- **MEMORY.md stays minimal**: it must only contain a single reference to this file — never write project rules, feedback, or feature notes into separate memory files. All project-specific information goes here in CLAUDE.md.
- **Don't touch the user's dev servers**: the user normally runs `nodemon` (port 3031) and `ng serve` (port 4331) themselves. Default to build-check-only verification and let the user test — don't start your own server instances or kill a process on an occupied port without confirming it isn't theirs.

## Project Structure
```
C:\Apps\bbqweer.eu\
├── frontend/               — Angular 22, standalone components, Angular Material + own UI components, Chart.js
│   ├── src/app/
│   │   │   ├── pages/knmidata/ — KnmiDataComponent + ForecastComponent
│   │   ├── pages/planetarium/ — PlanetariumComponent
│   │   ├── pages/energy-prices/ — EnergyPricesComponent
│   │   ├── pages/solar/    — SolarComponent
│   │   ├── pages/lightning/ — LightningComponent — real-time strike map
│   │   ├── pages/weathercharts/ — WeatherChartsComponent — public model weather maps (isobars, wind/temp/rain layers)
│   │   ├── pages/rainradar/ — RainRadarMapComponent — public KNMI radar grids (precipitation, echo top, hail), Live + History, see docs/rain-radar.md
│   │   ├── pages/file-alerts/ — FileAlertsComponent — traffic jam alert areas; TomTom incidents public, areas login-only
│   │   ├── components/     — my-map-settings (Settings button + dialog of the map pages), my-knmi-chartjs, my-knmi-table,
│   │   │                     my-planetarium, login, area-manager (AreaManagerComponent — shared
│   │   │                     draw/edit/list UI for both file_areas and strike_areas, see "Area
│   │   │                     management" below)
│   │   ├── services/       — radar-grid (no token), knmi-reports, forecast, local-storage,
│   │   │                     stars, planetarium-calc, satellites, satellite-js,
│   │   │                     energy-prices, solar, lightning, file-areas, strike-areas,
│   │   │                     area.types (shared Area/AreaPoint/AreaCrudService interfaces),
│   │   │                     tomtom, ntfy
│   │   └── layout/         — topbar, footer, layout
│   └── proxy.conf.json     — deleted; not needed (environment.ts uses full localhost:3031 URL directly)
├── backend/                — Node.js/Express, CommonJS
│   ├── app.js              — Express + Socket.IO + node-cron wiring
│   ├── socket/             — blitzortung.js (WSS → Redis → Socket.IO)
│   ├── config.ini          — Docker settings (host=mysql, port=3306) — NOT in git
│   ├── config.local.ini    — Local dev settings (host=127.0.0.1, port=3306) — NOT in git
│   ├── routes/             — knmi-reports, stars, satellites, auth, users, energy-prices, solar, file-areas, strike-areas, tomtom, ntfy, weathermaps, radargrid (both public)
│   ├── helpers/            — mysqlpool-knmi.helper.js, server-tasks.js, tomtom.helper.js, ntfy.helper.js — centralized push-notification dispatch queue, see docs/ntfy-server.md "Backend integration". The `bbqweer-ntfy` server itself is shared with wo-ict.nl, which keeps its own independent copy of this file — a fix here does not propagate there, see docs/ntfy-server.md "Shared across projects"
│   ├── tasks/              — knmidata-v4.js, satellites-sync.js, energy-prices-sync.js, file-area-incidents.js, strike-area-alerts.js
│   ├── callSyncKnmiData.js        — manual sync trigger (uses knmidata-v4)
│   ├── callSyncEnergiePrices.js   — manual/historical energy price sync from energyzero.nl
│   └── createUser.js       — one-off admin user creation script
├── weather-maps/           — Python sync service (eccodes + h5py): ECMWF/ICON-EU/GFS/HARMONIE grids and the KNMI radar frames (own thread) → own MongoDB; config.ini NOT in git, see docs/weather-charts.md and docs/rain-radar.md
├── database/
│   ├── init/               — MySQL init scripts (run once on first container start)
│   │   ├── 01-schema.sql   — full bbqweer schema (tables, views, stored procedures)
│   │   ├── 02-extras.sql   — column_mapping, users, server-tasks, logfile tables
│   │   ├── 03-column-mapping.sql — 42 column display config rows
│   │   ├── 04-datafiles.sql — 1000 KNMI datafile rows
│   │   ├── 05-server-tasks.sql — seed rows for knmidata-sync, satellites-sync, file-area-incidents, tomtom-incidents-sync
│   │   ├── 06-stations.sql — 51 KNMI weather stations
│   │   ├── 07-neerslagstations.sql — 343 precipitation stations
│   │   ├── 08-energy-prices.sql — energie_prices table
│   │   ├── 08-stars.sql    — HYG star catalogue (87,475 rows; the only source — no sync, `stars` is read-only via /api/stars)
│   │   ├── 09-datafiles-http-lastmod.sql — http_lastmod column for datafiles
│   │   ├── 10-file-areas.sql — file_areas + file_area_points tables
│   │   ├── 11-strike-areas.sql — strike_areas + strike_area_points tables (Bliksem page's own separate area set, same schema as file_areas)
│   │   ├── 12-new-stations-2026-08-07.sql — KNMI stations Horst (392), Hoornsterzwaag (92), Simonshaven (485)
│   │   ├── 13-strike-area-alerts-task.sql — seed row for strike-area-alerts
│   │   ├── 14-area-notify-toggle.sql — notifyEnabled column on file_areas + strike_areas
│   │   └── 15-rename-lightning-service-task.sql — renames lightning-service task to blitzortung-service
│   ├── knmi reports/       — JSON export files per dataset (versioned, import via UI)
│   ├── fix-procedures.sql  — one-time fix: lowercase table names in stored procedures
│   ├── migrate-uurgeg-datum-tijd.sql — one-time: rename DATUM_TIJD → DATUM_TIJD_VAN, add DATUM_TIJD_TOT (run on live DB)
│   ├── mysql-binlog-expire.cnf — MySQL config: binlog_expire_logs_seconds = 604800 (7 days)
│   └── updates/            — one-off migrations for databases that already exist (not run by Docker; `01-schema.sql` has the end state)
│       ├── knmi-updatehistory-no-op-upsert-20261012.sql — UpdateHistory upserts instead of TRUNCATE; applied to prod 2026-10-12
│       ├── weather-maps-sync-task-20261024.sql, radar-maps-sync-task-20261101.sql — status rows of the weather-maps service (both applied)
│       ├── server-tasks-runs-20261228.sql — run log tables, see "Background Tasks"
│       └── server-tasks-last-error-20261101.sql — `server-tasks.lastErrorAt` + `lastErrorMessage`; applied to prod 2026-11-01
├── docs/                   — Documentation
│   ├── system-architecture.md
│   ├── knmi-data-sync.md
│   ├── docker-guide.md
│   ├── dev-workflow.md
│   ├── deploy-to-hetzner.md
│   ├── knmi-config-export-import.md
│   ├── knmi-no-op-upsert.md — UpdateHistory without TRUNCATE: rollout notes + remaining to-do (drop dagnormen_raw on prod)
│   ├── lightning-map.md
│   ├── ntfy-server.md      — self-hosted ntfy push notification server (shared with wo-ict.nl, see "Shared across projects")
│   ├── weather-charts.md   — Weerkaarten: weather-maps sync service, MongoDB grids, public route + page, memory notes
│   ├── rain-radar.md       — Regenradar: radar thread of weather-maps, radar_grids in MongoDB, /api/radar-grid + nginx frame cache, page
│   └── tomtom.md           — TomTom Traffic Incident Details integration + file-alerts data pipeline
├── plans/                  — pre-implementation design docs (see dev-standards workflow)
├── nginx/nginx.conf        — serves bbqweer.eu; HTTP→HTTPS redirect + SSL + /api/* proxy to nodejs:3000
├── deploy-hetzner.ps1      — automated deploy script (-Service nodejs|frontend: build + upload + VPS git pull --ff-only + health check)
├── .env                    — MySQL root + app passwords — NOT in git
├── .gitignore
└── docker-compose.yml
```

## Running Stack

### Docker services
| Container | Image | Port |
|-----------|-------|------|
| bbqweer-mysql | mysql:8.0 | 127.0.0.1:3306 (host, loopback only) / 3306 (internal) |
| bbqweer-mongodb | mongo:7.0.16 | internal only, **no `ports:`** (no password); weather-maps grids; local dev exposes 127.0.0.1:27018 |
| bbqweer-weather-maps | built from weather-maps/ | — (sync service, 1 GiB limit; local dev behind the `donotstart` profile) |
| bbqweer-redis | redis:8-alpine | internal only (6379 exposed on host via docker-compose.local.yml) |
| bbqweer-nodejs | node:22-alpine (built from backend/) | 3000 (internal only) |
| bbqweer-nginx | nginx:alpine | 80, 443 |
| bbqweer-certbot | certbot/certbot | — (auto-renew) |

### Local dev (Stage 1)
Leave Docker running (MySQL always available). Cron tasks auto-disabled when `config.local.ini` exists.
```powershell
# Terminal 1 — backend with nodemon (auto-restarts on file changes)
# VS Code: Ctrl+Shift+B runs the nodemon task — no manual restart needed after editing backend files
cd backend && nodemon app.js      # uses config.local.ini, cron tasks disabled

# Terminal 2
cd frontend && ng serve --open    # proxies /api/* to localhost:3031, live reload via poll
```

**Claude testing convention**: the user normally keeps `nodemon` (backend, port 3031) and `ng serve` (frontend, port 4331) running locally themselves. For frontend/backend changes, default to verifying with `ng build` / a syntax check only, then hand off for the user to test in their already-running dev environment — do not start additional `node app.js` / `ng serve` instances or run Playwright/browser automation unless explicitly asked. If a needed port is already occupied, assume it's the user's own dev server and ask before touching it — never `taskkill` a process on ports 3031/4331 without confirming it's one you started yourself in the current session.

### Full Docker local (Stage 2 — no HTTPS)
Uses `docker-compose.local.yml` override — HTTP only, no SSL certs needed.

**Not needed for normal day-to-day dev** (see "Claude testing convention" above — that's `nodemon`+`ng serve` directly, only `mysql`+`redis` need to be running). `nodejs`, `nginx`, `certbot`, and `ntfy` are all pinned to a `donotstart` Compose profile in `docker-compose.local.yml` specifically so a bare `docker compose up -d` (or Docker Desktop's "Start all") never accidentally brings them up — `restart: unless-stopped` alone only protects against auto-restart *after* a manual stop, not against a future `up -d` starting them fresh. Starting them for real requires explicitly activating the profile:

```powershell
# Build with timestamp, deploy, restore placeholder (run from project root)
node -e "const fs=require('fs'),f='c:/Apps/bbqweer.eu/frontend/src/environments/environment.production.ts',ts=new Date().toISOString().replace('T',' ').substring(0,19);fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace('BUILD_TIME_PLACEHOLDER',ts));console.log('Stamped:',ts);" && cd frontend && ng build --configuration=production && node -e "const fs=require('fs'),f='c:/Apps/bbqweer.eu/frontend/src/environments/environment.production.ts';fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/,'BUILD_TIME_PLACEHOLDER'));console.log('Restored');"

# Rebuild + start nodejs (stale between uses — rebuild picks up current code) and nginx
# with the local override (HTTP only, no certs). --profile activates the donotstart-gated services.
cd c:/Apps/bbqweer.eu
docker compose -f docker-compose.yml -f docker-compose.local.yml --profile donotstart up -d --build nodejs nginx
```

**Before starting `nodejs` this way**: `backend/config.ini` (bind-mounted into the container) currently has the *same* TomTom API key and ntfy token/topics as production, with no `topic_suffix` — unlike `config.local.ini`, which has `topic_suffix = _dev` for exactly this reason. Starting `nodejs` here means its cron tasks run for real against the real TomTom quota, and any error pushes a real, production-indistinguishable alert to the shared `servererrors`/`filealerts`/`strikealerts` topics. Add a `topic_suffix` to this `config.ini` before relying on Stage 2 regularly, or accept the risk for a one-off test.

### Hetzner VPS (Stage 3 — HTTPS)
Uses `docker-compose.yml` only — nginx.conf has SSL, certs at `/opt/bbqweer/certbot_certs`.
See `docs/deploy-to-hetzner.md` for full deployment guide.

**Automated deploy** (`git push` first; the script does not push and aborts on unpushed commits):
```powershell
.\deploy-hetzner.ps1 -Service nodejs     # VPS git pull --ff-only → rebuild nodejs → nginx reload → health check
.\deploy-hetzner.ps1 -Service frontend   # stamp → build → restore placeholder → upload dist → nginx RESTART (a reload leaves 403) → health check
```
The VPS pulls over SSH with a read-only deploy key (`github-bbqweer`); see `docs/deploy-to-hetzner.md` "Git on the server".

**MySQL Workbench via SSH tunnel:**
```powershell
ssh -L 3316:127.0.0.1:3306 root@65.109.129.96   # keep open while working
# then connect Workbench to 127.0.0.1:3316 as bbqweer_user
```
On the VPS, MySQL is published as `127.0.0.1:3306` (changed 2026-10-05; was `0.0.0.0:3307`), so the tunnel's remote side is 3306. Local side is 3316 to avoid clashing with the local Docker MySQL on 3306. Portainer is VPN-only (WireGuard, `10.20.20.254:9000`). See `c:\Apps\dev-standards\infra\docker-exposure-and-vpn-admin.md`.

## Build Timestamp
- No footer: the topbar shows the version (`v0150`) next to the logo, with the build time as tooltip
- `environment.production.ts` contains `buildTime: 'BUILD_TIME_PLACEHOLDER'`
- The build command above injects the real timestamp before `ng build`, then restores the placeholder
- The version label is `v` + commit count (`git rev-list --count HEAD`, 4 digits) from `version.json`, which the frontend deploy writes into `dist/frontend/browser/`. `AppUpdateService` polls it every 60 s and shows a red "Nieuwe versie beschikbaar" bar when the deploy timestamp changes or a lazy chunk fails to load (dev-standards `frontend/version-check.md`). No `version.json` in local dev: no label, no bar. nginx already serves it `no-cache`.
- **Never commit with a real timestamp** — always restore `BUILD_TIME_PLACEHOLDER` after building

## Config / Secrets

### config.ini (Docker — bind-mounted, never in git)
```ini
[mysql_knmi]
host     = mysql
port     = 3306
user     = bbqweer_user
password = ...
database = bbqweer

[jwt]
secret_key = ...
```

### config.local.ini (local dev — never in git, never in Docker image)
```ini
[mysql_knmi]
host     = 127.0.0.1
port     = 3306
...
```

The pool helper (`helpers/mysqlpool-knmi.helper.js`) auto-detects `config.local.ini` if it exists, falls back to `config.ini`. No manual switching needed.

### .env (root — never in git)
```ini
MYSQL_ROOT_PASSWORD=...
MYSQL_USER=bbqweer_user
MYSQL_PASSWORD=...
```

## Database

- Name: `bbqweer`
- Engine: MySQL 8.0, all InnoDB
- **Case sensitivity**: MySQL runs on Linux inside Docker — table names are case-sensitive. All SQL in tasks and stored procedures must use lowercase table names (`etmgeg`, `datafiles`, `logfile`, etc.)
- **No FK constraints** on etmgeg/uurgeg/neerslaggeg → stations. Intentional — KNMI data contains historical station codes with no station record.
- **Stored procedures**: `UpdateHistory()` chains 6 sub-procedures. All use lowercase table names (fixed directly in `01-schema.sql`).
- **Views**: 30+ `v_*` views defined in `01-schema.sql`. Sync reads from `v_etmgeg`, `v_uurgeg`, `v_neerslaggeg`.
- **uurgeg schema**: `DATUM_TIJD` was split into `DATUM_TIJD_VAN` (hour start, UTC) and `DATUM_TIJD_TOT` (hour end, UTC). Run `migrate-uurgeg-datum-tijd.sql` on any existing DB that still has the old column. New installs get the correct schema from `01-schema.sql`.

## Background Tasks

Scheduled in `backend/app.js` via `node-cron`:

| Task | Schedule | Description |
|------|----------|-------------|
| `knmidata-v4` | `0 * * * *` | KNMI weather data sync (two-pointer merge). The run at 00:00 (container time = UTC) is a **full re-sync** (`fullSync`), the other 23 are incremental. Sequential, one file at a time; DB rows are loaded only for the years in the file (`yearRange()`), without that a full sync reads up to 660k rows per station and runs out of heap (found on wo-ict.nl 2026-10-29). In-memory `running` flag prevents overlap with itself, not with a manual `callSyncKnmiData.js --full` in a second process. |
| `satellites-sync` | `30 * * * *` | TLE sync from Celestrak |
| `energy-prices-sync` | `0 13-17 * * *` | Hourly electricity prices from energyzero.nl |
| `file-area-incidents` | `2,12,22,32,42,52 7-18 * * *` + `2 19 * * *`, `timezone: 'Europe/Amsterdam'` (07:02-19:02, every 10 min) | Counts TomTom incidents intersecting each `file_areas` polygon (`@turf/boolean-intersects`); no DB writes — **runs in all environments including local dev** (not gated by `config.local.ini` like the tasks above), also runs once immediately on boot. Offset 2 min after `tomtom-incidents-sync`'s own refresh schedule — no point recalculating before the incident cache has actually changed. Sends a start/repeat/end ntfy push (`filealerts` topic) per area via the same per-area in-memory state machine pattern as `strike-area-alerts` — start on 0→active, repeat on every subsequent tick while active (no repeat-cadence throttle, unlike strikes — the task's own ~10min recalculation cadence is already sparse enough), end on active→0 (fires immediately on the very next tick, since the count itself isn't time-windowed like strikes). **Experimental** (added 2026-08-29): unlike strikes, TomTom counts aren't time-windowed — an incident only clears when TomTom itself reports it resolved, so "active" can persist for a long time (hours) on a real jam before an end push fires; monitor how this behaves in practice. Count exposed via `getIncidentCounts()`, merged into `GET /api/file-areas` as `incidentCount`. See `docs/tomtom.md`. |
| `tomtom-incidents-sync` | `*/10 7-18 * * *`, `timezone: 'Europe/Amsterdam'` | Refreshes `backend/helpers/tomtom.helper.js`'s in-memory incident cache from the TomTom API — 10 min, 07:00-19:00 Dutch local time only (DST-safe via the explicit timezone option, regardless of the VPS running UTC). Deliberately throttled to stay under TomTom's confirmed 2,500 requests/month free quota after a real `InsufficientFunds` production error — see `docs/tomtom.md` "Cost incident". Also runs once immediately on boot; **not** gated by `config.local.ini`, same reasoning as `file-area-incidents`. |
| `strike-area-alerts` | `*/15 * * * * *` (every 15s) | Counts recent lightning strikes (last `ACTIVE_WINDOW_MS`=2min) intersecting each `strike_areas` polygon, via `blitzortung.js`'s `getInWindow()` (Redis GEOSEARCH bbox prefilter) + `@turf/boolean-point-in-polygon` (exact filter). Sends a start/repeat/end ntfy push (`strikealerts` topic) per area via a per-area in-memory state machine — start on 0→active, repeat every 5min while active, end on active→0 (driven by the 2-min window emptying, not the repeat cadence). Count exposed via `getStrikeCounts()`, merged into `GET /api/strike-areas` as `incidentCount`. **Runs in all environments including local dev** (not gated by `config.local.ini`) — same as `file-area-incidents`, so it will send real ntfy pushes locally too if `[ntfy]` is configured. See `docs/ntfy-server.md`. |
| `radar-maps-sync` | every `[radar] check_seconds` (120 s) in the **same Python container**, own thread (`radar` in `[maps] sources`), one `server-tasks` entry per cycle | Fetches the KNMI radar frames (precipitation, echo top, hail; HDF5 via the Open Data API) into `radar_grids` of the same MongoDB, 14 days kept; live pass + back-fill in between. The Open Data key is **shared with wo-ict.nl** (1000 calls/hour for both): the back-fill leaves `reserve_requests`, and the status message ends with `KNMI quota N left`. See `docs/rain-radar.md`. |
| `weather-maps-sync` | every `check_seconds` (600 s) in its **own Python container** (`weather-maps/`, not in `app.js`), one `server-tasks` entry per round (start, progress per source, finish: `success` or `error`) | Fetches the newest ECMWF / ICON-EU / GFS / HARMONIE run into its own MongoDB when a new one is out, 2 runs kept per model. Memory: the download window is bounded (`workers * 3`), see `docs/weather-charts.md`. Per-container memory log: `/var/log/container-mem.log` on the VPS (`scripts/container-mem-log.sh`). |

**Always-running tasks** (not cron-scheduled — a persistent connection, started once at boot and never "finished"): `taskStart(code, null, 'active')` is called once and `taskFinish()` is never called, so `isRunning` stays `1` indefinitely and `lastStatus` is `'active'` (the Taakstatus dialog shows a green `active` tag instead of `running`); `taskError(code, detail)` increments the error counter and stores the last error on each connection problem without resetting anything. There is no heartbeat: a service that really stops stays on `active`. Same pattern as wo-ict.nl's `cerbo-bridge` task. Since `taskFinish()` never fires, these tasks are outside the generic `servererrors` ntfy hook (see `docs/ntfy-server.md`) — `blitzortung-service` gets its own targeted, heavily-deduped (1/hour) alert instead, wired directly into `blitzortung.js`'s error handlers.

| Task | What it is | Errors counted on |
|------|-----------|-------------------|
| `blitzortung-service` | The Blitzortung WSS listener in `backend/socket/blitzortung.js` (`initBlitzortung`) — ingests lightning strikes into Redis. Named to match wo-ict.nl's own `-service` naming convention for this kind of always-running listener (`database/init/15-rename-lightning-service-task.sql` renamed it from `lightning-service`) — see `c:\Apps\dev-standards\backend\server-monitoring.md`. | Redis connect failure, Redis runtime error, WSS disconnect (auto-reconnects after 5s regardless), WSS error |

**Run log** (2026-12-28): `server-tasks` is the current state; the history is `server_tasks_runs` (one row per run: start, finish, duration, status, message, errors, items, bytes downloaded) and `server_tasks_run_parts` (one row per part that downloaded something: weather model in `weather-maps-sync`, dataset etmgeg/uurgeg/neerslaggeg in `knmidata-sync`; with start, finish, duration, bytes). Kept 30 days, pruned by the helpers. Written by `backend/helpers/server-tasks.js` (`taskAddBytes`, `taskAddPart`, `responseBytes`) and `weather-maps/maps/db.py` + `traffic.py`. Not logged: persistent services and `strike-area-alerts` (every 15 s). `bytesDownloaded` of the model sync counts only what its runs downloaded, not the listings; sizes are after decompression. SQL: `database/updates/server-tasks-runs-20261228.sql` (before the code). Read by `GET /api/server-tasks/runs` (`?code=&range=24h|7d|30d`), `/runs/tasks` and `/runs/downloads` (logged in, `routes/server-tasks-runs.route.js`); UI: a history button per task in the Taakstatus dialog and the page Downloads (`/#/downloads`, login menu, `pages/downloads/`; give a new task or part a label and colour in `COMPONENTS`).

Manual trigger:
```powershell
# Local
cd backend
node callSyncKnmiData.js           # incremental
node callSyncKnmiData.js --full    # full re-sync
node callSyncEnergiePrices.js              # yesterday → tomorrow
node callSyncEnergiePrices.js 2025-01-01   # historical backfill from date

# On VPS (run inside container)
docker compose exec nodejs node callSyncKnmiData.js --full
docker compose exec nodejs node callSyncEnergiePrices.js 2025-01-01
read -r  BBQ_USER_EMAIL    && export BBQ_USER_EMAIL
read -rs BBQ_USER_PASSWORD && export BBQ_USER_PASSWORD   # type the password, it stays out of the shell history
docker compose exec -e BBQ_USER_EMAIL -e BBQ_USER_PASSWORD nodejs node createUser.js
unset BBQ_USER_EMAIL BBQ_USER_PASSWORD
```

## Angular Setup Notes
- Angular 22.3, TypeScript 6, standalone components only (no NgModules), zoneless (no Zone.js), signals. Config in `src/app/app.config.ts`, routes in `src/app/app.routes.ts` (pages with `loadComponent`). A component imports what its template uses: a missing import of a directive with a fixed value (`matTooltip="..."`) gives no build error, it just does nothing
- **No Zone.js, `OnPush` everywhere** (the Angular 22 default; no component sets `changeDetection`). The page is redrawn only when a signal read by the template changes, an input changes or a template event fires. So: everything the template shows and that can change is a `signal` / `computed` / `input` / `model`; a plain field assigned in a subscribe, timer, Leaflet or socket callback does **not** show, and the build says nothing. Do not change an object inside a signal from such a callback (`x().a = 1`, `push`): give a new value with `set` / `update`. A child that needs the Leaflet map gets a signal (`mapInput()`), not the plain `map` field
- **UI: Material (`src/app/ui/ui.module.ts`) plus own components in `src/app/ui/`: `app-chart`, `app-date-picker` (own calendar), `app-dialog`, `app-select`, `app-table` (columns from a list, sort and pages), `app-simple-table` (own rows), own toasts via `MessageServiceWrapper`. Menus: `mat-menu`, tooltips: `matTooltip`. Not `MatDialog`, `mat-select`, `mat-datepicker` or `mat-paginator`.** PrimeNG was removed (2027-01, version 22 is commercial): do not add it again, see `c:\Apps\dev-standards\frontend\primeng-to-material.md`. Colour variables: `assets/styles/_tokens.scss` (names still `--p-*`), theme: `_material.scss`, tables: `_tables.scss`. Utility classes (`flex`, spacing, `text-*`, `grid`) are in `assets/styles/_utilities.scss` (taken from PrimeFlex, which is removed): only what the app uses, so add a new class there first. Icons: `<mat-icon>name</mat-icon>` with Material Symbols (PrimeIcons is removed); the font in `assets/fonts/` holds only the names listed in `frontend/scripts/fetch-icons.mjs`, so for a new icon add the name there and run `node scripts/fetch-icons.mjs`, otherwise the name shows as text. Sizes and the `spin` class: `assets/styles/_icons.scss`
- Font: Nunito (Google Fonts)
- Hash routing (`useHash: true`) — `/#/knmidata`, `/#/planetarium`
- Every page is its own lazy chunk (`loadComponent`)
- `socket.io-client` installed; added to `allowedCommonJsDependencies`; `environment.wsUrl` points to backend Socket.IO server (`http://localhost:3031` dev, `''` prod)
- Budget limit raised to `2MB` warn / `3MB` error in `angular.json`
- `"hmr": false` in `angular.json` serve options — required; HMR was unreliable (with NgModules, not retested since)
- No proxy config — `environment.ts` uses `http://localhost:3031/api` directly; backend has `cors()` enabled
- `allowedCommonJsDependencies: [file-saver, crypto-js]` in `angular.json` — suppresses CommonJS warnings
- `preloading.css` in `angular.json` styles array (not in `index.html`) — avoids build-time path resolution warning

## KNMI Page — Key Patterns
- No-flash chart updates: `[hidden]="loading && !rawRows.length"`, spinner same condition
- `onDatasetChange`/`onTimebaseChange`: never pre-clear rows or filterOptions — execute() replaces atomically
- Chart.js: only rebuild `chartOptions` when configJson/timebase changes
- `filteredRows` is a cached property, never a getter
- Chart height: no fixed number; in the chart view the page fills `.layout-content` (host class `fill-height`) and the chart takes what is left, at least 400px

## Report Config Workflow
- Configs live in `database/knmi reports/` as JSON files (one per dataset)
- Export: admin UI → Beheer → Save Config
- Import: admin UI → Beheer → Load Config
- Always commit updated JSON after editing chart config
- See `docs/knmi-config-export-import.md`

## Area management (shared component)
`AreaManagerComponent` (`frontend/src/app/components/area-manager/`) is a shared, reusable
component embedded in both the Bliksem and Filemeldingen pages — draws/edits/lists polygon
"areas" on a host-provided Leaflet map. Inputs: `[map]` (the host's `L.Map` instance),
`[areasService]` (an `AreaCrudService` — see `frontend/src/app/services/area.types.ts`),
optional `[showIncidentCount]` (both Filemeldingen and Bliksem), `[incidentCountLabel]`
(defaults to `'Filemeldingen'`, overridden per page — e.g. Bliksem passes
`'Inslagen (laatste 2 min)'`), and `(incidentClick)` output (Filemeldingen only — Bliksem
shows the count with no drilldown).

- **Separate datasets per page** — Filemeldingen uses `FileAreasService` → `/api/file-areas`
  → `file_areas`/`file_area_points`; Bliksem uses `StrikeAreasService` → `/api/strike-areas`
  → `strike_areas`/`strike_area_points` (`database/init/11-strike-areas.sql`). Identical
  schema/CRUD shape, fully independent data — an area drawn on one page does **not** appear
  on the other.
- Component owns: toolbar buttons (Gebieden / Gebied tekenen / draw-mode
  Klaar-Ongedaan maken-Annuleren), areas list dialog, area click menu
  (Bewerken/Vorm aanpassen/Verwijderen), edit dialog, save dialog, hand-rolled polygon
  draw/reshape (click-to-add-point, draggable `L.divIcon` handles, midpoint-insert handles)
  — ported from wo-ict.nl's openstreetmap page.
- `:host { display: contents; }` on the component so its buttons/dialogs lay out as direct
  flex children of the host page's `.toolbar-container` rather than nested in an extra box.
- Host page still owns: the Leaflet map itself, page-specific overlays (TomTom incidents on
  Filemeldingen), and any dialog driven by `(incidentClick)` (Filemeldingen's incident
  drilldown; Bliksem doesn't use this output).
- **Per-area notify toggle** (`notifyEnabled` column, `database/init/14-area-notify-toggle.sql`,
  `TINYINT(1) NOT NULL DEFAULT 0` on both `file_areas` and `strike_areas` — off by default, an
  admin has to opt each area in) — a "Berichten versturen" checkbox in the shared edit dialog
  (Bewerken), shown when `showIncidentCount` is on. Gates only the actual `ntfy.sendAlert()`
  call inside `file-area-incidents.js` / `strike-area-alerts.js` — the count/`isOngoing` state
  machine keeps recalculating every tick regardless of the toggle. Deliberate simplification:
  toggling on while an area is already active (state built up while the toggle was off) means
  you can receive a `repeat`/`end` push without ever having seen the `start` — accepted rather
  than adding logic to suppress it.
- **"Laatst berekend" timestamp** — both `getIncidentCounts()`/`getStrikeCounts()` responses
  are paired with a `getLastCalculatedAt()` value (`lastCalculatedAt` on every `Area`, same
  value across all rows in one response batch — it's a single per-task recompute timestamp,
  not per-area). Shown as a caption above the areas list dialog's table when
  `showIncidentCount` is on. The area click-menu dialog's header additionally shows
  `{{ incidentCount }} {{ incidentCountLabel }} · {{ lastCalculatedAt | date:'HH:mm:ss' }}`
  and keeps it live: `onAreaClick()` fetches once immediately (not just on the interval, to
  avoid showing a stale value from `loadedAreaData`'s last full page load) then polls every
  `AREAS_LIST_REFRESH_MS` (15s) via `refreshSelectedAreaCount()`, which patches only the
  selected area's `incidentCount`/`lastCalculatedAt` in place — cleared on cancel/edit/
  reshape/delete/logout/destroy.

**Toolbar / pill layout convention** — both map pages share the same floating-UI layout:
- **Top-left `.toolbar-container`** (`left: 54px`, clears Leaflet's default zoom control) —
  `<app-area-manager>` + a page-specific "Test bericht" button, both gated
  `authService.isLoggedIn`.
- **Top-right `.zoom-pill`** — live zoom level + Satelliet toggle (`toggleSatellite()`, swaps
  OSM ↔ Esri World Imagery tile layers).
- **Top-center pill** (Bliksem's strike counter pill) — `left: 50%; transform: translateX(-50%)`.

## Pages / Nav
- BBQ-weer (`/bbq`) — start page, public; BBQ score 0-10 per evening (17:00-19:00) for 7 days, via Open-Meteo. Score rules in `frontend/src/app/utils/bbq-score.ts`; place picked on the map (De Bilt until one is chosen), shared with the forecast page (`forecast_location`)
- KNMI Data (`/knmidata`) — weather data charts + admin (Beheer menu); chart-type buttons show text labels (Tabel/Chart.js) with active state highlighted
- Weersverwachting (`/forecast`) — own lazy page; 10-day hourly forecast via Open-Meteo (KNMI Seamless model); columns: temp, humidity, pressure, wind, rain, snow, cloud cover, radiation (GTI); location picked via Leaflet map dialog (saved in `localStorage` key `forecast_location`); Nominatim reverse geocoding resolves city name on save
- Weerkaarten (`/weathercharts`) — public, no login; model grids (ECMWF, ICON-EU, GFS, HARMONIE) served from MongoDB by `/api/weather-maps` (rate-limited in nginx), drawn client-side (isobars, wind/temperature/rain layers, time slider, tooltip). ECMWF and GFS also as a 0.5° world grid (since 2026-12-27); ICON-EU on the new DWD layout via `weather-maps/maps/sources/dwd.py`, with a stale-source alarm (`stale_hours`). Data attribution in the Leaflet attribution control is required — keep it. Full details and memory notes: `docs/weather-charts.md`
- Regenradar (`/rainradar`) — public, no login; menu item right after Weerkaarten. Real KNMI radar values from MongoDB (`/api/radar-grid`, rate-limited in nginx, `/frame` cached 1 h by nginx): layers Precipitation (default, with 2-hour forecast), Echo top, Hail; Live and History (14 days, date picker, rain strip), time at the top with ‹ › + play, Player dialog, click on the map for the value, Satellite/Street map button, dashed area outline of the radar picture, Settings (opacity, area outline on/off). Port of wo-ict.nl's rainradar **without** the KNMI WMS layer. Attribution "Radar: KNMI (CC-BY 4.0)" is required — keep it. See `docs/rain-radar.md`
- Planetarium (`/planetarium`) — interactive star map with satellites + pass predictions; location picked via Leaflet map dialog (saved in `localStorage` key `planetarium_location`); Nominatim reverse geocoding resolves city name on save; uses default coords if no stored location (no geolocation)
- Energieprijzen (`/energy-prices`) — hourly electricity prices from energyzero.nl, green→red bar chart; always shows today + tomorrow (fixed, no date nav); summary cards (Nu/Gemiddeld/Laagste/Hoogste) for today, summary cards (Gemiddeld/Laagste/Hoogste) for tomorrow; historical section with date picker below; UTC→local time conversion (Dutch UTC+1/+2 offsets); backend fetches CURDATE-1 through CURDATE+1 so local 00:00–01:00 hours are included; manual backfill: `node callSyncEnergiePrices.js [YYYY-MM-DD]`
- Zonne-energie (`/solar`) — solar panel output forecast (3-day) via Open-Meteo GTI + historical backtest via KNMI uurgeg radiation data; backtest at bottom of page (collapsible); selected station saved in `localStorage` key `solar_backtest_stn`
- Bliksem (`/lightning`) — real-time lightning strike map via Blitzortung/lightningmaps.org WebSocket; **worldwide coverage** (`p: [90, 180, -90, -180]`); strikes stored in Redis (10min TTL); Socket.IO pushes live updates; yellow bolt = active (<30s), grey = older; thunder ring animates at zoom ≥ 11; map counter (4 values: total/active/viewport-total/viewport-active) computed client-side from `strikeMap` in single RAF pass; **topbar badge shows CE KPI** (`ceActive`/`ceTotal` from `strikes:ce:time` sorted set — BOUNDS-filtered, Central Europe only)
  - **Flash sequence**: new strike → white(0ms) → yellow(150ms) → white(200ms) → yellow(350ms) → white(400ms) → yellow(550ms, stays) — triple white/yellow flash via 5 chained `setTimeout` calls
  - **Navigate-back fix**: `Router` + `NavigationEnd` (skip first) → after 50ms calls `map.invalidateSize()` + `requestInitialList()` — fixes blank map on back-navigation
  - **Reconnect fix**: `socketReconnect$ = new Subject<void>()` in service, fired by `socket.io.on('reconnect')`; component subscribes and calls `requestInitialList()` — recovers strike list after connection drops
  - **Canvas overlay** (`StrikeOverlay`): single `<canvas>` per layer (grey + live) in `overlayPane`; layer coordinates + 300px padding so pan is a CSS transform with no per-frame redraws. `zoomAnimation: false` on the Leaflet map so canvas redraws instantly at zoomend with no CSS-scale distortion. See `docs/lightning-map.md`.
  - **Counters**: the tick/fade timers run every frame without touching change detection (no Zone.js); the page is redrawn only when a count signal changes
  - **Two-canvas split**: `drawLive()` in RAF frame draws only active strikes (<1ms); `addToGrey()` paints one bolt additively on transition; full grey redraw only on pan/zoom end and `fade()` — map stays smooth at 7000+ total strikes
  - **Age-as-pure-function**: no per-strike `styleTimer` setTimeouts — live/grey phase is `now - entry.timeMs < RING_DURATION_MS` computed each frame; `_liveKeys` set detects transitions for additive grey paint; active count recomputed from age each frame
  - **RAF loop**: live canvas driven by `requestAnimationFrame` (not `setInterval(100ms)`) — smooth flash animation, auto-pauses when tab is hidden
  - **Playback timestamp chip**: `lightning-index` includes `lastMs` (origTimeMs of last strike); shown in counter pill as formatted `HH:MM:SS` or `DD-MM HH:MM:SS` with "laatste" label
  - **Playback tooling** (`tests/playbackWss.js`): `--from HH:MM:SS` or `--from YYYY-MM-DDTHH:MM:SS` (UTC) seeks into recording; prefills Redis with the 10-min window before `--from` (strikes appear correctly aged), then emits `prefill-done` → frontend reloads initial list so old strikes appear as grey before playback starts. See `docs/lightning-map.md`.
  - **Area management** — top-left toolbar hosts `<app-area-manager>` (bound to `StrikeAreasService` / `strike_areas`, see "Area management" above), with `[showIncidentCount]="true" incidentCountLabel="Inslagen (laatste 2 min)"` so its list dialog shows a live "Inslagen (laatste 2 min)" column — the count of strikes within the last `ACTIVE_WINDOW_MS` (2 min) intersecting each polygon, computed by the `strike-area-alerts` background task (see "Background Tasks") and polled every 15s while the dialog is open, same mechanism as Filemeldingen's incident count. No `(incidentClick)` drilldown (unlike Filemeldingen) — just the number. That same task also pushes start/repeat/end ntfy alerts per area as strikes come and go (messages spell out "in de laatste 2 minuten" too), gated per-area by the notify toggle (see "Area management" above). Toolbar also has a **"Test bericht" button** (`authService.isLoggedIn` only) that calls `POST /api/ntfy/test` with `{type: 'lightning'}` via `NtfyService`, sending a canned test push through the shared `ntfy.helper.js` queue (topic `strikealerts`). See `docs/ntfy-server.md` "Backend integration". The strike counter pill moved to top-center to make room for the toolbar.
- Filemeldingen (`/file-alerts`) — traffic jam alert areas; **TomTom incidents are public** (visible to everyone, no login — map + TomTom layer always render), **areas are login-only** (the toolbar's `<app-area-manager>`, areas list dialog, incidentCount drill-down dialog, and the drawn polygons themselves are all hidden from anonymous visitors). Area drawing/edit/list/delete is handled by the shared `AreaManagerComponent` (see "Area management" above) bound to `FileAreasService` / `file_areas`, with `[showIncidentCount]="true"` so its list dialog shows a live "Filemeldingen" column (computed by the `file-area-incidents` background task, polled every 15s while the dialog is open) — clicking a count emits `(incidentClick)`, which this page handles by opening a detail dialog listing the actual matching TomTom incidents (`FileAreasService.getAreaIncidents()`). That same task also pushes start/repeat/end ntfy alerts per area (topic `filealerts`) as counted incidents come and go, gated per-area by the notify toggle — see "Background Tasks" and "Area management" above. Map opens centered on a fixed Rotterdam/Den Haag/Delft/Maasvlakte bbox (`TOMTOM_BBOX`) at zoom 11, with a dashed rectangle always showing the TomTom query area. TomTom incidents load automatically and stay live via 2-min upsert (no flash). Toolbar also has a **"Test bericht" button** (`authService.isLoggedIn` only) — `POST /api/ntfy/test` with `{type: 'traffic'}` (topic `filealerts`). Top-right zoom+Satelliet pill matches the Bliksem page. See `docs/tomtom.md` for the full TomTom data pipeline.
- Taakstatus dialog — in login dropdown, polls `/api/server-tasks` every 2s while open (logged-in only). Columns after Fouten: **Laatste fout** (`lastErrorAt`, UTC from MySQL, shown local `dd-MM-yyyy HH:mm`) and **Laatste foutmelding** (`lastErrorMessage`); `taskError(taskCode, detail)` fills them, `taskStart()` leaves them alone on purpose, so the last error survives the next run (only `errorCount` goes back to 0). Any one-shot task failure (`taskFinish(taskCode, 'error', message)`) auto-pushes to the shared `servererrors` ntfy topic (see `docs/ntfy-server.md` "Task/server-error alerts"); its header row has a **"Test bericht" button** (next to the title, in the dialog's `app-header` — `POST /api/ntfy/test`, `{type: 'server'}`) to confirm delivery on demand.

## Solar Page — Key Details
- Uses Open-Meteo `global_tilted_irradiance` (GTI) — already corrected for tilt + azimuth
- Supports **multiple inverters**, each with multiple panel arrays and its own AC cap (`maxAcW`)
- One Open-Meteo call per array (parallel) — different tilt/azimuth = different GTI profile
- Formula per array: `powerW = (GTI / 1000) × panels × wp × efficiency`, summed per inverter, capped at `maxAcW`, then summed system total
- Losses stored as percentages: inverter, wiring, soiling, temperature — combined into single efficiency factor (global, applies to all arrays)
- Config persisted in `localStorage` under key `solar_config_v3`; migrates automatically from `solar_config_v2`
- Inverter clipping: SE5000H = 5000W limit — applied on combined DC output of all arrays per inverter
- Calibrated against SolarEdge history: real April max ~38 kWh with 16 × 370Wp, SE5000H
- Azimuth convention: 0=South, -90=East, +90=West (Open-Meteo convention)
- 3-day forecast with day tab selector (Vandaag / Morgen / Overmorgen)
- Location picker: `app-dialog` with draggable Leaflet map, Nominatim reverse geocoding, Save/Cancel — opened via "Locatie op kaart" button in the page header (top-right, next to city label); city label + coordinates stored in `localStorage` under key `solar_location`
- "Verliezen" section (collapsible): 4 loss inputs only; "Standaard" button resets only those 4 values — inverters/arrays are not affected

## Location of the visitor
**Never ask the browser for the position at start-up or page load.** Only on a click: the button `<app-current-location>` ("Huidige locatie ophalen") in the four location picker dialogs; it moves the pin, the user confirms with Opslaan.

## Leaflet Map — Critical Pattern
**Always use `@ViewChild` + `setTimeout` to initialize Leaflet — never `getElementById`.**

**Icon fix and `mergeOptions` go at module level (top of file, after imports) — not inside `initMap()`.**

```typescript
import * as L from 'leaflet';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconUrl:       'assets/leaflet/marker-icon.png',
    iconRetinaUrl: 'assets/leaflet/marker-icon-2x.png',
    shadowUrl:     'assets/leaflet/marker-shadow.png',
});

// inside the component:
@ViewChild('mapEl') mapEl!: ElementRef;

toggleMap() {
    this.mapVisible = !this.mapVisible;
    if (this.mapVisible) setTimeout(() => this.initMap()); // defer 1 tick
    else this.destroyMap();
}

private initMap() {
    if (this.map) return;
    this.map = L.map(this.mapEl.nativeElement, { center: [...], zoom: 11 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { ... }).addTo(this.map);
}
```

**Why `@ViewChild` + `setTimeout`**: `getElementById` finds the element before the browser completes its layout pass — Leaflet measures the container as wrong/zero size, tiles get sub-pixel offsets → white seam lines between tiles. `setTimeout` (even 0ms) defers init to the next event loop tick, after the browser has finished layout.

**Why module level for icon fix**: `delete _getIconUrl` must run once before any marker is created. Module level is cleaner and ensures it runs exactly once regardless of how many times the map is toggled.

**Leaflet callbacks and change detection**: without Zone.js a Leaflet event (`map.on(...)`, marker drag) redraws nothing by itself; write what the template shows to a signal.

Template: `<div class="location-map mb-3" #mapEl></div>` (use `@if (mapVisible)` wrapper)
angular.json: add `node_modules/leaflet/dist/leaflet.css` to styles array and `"leaflet"` to allowedCommonJsDependencies.

## Environment Files
- `src/environments/environment.ts` — dev: `apiUrl: 'http://localhost:3031/api'`
- `src/environments/environment.production.ts` — prod: `apiUrl: '/api'` (relative, goes through nginx)
- `angular.json` has `fileReplacements` wired for production build
- **Never hardcode `localhost:3031` in production** — port 3000 is internal to Docker only

## Known Issues / Gotchas
- **MySQL case sensitivity**: table names in stored procedures and task SQL must be lowercase (Linux Docker default)
- **knmidata-v4 `HTTP_LAST_MODIFIED`**: updated after both successful processing and date-unchanged skips — ensures `If-Modified-Since` stays current so future syncs 304 correctly. `maxSockets: 5` on axios to avoid throttling by KNMI server.
- **config.local.ini vs config.ini**: pool helper auto-selects — never manually edit config.ini for local dev
- **Angular budget**: initial bundle is ~1.5MB, warning at 2MB
- **Windows live reload**: `poll: 1000` in angular.json serve options — without it, file changes may not trigger auto-reload
- **Value does not show until a click**: a plain field that the template reads is set in an async callback; make it a signal (no Zone.js)
- **`docker compose restart nodejs` does NOT deploy new backend code** — nodejs is baked into a Docker image, so `restart` just restarts the old image. Always use `docker compose up -d --build nodejs` after a `git pull` to rebuild the image with the new code.
- **`nginx/nginx.conf` changes need `docker compose restart nginx`** — it is bind-mounted as a single file, so after a `git pull` a reload (also the one in `deploy-hetzner.ps1 -Service nodejs`) still reads the old file. Test first: `docker compose run --rm --no-deps nginx nginx -t`.
- **Login rate limit**: nginx limits `/api/auth/login` per IP (5/min, burst 5, HTTP 429).
- **`docker compose restart nginx` IS sufficient for frontend changes** — the frontend dist is bind-mounted into nginx, so a restart picks up the new files immediately.
- **SSH known_hosts for bbqweer.eu**: run `ssh-keyscan bbqweer.eu >> C:/Users/William/.ssh/known_hosts` once to avoid host key prompts. Without this, automated ssh/scp commands hang waiting for interactive input.
- **Leaflet default marker icon breaks in production** — Angular's bundler cannot resolve the default icon image paths from node_modules. Fix: `delete (L.Icon.Default.prototype as any)._getIconUrl` + `L.Icon.Default.mergeOptions()` at module level (top of component file). See the Leaflet Map section above.
- **Topbar logo** — `frontend/src/assets/logo.png` (44px height, `border-radius: 8px`); source file in `logo/` folder (not served, just version-controlled).
- **MySQL binary logs**: configured to expire after 7 days via `database/mysql-binlog-expire.cnf` (mounted into bbqweer-mysql). Without this, binlogs accumulate indefinitely and can fill the disk (17GB observed before fix).
- **mysql2 returns DATE columns as ISO strings**: e.g. `"2026-04-23T00:00:00.000Z"` — always `.slice(0, 10)` before comparing or displaying date-only values.
- **mysql2 charset — `SET NAMES utf8mb4` required**: without it, the pool defaults to `latin1` and UTF-8 characters stored in `utf8mb4` columns (e.g. `°`) are returned as mojibake (`Â°`). Fixed in `helpers/mysqlpool-knmi.helper.js` via `pool.on('connection', c => c.query('SET NAMES utf8mb4'))`. Also add `SET NAMES utf8mb4;` at the top of any init SQL file that contains non-ASCII characters.
- **`dedupeRows()` guards against duplicate-key errors**: KNMI files can repeat a row for the same key (preliminary + corrected revision). `knmidata-v4.js` dedupes parsed rows before merge, keeping the last occurrence (most recent/corrected value).
- **`column_mapping` format values**: `'date'` → `dd-MM-yyyy`; `'timestamp'` → `dd-MM-yyyy HH:mm:ss`; `'number'` → decimal pipe (also triggered when `decimals` is set without format). Add a row per field via the admin edit dialog (pencil icon) or directly in `03-column-mapping.sql`.

## Central standards
Read the relevant file before writing code in that domain:
- Workflow:             c:\Apps\dev-standards\workflow\dev-workflow.md
- Angular:             c:\Apps\dev-standards\frontend\angular-conventions.md
- Location picker:     c:\Apps\dev-standards\frontend\location-picker.md
- Socket.IO / live data: c:\Apps\dev-standards\frontend\live-data-socketio.md
- Task monitoring:     c:\Apps\dev-standards\backend\task-monitoring.md
- Server/process monitoring + ntfy alerting: c:\Apps\dev-standards\backend\server-monitoring.md

### Deviations from central standard

**No map bounds saving** (location-picker.md)
The skill stores SW+NE bounds separately from the station location. bbqweer location pickers store only `{lat, lng, label}`. Reason: the pickers are point-selection modals (app-dialog), not persistent map navigation tools — the app's main view is data charts. Saving bounds adds no value here.

**HTTP REST instead of Socket.IO** (live-data-socketio.md)
The skill uses Socket.IO for live data. bbqweer fetches on demand via HTTP REST. Reason: weather data is batch-oriented, not real-time push — there is no server-side push event to react to.

**`toggleMap()` instead of `set` accessor for @ViewChild** (location-picker.md)
The skill uses the `set` accessor form on `@ViewChild` to auto-detect when `@if` shows/hides the map element. bbqweer uses an explicit `toggleMap()` + `setTimeout(() => this.initMap())`. Functionally equivalent — all map opens are explicitly triggered, so the set accessor provides no extra benefit. The approach is documented in the Leaflet Map section above.


## First Steps for New Chat
1. Read `docs/system-architecture.md` for full stack overview
2. Read `docs/dev-workflow.md` for how to run locally vs Docker
3. Start MySQL: `docker compose up -d mysql`
4. Start backend: `cd backend && node app.js`
5. Start frontend: `cd frontend && ng serve --open`
