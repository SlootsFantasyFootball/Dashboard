"""Season rosters for the owners page: every draft pick and the last roster of each season, with what happened to each player.
Writes <FO_WORK>/roster_data.json and puts it into index.html's roster-data block. Run by run.sh.

{thru: [season, week of the last roster], pl: [[name, pos], ...], r: {"year|owner": {
   d: [[round, overall pick, player, starts, points as a starter, status, keeper 0/1], ...],
        status: 0 on the last roster | ["d", last week on the roster (0 = never)] | ["t", week, new owner]
   e: [[player, "S" starter / "B" bench / "I" IR, starts, points as a starter, source], ...],
        source: ["r", round] drafted | ["w", first week] waivers or free agency | ["t", week, old owner]
   t: all points scored by starters}}}
Points and starts are for that owner only, playoff weeks included, finished weeks only."""
import os, sys
exec(open(os.path.join(os.environ['FO_TOOLS'], 'skill.py')).read().split('SRC_OF = {}')[0])
done = {y: max(W[y]) for y in YEARS}
if _IP.get('season') in done: done[_IP['season']] = max(_IP.get('thruWeek') or 0, _IP.get('shotgunThru') or 0)
last = {y: max(W[y]) for y in YEARS}
DR = blk('draft-data')['data']   # only for names ESPN no longer returns; its NFL teams are players' current ones, so teams are left out
pl, ix = [], {}
def P(n, pos):
    if (n, pos) not in ix: ix[(n, pos)] = len(pl); pl.append([n, pos])
    return ix[(n, pos)]
def swap(y, a, b, pid, w):   # traded from a to b around week w
    for t in TRADES:
        if t['y'] == y and a in t['got'] and b != a and abs(t['w'] - w) <= 1 and any(q == pid for q, _ in t['got'].get(b, [])): return t['w']
R = {}
for y in YEARS:
    site = {c['pk']: c for row in DR.get(str(y), {}).get('rounds', []) for c in row}
    own_ = sorted({o for T in W[y].values() for o in T})
    for o in own_:
        st, pt, tot = Counter(), Counter(), 0
        for w in W[y]:
            if w > done[y]: continue
            for pid, s, p in W[y][w].get(o, []):
                if s not in (20, 21): st[pid] += 1; pt[pid] += p or 0; tot += p or 0
        fin = {pid: s for pid, s, p in W[y][last[y]].get(o, [])}
        mine = sorted([s for s in STINTS if s['y'] == y and s['o'] == o], key=lambda s: s['start'])
        rnd = {}; d = []
        for p in E[y]['draft']:
            if owner(y, p['t']) != o: continue
            pid = p['pid']; c = site.get(p['o'], {}); rnd[pid] = p['r']
            if pid in fin: status = 0
            else:
                end = max([s['end'] for s in mine if s['pid'] == pid], default=0); to = None
                for q in own_:
                    tw = swap(y, o, q, pid, end + 1) if q != o else None
                    if tw: to = ['t', tw, q]
                status = to or ['d', end]
            pos = POS.get(pid) or c.get('pos') or ''
            d.append([p['r'], p['o'], P(NAME.get(pid) or c.get('name') or 'Unknown player', pos), st[pid], round(pt[pid], 1), status, int(bool(p.get('keeper')))])
        e = []
        for pid, s in fin.items():
            z = [q for q in mine if q['pid'] == pid][-1]
            if z['src'] == 'draft': src = ['r', rnd.get(pid)]
            else:
                src = ['w', z['start']]
                for q in own_:
                    tw = swap(y, q, o, pid, z['start']) if q != o else None
                    if tw: src = ['t', tw, q]
            e.append([P(NAME.get(pid, 'Unknown player'), POS.get(pid) or ''), 'I' if s == 21 else 'B' if s == 20 else 'S', st[pid], round(pt[pid], 1), src, s])
        so = {0: 0, 2: 1, 4: 2, 6: 3, 23: 4, 16: 5, 17: 6}; po = {'QB': 0, 'RB': 1, 'WR': 2, 'TE': 3, 'D/ST': 5, 'K': 6}
        e.sort(key=lambda r: ('SBI'.index(r[1]), so.get(r[5], 9) if r[1] == 'S' else po.get(pl[r[0]][1], 9), -r[3]))
        for r in e: r.pop()
        R[f'{y}|{o}'] = dict(d=sorted(d, key=lambda r: r[1]), e=e, t=round(tot, 1))
out = json.dumps(dict(thru=[max(YEARS), last[max(YEARS)]], pl=pl, r=R), separators=(',', ':'), ensure_ascii=True).replace('</', '<\\/')
open(f'{HERE}/roster_data.json', 'w').write(out)
html = os.environ['SITE_HTML']; x = open(html, encoding='utf-8').read()
tag = '<script id="roster-data" type="application/json">'
if tag in x: x = re.sub(re.escape(tag) + r'.*?(</script>)', lambda m: tag + out + m.group(1), x, count=1, flags=re.S)
else:
    a = '<script id="changelog-data"'; assert x.count(a) == 1; x = x.replace(a, tag + out + '</script>\n' + a)
open(html, 'w', encoding='utf-8').write(x)
srcs = Counter(r[4][0] for v in R.values() for r in v['e']); sts = Counter(r[5][0] if r[5] else 'kept' for v in R.values() for r in v['d'])
print('rosters:', len(R), 'owner-seasons', len(out) // 1024, 'KB', dict(srcs), dict(sts), 'unknown', sum(1 for n, _ in pl if n.startswith('Unknown')))
# self-checks: 16 picks each, and each owner's starters add up to his real regular-season scores
bad = [k for k, v in R.items() if len(v['d']) != 16]
for y in YEARS:
    for o in sorted({k.split('|')[1] for k in R if k.startswith(str(y))}):
        a = sum(p or 0 for w in range(1, REG[y] + 1) for _, s, p in W[y][w].get(o, []) if s not in (20, 21)); b = sum(SCORE[(y, w, o)] for w in range(1, REG[y] + 1) if (y, w, o) in SCORE)
        if abs(a - b) > 0.6: bad.append((y, o, round(a, 1), round(b, 1)))
if bad: sys.exit(f'STOP: roster check failed {bad[:6]}')
print('roster checks OK')
