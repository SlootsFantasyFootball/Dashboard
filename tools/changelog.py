#!/usr/bin/env python3
"""Add an entry to the site's "What's new" panel (changelog-data block in index.html), newest first.

Only new features and notable changes go in (no data refreshes or small fixes).
Usage: python3 tools/changelog.py index.html --type new --title "Owner pages: trade log" \
         --text "Every trade an owner has made, with who won it." [--date 2026-12-15] [--href "#/analytics/trades"]
Types: new (feature), change (notable change), fix (big correction only). Replaces an existing entry
with the same date and title instead of adding a duplicate.
"""
import argparse, datetime, json, re, sys
ap = argparse.ArgumentParser()
ap.add_argument('html'); ap.add_argument('--type', required=True, choices=['new', 'fix', 'change'])
ap.add_argument('--title', required=True); ap.add_argument('--text', required=True)
ap.add_argument('--date', default=datetime.date.today().isoformat()); ap.add_argument('--href', default='')
a = ap.parse_args()
x = open(a.html, encoding='utf-8').read()
pat = r'(<script id="changelog-data" type="application/json">)(.*?)(</script>)'
m = re.search(pat, x, re.S)
if not m: sys.exit('STOP: no changelog-data block')
d = json.loads(m.group(2))
it = dict(d=a.date, t=a.type, h=a.title, b=a.text, href=a.href)
d['items'] = [i for i in d['items'] if not (i['d'] == it['d'] and i['h'] == it['h'])]
d['items'].append(it)
d['items'].sort(key=lambda i: i['d'], reverse=True)  # stable: same-day entries keep their order, new one last of its day
# put the new entry first among same-day entries
same = [i for i in d['items'] if i['d'] == it['d']]
if len(same) > 1:
    rest = [i for i in d['items'] if i['d'] != it['d']]
    same = [it] + [i for i in same if i is not it]
    d['items'] = sorted(rest + same, key=lambda i: i['d'], reverse=True)
    # sorted is stable, so `same` keeps the new entry on top
blob = json.dumps(d, ensure_ascii=False, indent=0)
x = re.sub(pat, lambda mm: mm.group(1) + blob + mm.group(3), x, count=1, flags=re.S)
open(a.html, 'w', encoding='utf-8').write(x)
print(json.dumps({'added': it, 'total': len(d['items'])}))
