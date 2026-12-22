#!/usr/bin/env bash
# Rebuild data/whatif.json (Analytics "What if" data) and check the replay engine against every real season.
# Usage: tools/whatif/run.sh <index.html> <dir with espn_2018.json … espn_<season>.json> [season]
# Run AFTER tools/add_weeks.py so the owners-page data (games, inProgress) is current. Needs numpy + scipy.
set -euo pipefail
HTML=$(realpath "$1"); DATA=$(realpath "$2"); SEASON=${3:-2026}
ROOT=$(dirname "$HTML"); HERE=$(dirname "$(realpath "$0")")
export FO_TOOLS="$HERE/../analytics" FO_SEASON=$SEASON SITE_HTML=$HTML
export FO_WORK=$(mktemp -d); mkdir -p "$FO_WORK/d"; cp "$DATA"/espn_*.json "$FO_WORK/d/"; cp "$DATA"/gamelogs_*.json "$FO_WORK/d/" 2>/dev/null || true
mkdir -p "$ROOT/data"
python3 -I "$HERE/build.py" "$ROOT/data/whatif.json"
node "$HERE/top.js" "$HTML" "$ROOT/data/whatif.json" | head -1   # ranks scenarios for the Biggest tab
python3 "$HERE/embed.py" "$HTML" >/dev/null     # keeps the page's What-if code in step with tools/whatif/*.js|css
node "$HERE/test.js" "$HTML" "$ROOT/data/whatif.json" | tail -1
