"""Regression checks for Vancouver-only public configuration and key evidence views."""
from pathlib import Path
import re
root = Path(__file__).resolve().parents[2]
config = (root / "src/config/cities.ts").read_text()
assert re.findall(r"\bid: '([^']+)'", config) == ["vancouver"]
assert "DEFAULT_CITY_ID = 'vancouver'" in config
assert "currentIncidentsUrl: ''" in config
for path in [* (root / "src/components").glob("*.tsx"), root / "src/data/accountabilityAndSources.ts", root / "src/data/obstacleTreeData.ts", root / "src/data/systemsData.ts"]:
    text = path.read_text()
    assert not re.search(r"Calgary|Alberta|Deerfoot|Stoney|35ra-9556|4jah-h97u", text), str(path)
progress = (root / "src/components/ProgressView.tsx").read_text()
assert "37525" in progress and "Annual fatalities" not in progress
print("Vancouver public source regression checks passed")
