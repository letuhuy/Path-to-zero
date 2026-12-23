"""Build versioned OSIN feeds offline from published Vancouver sources."""
import argparse
import json
import re
from collections import Counter
from datetime import date, datetime
from pathlib import Path
from urllib.parse import urlencode
from zoneinfo import ZoneInfo

from core import StreetIndex, atom, digest, identity

CITY = 'https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/3-1-1-service-requests'
KINDS = ('Pothole Case', 'Street Repair Case', 'Sidewalk Repair Case', 'Street Light Out Case')
WHERE = ("service_request_open_timestamp >= date'2025-01-01T08:00:00Z' and "
         "service_request_open_timestamp < date'2026-01-01T08:00:00Z' and "
         'service_request_type in (' + ','.join(map(json.dumps, KINDS)) + ')')
URL = CITY+'/exports/json?'+urlencode(dict(where=WHERE))
LOCAL = ZoneInfo('America/Vancouver')
PREFIX = 'ca.vancouver:street:'


def address(value):
    parts = re.fullmatch(r'(\d+)(?: to (\d+))? (.+)', value or '')
    if not parts or ' and ' in value.lower():
        return None
    start, end, name = parts.groups()
    if end and int(start) != int(end):
        return None
    return int(start), name


def request(row, streets):
    start = row['service_request_open_timestamp']
    opened = datetime.fromisoformat(start)
    if not opened.tzinfo or opened.astimezone(LOCAL).year != 2025:
        raise ValueError('Unexpected opening time')
    kind = row['service_request_type']
    if kind not in KINDS:
        raise ValueError(kind)
    point = [row['longitude'], row['latitude']]
    if None in point:
        point = None
    elif not (-123.3 < point[0] < -123 and 49.18 < point[1] < 49.33):
        raise ValueError('Coordinates outside Vancouver bounds')
    entity = identity('ca.vancouver:311', start, kind, point, row['channel'])
    links, quality = streets.link(point, address(row['address']))
    closed = row['service_request_close_date']
    days = None
    if row['status'] == 'Close' and closed:
        elapsed = (date.fromisoformat(closed) - opened.astimezone(LOCAL).date()).days
        if elapsed >= 0:
            days = elapsed
    observation = dict(type='service-request', category=kind, area=row['local_area'],
                       department=row['department'], channel=row['channel'], status=row['status'],
                       closureReason=row['closure_reason'], closureDays=days,
                       firstResponseAt=None, verifiedResolutionAt=None)
    return atom('vancouver311', entity, point, start, closed, row['last_modified_timestamp'],
                observation, quality, links)


def traffic(feature):
    p = feature['properties']
    point = feature['geometry']['coordinates']
    return atom('icbc', identity('ca.vancouver:crash-site', point), point, '2021-01-01', '2025-12-31', None,
                dict(type='casualty-crashes', count=p['count'], site=p['site']),
                'reported coordinates, approximate mid-block locations', [])


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',', ':'))+'\n',
                    encoding='utf-8')


def build(raw, public, output):
    roads = public/'vancouver.geojson'
    crashes = public/'icbc-2021-2025.geojson'
    streets = StreetIndex(json.loads(roads.read_bytes()), PREFIX)
    cases = [request(r, streets) for r in json.loads(raw.read_bytes())]
    points = [traffic(f) for f in json.loads(crashes.read_bytes())['features']]
    if not cases or sum(x['observation']['count'] for x in points) != 37525:
        raise ValueError('Missing requests or unexpected crash totals')
    if len({x['id'] for x in cases+points}) != len(cases)+len(points):
        raise ValueError('Identity collision. Review source records before publishing.')
    output.mkdir(exist_ok=True, parents=True)
    manifest = dict(version=1, city='ca.vancouver', crs='OGC:CRS84', schema='atom.schema.json',
                    streetPrefix=PREFIX, streets='../../vancouver.geojson', streetsSHA256=digest(roads.read_bytes()),
                    streetSource='https://opendata.vancouver.ca/explore/dataset/public-streets/',
                    feeds={})
    for name, records, path, source, licence in [
        ('vancouver311', cases, raw, URL, 'https://opendata.vancouver.ca/pages/licence/'),
        ('icbc', points, crashes, 'https://public.tableau.com/app/profile/icbc/viz/LowerMainlandCrashes/LMDashboard',
         'https://www.icbc.com/policies/open-data-licence')]:
        file = output/(name+'.json')
        write(file, sorted(records, key=lambda a: (a['timestamps']['start'], a['id']), reverse=True))
        manifest['feeds'][name] = dict(file=file.name, records=len(records), source=source,
                                      licence=licence, inputSHA256=digest(path.read_bytes()),
                                      sha256=digest(file.read_bytes()))
    write(output/'manifest.json', manifest)
    print(Counter(c['uncertainty'] for c in cases))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('raw', type=Path)
    parser.add_argument('public', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    build(args.raw, args.public, args.output)
