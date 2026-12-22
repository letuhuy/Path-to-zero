"""Release checks on real data. jsonschema is needed only for this test."""
import json
from datetime import date, datetime
from zoneinfo import ZoneInfo
from collections import Counter
from pathlib import Path
from statistics import median
from jsonschema import Draft202012Validator, FormatChecker
from core import digest

public = Path(__file__).resolve().parents[2]/'public'
root = public/'osin/v1'
manifest = json.loads((root/'manifest.json').read_text())
schema = json.loads((root/manifest['schema']).read_text())
Draft202012Validator.check_schema(schema)
validator = Draft202012Validator(schema, format_checker=FormatChecker())
roads = (public/'vancouver.geojson').read_bytes()
assert digest(roads) == manifest['streetsSHA256']
keys = {manifest['streetPrefix']+f['properties']['segment'] for f in json.loads(roads)['features']}
ids = set()
linked = Counter()
times = []
for name, feed in manifest['feeds'].items():
    raw = (root/feed['file']).read_bytes()
    assert digest(raw) == feed['sha256']
    records = json.loads(raw)
    assert len(records) == feed['records']
    for record in records:
        validator.validate(record)
        assert record['id'] not in ids and record['provenance'] == name
        ids.add(record['id'])
        obs = record['observation']
        if name == 'icbc':
            assert not record['relationships']
            continue
        assert obs['firstResponseAt'] is None and obs['verifiedResolutionAt'] is None
        if obs['closureDays'] is not None:
            assert obs['status'] == 'Close'
            times.append(obs['closureDays'])
        for relation in record['relationships']:
            assert record['location'] and relation['target'] in keys and relation['distanceM'] <= 25
            linked[relation['target'], obs['category']] += 1
    if name == 'icbc':
        assert sum(x['observation']['count'] for x in records) == 37525
    else:
        assert len(records) == 11165 and sum(x['location'] is None for x in records) == 142
print(len(ids), 'atoms,', len(times), 'durations, median', median(times),
      len({k[0] for k in linked}), 'streets,', sum(n > 1 for n in linked.values()), 'repeat groups')
cases = json.loads((root/'vancouver311.json').read_bytes())
# Independent City query grouped by service_request_type and status at acquisition.
assert Counter((x['observation']['category'], x['observation']['status']) for x in cases) == {
    ('Pothole Case', 'Close'): 3820, ('Pothole Case', 'Open'): 24,
    ('Sidewalk Repair Case', 'Close'): 1882, ('Sidewalk Repair Case', 'Open'): 48,
    ('Street Light Out Case', 'Close'): 3499, ('Street Light Out Case', 'Open'): 16,
    ('Street Repair Case', 'Close'): 1808, ('Street Repair Case', 'Open'): 68,
}
for case in cases:
    t = case['timestamps']
    local_day = datetime.fromisoformat(t['start']).astimezone(ZoneInfo('America/Vancouver')).date()
    assert local_day.year == 2025
    days = case['observation']['closureDays']
    if case['observation']['status'] == 'Open':
        assert days is None and t['end'] is None
    else:
        assert days == (date.fromisoformat(t['end']) - local_day).days
    assert len(case['relationships']) <= 1
assert len(times) == 11009 and median(times) == 6
assert sum(linked.values()) == 2472 and sum(n > 1 for n in linked.values()) == 284
