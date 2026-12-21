"""Prepare Vancouver Public Streets and optional reviewed segment totals."""
import argparse
import csv
import hashlib
import json
from pathlib import Path


def build(streets, totals=()):
    roads = {}
    for feature in streets["features"]:
        geometry = feature["geometry"]
        name = feature["properties"]["hblock"]
        lines = geometry["coordinates"]
        if geometry["type"] == "LineString":
            lines = [lines]
        elif geometry["type"] != "MultiLineString":
            raise ValueError("Expected street lines")
        if not lines or any(len(line) < 2 for line in lines):
            raise ValueError("Empty street geometry")
        for line in lines:
            for lon, lat in line:
                if not (-123.3 < lon < -123 and 49.18 < lat < 49.33):
                    raise ValueError("Outside Vancouver coordinate range")
        key = json.dumps([name, geometry], sort_keys=True).encode()
        segment = hashlib.sha256(key).hexdigest()[:24]
        roads[segment] = dict(type="Feature", geometry=geometry, properties=dict(
            segment=segment, name=name, ksi=None))

    period = None
    for row in totals:
        if row["verified"] != "true":
            continue
        props = roads[row["segment"]]["properties"]
        years = row["period"].strip()
        source = row["source"].strip()
        count = int(row["ksi"])
        if (props["ksi"] is not None or count < 0 or not source or
                not years or period not in (None, years)):
            raise ValueError("Duplicate or invalid total, missing source or mixed periods")
        period = years
        props.update(ksi=count, source=source, period=years)
    if not roads:
        raise ValueError("No streets")
    return dict(type="FeatureCollection", features=list(roads.values()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("streets", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--totals", type=Path)
    args = parser.parse_args()
    rows = []
    if args.totals:
        with args.totals.open(encoding="utf-8-sig", newline="") as file:
            rows = list(csv.DictReader(file))
    data = build(json.loads(args.streets.read_text()), rows)
    args.output.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False))
    print(len(data["features"]), "segments")
