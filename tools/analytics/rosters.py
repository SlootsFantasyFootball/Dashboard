"""Season rosters for the owners page: every draft pick and the last roster of each season, with what happened to each player.
Writes <FO_WORK>/roster_data.json and puts it into index.html's roster-data block. Run by run.sh.

{thru: [season, week of the last roster], pl: [[name, pos], ...], r: {"year|owner": {
   d: [[round, overall pick, player, NFL team in week 1, starts, points as a starter, status, keeper 0/1], ...],
        status: 0 on the last roster | ["d", last week on the roster (0 = never)] | ["t", week, new owner]
   e: [[player, NFL team in the last week, "S" starter / "B" bench / "I" IR, starts, points as a starter, source], ...],
        source: ["r", round] drafted | ["w", first week] waivers or free agency | ["t", week, old owner]
   x: [[player, NFL team in his last week here, starts, points as a starter, source, exit (same as status)], ...]
        started at least once but neither drafted by this owner nor on the last roster
   t: all points scored by starters}}}
Points and starts are for that owner only, playoff weeks included, finished weeks only."""
import os, sys
exec(open(os.path.join(os.environ['FO_TOOLS'], 'skill.py')).read().split('SRC_OF = {}')[0])
done = {y: max(W[y]) for y in YEARS}
if _IP.get('season') in done: done[_IP['season']] = max(_IP.get('thruWeek') or 0, _IP.get('shotgunThru') or 0)
last = {y: max(W[y]) for y in YEARS}
exec(open(os.path.join(os.environ['FO_TOOLS'], 'nfl_teams.py')).read())
DRAFT = blk('draft-data'); DR = DRAFT['data']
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
            d.append([p['r'], p['o'], P(NAME.get(pid) or c.get('name') or 'Unknown player', pos), nfl_team(y, pid, 1), st[pid], round(pt[pid], 1), status, int(bool(p.get('keeper')))])
        e = []
        for pid, s in fin.items():
            z = [q for q in mine if q['pid'] == pid][-1]
            if z['src'] == 'draft': src = ['r', rnd.get(pid)]
            else:
                src = ['w', z['start']]
                for q in own_:
                    tw = swap(y, q, o, pid, z['start']) if q != o else None
                    if tw: src = ['t', tw, q]
            e.append([P(NAME.get(pid, 'Unknown player'), POS.get(pid) or ''), nfl_team(y, pid, last[y]), 'I' if s == 21 else 'B' if s == 20 else 'S', st[pid], round(pt[pid], 1), src, s])
        so = {0: 0, 2: 1, 4: 2, 6: 3, 23: 4, 16: 5, 17: 6}; po = {'QB': 0, 'RB': 1, 'WR': 2, 'TE': 3, 'D/ST': 5, 'K': 6}
        e.sort(key=lambda r: ('SBI'.index(r[2]), so.get(r[6], 9) if r[2] == 'S' else po.get(pl[r[0]][1], 9), -r[4]))
        for r in e: r.pop()
        x_ = []; dp = set(rnd)
        for pid in st:
            if pid in dp or pid in fin: continue
            z = [q for q in mine if q['pid'] == pid]; src, out_ = ['w', z[0]['start']], ['d', z[-1]['end']]
            for q in own_:
                if q == o: continue
                a = swap(y, q, o, pid, z[0]['start']) if z[0]['src'] == 'trade' else None; b = swap(y, o, q, pid, z[-1]['end'] + 1)
                if a: src = ['t', a, q]
                if b: out_ = ['t', b, q]
            x_.append([P(NAME.get(pid, 'Unknown player'), POS.get(pid) or ''), nfl_team(y, pid, z[-1]['end']), st[pid], round(pt[pid], 1), src, out_])
        x_.sort(key=lambda r: -r[3])
        R[f'{y}|{o}'] = dict(d=sorted(d, key=lambda r: r[1]), e=e, x=x_, t=round(tot, 1))
out = json.dumps(dict(thru=[max(YEARS), last[max(YEARS)]], pl=pl, r=R), separators=(',', ':'), ensure_ascii=True).replace('</', '<\\/')
open(f'{HERE}/roster_data.json', 'w').write(out)
html = os.environ['SITE_HTML']; x = open(html, encoding='utf-8').read()
tag = '<script id="roster-data" type="application/json">'
if tag in x: x = re.sub(re.escape(tag) + r'.*?(</script>)', lambda m: tag + out + m.group(1), x, count=1, flags=re.S)
else:
    a = '<script id="changelog-data"'; assert x.count(a) == 1; x = x.replace(a, tag + out + '</script>\n' + a)
# Draft Board: the NFL team each pick was on in week 1 of that season
fixed = []
for y in YEARS:
    pid = {p['o']: p['pid'] for p in E[y]['draft']}
    for row in DR.get(str(y), {}).get('rounds', []):
        for c in row:
            t = nfl_team(y, pid[c['pk']], 1)
            if NAME.get(pid[c['pk']]) and t and c.get('nfl') != t: fixed.append((y, c['name'], c.get('nfl'), t)); c['nfl'] = t
if fixed:
    m = re.search(r'(<script id="draft-data"[^>]*>)(.*?)(</script>)', x, re.S)
    x = x[:m.start(2)] + json.dumps(DRAFT) + x[m.end(2):]
print('draft board teams corrected:', len(fixed), dict(Counter(f[0] for f in fixed))); json.dump(fixed, open(f'{HERE}/draft_fixed.json', 'w'))
open(html, 'w', encoding='utf-8').write(x)
srcs = Counter(r[5][0] for v in R.values() for r in v['e']); sts = Counter(r[6][0] if r[6] else 'kept' for v in R.values() for r in v['d'])
print('rosters:', len(R), 'owner-seasons', len(out) // 1024, 'KB', dict(srcs), dict(sts), 'unknown', sum(1 for n, _ in pl if n.startswith('Unknown')))
# self-checks: 16 picks each, and each owner's starters add up to his real regular-season scores
bad = [k for k, v in R.items() if len(v['d']) != 16]
for k, v in R.items():   # everyone who started adds up to the owner's total
    s = {r[0]: r[4] for r in v['e']}; s.update({r[2]: r[5] for r in v['d']}); s.update({r[0]: r[3] for r in v['x']})
    if abs(sum(s.values()) - v['t']) > 1.5: bad.append((k, 'everyone', round(sum(s.values()), 1), v['t']))
for y in YEARS:
    for o in sorted({k.split('|')[1] for k in R if k.startswith(str(y))}):
        a = sum(p or 0 for w in range(1, REG[y] + 1) for _, s, p in W[y][w].get(o, []) if s not in (20, 21)); b = sum(SCORE[(y, w, o)] for w in range(1, REG[y] + 1) if (y, w, o) in SCORE)
        if abs(a - b) > 0.6: bad.append((y, o, round(a, 1), round(b, 1)))
if bad: sys.exit(f'STOP: roster check failed {bad[:6]}')
print('roster checks OK')
