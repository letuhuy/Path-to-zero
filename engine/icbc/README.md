# Vancouver crash evidence, 2021–2025

Contains information licensed under ICBC’s Open Data Licence.

All analysis, inferences, opinions, and conclusions drawn in this report and accompanying datasets are those of the authors, and do not reflect the opinions, position or policies of ICBC.

[ICBC statistics](https://www.icbc.com/about-icbc/newsroom/Statistics) · [Lower Mainland Crashes](https://public.tableau.com/app/profile/icbc/viz/LowerMainlandCrashes/LMDashboard) · [ICBC licence](https://www.icbc.com/policies/open-data-licence)

Candidate geometry contains information licensed under the Open Government Licence – Vancouver. [Public Streets source and licence](../README.md)

## Validation results

ICBC map data as of March 31, 2026. The extract has 79,523 Vancouver monthly aggregate rows across 60 months. Summing CrashCount yields 124,657 mapped crashes. The CSV passed coordinate range, positive count, category, municipality, month and unique aggregate key checks. All 30 year × location class × crash type sums reconcile with the source database. No individual event IDs are available for event-level deduplication.

| Location class | Injury or fatal crash | Property damage only |
|---|---:|---:|
| Intersection | 36,301 | 75,654 |
| Road segment | 1,041 | 11,032 |
| Road infrastructure component | 183 | 446 |

The road segment casualty counts from 2021 through 2025 were 178, 179, 210, 240 and 234. ICBC combines all injury severities and fatalities. Each count measures crashes. The data cannot establish numbers of people killed or seriously injured. Never import these counts as ksi or treat an absent record as zero.

ICBC excludes parking lot crashes, crashes involving parked vehicles and records without sufficient location data. Boundary crashes can appear in both cities. Locations are self-reported. The map uses midpoints between intersections for mid-block crashes. The points do not establish exact impact sites. Pandemic effects may affect 2021 comparisons.

## Candidate matching

Only Road Segment casualty crashes enter the spatial check. The 821 distinct label/coordinate groups were compared to City lines in public/vancouver.geojson. Require exactly one same-name line within 15 metres of the ICBC midpoint (AVE normalized to AV), a single City block number and an ICBC address range entirely within that hundred block. The distance threshold is a conservative screening choice with no measured accuracy guarantee. Current street geometry may differ from historical alignments.

| Outcome | Casualty crashes |
|---|---:|
| Candidate on 488 distinct lines | 611 |
| Multiple nearby same-name lines | 38 |
| Block unconfirmed or spans multiple blocks | 175 |
| No same-name line within threshold | 217 |

The review GeoJSON records each contributing ICBC label, point and count. Verify street alignments and address ranges manually before using any candidate. The subset omits most casualty crashes, especially intersections. Do not use it to rank roads. No public map data changed.

## Reproduce offline on Kaggle

Attach this directory and the City GeoJSON as Kaggle inputs. Run Python 3 with the standard library, adjusting paths for the dataset mount.

```sh
python /kaggle/input/icbc/validate.py /kaggle/input/streets/vancouver.geojson /kaggle/working/candidates.geojson
```

From this directory in the repository, run `python validate.py`. Expected totals are specific to this release.

## Source extraction audit

The [Tableau workbook download](https://public.tableau.com/workbooks/LowerMainlandCrashes.twb) is a ZIP. Its single Hyper member has SHA-256 `479ad5f7fb01581611edd93a9e3a1ffbe97fc6020e0f48d21962cfe14b9a5f34`. Future editions may change. The one-time conversion used tableauhyperapi 0.0.27579 with telemetry disabled. The included gzip CSV retains the original columns and month padding. Its SHA-256 is `591fb4c5c3113e3225ccd62a1df5c72d1eac414b79066a0abf4f7478a54c621f`.

```sql
SELECT * FROM "Extract"."Extract" WHERE "Municipality" = 'VANCOUVER';

SELECT "Year", "LocationFlag", "CrashType", SUM("CrashCount")
FROM "Extract"."Extract" WHERE "Municipality" = 'VANCOUVER'
GROUP BY 1,2,3 ORDER BY 1,2,3;
```

## Published point layer

From the repository root, rebuild the review file and the public point layer together.

```sh
python engine/icbc/validate.py public/vancouver.geojson engine/icbc/candidates.geojson public/icbc-2021-2025.geojson
```

On Kaggle pass a writable third output path for the points. The point export uses the validated source directly, independently of street matching. It sums 37,525 casualty crashes at 3,921 distinct published coordinates, retaining class and location subtotals in each popup. Mid-block coordinates are representative. No individual events or candidate street assignments were independently verified. Dot size groups counts into 1–4, 5–19 and 20+ crashes. The independent severity layer reads reviewed person counts only from the street dataset. Without those counts streets stay grey.
