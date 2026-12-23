# OSIN — Open Street Intelligence Network

**Vancouver pilot v0.1 (release candidate).** Path to Zero is the traffic safety module. See [OSIN data and limitations](docs/OSIN.md) and [release and hosting guide](docs/RELEASE.md).

# Path to Zero Vancouver

**OSIN development branch** · [Open Street Intelligence Network guide and limitations](docs/OSIN.md) · [Architecture audit](docs/OSIN-audit.md) · [Data manifest](public/osin/v1/manifest.json)

An open-source civic atlas mapping the physical, behavioural, technological, economic, political, and institutional obstacles standing between Vancouver (and eventually Greater Vancouver) and **Vision Zero**: zero traffic fatalities and serious injuries.

## Design & Scientific Integrity Principles

- **Systems-first**: Connects physical infrastructure, collision records, scientific evidence, Evolutionary Multi-Controller Theory (EMCT) feedback loops, municipal budgets, and citizen observations through structured **Empirical Atoms**.
- **Provenance & honesty**: Every metric distinguishes between:
  - Published reports & open data (e.g., City of Vancouver, VPD, ICBC, BC Coroners Service)
  - Demonstration datasets (clearly labelled illustrative intersection-level and simulator figures where raw microdata require offline import)
  - Modeled scenarios & hypotheses
- **Zero-cost sustainable architecture**: Static-friendly React + TypeScript frontend, client-side D3/Recharts/MapLibre calculations, IndexedDB offline persistence, optional free CARTO/OpenStreetMap raster basemaps, and optional server-side AI extraction (works completely without API keys or paid services).
- **Privacy & safety**: Driver identification is discouraged. Never interact with this application while driving.

## Local Development

```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000`. No API keys or authentication are required to explore all views, store community reports locally in IndexedDB, or import custom CSV/GeoJSON datasets.

## Optional Offline Data Processing (Python + DuckDB)

To preprocess large ICBC, City of Vancouver Open Data (`opendata.vancouver.ca`), or OpenStreetMap extracts with zero recurring server costs, place preprocessed GeoJSON/JSON exports in `src/data/` or upload them directly in the **Atom Graph & Data Sources** view. Example DuckDB pipeline:

```sql
-- Example offline preprocessing with DuckDB
COPY (
  SELECT
    incident_id AS id,
    longitude,
    latitude,
    crash_year,
    crash_month,
    severity,
    mode
  FROM read_csv_auto('icbc_vancouver_crashes.csv')
  WHERE latitude BETWEEN 49.19 AND 49.32
    AND longitude BETWEEN -123.27 AND -123.02
) TO 'vancouver_collisions.geojson' (FORMAT GDAL, DRIVER 'GeoJSON');
```

## Optional AI Extraction

Copy `.env.example` to `.env` and set `GEMINI_API_KEY` to enable the optional server-side Council Minutes & Report Extractor inside the **Accountability** view. All AI-extracted claims are held for human source verification before entering your local atom store.

## Zero-Cost Deployment

Build static assets with `npm run build` (`dist/`), which can be hosted on GitHub Pages, Cloudflare Pages, Netlify, or Cloud Run. For the optional `/api/extract-atom` route, run `node server.ts` (or deploy as a minimal Node container).

## Vancouver road map

See the [Kaggle engine and dataset contract](engine/README.md). The default road view uses local City street geometry. Use Incident tools or the city selector for the existing observatory.
