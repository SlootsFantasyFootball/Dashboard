#!/usr/bin/env python3
"""Add an entry to the site's "What's new" panel (changelog-data block in index.html), newest first.

Only new features and notable changes go in (no data refreshes or small fixes).
Usage: python3 tools/changelog.py index.html --type new --title "Owner pages: trade log" \
         --text "Every trade an owner has made, with who won it." [--href "#/analytics/trades"]
       python3 tools/changelog.py index.html --stamp      (when it goes live)
Entries are dated the day they go LIVE, not the day they were built (owner's call, Dec 25, 2026). A new entry has no date
(shown as "Just added") until --stamp fills in today's date, US Eastern, right before the PR is merged.
Types: new (feature), change (notable change), fix (big correction only). Replaces an existing entry
with the same title that is still undated instead of adding a duplicate.
"""
import argparse, datetime, json, re, sys
from zoneinfo import ZoneInfo
ap = argparse.ArgumentParser()
ap.add_argument('html'); ap.add_argument('--stamp', action='store_true'); ap.add_argument('--type', choices=['new', 'fix', 'change'])
ap.add_argument('--title'); ap.add_argument('--text')
ap.add_argument('--date', default=''); ap.add_argument('--href', default='')
a = ap.parse_args()
if not a.stamp and not (a.type and a.title and a.text): ap.error('--type, --title and --text are required')
x = open(a.html, encoding='utf-8').read()
pat = r'(<script id="changelog-data" type="application/json">)(.*?)(</script>)'
m = re.search(pat, x, re.S)
if not m: sys.exit('STOP: no changelog-data block')
d = json.loads(m.group(2))
if a.stamp:
    day = a.date or datetime.datetime.now(ZoneInfo('America/New_York')).date().isoformat()
    out = {'stamped': [i['h'] for i in d['items'] if not i['d']], 'date': day}
    for i in d['items']: i['d'] = i['d'] or day
else:
    it = dict(d=a.date, t=a.type, h=a.title, b=a.text, href=a.href)
    d['items'] = [it] + [i for i in d['items'] if not (i['d'] == it['d'] and i['h'] == it['h'])]
    out = {'added': it, 'total': len(d['items'])}
d['items'].sort(key=lambda i: i['d'] or '9999', reverse=True)  # stable: undated first, then newest; the newest entry leads its day
blob = json.dumps(d, ensure_ascii=False, indent=0)
x = re.sub(pat, lambda mm: mm.group(1) + blob + mm.group(3), x, count=1, flags=re.S)
open(a.html, 'w', encoding='utf-8').write(x)
print(json.dumps(out, ensure_ascii=False))
