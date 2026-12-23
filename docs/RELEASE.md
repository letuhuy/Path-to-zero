# OSIN v0.1 release candidate

## Static preview on Cloudflare Pages

Connect this GitHub repository in Cloudflare Pages. Choose a preview from osin-v0.1-release (or set that branch as production for a separate pilot project). Use the repository root, build command `bun install --frozen-lockfile && bun run build`, output directory `dist`, Node 22 and Bun compatible with bun.lock. No API keys or paid services are required for the historical Vancouver map. Do not enable paid products. Check current free-tier limits before publishing. The application expects origin-root hosting, not a GitHub Pages repository subpath.

Static hosting does not run server.ts. Optional AI extraction and same-origin Calgary proxy endpoints will not work there; retain the Node development mode for those features. Local community reports are not shared across users. No live Vancouver feed or verified severity-specific road totals are supplied. No claim of real-time risk.

## Verification

Use Node 22, Bun and Python 3.12:
```sh
bun install --frozen-lockfile
python -m pip install 'jsonschema[format]==4.23.0'
python engine/osin/check.py
bun run lint
bun run build
python engine/osin/check_static.py
bun run preview -- --host 0.0.0.0
```

Check the preview on desktop and phone: Vancouver default, street selection, 311 toggles, area comparisons, ICBC markers, grey unknown severity, all legacy tabs, missing-data handling, and attribution. Check that optional server-dependent tools report unavailable rather than inventing data. Test a fresh browser and an updated PWA. Review data licences and source precision before public launch. Do not merge main until approved.

For external clients see docs/OSIN.md and public/osin/v1/manifest.json. Snapshot data are unchanged in this release.

## GitHub Pages production verification — 2026-12-23

The following records the supplied production verification report, not a new independent test run. The original Cloudflare preview instructions above are retained for historical/reference use; their origin-root assumption does not apply to the verified GitHub Pages build.

- Release branch: `osin-v0.1-release`.
- Tested deployment commit: `86a96e6b657d2c861a50cca7316f5a3e322b3135`.
- Live URL: https://letuhuy.github.io/Path-to-zero/
- Successful validation: https://github.com/letuhuy/Path-to-zero/actions/runs/51207875725
- Successful Pages build/deployment: https://github.com/letuhuy/Path-to-zero/actions/runs/51207875673
- Successful PR validation: https://github.com/letuhuy/Path-to-zero/actions/runs/51207885063
- Deployment ID: 8776220766.

### Passed production smoke checks

- HTTP 200; assets and Vancouver street, ICBC 2021–2025 and 311 datasets loaded. No console errors or failed network requests observed in tested flows.
- Interactive MapLibre map, casualty collision layer (37,525 crashes), collision popup, 311 infrastructure and responsiveness controls, case details and area comparison.
- All seven non-map views (Obstacles, Dynamics, Institutions, Solutions, Simulator, Progress, Community) and Path to Zero opened without observed console errors.
- Missing street-level fatal/serious injury counts explicitly identified; severity layer disabled. Unknown is not zero. Aggregate casualty crashes must not be interpreted as severity-specific counts.

### Outstanding acceptance checks and limitations

- Mobile: simulated document widths 360/390/430/768 px rendered core content, but the actual viewport remained 800 px. Narrow navigation positioning requires true responsive-emulation and real-device checks.
- WebGL fallback: remote source indicates an unavailable-map message and disabled map-dependent controls; runtime fallback was not exercised in this production session.
- PWA: service worker registration script, worker and manifest were served; active controller, offline reload and cache upgrade behavior remain unverified.
- Evidence links: Vancouver collision-data page opened in a real browser despite scripted HTTP 403; Vision Zero PDF URL opened but PDF rendering was not confirmed. Retain authoritative links pending manual confirmation.
- Historical data only; no verified live risk feed or street-level severity counts. Static-hosting/server limitations and local-only community reports remain as documented above.
- Local build/regression commands were not rerun in the verification environment (no clone, Git/auth or toolchain); successful CI is the available build evidence. Earlier reported large-chunk and Vite __dirname warnings remain deferred.
- Earlier local-only commit ccb9dbd was not found remotely; no recovery attempted because no missing functionality was identified.
- Spot checks are not exhaustive feature/data validation. Cross-browser/device acceptance and external runtime integrations remain unverified.

**Status:** Working public beta; core production smoke passed, full production acceptance remains incomplete. This documentation-only update does not certify a new deployment. Before final release closure, complete the outstanding runtime checks, record their results and verify CI for any subsequent changes. Do not merge into main, change Cloudflare or begin v0.2 without approval.
