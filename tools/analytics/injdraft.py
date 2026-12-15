import os
exec(open(os.path.join(os.environ['FO_TOOLS'], 'base.py')).read())
import json, statistics as st
REPLJ = json.load(open(os.path.join(os.environ['FO_WORK'], 'repl.json'))); REPL = {(int(k.split('|')[0]), k.split('|')[1]): v for k, v in REPLJ.items()}
OWNERS = DB['owners']
PTS = {y: {} for y in YEARS}
for y in YEARS:
    for w, T in W[y].items():
        for o, L in T.items():
            for pid, s, p in L: PTS[y][(w, pid)] = p
def played(y, w, pid): return PTS[y].get((w, pid)) is not None
# healthy average per player-season (regular-season weeks he played while rostered)
HAVG = {}
for y in YEARS:
    acc = defaultdict(list)
    for (w, pid), p in PTS[y].items():
        if w <= REG[y] and PLAYED[y].get((w, pid)): acc[pid].append(p or 0)   # healthy average: weeks he played
    for pid, L in acc.items(): HAVG[(y, pid)] = sum(L) / len(L)
# non-injury absences (from the earlier review): name, season, weeks (None = whole season)
EXCL = [('Josh Jacobs', 2026, range(1, 7)), ('Chris Rodriguez Jr.', 2026, range(14, 15)), ('DeAndre Hopkins', 2022, range(1, 7)), ('Rashee Rice', 2025, range(1, 7)),
        ('Calvin Ridley', 2021, None), ('Alvin Kamara', 2023, range(1, 4)), ('Kareem Hunt', 2018, range(12, 18)),
        ('Kareem Hunt', 2019, range(1, 9)), ('Antonio Brown', 2021, range(12, 18)), ('Lamar Jackson', 2020, range(12, 13)),
        ('Josh Gordon', 2018, None), ('Mark Ingram II', 2018, range(1, 5)), ('Mark Ingram', 2018, range(1, 5)), ('Jameson Williams', 2024, None)]
def excluded(y, w, pid):
    n = NAME.get(pid, '')
    return any(n == en and y == ey and (ew is None or w in ew) for en, ey, ew in EXCL)
def is_miss(y, w, pid):
    if POS.get(pid) not in ('QB', 'RB', 'WR', 'TE'): return False
    if PLAYED[y].get((w, pid)) or PTS[y].get((w, pid)): return False   # had game stats: played (mid-game injuries count as played)
    if w in BYE[y].get(PRO[y].get(pid), set()): return False
    if (y, pid) not in HAVG or excluded(y, w, pid): return False
    return True
INJ = defaultdict(float); INJ_SEASON = defaultdict(float); INJ_PLAYER = defaultdict(float); RAW = defaultdict(float); GM = defaultdict(int)
for (y, w, o) in SCORE:
    L = W[y][w][o]
    base = [(pid, p or 0) for pid, s, p in L]
    miss = [pid for pid, s, p in L if is_miss(y, w, pid)]
    if not miss: continue
    b0, _ = best_lineup([(pid, v) for pid, v in base if not (pid in miss)] , y)
    full = [(pid, HAVG[(y, pid)] if pid in miss else v) for pid, v in base]
    b1, _ = best_lineup(full, y)
    INJ[o] += b1 - b0; INJ_SEASON[(y, o)] += b1 - b0
    for pid in miss:
        RAW[o] += HAVG[(y, pid)]; GM[o] += 1
        one = [(q, HAVG[(y, q)] if q == pid else v) for q, v in base if q == pid or q not in miss]
        INJ_PLAYER[(y, o, pid)] += best_lineup(one, y)[0] - b0
# ---------- draft: drafted-team grade ----------
DGRADE = defaultdict(list); DSEASON = {}
for y in [y for y in YEARS if y != CUR]:
    picks = defaultdict(list)
    for p in E[y]['draft']: picks[owner(y, p['t'])].append(p['pid'])
    wk = defaultdict(list)
    for w in range(1, REG[y] + 1):
        sc = {o: best_lineup([(pid, PTS[y].get((w, pid))) for pid in ps], y)[0] for o, ps in picks.items()}
        avg = sum(sc.values()) / len(sc)
        for o, v in sc.items(): wk[o].append(v - avg)
    sea = {o: sum(v) / len(v) for o, v in wk.items()}
    rk = {o: i + 1 for i, o in enumerate(sorted(sea, key=lambda o: -sea[o]))}
    for o, v in sea.items(): DGRADE[o].append(v); DSEASON[(y, o)] = (v, rk[o])
dteam = sorted([(o, sum(v) / len(v)) for o, v in DGRADE.items() if o in OWNERS], key=lambda r: -r[1])
# ---------- per-pick value vs slot ----------
PICKS = []
for y in [y for y in YEARS if y != CUR]:
    for p in E[y]['draft']:
        pid = p['pid']; pos = POS.get(pid); r = REPL.get((y, pos), 0)
        tot = sum((PTS[y].get((w, pid)) or 0) for w in range(1, REG[y] + 1))
        gp = sum(1 for w in range(1, REG[y] + 1) if played(y, w, pid))
        hv = HAVG.get((y, pid)); hppg = max(0, (hv - r)) if hv is not None else 0
        PICKS.append(dict(y=y, o=owner(y, p['t']), r=p['r'], ov=p['o'], pid=pid, n=NAME.get(pid), pos=pos, pts=tot, gp=gp,
                          val=max(0, tot - r * REG[y]), hval=hppg))
def smooth(key):
    by = defaultdict(list)
    for p in PICKS: by[p['ov']].append(p[key])
    raw = {k: sum(v) / len(v) for k, v in by.items()}
    return {k: sum(raw[j] for j in range(max(1, k - 6), min(192, k + 6) + 1)) / len(range(max(1, k - 6), min(192, k + 6) + 1)) for k in raw}
EXP, HEXP = smooth('val'), smooth('hval')
for p in PICKS: p['above'] = p['val'] - EXP[p['ov']]; p['habove'] = p['hval'] - HEXP[p['ov']]
H = defaultdict(lambda: defaultdict(float))
for p in PICKS: H[p['o']][p['y']] += p['habove']
dhealthy = sorted([(o, sum(v.values()) / len(v)) for o, v in H.items() if o in OWNERS], key=lambda r: -r[1])
rounds = []
for rd in range(1, 17):
    L = [p for p in PICKS if p['r'] == rd]; rounds.append((rd, sum(p['above'] > 0 for p in L) / len(L)))
early = {pos: (sum(p['above'] > 0 for p in L) / len(L), len(L)) for pos in ('RB', 'WR', 'QB', 'TE') for L in [[p for p in PICKS if p['r'] <= 3 and p['pos'] == pos]] if L}
# draft rank vs title
champs = {int(y): PO['data'][y]['champion'] for y in PO['data']}
champ_rank = {y: DSEASON.get((y, c), (None, None))[1] for y, c in champs.items()}
R = dict(inj=sorted(((o, v) for o, v in INJ.items() if o in OWNERS), key=lambda r: -r[1]),
         inj_raw=dict(RAW), inj_games=dict(GM),
         inj_season=sorted([(y, o, v) for (y, o), v in INJ_SEASON.items()], key=lambda r: -r[2])[:6],
         inj_player=sorted([(y, o, NAME.get(pid), v) for (y, o, pid), v in INJ_PLAYER.items()], key=lambda r: -r[3])[:10],
         dteam=dteam, dseason={f'{y}|{o}': v for (y, o), v in DSEASON.items()}, dhealthy=dhealthy,
         steals=sorted(PICKS, key=lambda p: -p['above'])[:8], busts=sorted(PICKS, key=lambda p: p['above'])[:8],
         rounds=rounds, early=early, champ_rank=champ_rank)
json.dump(R, open(os.path.join(os.environ['FO_WORK'], 'res_injdraft.json'), 'w'), indent=1, default=str)
