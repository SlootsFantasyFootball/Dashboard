#!/usr/bin/env bash
# Rebuild the Analytics "Front office" data and put it into index.html.
# Usage: tools/analytics/run.sh <index.html> <dir with espn_2018.json … espn_<season>.json> [season]
# Needs: python3 with numpy + scipy (pip install --break-system-packages numpy scipy).
set -euo pipefail
HTML=$(realpath "$1"); DATA=$(realpath "$2"); SEASON=${3:-2026}
export FO_TOOLS=$(dirname "$(realpath "$0")") FO_SEASON=$SEASON SITE_HTML=$HTML
export FO_WORK=$(mktemp -d); mkdir -p "$FO_WORK/d"; cp "$DATA"/espn_*.json "$FO_WORK/d/"; cp "$DATA"/gamelogs_*.json "$FO_WORK/d/" 2>/dev/null || true
cd "$FO_WORK"
python3 -I "$FO_TOOLS/trades.py" > trades.log
python3 -I "$FO_TOOLS/build_an.py" > build.log
python3 -I "$FO_TOOLS/apply_fo.py" "$HTML" "$FO_WORK/fo_data.json"
python3 -I "$FO_TOOLS/rosters.py"   # owners page: draft and end-of-season rosters
echo "work dir: $FO_WORK"
