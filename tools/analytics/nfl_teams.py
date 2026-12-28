"""Which NFL team each player was on, by season and week (ESPN only returns a player's current team).
Source: nflverse weekly rosters (github.com/nflverse/nflverse-data, release "weekly_rosters"), matched by ESPN id.
nfl_teams.json: {season: {espn id: [[first week, team], ...]}} for players who were drafted or rostered in our league.
exec'd by rosters.py after base.py. The current season is downloaded again on every run; if that fails the saved copy is used."""
import csv, io, subprocess
_NT = os.path.join(os.environ['FO_TOOLS'], 'nfl_teams.json')
NT = json.load(open(_NT)) if os.path.exists(_NT) else {}
_AB = dict(ARI='Ari', ATL='Atl', BAL='Bal', BUF='Buf', CAR='Car', CHI='Chi', CIN='Cin', CLE='Cle', DAL='Dal', DEN='Den', DET='Det', HOU='Hou', IND='Ind', JAX='Jax', LA='LAR', MIA='Mia', MIN='Min', OAK='Oak', PHI='Phi', PIT='Pit', SEA='Sea', TEN='Ten', WAS='Wsh')
def _load(y):
    f = os.path.join(os.environ.get('NFL_ROSTERS', '/nonexistent'), f'rw_{y}.csv')
    if os.path.exists(f): t = open(f, encoding='utf-8').read()
    else: t = subprocess.run(['curl', '-fsSL', '-m', '120', f'https://github.com/nflverse/nflverse-data/releases/download/weekly_rosters/roster_weekly_{y}.csv'], capture_output=True, text=True, check=True).stdout
    need = {p['pid'] for p in E[y]['draft']} | {pid for T in W[y].values() for L in T.values() for pid, _, _ in L}
    byid, names = defaultdict(dict), defaultdict(set)
    for r in csv.DictReader(io.StringIO(t)):
        if r['espn_id']: byid[int(float(r['espn_id']))][int(r['week'])] = r['team']
        names[(re.sub(r"[^a-z]|(jr|sr|ii|iii|iv|v)$", '', r['full_name'].lower().replace('.', '')), r['position'])].add((int(r['week']), r['team'], r['gsis_id']))
    out, miss = {}, []
    for pid in need:
        if pid < 0 or POS.get(pid) == 'D/ST': continue
        wk = byid.get(pid)
        if not wk:   # no ESPN id in the source: same name and position, one player only
            c = names.get((re.sub(r"[^a-z]|(jr|sr|ii|iii|iv|v)$", '', (NAME.get(pid) or '').lower().replace('.', '')), POS.get(pid)), set())
            if len({g for _, _, g in c}) == 1: wk = {w: t_ for w, t_, _ in c}
        if not wk: miss.append((pid, NAME.get(pid))); continue
        runs = []
        for w in sorted(wk):
            if not runs or runs[-1][1] != wk[w]: runs.append([w, wk[w]])
        out[str(pid)] = [[w, _AB.get(t_, t_)] for w, t_ in runs]
    return out, miss
for y in YEARS:
    if str(y) in NT and y != CUR: continue
    try: NT[str(y)], _miss = _load(y); print('NFL teams', y, len(NT[str(y)]), 'players; not found:', _miss)
    except Exception as ex:
        if str(y) not in NT: raise
        print('NFL teams: could not download', y, '- using the saved copy', repr(ex)[:120])
json.dump(NT, open(_NT, 'w'), separators=(',', ':'), sort_keys=True)
_DST = {'49ers':'SF','Bears':'Chi','Bengals':'Cin','Bills':'Buf','Broncos':'Den','Browns':'Cle','Buccaneers':'TB','Cardinals':'Ari','Chargers':'LAC','Chiefs':'KC','Colts':'Ind','Commanders':'Wsh','Cowboys':'Dal','Dolphins':'Mia','Eagles':'Phi','Falcons':'Atl','Football Team':'Wsh','Giants':'NYG','Jaguars':'Jax','Jets':'NYJ','Lions':'Det','Packers':'GB','Panthers':'Car','Patriots':'NE','Raiders':'LV','Rams':'LAR','Ravens':'Bal','Redskins':'Wsh','Saints':'NO','Seahawks':'Sea','Steelers':'Pit','Texans':'Hou','Titans':'Ten','Vikings':'Min','Washington':'Wsh'}
def nfl_team(y, pid, w):
    """Team in week w; before a player's first listed week, his first team. 'FA' if he was on no NFL roster that season."""
    if POS.get(pid) == 'D/ST' or pid < 0:
        t = _DST.get((NAME.get(pid) or '').replace(' D/ST', ''), ''); return 'Oak' if t == 'LV' and y < 2020 else t
    r = NT[str(y)].get(str(pid))
    if not r: return 'FA'
    return ([t for a, t in r if a <= w] or [r[0][1]])[-1]
