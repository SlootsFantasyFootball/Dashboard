import os
"""Build the compact Front-office data block for the Analytics tab from the ESPN history analyses."""
exec(open(os.path.join(os.environ['FO_TOOLS'], 'skill.py')).read())          # start/sit, sources, waiver (+ base)
SK = dict(SS=SS)
exec(open(os.path.join(os.environ['FO_TOOLS'], 'injdraft.py')).read().split('R = dict(inj=')[0])   # injuries + draft
import json
r1 = lambda v: round(v, 1); r2 = lambda v: round(v, 2)
OW = DB['owners']
# ---- start/sit per owner-season ----
ss = defaultdict(lambda: [0.0, 0.0, 0, 0, 0])   # act, opt, games, perfect, flips
CALLS = defaultdict(list)   # per owner-season: weeks with points left on the bench
for (y, w), games in SCHED.items():
    for a, b in games:
        for o, op in ((a, b), (b, a)):
            L = W[y][w][o]; act = SCORE[(y, w, o)]
            opt, _ = best_lineup([(pid, p or 0) for pid, s, p in L if s != 21], y)
            z = ss[(y, o)]; z[0] += act; z[1] += opt; z[2] += 1
            if opt - act < 0.005: z[3] += 1
            if act < SCORE[(y, w, op)] < opt: z[4] += 1
            if opt - act >= 0.5:
                st_ = {pid for pid, sl, p in L if sl not in (20, 21)}; chs = set(_)
                pts = {pid: (p or 0) for pid, sl, p in L}
                out_ = sorted([pid for pid in st_ if pid not in chs], key=lambda q: -pts[q])
                in_ = sorted([pid for pid in chs if pid not in st_], key=lambda q: -pts[q])
                CALLS[(y, o)].append([w, r1(opt - act), r2(act), r2(SCORE[(y, w, op)]), op, 1 if act > SCORE[(y, w, op)] else 0,
                                      1 if act < SCORE[(y, w, op)] < opt else 0,
                                      [[NAME.get(q), POS.get(q), r1(pts[q])] for q in out_], [[NAME.get(q), POS.get(q), r1(pts[q])] for q in in_]])
calls = {f'{y}|{o}': [r[:7] + [r[7][:4], r[8][:4]] for r in sorted(v, key=lambda r: -r[1])[:3]] for (y, o), v in CALLS.items()}
startsit = {f'{y}|{o}': [r2(z[0]), r2(z[1]), z[2], z[3], z[4]] for (y, o), z in ss.items()}
night = sorted(NIGHT, key=lambda r: -r['left'])[:60]
night = [dict(y=r['y'], w=r['w'], o=r['o'], opp=r['opp'], a=r2(r['act']), b=r2(r['oppsc']), left=r1(r['left']), bench=[[n, r1(p)] for n, p in r['benched'][:2]]) for r in night]
# ---- roster sources per owner-season + waiver list ----
src = defaultdict(lambda: defaultdict(float))
for (y, w, o) in SCORE:
    for pid, s, p in W[y][w][o]:
        if s in (20, 21) or not p: continue
        src[(y, o)][SRC_OF[(y, w, o, pid)]] += p
sources = {f'{y}|{o}': [r1(v.get('draft', 0)), r1(v.get('waiver', 0)), r1(v.get('trade', 0))] for (y, o), v in src.items()}
waiver = [dict(y=r['y'], o=r['o'], n=r['n'], pos=r['pos'], wk=r['start'], v=r1(r['vor']), t=1 if r['champ'] else 0) for r in WV[:200]]
# ---- injuries per owner-season ----
inj = {}
games = defaultdict(int); tops = defaultdict(lambda: defaultdict(float))
for (y, w, o) in SCORE:
    for pid, s, p in W[y][w][o]:
        if is_miss(y, w, pid): games[(y, o)] += 1
    games[(y, o)] += len(GHOST.get((y, w, o), []))   # weeks out after he dropped them hurt
for (y, o, pid), v in INJ_PLAYER.items(): tops[(y, o)][NAME.get(pid)] += v
for (y, o), v in INJ_SEASON.items():
    t = sorted(tops[(y, o)].items(), key=lambda x: -x[1])[:2]
    inj[f'{y}|{o}'] = [r1(v), games[(y, o)], [[n, r1(x)] for n, x in t if x >= 0.5]]
for (y, w, o) in SCORE:
    inj.setdefault(f'{y}|{o}', [0, 0, []])

# ---- injury detail: per owner-season log + week strips for the costliest ----
MW = defaultdict(list)
for (y, w, o) in SCORE:
    for pid, s_, p in W[y][w][o]:
        if is_miss(y, w, pid): MW[(y, o, pid)].append(w)
    for pid in GHOST.get((y, w, o), []): MW[(y, o, pid)].append(w)
for (y, w, o, pid) in PARTIAL: MW[(y, o, pid)].append(w)   # the injury game
for k in MW: MW[k] = sorted(set(MW[k]))
injlog = defaultdict(list)
for (y, o, pid), wks in MW.items():
    v = INJ_PLAYER.get((y, o, pid), 0)
    if v < 1: continue
    injlog[f'{y}|{o}'].append([NAME.get(pid), POS.get(pid), r1(v), wks])
for k in injlog: injlog[k].sort(key=lambda r: -r[2])
def strip(y, o, pid):
    out = []
    for w in range(1, REG[y] + 1):
        on = any(q == pid for q, _, _ in W[y].get(w, {}).get(o, []))
        if pid in GHOST.get((y, w, o), ()): out.append('x')          # out after being dropped hurt
        elif not on: out.append(None)
        elif is_miss(y, w, pid): out.append('x')
        elif w in bye_weeks(y, pid) and not PTS[y].get((w, pid)): out.append('b')
        else: out.append(r1(PTS[y].get((w, pid)) or 0))
    return out
PIDN = {}
for (y, o, pid) in INJ_PLAYER: PIDN[(y, o, NAME.get(pid))] = pid
costly = [[y, o, NAME.get(pid), r1(v), POS.get(pid), r1(HV(y, pid)), strip(y, o, pid)] for (y, o, pid), v in sorted(INJ_PLAYER.items(), key=lambda kv: -kv[1])[:40]]
# ---- draft ----
HS = {}
for y in [y for y in YEARS if y != CUR]:
    vals = {o: H[o][y] for o in H if y in H[o]}
    rk = {o: i + 1 for i, o in enumerate(sorted(vals, key=lambda o: -vals[o]))}
    for o, v in vals.items(): HS[f'{y}|{o}'] = [r2(v), rk[o]]
dteam = {f'{y}|{o}': [r2(v), rk] for (y, o), (v, rk) in DSEASON.items()}
DP = defaultdict(list)
for y in YEARS:
    for p in E[y]['draft']: DP[owner(y, p['t'])].append((y, p['r'], POS.get(p['pid']) or '?', NAME.get(p['pid'])))
tend = {}
for o in OW:
    L = DP[o]; drafts = sorted({y for y, *_ in L}); early = [pos for y, r, pos, n in L if r <= 4]
    def first(pos):
        r = [min([rr for yy, rr, pp, _ in L if yy == y and pp == pos] or [99]) for y in drafts]; r = [x for x in r if x < 99]
        return r1(sum(r) / len(r)) if r else None
    grid = []
    for rd in range(1, 17):
        c = Counter(pos for y, r, pos, n in L if r == rd); p_, k = c.most_common(1)[0]; grid.append([p_, k, sum(c.values())])
    tend[o] = dict(e=[r2(early.count(p) / len(early)) for p in ('RB', 'WR', 'QB', 'TE')], qb=first('QB'), te=first('TE'), k=first('K'), d=first('D/ST'), g=grid, n=len(drafts))
ek = min(((r, y, o, n) for o in OW for y, r, pos, n in DP[o] if pos == 'K')); ed = min(((r, y, o, n) for o in OW for y, r, pos, n in DP[o] if pos == 'D/ST'))
# ---- trades (from the replay) ----
T = json.load(open(os.path.join(os.environ['FO_WORK'], 'res_trades.json')))
trades = [dict(y=p['y'], w=p['w'], got=p['got'], g={o: r1(v) for o, v in p['gain'].items()}) for p in T['per']]
# ---- franchise players + best games ----
FR = defaultdict(lambda: defaultdict(lambda: dict(wk=0, st=0.0, seasons=set())))
BEST = []
for y in YEARS:
    for w in range(1, REG[y] + 1):
        for o, L in W[y][w].items():
            for pid, s, p in L:
                if POS.get(pid) in ('K', 'D/ST'): continue
                z = FR[o][pid]; z['wk'] += 1; z['seasons'].add(y)
                if s not in (20, 21) and p: z['st'] += p
# best single games: playoffs included, once the week is finished
for y in YEARS:
    for w, T in W[y].items():
        if _IP.get('season') == y and w > _IP.get('thruWeek', 0): continue
        for o, L in T.items():
            for pid, s, p in L:
                if s not in (20, 21) and p and POS.get(pid) not in ('K', 'D/ST'): BEST.append((p, y, w, o, NAME.get(pid), POS.get(pid)))
fr = {o: [[NAME.get(pid), POS.get(pid), z['wk'], sorted(z['seasons']), r1(z['st'])] for pid, z in sorted(FR[o].items(), key=lambda kv: (-kv[1]['wk'], -kv[1]['st']))[:10]] for o in OW}
BEST.sort(reverse=True)
best = [[r2(p), y, w, o, n, pos] for p, y, w, o, n, pos in BEST[:15]]
bestpos = {P_: [[r2(p), y, w, o, n, pos] for p, y, w, o, n, pos in [b for b in BEST if b[5] == P_][:10]] for P_ in ('QB', 'RB', 'WR', 'TE')}


# ---- shotgun history: every week since 2019, lowest three scores (the tally on the owners page is the authority) ----
NOSHOT = {(2022, 17)}   # no shotgun awarded that week
ipc = DB.get('inProgress') or {}
shot = []
for y in [y for y in YEARS if y >= 2019]:
    thru_y = (ipc.get('shotgunThru') or ipc.get('thruWeek')) if y == ipc.get('season') else 99
    for w in sorted(int(k) for k in E[y]['weeks']):
        if w > thru_y: continue
        off = {}
        if not (y == 2019 and w > 13):   # 2019 playoffs were two-week matchups: score each NFL week from lineups
            for m in E[y]['schedule']:
                if m['w'] == w and m.get('win') not in (None, 'UNDECIDED'):
                    off[m['h']] = m['hs']
                    if m.get('a'): off[m['a']] = m['as']
        sc = sorted((off.get(int(t), round(sum((r[2] or 0) for r in rows if r[1] not in (20, 21)), 2)), owner(y, t)) for t, rows in E[y]['weeks'][str(w)].items())
        if len(sc) < 12: continue
        shot.append([y, w, 1 if w <= E[y]['settings']['regWeeks'] else 0, 0 if (y, w) in NOSHOT else 1, [[o, r2(v)] for v, o in sc[:3]]])


# ---- draft detail: every pick, value vs slot when healthy ----
picks = defaultdict(list)
for p in sorted(PICKS, key=lambda p: p['ov']):
    picks[f"{p['y']}|{p['o']}"].append([p['r'], p['n'], p['pos'] or '?', r1(p['habove']), p['gp']])
for p in sorted(E[CUR]['draft'], key=lambda p: p['o']):
    picks[f"{CUR}|{owner(CUR, p['t'])}"].append([p['r'], NAME.get(p['pid']), POS.get(p['pid']) or '?', None, None])
# ---- roster detail: starting points per player per owner-season, by source ----
rp = defaultdict(lambda: defaultdict(lambda: defaultdict(float)))
rw = defaultdict(lambda: defaultdict(int))
for (y, w, o) in SCORE:
    for pid, s_, p in W[y][w][o]:
        if s_ in (20, 21) or p is None: continue
        rp[(y, o)][pid][SRC_OF[(y, w, o, pid)]] += p or 0; rw[(y, o)][pid] += 1
rdet = {}
for (y, o), D in rp.items():
    L = []
    for pid, by in D.items():
        tot = sum(by.values())
        src = max(by, key=by.get)
        L.append([NAME.get(pid), POS.get(pid) or '?', 'dwt'['draft waiver trade'.split().index(src)], r1(tot), rw[(y, o)][pid]])
    L.sort(key=lambda r: -r[3]); rdet[f'{y}|{o}'] = L
OUT = dict(shot=shot, calls=calls, bestpos=bestpos, injlog=injlog, picks=picks, rdet=rdet, thru=[CUR, REG[CUR]], startsit=startsit, night=night, sources=sources, waiver=waiver, inj=inj, costly=costly,
           dteam=dteam, dhealthy=HS, tend=tend, ek=list(ek), ed=list(ed), trades=trades, fr=fr, best=best)
s = json.dumps(OUT, separators=(',', ':'), ensure_ascii=True)
open(os.path.join(os.environ['FO_WORK'], 'fo_data.json'), 'w').write(s)
print('bytes', len(s))
