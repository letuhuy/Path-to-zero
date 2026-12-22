"""Source-neutral identifiers, evidence and street linkage. Standard library only."""
import hashlib
import json
import math
import re
from collections import defaultdict


def digest(data):
    return hashlib.sha256(data).hexdigest()


def identity(namespace, *fields):
    key = json.dumps(fields, ensure_ascii=False, separators=(',', ':')).encode()
    return f'{namespace}:{digest(key)[:32]}'


def atom(source, entity, location, start, end, updated, observation, uncertainty, links):
    return dict(id=identity(entity.split(':')[0]+':observation', entity, source), entity=entity,
                location=location, timestamps=dict(start=start, end=end, updated=updated),
                observation=observation, relationships=links, evidence='published-record',
                provenance=source, uncertainty=uncertainty)


def distance(geometry, lon, lat):
    """Local point-to-polyline distance in metres."""
    lines = geometry['coordinates']
    if geometry['type'] == 'LineString':
        lines = [lines]
    best = math.inf
    for line in lines:
        xy = [((x-lon)*111320*math.cos(math.radians(lat)), (y-lat)*111320)
              for x, y in line]
        for (x, y), (u, v) in zip(xy, xy[1:]):
            dx, dy = u-x, v-y
            t = max(0, min(1, -(x*dx+y*dy)/(dx*dx+dy*dy or 1)))
            best = min(best, math.hypot(x+t*dx, y+t*dy))
    return best


class StreetIndex:
    def __init__(self, streets, prefix):
        self.prefix = prefix
        self.names = defaultdict(list)
        for road in streets['features']:
            p = road['properties']
            match = re.fullmatch(r'(\d+)(?:-(\d+))? (.+)', p['name'] or '')
            if match:
                first, last, name = match.groups()
                self.names[name].append((int(first), int(last or first), road))

    def link(self, point, address):
        if not point:
            return [], 'missing location'
        if not address:
            return [], 'missing or ambiguous address'
        number, street = address
        matches = []
        for first, last, road in self.names.get(street, []):
            d = distance(road['geometry'], *point)
            if d <= 25:
                matches.append((first, last, road['properties']['segment'], d))
        if len(matches) != 1:
            return [], 'multiple nearby lines' if matches else 'no nearby same-name line'
        first, last, segment, d = matches[0]
        if not first <= number < last+100:
            return [], 'block mismatch'
        return [dict(type='near-street', target=self.prefix+segment,
                     distanceM=round(d, 1), method='address-proximity-v1')], 'inferred street'
