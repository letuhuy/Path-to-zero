"""Validate the pinned ICBC release and generate review-only street candidates."""
import calendar
import csv
import gzip
import json
import math
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
# Independently summed in the source Hyper database, in order of 2021 to 2025.
EXPECTED = {
    "Intersection": ([7169,7256,7107,7420,7349], [11783,14645,15547,16833,16846]),
    "Road Infra Component": ([50,41,28,37,27], [78,102,91,99,76]),
    "Road Segment": ([178,179,210,240,234], [1776,2084,2316,2495,2361]),
}
TYPES = ("Casualty", "Property Damage Only")


def read_counts(path):
    seen, months = set(), set()
    points = defaultdict(Counter)
    totals, blocks = Counter(), Counter()
    with gzip.open(path, 'rt', newline='') as file:
        for number, row in enumerate(csv.DictReader(file), 2):
            count = int(row['CrashCount'])
            flag, kind = row['LocationFlag'], row['CrashType']
            year, month = float(row['Year']), row['Month'].strip()
            site = row['Location'].strip(), float(row['Longitude']), float(row['Latitude'])
            name, lon, lat = site
            key = flag, kind, year, month, site
            if (key in seen or count <= 0 or flag not in EXPECTED or kind not in TYPES
                    or row['Municipality'] != 'VANCOUVER' or not name
                    or not (-123.3 < lon < -123 and 49.18 < lat < 49.33)
                    or year not in range(2021, 2026) or month not in calendar.month_name[1:]):
                raise ValueError(f'Invalid or repeated aggregate at line {number}')
            seen.add(key)
            months.add((year, month))
            totals[flag, kind, year] += count
            if kind == 'Casualty':
                points[lon, lat][flag, name] += count
                if flag == 'Road Segment':
                    blocks[site] += count
    expected = {(flag, kind, year): n for flag, series in EXPECTED.items()
                for kind, counts in zip(TYPES, series)
                for year, n in enumerate(counts, 2021)}
    if len(seen) != 79523 or len(months) != 60 or totals != expected:
        raise ValueError('Snapshot does not reconcile with source')
    return blocks, points


def casualty_layer(points):
    features = []
    for coords, counts in sorted(points.items()):
        descriptions = [f'{flag} · {name} ({n})' for (flag, name), n in sorted(counts.items())]
        features.append(dict(type='Feature', geometry=dict(type='Point', coordinates=coords),
                             properties=dict(count=sum(counts.values()), site=' / '.join(descriptions))))
    return dict(type='FeatureCollection', features=features)


def distance(geometry, lon, lat):
    # Local tangent plane, metres, for short urban street lines.
    lines = geometry['coordinates']
    if geometry['type'] == 'LineString':
        lines = [lines]
    best = math.inf
    for line in lines:
        points = [((x-lon)*111320*math.cos(math.radians(lat)), (y-lat)*111320)
                  for x, y in line]
        for (x, y), (u, v) in zip(points, points[1:]):
            dx, dy = u-x, v-y
            t = max(0, min(1, -(x*dx+y*dy)/(dx*dx+dy*dy or 1)))
            best = min(best, math.hypot(x+t*dx, y+t*dy))
    return best


def street(name):
    return re.sub(r'\bAVE\b', 'AV', name)


def candidates(blocks, roads):
    index = defaultdict(list)
    for road in roads['features']:
        match = re.fullmatch(r'(\d+)(?:-(\d+))? (.+)', road['properties']['name'] or '')
        if match:
            first, last, name = match.groups()
            index[street(name)].append((int(first), int(last or first), road))
    outcomes = Counter()
    linked = defaultdict(list)
    for (label, lon, lat), count in sorted(blocks.items()):
        match = re.fullmatch(r'(.+) # (\d+) TO (\d+)(?: odd| even)?', label)
        if not match:
            outcomes['unparsed'] += count
            continue
        name, start, end = match.groups()
        nearby = [(first, last, road) for first, last, road in index[street(name)]
                  if distance(road['geometry'], lon, lat) <= 15]
        if len(nearby) != 1:
            outcomes['ambiguous' if nearby else 'no nearby name match'] += count
            continue
        first, last, road = nearby[0]
        if first != last or not first <= int(start) <= int(end) < first+100:
            outcomes['block not confirmed'] += count
            continue
        outcomes['candidate'] += count
        linked[road['properties']['segment']].append(dict(
            label=label, longitude=lon, latitude=lat, casualty_crashes=count))
    print(dict(outcomes), len(linked), 'candidate segments')
    features = []
    for road in roads['features']:
        p = road['properties']
        sites = linked.get(p['segment'])
        if sites:
            features.append(dict(type='Feature', geometry=road['geometry'], properties=dict(
                segment=p['segment'], name=p['name'], period='2021–2025', review_required=True,
                casualty_crashes=sum(s['casualty_crashes'] for s in sites), sites=sites)))
    return dict(type='FeatureCollection', features=features)


if __name__ == '__main__':
    roads = Path(sys.argv[1]) if len(sys.argv)>1 else HERE.parents[1]/'public/vancouver.geojson'
    output = Path(sys.argv[2]) if len(sys.argv)>2 else Path('candidates.geojson')
    blocks, points = read_counts(HERE/'vancouver.csv.gz')
    if len(sys.argv) > 3:
        Path(sys.argv[3]).write_text(json.dumps(casualty_layer(points), ensure_ascii=False,
                                               separators=(',', ':')))
    result = candidates(blocks, json.loads(roads.read_text()))
    output.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')))
