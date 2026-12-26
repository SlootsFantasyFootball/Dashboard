"""Build data/whatif.json for the Analytics "What if" section.

Usage (same environment as tools/analytics/run.sh):
  FO_TOOLS=tools/analytics FO_WORK=<dir with d/espn_*.json> SITE_HTML=index.html FO_SEASON=2026 \
    python3 -I tools/whatif/build.py data/whatif.json

Contents (compact arrays, see tools/whatif/README.md):
  players  [[espnId, name, pos, eligibleSlotMask], ...]   (index = player number used everywhere below)
  seasons  {year: {reg, pt, slots, thru, wk: {week: {owner: [[p, slot, pts|null, played 0/1], ...]}},
                   bye: {p: week}, pj: {p: projection for his first game}, wl: waiver-level points, havg: {p: avg}, inj: [[owner, p, [weeks missed]], ...]}}
  trades   [[year, week, ownerA, [p...A gets], ownerB, [p...B gets], vetoed 0/1, siteIndex], ...]
"""
import os, sys, json
exec(open(os.path.join(os.environ['FO_TOOLS'], 'base.py')).read())
TH = blk('trade-data')

exec(open(os.path.join(os.environ['FO_TOOLS'], 'injrule.py')).read())   # EXCL, is_miss, HV, CASES (shared with the injury log)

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
    # healthy value: healthy games blended with ESPN's projections (injrule.HV), same as the injury log
    havg = {pid: HV(y, pid) for (yy, pid) in HAVG if yy == y}
    bye = {}
    for w in weeks:
        for o, L in W[y][w].items():
            for pid, s, p in L:
                b = bye_weeks(y, pid)
                if b: bye[P(pid)] = min(b)
    # injuries: weeks a QB/RB/WR/TE missed while on an owner's roster (byes and non-injury absences left out), plus,
    # if the owner dropped him hurt, his injury game and the weeks he stayed out after the drop (injrule.CASES).
    inj = []
    on = defaultdict(set)   # (owner, pid) -> weeks rostered
    anywhere = defaultdict(set)
    for w in weeks:
        for o, L in W[y][w].items():
            for pid, s, p in L: on[(o, pid)].add(w); anywhere[pid].add(w)
    extra = defaultdict(set)
    for c in CASES:
        if c['y'] != y: continue
        extra[(c['o'], c['pid'])].update(w for w in c['weeks'] if w <= thru)
        if c['partial']: extra[(c['o'], c['pid'])].add(c['drop'])
    for (o, pid), ws in on.items():
        if POS.get(pid) not in INJ_POS or havg.get(pid) is None or havg[pid] < 4: continue
        mw = sorted({w for w in ws if is_miss(y, w, pid)} | extra.get((o, pid), set()))
        if not mw: continue
        if not any(pts.get((w, pid), (None, 0))[1] for w in anywhere[pid]): continue   # never healthy that season
        inj.append([o, P(pid), mw])
    # lineup choices before a player's first game use ESPN's projection for that week; freed roster spots count as a waiver-level
    # player (30th percentile of rostered RB/WR/TE weeks). Both the same as tools/analytics/trades.py.
    pj = {}
    for pid in {pid for w in weeks for L in W[y][w].values() for pid, _, _ in L}:
        w = min((w for w in weeks if PLAYED[y].get((w, pid))), default=None)
        if w and PROJ[y].get((w, pid)): pj[P(pid)] = round(PROJ[y][(w, pid)], 2)
    sk = sorted(p for (w, pid), p in PTS[y].items() if p and POS.get(pid) in ('RB', 'WR', 'TE'))
    wl = sk[int(len(sk) * 0.30)] if sk else 5.0
    seasons[y] = dict(pj=pj, wl=round(wl, 2), reg=REG[y] if y != IP.get('season') else E[y]['settings']['regWeeks'], pt=E[y]['settings']['playoffTeams'],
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
