"""Ensure the static build contains the exact published data assets."""
from pathlib import Path
import hashlib
import json

root = Path(__file__).resolve().parents[2]
public = root / "public"
dist = root / "dist"
manifest = json.loads((public / "osin/v1/manifest.json").read_text())
paths = ["vancouver.geojson", "icbc-2021-2025.geojson", "osin/v1/manifest.json", "maplibre-gl-worker.js", "icon.svg"]
paths += ["osin/v1/" + manifest["schema"]]
paths += ["osin/v1/" + feed["file"] for feed in manifest["feeds"].values()]
for path in paths:
    assert hashlib.sha256((public / path).read_bytes()).digest() == hashlib.sha256((dist / path).read_bytes()).digest(), path
assert "OSIN" in (dist / "index.html").read_text()
print("Static assets verified:", len(paths))
