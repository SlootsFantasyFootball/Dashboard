# Shared injury rules for the Analytics injury log (injdraft.py / build_an.py) and What if → Injuries (tools/whatif/build.py).
# exec() this after base.py. Needs d/gamelogs_<year>.json next to d/espn_<year>.json (saved by the ESPN history workflow);
# without them only weeks missed while rostered count, as before.
#
# What counts as an injury cost for an owner:
#  1. Weeks a QB/RB/WR/TE on his roster had no game (byes and the non-injury absences in EXCL left out).
#  2. Dropped while hurt: he played for this owner, then was dropped right after a week he missed or scored under half
#     his average, and he played no NFL game for at least 2 of his team's games. Each later week he's out is charged to
#     this owner, until he plays again in the NFL, another owner picks him up, or the regular season ends.
#     The injury game itself counts too (his healthy value instead of what he scored).
#  3. Healthy value: his average in healthy games (injury games left out), blended with ESPN's weekly projections for
#     those games so a short sample doesn't decide it: (n x average + 3 x projection average) / (n + 3).
import json as _json, os as _os

# non-injury absences (suspensions, exempt list, personal leave, COVID list, releases, benchings): name, season, weeks (None = whole season)
EXCL = [('Josh Jacobs', 2026, range(1, 7)), ('Chris Rodriguez Jr.', 2026, range(14, 15)), ('DeAndre Hopkins', 2022, range(1, 7)), ('Rashee Rice', 2025, range(1, 7)),
        ('Calvin Ridley', 2021, None), ('Alvin Kamara', 2023, range(1, 4)), ('Kareem Hunt', 2018, range(12, 18)),
        ('Kareem Hunt', 2019, range(1, 9)), ('Antonio Brown', 2021, range(12, 18)), ('Lamar Jackson', 2020, range(12, 13)), ('Aaron Rodgers', 2021, range(9, 10)),
        ('Josh Gordon', 2018, None), ('Mark Ingram II', 2018, range(1, 5)), ('Mark Ingram', 2018, range(1, 5)), ('Jameson Williams', 2024, None),
        # dropped and not playing, but not hurt (reviewed Dec 19, 2026)
        ('Ryan Fitzpatrick', 2018, None), ('Antonio Brown', 2019, None), ('Henry Ruggs III', 2021, None), ('Trey Lance', 2021, None),
        ('Melvin Gordon III', 2022, None), ('Eno Benjamin', 2022, None), ('Emanuel Wilson', 2026, None)]
def excluded(y, w, pid):
    n = NAME.get(pid, '')
    return any(n == en and y == ey and (ew is None or w in ew) for en, ey, ew in EXCL)

INJ_POS = ('QB', 'RB', 'WR', 'TE')
GL = {}
for _y in YEARS:
    _f = _os.path.join(_os.environ['FO_WORK'], 'd', f'gamelogs_{_y}.json')
    GL[_y] = {int(k): set(v) for k, v in _json.load(open(_f)).items()} if _os.path.exists(_f) else None
PTS = {y: {} for y in YEARS}; PROJ = {y: {} for y in YEARS}
for _y in YEARS:
    for _w, _T in E[_y]['weeks'].items():
        for _t, _L in _T.items():
            for _e in _L:
                PTS[_y][(int(_w), _e[0])] = _e[2]; PROJ[_y][(int(_w), _e[0])] = _e[3] if len(_e) > 3 else None
ROSTER = defaultdict(dict)   # (y, pid) -> {week: owner}
for _y in YEARS:
    for _w, _T in W[_y].items():
        for _o, _L in _T.items():
            for _pid, _s, _p in _L: ROSTER[(_y, _pid)][_w] = _o
_bye = bye_weeks   # base.py

# ---- dropped-while-hurt cases ----
CASES = []   # dict(y, o, pid, drop, weeks=[charged weeks after the drop], partial=injury game counts)
INJG = set()   # (y, week, pid) injury games left out of the healthy average
for _y in YEARS:
    if GL[_y] is None: continue
    for (_yy, _pid), _wk in ROSTER.items():
        if _yy != _y or POS.get(_pid) not in INJ_POS or _pid not in GL[_y]: continue
        _stints = defaultdict(list)
        for _w, _o in _wk.items():
            if _w <= REG[_y]: _stints[_o].append(_w)
        for _o, _ws in _stints.items():
            _L = max(_ws)
            if _L >= REG[_y] or (_L + 1) in _wk: continue                      # still rostered (by anyone) the next week
            if not any(PLAYED[_y].get((w, _pid)) for w in _ws): continue          # never played for this owner (picked up already hurt)
            _before = [PTS[_y].get((w, _pid)) or 0 for w in sorted(_wk) if w < _L and PLAYED[_y].get((w, _pid))]
            if not _before: continue
            _avg = sum(_before) / len(_before)
            _lp, _lpl = PTS[_y].get((_L, _pid)), PLAYED[_y].get((_L, _pid))
            if _lpl and (_lp or 0) >= 0.5 * _avg: continue                     # last game was normal: not dropped because hurt
            _nxt = min([w for w in GL[_y][_pid] if w > _L], default=None)
            _end = min((_nxt - 1) if _nxt else REG[_y], REG[_y])
            _out = [w for w in range(_L + 1, _end + 1) if w not in _bye(_y, _pid)]
            if len(_out) < 2: continue
            _weeks = []
            for w in _out:
                if w in _wk: break                                                # someone else picked him up
                if not excluded(_y, w, _pid): _weeks.append(w)
            _partial = bool(_lpl) and not excluded(_y, _L, _pid)
            if _partial: INJG.add((_y, _L, _pid))
            if _weeks or _partial: CASES.append(dict(y=_y, o=_o, pid=_pid, drop=_L, weeks=_weeks, partial=_partial))

# ---- healthy value ----
HAVG = {}; HN = {}; HPROJ = {}
for _y in YEARS:
    _acc = defaultdict(list); _pj = defaultdict(list)
    for (_w, _pid), _p in PTS[_y].items():
        if _w <= REG[_y] and PLAYED[_y].get((_w, _pid)) and (_y, _w, _pid) not in INJG:
            _acc[_pid].append(_p or 0)
            if PROJ[_y].get((_w, _pid)) is not None: _pj[_pid].append(PROJ[_y][(_w, _pid)])
    for _pid, _L in _acc.items():
        HAVG[(_y, _pid)] = sum(_L) / len(_L); HN[(_y, _pid)] = len(_L)
        if _pj[_pid]: HPROJ[(_y, _pid)] = sum(_pj[_pid]) / len(_pj[_pid])
BLEND_K = 3
def HV(y, pid):
    """Healthy value per game: healthy average blended with ESPN's projections for those games."""
    a = HAVG.get((y, pid))
    if a is None: return None
    pr = HPROJ.get((y, pid))
    if pr is None: return a
    n = HN[(y, pid)]; return (n * a + BLEND_K * pr) / (n + BLEND_K)

def is_miss(y, w, pid):
    """A rostered QB/RB/WR/TE with no game that week (byes and non-injury absences left out)."""
    if POS.get(pid) not in INJ_POS: return False
    if PLAYED[y].get((w, pid)) or PTS[y].get((w, pid)): return False
    if w in _bye(y, pid): return False
    if (y, pid) not in HAVG or excluded(y, w, pid): return False
    return True
GHOST = defaultdict(list)   # (y, w, owner) -> players charged to that owner after he dropped them hurt
PARTIAL = set()             # (y, w, owner, pid) injury games
for _c in CASES:
    for _w in _c['weeks']: GHOST[(_c['y'], _w, _c['o'])].append(_c['pid'])
    if _c['partial']: PARTIAL.add((_c['y'], _c['drop'], _c['o'], _c['pid']))
def charged(y, w, o, pid):
    """True if this owner is charged for this player in this week (missed while rostered, or after dropping him hurt)."""
    if pid in GHOST.get((y, w, o), ()): return True
    return pid in [q for q, _, _ in W[y].get(w, {}).get(o, [])] and is_miss(y, w, pid)
