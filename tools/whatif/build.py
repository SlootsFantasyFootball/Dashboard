"""Build data/whatif.json for the Analytics "What if" section.

Usage (same environment as tools/analytics/run.sh):
  FO_TOOLS=tools/analytics FO_WORK=<dir with d/espn_*.json> SITE_HTML=index.html FO_SEASON=2026 \
    python3 -I tools/whatif/build.py data/whatif.json

Contents (compact arrays, see tools/whatif/README.md):
  players  [[espnId, name, pos, eligibleSlotMask], ...]   (index = player number used everywhere below)
  seasons  {year: {reg, pt, slots, thru, wk: {week: {owner: [[p, slot, pts|null, played 0/1], ...]}},
                   bye: {p: week}, havg: {p: avg}, inj: [[owner, p, [weeks missed]], ...]}}
  trades   [[year, week, ownerA, [p...A gets], ownerB, [p...B gets], vetoed 0/1, siteIndex], ...]
"""
import os, sys, json
exec(open(os.path.join(os.environ['FO_TOOLS'], 'base.py')).read())
TH = blk('trade-data')

# non-injury absences: keep in sync with EXCL in tools/analytics/injdraft.py
EXCL = [('Josh Jacobs', 2026, range(1, 7)), ('DeAndre Hopkins', 2022, range(1, 7)), ('Rashee Rice', 2025, range(1, 7)),
        ('Calvin Ridley', 2021, None), ('Alvin Kamara', 2023, range(1, 4)), ('Kareem Hunt', 2018, range(12, 18)),
        ('Kareem Hunt', 2019, range(1, 9)), ('Antonio Brown', 2021, range(12, 18)), ('Lamar Jackson', 2020, range(12, 13)),
        ('Josh Gordon', 2018, None), ('Mark Ingram II', 2018, range(1, 5)), ('Mark Ingram', 2018, range(1, 5)), ('Jameson Williams', 2024, None)]
def excluded(y, w, pid):
    n = NAME.get(pid, '')
    return any(n == en and y == ey and (ew is None or w in ew) for en, ey, ew in EXCL)

IP = DB.get('inProgress') or {}
pidx, players = {}, []
def P(pid):
    if pid not in pidx:
        mask = 0
        for s in ELIG.get(pid, ()):
            if isinstance(s, int) and 0 <= s < 31: mask |= 1 << s
        pidx[pid] = len(players); players.append([pid, NAME.get(pid, str(pid)), POS.get(pid) or '', mask])
    return pidx[pid]

seasons = {}
for y in YEARS:
    weeks = sorted(W[y])
    thru = IP.get('thruWeek') if IP.get('season') == y else max(weeks)
    weeks = [w for w in weeks if w <= thru]
    wk = {}
    pts = {}
    for w in weeks:
        wk[w] = {}
        for o, L in W[y][w].items():
            row = []
            for pid, s, p in L:
                pl = 1 if PLAYED[y].get((w, pid)) else 0
                row.append([P(pid), s, None if p is None else round(p, 2), pl])
                pts[(w, pid)] = (p, pl)
            wk[w][o] = row
    # healthy average: regular-season weeks played
    acc = defaultdict(list)
    for (w, pid), (p, pl) in pts.items():
        if w <= REG[y] and pl: acc[pid].append(p or 0)
    havg = {pid: sum(v) / len(v) for pid, v in acc.items()}
    bye = {}
    for w in weeks:
        for o, L in W[y][w].items():
            for pid, s, p in L:
                b = BYE[y].get(PRO[y].get(pid), set())
                if b: bye[P(pid)] = next(iter(b))
    # injuries: weeks a QB/RB/WR/TE missed while on an owner's roster (byes and non-injury absences left out).
    # If he was dropped while hurt and nobody rostered him again that season, the rest of the season counts too.
    inj = []
    on = defaultdict(set)   # (owner, pid) -> weeks rostered
    anywhere = defaultdict(set)
    for w in weeks:
        for o, L in W[y][w].items():
            for pid, s, p in L: on[(o, pid)].add(w); anywhere[pid].add(w)
    for (o, pid), ws in on.items():
        if POS.get(pid) not in ('QB', 'RB', 'WR', 'TE') or pid not in havg or havg[pid] < 4: continue
        b = BYE[y].get(PRO[y].get(pid), set())
        def miss(w): return not pts.get((w, pid), (None, 0))[1] and not (pts.get((w, pid), (None, 0))[0]) and w not in b and not excluded(y, w, pid)
        mw = [w for w in sorted(ws) if miss(w)]
        if not mw: continue
        last = max(ws)
        if miss(last) and not [w for w in anywhere[pid] if w > last]:
            mw += [w for w in weeks if w > last and w not in b and not excluded(y, w, pid)]
        # skip a lone missed week at the very start (pre-season injury, never healthy while rostered by him)
        if not any(pts.get((w, pid), (None, 0))[1] for w in anywhere[pid]): continue
        inj.append([o, P(pid), mw])
    seasons[y] = dict(reg=REG[y] if y != IP.get('season') else E[y]['settings']['regWeeks'], pt=E[y]['settings']['playoffTeams'],
                      slots=_SL[y], thru=thru, wk=wk, bye=bye, havg={P(p): round(v, 3) for p, v in havg.items()}, inj=inj)

# trades: the site's Trade History list (players matched by name within that season) + the vetoed 2022 deal
def find(y, name):
    cands = [pid for pid, v in E[y]['players'].items() if v.get('n') == name]
    if not cands:  # rostered under a slightly different name
        cands = [pid for pid, v in E[y]['players'].items() if v.get('n') and v['n'].replace('.', '').replace(' Jr', '').replace(' III', '').replace(' II', '') == name.replace('.', '').replace(' Jr', '').replace(' III', '').replace(' II', '')]
    return int(cands[0]) if cands else None
trades, missing = [], []
for ys, L in TH['data'].items():
    y = int(ys)
    if y not in E: continue
    for i, t in enumerate(L):
        sides = []
        for o, ps in t['got'].items():
            ids = []
            for p in ps:
                pid = find(y, p['n'])
                if pid is None: missing.append((y, t['w'], p['n']))
                else: ids.append(P(pid))
            sides.append((o, ids))
        if len(sides) == 2: trades.append([y, t['w'], sides[0][0], sides[0][1], sides[1][0], sides[1][1], 0, i])
# vetoed: ESPN TRADE_PROPOSAL canceled in a week with several TRADE_VETO votes (only 2022 week 9 qualifies)
for y in YEARS:
    votes = Counter(t['w'] for t in E[y]['tx'] if t['type'] == 'TRADE_VETO')
    for t in E[y]['tx']:
        if t['type'] == 'TRADE_PROPOSAL' and t.get('status') == 'CANCELED' and votes.get(t['w'], 0) >= 4:
            got = defaultdict(list)
            for it in t['items']:
                if it['to'] > 0: got[owner(y, it['to'])].append(P(it['pid']))
            if len(got) == 2:
                (a, pa), (b, pb) = got.items()
                trades.append([y, t['w'] + 1, a, pa, b, pb, 1, -1])   # would have cleared review after that week started
if missing: print('trade players not found:', missing, file=sys.stderr)
out = dict(v=1, built=IP, players=players, seasons=seasons, trades=trades)
s = json.dumps(out, separators=(',', ':'))
open(sys.argv[1], 'w').write(s)
print('whatif.json', len(s), 'bytes;', len(players), 'players;', len(trades), 'trades;', sum(len(v['inj']) for v in seasons.values()), 'injury cases')
