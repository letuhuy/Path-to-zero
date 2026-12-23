# OSIN v0.1 Acceptance / Release-Closure Report

Date: 2026-12-23  
Repository: `https://github.com/letuhuy/Path-to-zero`  
Branch: `osin-v0.1-release` (clean working tree before this report file; up to date with `origin/osin-v0.1-release`)  
Scope: focused release closure only (no merge to `main`, no Cloudflare changes, no v0.2 work, no paid services, no fabricated data)

## 1) Repository / branch / remote verification

- Working directory: `/workspaces/Path-to-zero`
- `git status`: clean on `osin-v0.1-release`, up to date with `origin/osin-v0.1-release` (before creating this uncommitted report).
- Remote: `origin https://github.com/letuhuy/Path-to-zero` (fetch/push)
- Recent commits:
  - `fbe1b67b7e8e4aee6b3751b8f8e6d7a24d0d4d61` — Fix mobile nav overflow and record release verification (HEAD, pushed)
  - `d65859e` — Document OSIN v0.1.1 production verification and remaining acceptance checks
  - `86a96e6` — Clarify Vancouver evidence gaps, repair source links and validate every release tab (previously verified deployed commit noted in request)
- `ccb9dbd` (earlier local-only commit): not found remotely; no recovery attempted (no evidence of missing functionality).

## 2) Deployment verification (latest successful GitHub Actions / Pages)

Confirmed latest successful runs for HEAD `fbe1b67` on `osin-v0.1-release`:

| Workflow | Run | Status | Conclusion | URL |
|---|---:|---|---|---|
| OSIN v0.1.1 GitHub Pages | 51253231826 | completed | success | https://github.com/letuhuy/Path-to-zero/actions/runs/51253231826 |
| OSIN validation | 51253231789 | completed | success | https://github.com/letuhuy/Path-to-zero/actions/runs/51253231789 |
| OSIN validation (PR) | 51253240584 | completed | success | https://github.com/letuhuy/Path-to-zero/actions/runs/51253240584 |

- Live site: https://letuhuy.github.io/Path-to-zero/ — HTTP 200 (title served: “OSIN — Open Street Intelligence Network · Path to Zero”).
- Deployment corresponds to latest successful Pages workflow on `osin-v0.1-release` (`fbe1b67`).

## 3) Local regression / build checks (actual results)

Environment (local): Node v24.22.2, Bun 1.5.0, Python 3.14.2. (CI/Pages workflow uses Node 22 / Python 3.12.)  
Browser checks: Playwright Chromium (v1.51.1) against a local static serve of the Pages-base build.

Commands/results:

- `python -m pip install 'jsonschema[format]==4.23.0'` — PASS (installed).
- `python engine/osin/check.py` — PASS. Output summary: `15086 atoms, 11009 durations, median 6 1784 streets, 284 repeat groups`.
- `python engine/osin/check_vancouver.py` — PASS. Output: `Vancouver public source regression checks passed`.
- `bun install --frozen-lockfile` — PASS.
- `bun run lint` (`tsc --noEmit`) — PASS.
- `bun run build` with `OSIN_BASE_PATH=/Path-to-zero/ VITE_OSIN_STATIC_ONLY=true` — PASS. Build completed (`vite v8.4.4`, PWA generated `dist/sw.js`, `dist/workbox-835c8c05.js`).
  - Existing non-blocking warnings (deferred, harmless): Vite `__dirname` config-loader warning; JS chunk > 500 kB minified.
- `python engine/osin/check_static.py` — PASS. Output: `Static assets verified: 8`.
- `OSIN_BASE_PATH=/Path-to-zero/ python engine/osin/check_pages.py` — PASS. Output: `Pages subpath, PWA scope and image assets verified`.

## 4) Existing smoke test (Pages build)

Command: `OSIN_PLAYWRIGHT_MODULE=/tmp/osin-smoke/node_modules/playwright node engine/osin/smoke_pages.cjs "http://127.0.0.1:4173/Path-to-zero/"` (local static serve of `dist`)

- WebGL-enabled run: PASS  
  `Vancouver WebGL map, ICBC casualties, streets, 311 request layer, area analysis, manifest and worker passed`
- WebGL-disabled fallback run (same smoke script): PASS  
  `WebGL-disabled fallback: navigation and Vancouver 311 area comparison passed`

Covers (per smoke script): Vancouver map/canvas, 37,525 crashes label, streets loaded, 311 infrastructure toggle, area comparison (11,165 requests), manifest/feed fetches, fatal/serious injury layer disabled with explicit unknowns message, all 7 non-map view tabs + evidence links present, maplibre worker served, no page errors; fallback confirms unavailable-map heading and nav/area comparison still work.

## 5) Mobile layout checks (widths 360 / 390 / 430 / 768)

Method: Playwright Chromium, WebGL-enabled, local Pages-base build (`/Path-to-zero/`), viewport heights 900px. Interactions exercised: load map view, scroll nav, switch through all 7 non-map tabs (Obstacles/Dynamics/Institutions/Solutions/Simulator/Progress/Community), return to Street map, toggle “Path to Zero” / “OSIN street map” sub-view.

| Width | innerWidth | scrollWidth | Horizontal overflow | Nav scrollable (scrollWidth>clientWidth) | Tab/navigation + toggle exercised | Page errors |
|---:|---:|---:|---:|---:|---:|---:|
| 360 | 360 | 360 | No | Yes (649 > 183) | Pass | 0 |
| 390 | 390 | 390 | No | Yes (649 > 213) | Pass | 0 |
| 430 | 430 | 430 | No | Yes (649 > 253) | Pass | 0 |
| 768 | 768 | 768 | No | Yes (695 > 566) | Pass | 0 |

Notes:
- No horizontal page overflow observed at tested widths.
- Primary nav is horizontally scrollable on narrow widths (expected) and tabs remain operable.
- Real-device mobile QA was not performed (emulation only).

## 6) WebGL-disabled fallback check

Method: Playwright Chromium launched with `--disable-webgl --disable-webgl2` against local Pages-base build.

- Desktop-sized smoke (1280x900, existing smoke script): PASS — unavailable-map heading shown; “Compare areas” works; 11,165 requests visible; navigation to Path to Zero works; WebGL-unavailable message shown; no page errors.
- Mobile-sized check (390x844): PASS — “Interactive map unavailable” heading shown; “Compare areas” works (11,165 requests); nav/tab switching works (Obstacles evidence view opened); Street map returns to unavailable-map state; “Path to Zero” shows “Interactive map unavailable. This map requires WebGL2…”; no horizontal overflow; no page errors.

## 7) Service worker / cache-update behavior

Method: Playwright (WebGL-enabled context), local Pages-base build, online then offline reload.

Results (PASS, limited):
- Service worker supported/registered: `true`
- Scope: `http://127.0.0.1:4173/Path-to-zero/`
- Active: `true`; controller present: `true`
- Script: `http://127.0.0.1:4173/Path-to-zero/sw.js`
- After reload: controller/registration/active remained present.
- `registration.update()` check: attempted, no error, no waiting worker (same-build no-op).
- Offline reload: HTTP 200, `title` = “OSIN — Open Street Intelligence Network · Path to Zero”, root present, root text length 778, page contains “OSIN” (app shell served from cache).

Not exercised / limitation:
- Cache-upgrade behavior across two different deployed revisions was **not** exercised (only same-build registration/activation/offline-shell reload/update check). Real cross-revision PWA update should be confirmed on a future deploy.

## 8) Defect found and fixed (reproducible, materially usability-related)

**Issue:** On narrow/mobile widths, the primary nav (`Primary observatory views`) used `md:justify-center` while also being horizontally scrollable. After scrolling the nav to the end (e.g., to reach “Community”), scrolling back left could leave the first tab (“Street map”) positioned outside the nav’s visible/interactive area (overlapped by the OSIN wordmark), making normal pointer click fail.

**Evidence (before fix, Playwright):** at 768px after scrolling nav to end and back, first tab `Street map` bounding box was `x=-52.3` (outside nav left edge `x=69.4`); Playwright click was intercepted by the OSIN button. JS click still worked, confirming it was a layout/positioning issue.

**Fix:** `src/components/Header.tsx`
- Added `min-w-0 overflow-y-hidden` to nav container.
- Removed `md:justify-center` (kept `justify-start`) so scrollable tab row starts at left edge consistently.

**Verification after fix:** rebuilt Pages-base bundle and re-ran smoke + mobile checks. At 360/390/430/768 widths, first tab remained within nav bounds after scroll-back (`firstX >= navX`), real pointer click on “Street map” succeeded after scrolling to end/back, no horizontal overflow, no page errors. WebGL-disabled mobile fallback also passed.

## 9) Documentation updated

- Updated `docs/RELEASE.md` with confirmed production verification results, local acceptance-check results, the mobile-nav fix, and outstanding limitations.
- This report file (`OSIN-acceptance-results.md`) created in repo root as requested; **not committed**.

## 10) Release status / unresolved limitations

**Status:** Working public beta for current deployed `osin-v0.1-release` (`fbe1b67`) with latest Pages deploy successful. Core smoke, mobile emulation, WebGL fallback, and basic PWA shell checks passed.

Outstanding limitations (not blocking this closure pass, but still open):
- Real-device mobile QA (iOS/Android browsers) not run; Playwright emulation passed for 360/390/430/768.
- PWA cache-upgrade across two different deployed revisions not exercised; only same-build registration/activation/offline-shell reload/update check verified.
- Evidence links not manually revalidated in this pass (prior note retained: Vancouver collision-data page had scripted HTTP 403 but opened in real browser; Vision Zero PDF URL opened but PDF rendering not confirmed). Authoritative links retained.
- Historical data only; no verified live risk feed or street-level severity counts. Static-hosting/server-dependent features and local-only community reports unchanged.
- Existing harmless build warnings deferred (large JS chunk, Vite `__dirname` warning).
- Spot checks are not exhaustive feature/data validation; cross-browser/device acceptance and external runtime integrations remain unverified.
- `ccb9dbd` not recovered (no evidence of missing functionality).

**No merge to `main`. No Cloudflare changes. No v0.2 work. No paid services added. No data fabricated.**
