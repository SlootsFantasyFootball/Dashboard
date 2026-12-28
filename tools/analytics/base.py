import os
import json, re
from collections import defaultdict, Counter
HERE = os.environ['FO_WORK']
_x = open(os.environ['SITE_HTML'], encoding='utf-8').read()
def blk(k): return json.loads(re.search(r'id="%s"[^>]*>(.*?)</script>' % k, _x, re.S).group(1))
DB, PO, TH = blk('league-data'), blk('playoff-data'), blk('trade-data')
OWN = {1:'Brad',2:'Justin',3:'Arnold',4:'Shears',5:'Luke',6:'Bryan',7:'Kyle',8:'Harrison',9:'Conor',10:'Chris M',11:'Chris B',12:'Zane'}
def owner(y, t): t = int(t); return 'Andrew' if (y == 2018 and t == 5) else OWN[t]
CUR = int(os.environ.get('FO_SEASON', '2026')); YEARS = list(range(2018, CUR + 1))
E = {y: json.load(open(f'{HERE}/d/espn_{y}.json')) for y in YEARS}
for _y in YEARS: E[_y]['weeks'] = {w: T for w, T in E[_y]['weeks'].items() if int(w) <= 17}   # the league ends by NFL week 17; ESPN rolls on to 18
REG = {y: max(g['w'] for g in DB['games'] if g['s'] == y) for y in YEARS}   # completed regular-season weeks on the site
PLAYERS = {}
for y in YEARS:
    for k, v in E[y]['players'].items():
        if v.get('n'): PLAYERS[int(k)] = v
NAME = {pid: v['n'] for pid, v in PLAYERS.items()}
_OCC = defaultdict(set)
POS = {pid: v.get('pos') for pid, v in PLAYERS.items()}
ELIG = {pid: set(v.get('el') or []) for pid, v in PLAYERS.items()}
# weekly rosters: W[y][w][owner] = list of (pid, slot, pts or None)
W = {}
for y in YEARS:
    W[y] = {}
    for w, T in E[y]['weeks'].items():
        W[y][int(w)] = {owner(y, t): [(e[0], e[1], e[2]) for e in L] for t, L in T.items()}
for _y in YEARS:
    for _T in W[_y].values():
        for _L in _T.values():
            for _p, _s, _ in _L:
                if _s not in (20, 21): _OCC[_p].add(_s)
for _p, _ss in _OCC.items(): ELIG.setdefault(_p, set()).update(_ss)
PLAYED = {y: {} for y in YEARS}   # PLAYED[y][(w,pid)] = had any game stats that week (a D/ST plays every week but its bye, even when it scores 0)
for y in YEARS:
    for w, T in E[y]['weeks'].items():
        for t, L in T.items():
            for e in L: PLAYED[y][(int(w), e[0])] = (e[2] is not None) if POS.get(e[0]) == 'D/ST' else (e[7] or 0) > 1 if len(e) > 7 and e[7] is not None else (e[2] not in (None, 0))   # stat-entry count: 0 (2019+) or 1 (2018) = no game
SLOTS = {y: {int(k): v for k, v in E[y]['settings']['slots'].items() if v and int(k) not in (20, 21)} for y in YEARS}
# real game scores and schedule (regular season) from the site
SCORE = {}; SCHED = defaultdict(list)
for g in DB['games']:
    SCORE[(g['s'], g['w'], g['win'])] = g['ws']; SCORE[(g['s'], g['w'], g['lose'])] = g['ls']
    SCHED[(g['s'], g['w'])].append((g['win'], g['lose']))

import numpy as np
from scipy.optimize import linear_sum_assignment
_SL = {y: [s for s, n in sorted(SLOTS[y].items()) for _ in range(n)] for y in YEARS}
def best_lineup(players, y, elig=None):
    """players: list of (pid, value). Exact best lineup (assignment problem). Returns (total, chosen pids)."""
    elig = elig or ELIG
    ps = [(pid, v) for pid, v in players if v is not None]
    if not ps: return 0.0, []
    sl = _SL[y]; M = np.full((len(ps), len(sl)), 0.0)
    ok = np.zeros((len(ps), len(sl)), bool)
    for i, (pid, v) in enumerate(ps):
        e = elig.get(pid, ())
        for j, s in enumerate(sl):
            if s in e: M[i, j] = -(v + 1000.0); ok[i, j] = True   # filling a slot always wins; then maximize points (negatives count)
    r, c = linear_sum_assignment(M)
    tot = 0.0; ch = []
    for i, j in zip(r, c):
        if ok[i, j]: tot += ps[i][1]; ch.append(ps[i][0])
    return tot, ch

# Bye weeks, per player. ESPN gives no score at all (None) for a bye and 0 for an inactive player, so a rostered player's own blank
# week is his bye. (Checked against published 2026 byes: 146 of 147 match.) Players off a roster in their bye week use their NFL
# team's bye: the week most of that team's rostered players were blank.
PRO = {y: {int(k): v.get('pro') for k, v in E[y]['players'].items()} for y in YEARS}
_IP = DB.get('inProgress') or {}
BLANK = defaultdict(set)   # (y, pid) -> weeks with no score, weeks still being played left out
for y in YEARS:
    _thru = _IP.get('thruWeek') if _IP.get('season') == y else 99
    for w, T in W[y].items():
        if w > _thru: continue
        for L in T.values():
            for pid, s, p in L:
                if p is None: BLANK[(y, pid)].add(w)
_vote = defaultdict(Counter)
for (y, pid), ws in BLANK.items():
    if len(ws) == 1 and PRO[y].get(pid): _vote[(y, PRO[y][pid])].update(ws)
TEAM_BYE = {}
for k, c in _vote.items():
    w, n = c.most_common(1)[0]
    if n >= 2 and n / sum(c.values()) >= 0.6: TEAM_BYE[k] = w
def bye_weeks(y, pid):
    if BLANK.get((y, pid)): return BLANK[(y, pid)]
    b = TEAM_BYE.get((y, PRO[y].get(pid)))
    return {b} if b and not PLAYED[y].get((b, pid)) else set()

# trades from the site's verified Trade History, with player ids
_SUF = re.compile(r'\s+(Jr\.?|Sr\.?|II|III|IV)$')
def _norm(n): return _SUF.sub('', (n or '').replace('.', '').strip()).lower().replace("'", '')
_ALIAS = {'marquise brown': 'hollywood brown'}
def _pid(y, name, owner_hint=None):
    cands = [pid for pid, n in NAME.items() if n == name]
    if not cands:
        k = _ALIAS.get(_norm(name), _norm(name)); cands = [pid for pid, n in NAME.items() if _norm(n) == k]
    if len(cands) == 1: return cands[0]
    if not cands:
        alt = name.replace(' D/ST', ' D/ST')
        cands = [pid for pid, n in NAME.items() if n and (n.replace('.', '') == name.replace('.', '') or n.split(' Jr')[0] == name.split(' Jr')[0])]
        if len(cands) == 1: return cands[0]
    # prefer one rostered that season
    ros = {p for w in W[y].values() for L in w.values() for p, _, _ in L}
    c2 = [c for c in cands if c in ros]
    return c2[0] if c2 else (cands[0] if cands else None)
TRADES = []
for ys, L in TH['data'].items():
    y = int(ys)
    for t in L:
        got = {o: [(_pid(y, p['n']), p['n']) for p in ps] for o, ps in t['got'].items()}
        TRADES.append({'y': y, 'w': t['w'], 'got': got})
