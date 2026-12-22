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
