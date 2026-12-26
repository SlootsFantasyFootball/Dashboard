import os
exec(open(os.path.join(os.environ['FO_TOOLS'], 'base.py')).read())
import json
OWNERS = DB['owners']
def opp_of(y, w, o):
    for a, b in SCHED[(y, w)]:
        if a == o: return b
        if b == o: return a
# ---------- 1. start/sit ----------
SS = defaultdict(lambda: dict(act=0, opt=0, g=0, perfect=0, flips=0)); NIGHT = []
for (y, w), games in SCHED.items():
    for a, b in games:
        for o, op in ((a, b), (b, a)):
            L = W[y][w][o]; act = SCORE[(y, w, o)]
            opt, ch = best_lineup([(pid, p or 0) for pid, s, p in L if s != 21], y)
            z = SS[o]; z['act'] += act; z['opt'] += opt; z['g'] += 1
            if opt - act < 0.005: z['perfect'] += 1
            oppsc = SCORE[(y, w, op)]
            lost = act < oppsc
            if lost and opt > oppsc:
                z['flips'] += 1
                starters = {pid for pid, s, p in L if s not in (20, 21)}
                benched = sorted([(p or 0, pid) for pid, s, p in L if pid in ch and pid not in starters], reverse=True)
                NIGHT.append(dict(y=y, w=w, o=o, opp=op, act=act, oppsc=oppsc, opt=opt, left=opt - act, margin=oppsc - act,
                                  benched=[(NAME[pid], round(v, 2)) for v, pid in benched]))
ss = sorted([dict(o=o, grade=z['act'] / z['opt'], left=(z['opt'] - z['act']) / z['g'], flips=z['flips'], perfect=z['perfect'], g=z['g']) for o, z in SS.items() if o in OWNERS], key=lambda r: -r['grade'])
# worst calls: lost games the bench would have won, ranked by smallest losing margin relative to points left (tightest heartbreaks first), plus most points left overall
night_close = sorted(NIGHT, key=lambda r: r['margin'])[:5]
night_big = sorted(NIGHT, key=lambda r: -r['left'])[:5]
most_left = max(((y, w, o, best_lineup([(pid, p or 0) for pid, s, p in W[y][w][o] if s != 21], y)[0] - SCORE[(y, w, o)]) for (y, w, o) in SCORE), key=lambda t: t[3])

# ---------- sources: draft / waiver / trade for every stint ----------
DRAFTED = {y: defaultdict(set) for y in YEARS}
for y in YEARS:
    for p in E[y]['draft']: DRAFTED[y][owner(y, p['t'])].add(p['pid'])
TRADE_IN = defaultdict(list)   # (y, owner, pid) -> weeks
for t in TRADES:
    for o, ps in t['got'].items():
        for pid, n in ps: TRADE_IN[(t['y'], o, pid)].append(t['w'])
def source(y, o, pid, start):
    if start == 1 and pid in DRAFTED[y][o]: return 'draft'
    if any(start - 1 <= tw <= start + 1 for tw in TRADE_IN.get((y, o, pid), [])): return 'trade'
    if pid in DRAFTED[y][o] and not any(pid in {q for q, _, _ in W[y][w2].get(o, [])} for w2 in range(1, start)): return 'draft'   # drafted, first appears late (rare)
    return 'waiver'
STINTS = []
for y in YEARS:
    weeks = sorted(W[y])
    for o in {o for T in W[y].values() for o in T}:
        cur = {}
        for w in weeks:
            here = {pid for pid, s, p in W[y][w].get(o, [])}
            for pid in here:
                if pid not in cur: cur[pid] = dict(y=y, o=o, pid=pid, start=w, end=w)
                else: cur[pid]['end'] = w
            for pid in list(cur):
                if pid not in here: STINTS.append(cur.pop(pid))
        STINTS.extend(cur.values())
for s in STINTS: s['src'] = source(s['y'], s['o'], s['pid'], s['start'])
SRC_OF = {}
for s in STINTS:
    for w in range(s['start'], s['end'] + 1): SRC_OF[(s['y'], w, s['o'], s['pid'])] = s['src']
# starter points by source (regular season)
SP = defaultdict(lambda: defaultdict(float)); CH_SPLIT = {'champ': defaultdict(float), 'other': defaultdict(float)}
champs = {int(y): PO['data'][y]['champion'] for y in PO['data']}
for (y, w, o) in SCORE:
    for pid, s, p in W[y][w][o]:
        if s in (20, 21) or not p: continue
        src = SRC_OF[(y, w, o, pid)]; SP[o][src] += p
        if y in champs: CH_SPLIT['champ' if champs[y] == o else 'other'][src] += p

# ---------- replacement level and waiver value ----------
PTS = {y: {} for y in YEARS}   # PTS[y][(w,pid)] = points while rostered anywhere
for y in YEARS:
    for w, T in W[y].items():
        for o, L in T.items():
            for pid, s, p in L: PTS[y][(w, pid)] = p
N_REPL = {'QB': 12, 'RB': 30, 'WR': 30, 'TE': 14, 'K': 12, 'D/ST': 12}
REPL = {}
for y in YEARS:
    tot = defaultdict(float)
    for (w, pid), p in PTS[y].items():
        if w <= REG[y] and p: tot[pid] += p
    byp = defaultdict(list)
    for pid, v in tot.items(): byp[POS.get(pid)].append(v)
    for p_, L in byp.items():
        L.sort(reverse=True); k = N_REPL.get(p_, 12); REPL[(y, p_)] = (L[k - 1] if len(L) >= k else 0) / REG[y]
# Kickers and D/STs get dropped and re-added all season and scores exist only for weeks someone rostered them, so season totals
# set their replacement level far too low. Theirs is points per game instead: the 12th best with at least 4 games. (Dec 26, 2026)
for y in YEARS:
    for p_ in ('K', 'D/ST'):
        g = defaultdict(list)
        for (w, pid), p in PTS[y].items():
            if w <= REG[y] and p is not None and POS.get(pid) == p_: g[pid].append(p)
        L = sorted((sum(v) / len(v) for v in g.values() if len(v) >= 4), reverse=True)
        if L: REPL[(y, p_)] = L[min(N_REPL[p_], len(L)) - 1]
WV = []
for s in STINTS:
    if s['src'] != 'waiver' or POS.get(s['pid']) in ('K', 'D/ST'): continue
    y, o, pid = s['y'], s['o'], s['pid']; r = REPL[(y, POS[pid])]; v = 0; wk = 0; raw = 0
    for w in range(s['start'], min(s['end'], REG[y]) + 1):
        e = [x for x in W[y][w][o] if x[0] == pid]
        if e and e[0][1] not in (20, 21): v += (e[0][2] or 0) - r; wk += 1; raw += e[0][2] or 0
    WV.append(dict(y=y, o=o, n=NAME[pid], pos=POS[pid], start=s['start'], vor=max(0, v), started=wk, raw=raw, champ=champs.get(y) == o))
WV.sort(key=lambda r: -r['vor'])
WTOT = defaultdict(float)
for r in WV: WTOT[r['o']] += r['vor']

R = dict(startsit=ss, night_close=night_close, night_big=night_big, most_left=most_left,
         sources={o: dict(v) for o, v in SP.items()}, champ_split={k: dict(v) for k, v in CH_SPLIT.items()},
         waiver_top=WV[:12], waiver_tot=dict(WTOT))
json.dump(R, open(os.path.join(os.environ['FO_WORK'], 'res_skill.json'), 'w'), indent=1, default=str)
json.dump(dict(stints=STINTS), open(os.path.join(os.environ['FO_WORK'], 'stints.json'), 'w'))
json.dump({f'{y}|{p}': v for (y, p), v in REPL.items()}, open(os.path.join(os.environ['FO_WORK'], 'repl.json'), 'w'))
