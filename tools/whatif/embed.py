"""Put tools/whatif/{ui.css,engine.js,ui.js} into index.html (between WHATIF markers; safe to re-run).
   python3 tools/whatif/embed.py index.html [--inline data/whatif.json out.html]   (--inline: self-contained preview copy)"""
import sys, re, os, base64
H = sys.argv[1]; D = os.path.dirname(os.path.abspath(__file__))
x = open(H, encoding='utf-8').read()
css = open(f'{D}/ui.css').read(); js = open(f'{D}/engine.js').read() + '\n' + open(f'{D}/ui.js').read()
def put(x, start, end, body, anchor):
    blk = f'{start}\n{body.strip()}\n{end}'
    if start in x: return re.sub(re.escape(start) + r'.*?' + re.escape(end), lambda m: blk, x, flags=re.S)
    assert x.count(anchor) == 1, anchor
    return x.replace(anchor, blk + '\n' + anchor)
x = put(x, '/* WHATIF-CSS-START */', '/* WHATIF-CSS-END */', css, '/* ---------- HOME: alive ---------- */')
x = put(x, '/* WHATIF-JS-START */', '/* WHATIF-JS-END */', js, 'function hmCutLine(){')
if '--inline' in sys.argv:
    i = sys.argv.index('--inline'); data = open(sys.argv[i + 1]).read(); out = sys.argv[i + 2]
    x2 = x.replace('<script id="changelog-data"', f'<script id="wi-data" type="application/json">{data}</script>\n<script id="changelog-data"', 1)
    badge = os.path.join(os.path.dirname(os.path.abspath(H)), 'icons/badge.webp')   # home page badge, so a preview file opened on its own shows it
    if os.path.exists(badge): x2 = x2.replace('src="icons/badge.webp"', 'src="data:image/webp;base64,' + base64.b64encode(open(badge, 'rb').read()).decode() + '"')
    open(out, 'w', encoding='utf-8').write(x2); print('wrote', out)
open(H, 'w', encoding='utf-8').write(x); print('embedded into', H)
