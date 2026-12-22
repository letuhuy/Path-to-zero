# Vancouver street data

Contains information licensed under the Open Government Licence – Vancouver.
[City of Vancouver Public Streets](https://opendata.vancouver.ca/explore/dataset/public-streets/) · [Licence](https://opendata.vancouver.ca/pages/licence/)

Download the [GeoJSON export](https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/public-streets/exports/geojson) as streets.geojson. The committed snapshot used input SHA-256 `1e9d9e97960d377347a18d295b37af20f84c8dda2f5f29f218ece2498c03d0ff`. The live export can change. Of 17,073 input features, four repeated an identical block label and geometry. The output retains 17,069 unique features, including one MultiLineString.

## Kaggle

Attach roads.py and streets.geojson as a private Kaggle input named roads. Run in a notebook cell with internet disabled. No dependencies beyond Python's standard library.

```python
!python /kaggle/input/roads/roads.py /kaggle/input/roads/streets.geojson /kaggle/working/vancouver.geojson
```

Download the result to public/vancouver.geojson and review the diff in GitHub. The React app reads this file directly. No scheduled service or API key is required.

## Optional reviewed harm data

Append `--totals /kaggle/input/roads/totals.csv` only with reviewed, publishable segment aggregates. CSV headers are `segment,verified,ksi,period,source`. Use the output feature's properties.segment (derived from exact geometry and block label), literal true for reviewed rows, the nonnegative number of people killed or seriously injured, a common observation period and a public source citation. Street edits can change IDs. Recheck links after each update.

A reviewer must establish severity definitions, completeness, deduplication and unambiguous segment assignment upstream. The script trusts the review flag and does no spatial inference. Omit ambiguous intersections and uncovered streets. Only provide zero with confirmed coverage. Unknown verified IDs, duplicate verified totals and mixed periods fail the run. Counts describe observed harm without adjusting for traffic exposure. Colours distinguish zero, one and two or more people. They do not estimate risk.

No reviewed collision file accompanied this repository. All committed totals are null.

[ICBC Vancouver crash validation and candidate matching](icbc/README.md) is separate from the KSI import.
