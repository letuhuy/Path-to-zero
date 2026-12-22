"""Check the Pages-specific build and scoped PWA before deployment."""
import json
import re
from pathlib import Path
from os import environ

root = Path(__file__).resolve().parents[2]
dist = root / "dist"
base = environ["OSIN_BASE_PATH"]
assert base.startswith("/") and base.endswith("/") and base != "/"
html = (dist / "index.html").read_text()
for url in re.findall(r'(?:src|href)="([^"]+)"', html):
    if url.startswith("/"):
        assert url.startswith(base), url
        assert (dist / url.removeprefix(base)).is_file(), url
manifest = json.loads((dist / "manifest.webmanifest").read_text())
for key in ("id", "scope", "start_url"):
    assert manifest[key] == base, (key, manifest[key])
for icon in manifest["icons"]:
    assert icon["src"].startswith(base), icon
    assert (dist / icon["src"].removeprefix(base)).is_file(), icon
assert (dist / "sw.js").is_file()
for path in (root / "src/assets/images").glob("*.jpg"):
    assert (dist / path.relative_to(root)).read_bytes() == path.read_bytes(), path
print("Pages subpath, PWA scope and image assets verified")
