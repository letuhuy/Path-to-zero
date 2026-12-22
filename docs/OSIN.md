# Open Street Intelligence Network · Vancouver pilot

OSIN extends Path to Zero. Traffic safety remains the first module and default map layer. Use the independent checkboxes to show or hide crashes, severity evidence, infrastructure requests and municipal closure times. Click a line for a street passport, or select a violet dot or response ring to inspect reports at the same published coordinates. When points overlap, zoom or hide the top layer. Requests take click precedence over crashes, then streets. Select **Compare areas** to review request groups, open counts and closure times by area. Its category filter affects the area table only.

## Coverage and interpretation

[City of Vancouver 3-1-1 service requests](https://opendata.vancouver.ca/explore/dataset/3-1-1-service-requests/) opened in calendar 2025, Vancouver time. Downloaded 2026-12-22 UTC according to the build host. These are reports to the City. Neither occurrence, cause, priority, actual work nor resolution is independently verified. The City refreshes records, including old cases. The stored release is a snapshot. See the [manifest](../public/osin/v1/manifest.json) for the exact query and checksums.

| Report type | Total | Open | Closed | Median days to closure |
|---|---:|---:|---:|---:|
| Pothole | 3,844 | 24 | 3,820 | 4 |
| Street light out | 3,515 | 16 | 3,499 | 15 |
| Sidewalk repair | 1,930 | 48 | 1,882 | 5 |
| Street repair | 1,876 | 68 | 1,808 | 4 |
| All four | 11,165 | 156 | 11,009 | 6 |

- The City publishes opening timestamps and closure dates. Subtract the local opening date from the administrative closure date in calendar days. Same-day closure is zero. Exclude open cases and missing or invalid durations. Closure reasons can include planned work, referrals and no action. Even “Service provided” does not independently verify resolution. First response and verified resolution remain null. Closed-only medians can understate long waits.
- Purple dots group reports at 10,239 distinct published locations. The response ring shows the median among timed cases there. Display breaks at 7 and 30 days are descriptive, with no assumed service target. Grey means no timed case. Keep all 142 unlocated cases in summaries and all 204 missing local areas in Unspecified.
- Among the 22 named areas, mixed-category medians range from 5 days (including Downtown, 710 timed cases) to 8 days (Killarney, 380 timed cases). Areas differ in infrastructure, reporting and case mix. Counts have no population or asset denominator. Avoid interpreting differences as proof of inequity.
- The adapter rejects intersections, conflicting address ranges, missing addresses and missing positions. It requires a unique exact street name within 25 m of the reported point and an address number within the indicated hundred blocks. Projection uses a local tangent plane. This screening threshold has no measured error rate. City lines may differ from historical layouts. Inferred links total 2,472 across 1,784 lines. The other 8,693 cases remain unassigned. Excluded groups include 5,506 without nearby same-name lines, 1,884 ambiguous lines, 1,113 unclear addresses, 142 missing locations and 48 block mismatches.
- 284 street/category combinations have at least two linked requests. This includes duplicates and possibly several reports of one issue. No assumption of recurrence after repair is made.
- [Traffic source details](../engine/icbc/README.md) cover 37,525 reported casualty crashes at 3,921 sites, 2021–2025. Site aggregates are separate from street observations. Unreviewed crash links and illustrative legacy data never populate OSIN. Severity-specific street evidence remains unavailable.

## Reading the network from another application

Serve the built site at the origin root, or read the files from a pinned Git commit. Fetch `/osin/v1/manifest.json` first. Resolve feed files and JSON Schema against its directory and the streets path against the origin. The feeds are JSON arrays. The schema validates one item. Path to Zero's existing ICBC renderer uses its original GeoJSON for compatibility.

```python
import json
from pathlib import Path

root = Path('public/osin/v1')
manifest = json.loads((root/'manifest.json').read_bytes())
for source, feed in manifest['feeds'].items():
    records = json.loads((root/feed['file']).read_bytes())
    print(source, len(records), records[0]['observation']['type'])
```

- Coordinates are WGS84 longitude then latitude or null. Source keys in provenance resolve to the manifest. The 311 input hash covers the raw JSON export. Raw addresses are omitted from published atoms. The ICBC input hash covers the validated point GeoJSON. Source precision is preserved for public coordinates. Do not infer residents or complainants from locations.
- Entity keys are city and type namespaced. There is no public municipal case key. A deterministic surrogate uses opening timestamp, category, reported position and channel. Status changes retain identity. Source corrections to those fields can change it. Duplicate identities halt publication. For ICBC the entity is the aggregate site at the supplied coordinates. Atom IDs denote the source observation for an entity, stable across updates in this release series. Keep commit and feed hash for history. For another time window, namespace site observations by period before combining releases.
- Relationships target the manifest street prefix plus the existing GeoJSON segment property. Geometry or label edits can change that key. Rebuild and review joins on refresh. The feed has no authoritative cross-edition street registry. Timestamps are ISO 8601. End is a closure date or inclusive period end. Updated reflects City metadata when provided. Missing facts remain null. Evidence is a published record and uncertainty describes the spatial link.
- Static access supports offline clients and same-origin readers. Cross-origin browser reads depend on host CORS. No KayOS protocol, authentication, deployment or live synchronization was implemented. No new service costs. The 7.6 MiB municipal JSON loads on first use, then stays in memory while the map is mounted. A large release may require partitioning. Hosting quotas and connectivity still apply.

## Rebuild and verify

Run from the repository root with Python 3.10+ and IANA timezone data. Save the manifest source export as 311.json outside the repository. A fresh download can change as cases evolve. Retain the reviewed original input privately for byte-exact regeneration. The raw address export is deliberately absent from Git. On Kaggle attach the scripts together, raw file and both public GeoJSON inputs, and pass a writable output directory. Copy the static schema alongside the resulting manifest.

```sh
python engine/osin/vancouver.py ../311.json public public/osin/v1
python engine/osin/check.py
npm run lint
npm run build
```

Generation needs only the Python standard library. Release checks use jsonschema 4 with format support. Independently reconcile refreshed counts before updating the pinned checks and the map count guard. Use a separate adapter for another city with its own identifiers, local dates, location rules and attribution. The shared contract is extensible. Current renderer, bounds and case categories are Vancouver-specific.

Local checks covered schema, checksums, source counts, closure arithmetic, link validity, stable regeneration, unchanged ICBC candidate output, production build, Chromium selection, mobile comparison, category counts, traffic navigation and a blocked 311 feed. The Calgary view opened but the test origin encountered CORS errors on legacy Calgary live data. No live Calgary feed, installed PWA, real phone, Kaggle or KayOS runtime was verified. Vite warns about existing large chunks.

## Attribution

Contains information licensed under the [Open Government Licence – Vancouver](https://opendata.vancouver.ca/pages/licence/). [Public Streets](https://opendata.vancouver.ca/explore/dataset/public-streets/) and 3-1-1 service requests.

Contains information licensed under [ICBC’s Open Data Licence](https://www.icbc.com/policies/open-data-licence).

All analysis, inferences, opinions, and conclusions drawn in this application are those of the authors, and do not reflect the opinions, position or policies of ICBC.
