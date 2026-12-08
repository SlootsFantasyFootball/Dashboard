#!/usr/bin/env python3
"""Put a freshly built fo_data.json into index.html's fo-data block. Usage: apply_fo.py <index.html> <fo_data.json>"""
import json, re, sys
html, data = sys.argv[1], sys.argv[2]
x = open(html, encoding='utf-8').read(); d = open(data, encoding='utf-8').read()
json.loads(d)  # must be valid JSON
pat = r'(<script id="fo-data" type="application/json">).*?(</script>)'
if len(re.findall(pat, x, re.S)) != 1: sys.exit('STOP: expected exactly one fo-data block')
old = json.loads(re.search(r'<script id="fo-data" type="application/json">(.*?)</script>', x, re.S).group(1))
x = re.sub(pat, lambda m: m.group(1) + d + m.group(2), x, count=1, flags=re.S)
open(html, 'w', encoding='utf-8').write(x)
new = json.loads(d)
print(json.dumps({'thruBefore': old.get('thru'), 'thruAfter': new.get('thru'), 'bytes': len(d)}))
