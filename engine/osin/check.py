"""Release checks on real data. jsonschema is needed only for this test."""
import json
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
