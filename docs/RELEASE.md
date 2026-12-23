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

The original Cloudflare preview instructions above are retained for historical/reference use; their origin-root assumption does not apply to the verified GitHub Pages build.

- Release branch: `osin-v0.1-release` (current HEAD at verification: `d65859e`).
- Previously verified deployed commit noted in request: `86a96e6b657d2c861a50cca7316f5a3e322b3135`.
- Latest successful GitHub Pages deployment (confirmed): https://github.com/letuhuy/Path-to-zero/actions/runs/51243813661 (head `d65859e`, success, 2026-12-23T04:06:34Z).
- Latest successful validation on same commit: https://github.com/letuhuy/Path-to-zero/actions/runs/51243813624.
- Live URL: https://letuhuy.github.io/Path-to-zero/ (HTTP 200, expected OSIN title served).

### Passed production smoke checks (prior report, 86a96e6)

- HTTP 200; assets and Vancouver street, ICBC 2021–2025 and 311 datasets loaded. No console errors or failed network requests observed in tested flows.
- Interactive MapLibre map, casualty collision layer (37,525 crashes), collision popup, 311 infrastructure and responsiveness controls, case details and area comparison.
- All seven non-map views (Obstacles, Dynamics, Institutions, Solutions, Simulator, Progress, Community) and Path to Zero opened without observed console errors.
- Missing street-level fatal/serious injury counts explicitly identified; severity layer disabled. Unknown is not zero. Aggregate casualty crashes must not be interpreted as severity-specific counts.

### Local release-closure verification (this pass)

Environment: local container (Node v24.22.2, Bun 1.3.0, Python 3.14.2; Pages workflow uses Node 22/Python 3.12). Browser checks used Playwright Chromium against a local static serve of the Pages-base build (`/Path-to-zero/`).

- Repo/deploy status: working tree clean on `osin-v0.1-release`, up to date with origin; latest Pages + validation runs for `d65859e` succeeded (see links above). Live site responded 200.
- Regression/data checks: `python engine/osin/check.py` PASS (15086 atoms, 11009 durations, median 6; 1784 streets, 284 repeat groups); `python engine/osin/check_vancouver.py` PASS.
- Lint/typecheck: `bun run lint` (`tsc --noEmit`) PASS.
- Build: `bun run build` PASS (`OSIN_BASE_PATH=/Path-to-zero/ VITE_OSIN_STATIC_ONLY=true`). Existing warnings remain (Vite `__dirname` config warning; large JS chunk >500 kB).
- Static checks: `python engine/osin/check_static.py` PASS (8 assets); `OSIN_BASE_PATH=/Path-to-zero/ python engine/osin/check_pages.py` PASS.
- Existing smoke (`engine/osin/smoke_pages.cjs`, WebGL enabled + disabled): PASS — Vancouver map/casualties/streets/311/area comparison/manifest/worker; WebGL-disabled fallback shows unavailable-map message and keeps navigation + 311 area comparison working.
- Mobile layout (Playwright viewports 360x900, 390x900, 430x900, 768x900, WebGL enabled): PASS for no horizontal page overflow (`scrollWidth == innerWidth`), nav scrollable (`scrollWidth > clientWidth`), tab switching across all 7 non-map views, and OSIN/Path-to-Zero sub-toggle. No page errors.
- Mobile WebGL-disabled fallback (390x844): PASS — unavailable-map heading shown, Compare areas works (11,165 requests), nav/tab switching works, Path to Zero shows WebGL-unavailable message, no horizontal overflow, no page errors.
- Service worker/PWA (Playwright, Pages-base build): PASS (limited) — SW registers/activates (`sw.js`, scope `/Path-to-zero/`), controller present after reload, `registration.update()` succeeds with no waiting worker, offline reload returns HTTP 200 with app shell/root content and `OSIN` visible. Cache-update behavior beyond "no-op update check on same build" not exercised against a new deployed revision.

### Fix applied in this pass

- `src/components/Header.tsx`: made primary nav container `min-w-0` + `overflow-y-hidden` and removed `md:justify-center` to prevent the leftmost tab from being positioned outside the scroll viewport on narrow/mobile widths (reproducible overlap risk when nav overflows). Rebuilt and re-verified with smoke/mobile checks.

### Outstanding acceptance checks and limitations

- Real-device mobile QA (iOS/Android browsers) not run; Playwright emulation passed for 360/390/430/768 widths.
- PWA cache-upgrade across two different deployed revisions not exercised; only same-build registration/activation/offline-shell reload/update check verified.
- Evidence links not re-validated manually in this pass (prior note: collision-data page had scripted HTTP 403 but opened in real browser; Vision Zero PDF URL opened but rendering not confirmed). Retain authoritative links.
- Historical data only; no verified live risk feed or street-level severity counts. Static-hosting/server limitations and local-only community reports remain as documented above.
- Existing build warnings (large chunk, Vite `__dirname`) deferred as harmless/non-blocking.
- Earlier local-only commit `ccb9dbd` not found remotely; no recovery attempted (no evidence of missing functionality).
- Spot checks are not exhaustive feature/data validation. Cross-browser/device acceptance and external runtime integrations remain unverified.

**Status:** Working public beta; core smoke, mobile emulation, WebGL fallback, and basic PWA shell checks passed locally for the current build. Full production acceptance remains incomplete until post-push Pages deployment succeeds and any remaining real-device/manual evidence-link checks are recorded. Do not merge into main, change Cloudflare or begin v0.2 without approval.
