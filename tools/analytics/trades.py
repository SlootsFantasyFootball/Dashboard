import os
exec(open(os.path.join(os.environ['FO_TOOLS'], 'base.py')).read())
import json, copy
OWNERS = DB['owners']
PTS = {y: {} for y in YEARS}; PRJ = {y: {} for y in YEARS}
for y in YEARS:
    for w, T in E[y]['weeks'].items():
        for t, L in T.items():
            for e in L: PTS[y][(int(w), e[0])] = e[2]; PRJ[y][(int(w), e[0])] = e[3]
FIRSTPJ = {y: {} for y in YEARS}
for y in YEARS:
    for (w, pid) in sorted(PTS[y]):
        if pid not in FIRSTPJ[y] and PLAYED[y].get((w, pid)): FIRSTPJ[y][pid] = PRJ[y].get((w, pid)) or 0
def avg_to_date(y, w, pid):
    v = [PTS[y][(k, pid)] or 0 for k in range(1, w) if PLAYED[y].get((k, pid))]
    if v: return sum(v) / len(v)
    return FIRSTPJ[y].get(pid, 0)   # hasn't played yet: ESPN's projection for his first game
# waiver-level player: average weekly points of non-K/DST players while on a roster after being added in-season (approx.)
WAIVER_LVL = {}
for y in YEARS:
    v = [p for (w, pid), p in PTS[y].items() if p and POS.get(pid) in ('RB', 'WR', 'TE')]
    v.sort(); WAIVER_LVL[y] = v[int(len(v) * 0.30)] if v else 5.0   # ~30th percentile of rostered skill-player weeks
DUMMY = -1
def pick_score(y, w, roster):
    """No-hindsight lineup: choose by average to date among players who played that week; score their actual points.
       roster: list of pids (DUMMY entries = waiver-level flex player)."""
    cand, actual = [], {}
    el = dict(ELIG); dn = 0
    for pid in roster:
        if pid == DUMMY:
            dn += 1; key = -1000 - dn; el[key] = {2, 4, 23}; cand.append((key, WAIVER_LVL[y])); actual[key] = WAIVER_LVL[y]; continue
        p = PTS[y].get((w, pid))
        if not PLAYED[y].get((w, pid)): continue          # bye or no game: unavailable
        cand.append((pid, avg_to_date(y, w, pid) + abs(pid) % 1000 * 1e-9))   # tiny id-based tiebreak, same as the What if engine
        actual[pid] = p or 0
    _, ch = best_lineup(cand, y, el)
    return sum(actual[c] for c in ch)
ROS = {y: {w: {o: [pid for pid, s, p in L] for o, L in T.items()} for w, T in W[y].items()} for y in YEARS}
def undo(y, trades, ros):
    """Return rosters with the given trades undone (latest first), sizes balanced to the real rosters."""
    nt = {w: {o: list(L) for o, L in T.items()} for w, T in ros.items()}
    for t in sorted(trades, key=lambda t: -t['w']):
        owners_ = list(t['got'])
        for A in owners_:
            B = [o for o in owners_ if o != A][0]
            for pid, n in t['got'][A]:
                for w in nt:
                    if w >= t['w'] and pid in nt[w].get(A, []):
                        nt[w][A].remove(pid); nt[w].setdefault(B, []).append(pid)
    for w in nt:
        for o in nt[w]:
            real = len(ros[w].get(o, [])); d = len(nt[w][o]) - real
            if d > 0:   # too many: drop the least useful bench bodies (lowest average to date)
                nt[w][o].sort(key=lambda pid: avg_to_date(y, w, pid) if pid != DUMMY else WAIVER_LVL[y]); nt[w][o] = nt[w][o][d:]
            elif d < 0: nt[w][o] += [DUMMY] * (-d)
    return nt
def season_scores(y, ros_alt, teams_trades=None):
    """Real score + (no-hindsight lineup on alternate roster - same on real roster), every week with games."""
    S = {}
    for w in W[y]:
        for o in W[y][w]:
            real = SCORE.get((y, w, o))
            if real is None: real = sum(p or 0 for pid, s, p in W[y][w][o] if s not in (20, 21))
            if ros_alt[w].get(o) == ROS[y][w].get(o): S[(w, o)] = real
            else: S[(w, o)] = real + pick_score(y, w, ros_alt[w][o]) - pick_score(y, w, ROS[y][w][o])
    return S
def replay(y, S):
    reg = REG[y]; rec = defaultdict(lambda: [0, 0, 0.0])
    for w in range(1, reg + 1):
        for a, b in SCHED[(y, w)]:
            sa, sb = S[(w, a)], S[(w, b)]
            rec[a][2] += sa; rec[b][2] += sb
            if sa >= sb: rec[a][0] += 1; rec[b][1] += 1
            else: rec[b][0] += 1; rec[a][1] += 1
    if y == 2018:   # 2018 tiebreaker was head-to-head among the tied teams, then points
        h2h = defaultdict(int)
        for w in range(1, reg + 1):
            for a, b in SCHED[(y, w)]:
                h2h[(a, b) if S[(w, a)] >= S[(w, b)] else (b, a)] += 1
        def key(o):
            tied = [t for t in rec if rec[t][0] == rec[o][0]]
            return (-rec[o][0], -sum(h2h[(o, t)] for t in tied), -rec[o][2])
        order = sorted(rec, key=key)
    else: order = sorted(rec, key=lambda o: (-rec[o][0], -rec[o][2]))
    if y <= 2019:   # 4 teams, two-week rounds, 1v4 and 2v3
        seeds = order[:4]; wk = [reg + 1, reg + 2]; fk = [reg + 3, reg + 4]
        two = lambda o, ws: sum(S[(w, o)] for w in ws)
        real = [(g['a'], g['b']) for g in PO['data'][str(y)]['tracks'][0]['rounds'][0]['games']]
        if {t for pr in real for t in pr} == set(seeds): pairs = real          # same field: keep the real pairings (2018 seeding isn't record-based)
        else: pairs = [(seeds[0], seeds[3]), (seeds[1], seeds[2])]
        f1 = pairs[0][0] if two(pairs[0][0], wk) >= two(pairs[0][1], wk) else pairs[0][1]
        f2 = pairs[1][0] if two(pairs[1][0], wk) >= two(pairs[1][1], wk) else pairs[1][1]
        champ = f1 if two(f1, fk) >= two(f2, fk) else f2
        return dict(rec=rec, field=seeds, champ=champ, runner=f2 if champ == f1 else f1)
    seeds = order[:6]; w1, w2, w3 = reg + 1, reg + 2, reg + 3
    g = lambda a, b, w: a if S[(w, a)] >= S[(w, b)] else b
    q36 = g(seeds[2], seeds[5], w1); q45 = g(seeds[3], seeds[4], w1)
    s1 = g(seeds[0], q45, w2); s2 = g(seeds[1], q36, w2)
    champ = g(s1, s2, w3)
    return dict(rec=rec, field=seeds, champ=champ, runner=s2 if champ == s1 else s1)

if __name__ == '__main__':
    # validation: no trades undone must reproduce the real playoff fields and champions
    for y in [y for y in YEARS if y != CUR]:
        S = season_scores(y, ROS[y]); r = replay(y, S); d = PO['data'][str(y)]
        real_field = set()
        for g in d['tracks'][0]['rounds'][0]['games']:
            for k in ('a', 'b', 'bye'):
                if g.get(k): real_field.add(g[k])
        print(y, 'field ok' if set(r['field']) == real_field else f"FIELD MISMATCH {r['field']} vs {real_field}",
              '| champ', r['champ'], 'real', d['champion'], '| runner', r['runner'], 'real', d['runnerUp'])

def run_all():
    out = {'champs': [], 'per': [], 'records': {}}
    for y in YEARS:
        tr = [t for t in TRADES if t['y'] == y]
        real = replay(y, season_scores(y, ROS[y])) if y != CUR else None
        nt = undo(y, tr, ROS[y]); S = season_scores(y, nt)
        if y != CUR:
            r = replay(y, S)
            out['champs'].append(dict(y=y, real=real['champ'], nt=r['champ'], real_field=real['field'], nt_field=r['field'],
                                      real_rec={o: v[:2] for o, v in real['rec'].items()}, nt_rec={o: v[:2] for o, v in r['rec'].items()}))
        else:
            rec = defaultdict(lambda: [0, 0])
            for w in range(1, REG[y] + 1):
                for a, b in SCHED[(y, w)]:
                    wnr, lsr = (a, b) if S[(w, a)] >= S[(w, b)] else (b, a); rec[wnr][0] += 1; rec[lsr][1] += 1
            out['records'][y] = dict(rec)
        for t in tr:   # each trade on its own: gain = real lineup points minus points with only this trade undone (regular season)
            alt = undo(y, [t], ROS[y]); g = {}
            for o in t['got']:
                g[o] = sum(pick_score(y, w, ROS[y][w][o]) - pick_score(y, w, alt[w][o]) for w in range(t['w'], REG[y] + 1) if alt[w].get(o) != ROS[y][w].get(o))
            out['per'].append(dict(y=y, w=t['w'], got={o: [n for _, n in ps] for o, ps in t['got'].items()}, gain=g))
    return out
if __name__ == '__main__':
    R = run_all(); json.dump(R, open(os.path.join(os.environ['FO_WORK'], 'res_trades.json'), 'w'), indent=1)
    for c in R['champs']: print(c['y'], 'real', c['real'], '| no trades', c['nt'], '' if c['real'] == c['nt'] else '  <-- changes', '| field in:', set(c['nt_field']) - set(c['real_field']), 'out:', set(c['real_field']) - set(c['nt_field']))
    tot = defaultdict(float); n = defaultdict(int)
    for p in R['per']:
        for o, v in p['gain'].items(): tot[o] += v; n[o] += 1
    for o in sorted(tot, key=lambda o: -tot[o] / n[o]): print(f'  {o:9} {tot[o] / n[o]:+6.1f}/trade  {n[o]:2} trades  {tot[o]:+5.0f} net')
    ps = sorted(R['per'], key=lambda p: -abs(list(p['gain'].values())[0] - list(p['gain'].values())[1]))
    for p in ps[:5]: print('  ', p['y'], 'wk', p['w'], {o: round(v) for o, v in p['gain'].items()}, p['got'])
