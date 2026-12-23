#!/usr/bin/env python3
"""Add newly finished 2026 weeks from ESPN to the owners-page data (league-data block) in index.html.

Usage: python3 add_weeks.py <index.html> <espn_<season>.json> [--check]

- Regular-season weeks: adds the games, rebuilds ownerGames, season rows, all-time, head-to-head and
  the leaderboard from the games list (same rounding rules as the live data), and bumps inProgress.thruWeek.
- Every finished week (regular season and playoffs): adds that week's shotgun = lowest score among
  teams that played a matchup that week. The shotgun weeks added are listed in the output so they can be
  checked (the league tally is the authority, e.g. 2020/2022 week 17 exceptions).
- Finished playoff weeks also go in L['playoffGames'] (current season only, rewritten from ESPN on every run) for the
  Home page's week recap. They never enter L['games'], so records, points per game and head-to-heads don't change.
- Before touching anything it recomputes all derived stats from the existing games and stops if they
  don't match the live data exactly.
- --check: only run the self-check and report which weeks would be added.
Prints a JSON summary on the last line.
"""
import json, re, sys
from collections import defaultdict

OWN = {1: 'Brad', 2: 'Justin', 3: 'Arnold', 4: 'Shears', 5: 'Luke', 6: 'Bryan', 7: 'Kyle', 8: 'Harrison',
       9: 'Conor', 10: 'Chris M', 11: 'Chris B', 12: 'Zane'}
PAT = r'(<script id="league-data" type="application/json">)(.*?)(</script>)'

def derive(L):
    """Rebuild every derived block from L['games']; returns a dict of the derived parts."""
    G = L['games']; owners = list(L['alltime'].keys())
    og = defaultdict(list)
    for g in G:
        og[g['win']].append({'s': g['s'], 'w': g['w'], 'opp': g['lose'], 'res': 'W', 'pf': g['ws'], 'pa': g['ls']})
        og[g['lose']].append({'s': g['s'], 'w': g['w'], 'opp': g['win'], 'res': 'L', 'pf': g['ls'], 'pa': g['ws']})
    for o in og: og[o].sort(key=lambda r: (r['s'], r['w']))
    ip = L.get('inProgress') or {}
    seasons = {}
    for o in owners:
        rows = []
        for s in sorted({r['s'] for r in og[o]}):
            rs = [r for r in og[o] if r['s'] == s]
            w = sum(r['res'] == 'W' for r in rs); l = len(rs) - w
            pf = round(sum(r['pf'] for r in rs), 2); pa = round(sum(r['pa'] for r in rs), 2)
            row = {'season': s, 'record': f'{w}-{l}', 'wins': w, 'losses': l, 'pf': pf, 'pa': pa,
                   'pfg': round(pf / len(rs), 2), 'pag': round(pa / len(rs), 2)}
            if ip and s == ip.get('season'): row['inProgress'] = True; row['thruWeek'] = ip['thruWeek']
            rows.append(row)
        seasons[o] = rows
    alltime = {}
    for o in owners:
        rs = og[o]; w = sum(r['res'] == 'W' for r in rs); l = len(rs) - w
        pf = round(sum(r['pf'] for r in rs), 2); pa = round(sum(r['pa'] for r in rs), 2)
        a = dict(L['alltime'][o]); a.update(wins=w, losses=l, winPct=round(w / (w + l), 4), pf=pf, pa=pa,
                                           pfg=round(pf / len(rs), 2), pag=round(pa / len(rs), 2))
        alltime[o] = a
    h2h = {}
    for o in owners:
        out = []
        for e in L['h2h'][o]:
            rs = [r for r in og[o] if r['opp'] == e['opp']]
            w = sum(r['res'] == 'W' for r in rs); l = len(rs) - w
            pf = sum(r['pf'] for r in rs); pa = sum(r['pa'] for r in rs)
            out.append(dict(e, record=f'{w}-{l}', wins=w, losses=l, winPct=round(w / (w + l), 3) if rs else 0,
                            pfg=round(pf / len(rs), 2) if rs else 0, pag=round(pa / len(rs), 2) if rs else 0))
        h2h[o] = out
    lb = sorted(owners, key=lambda o: (-alltime[o]['winPct'], -alltime[o]['pf']))
    return dict(ownerGames={o: og[o] for o in L['ownerGames']}, seasons=seasons, alltime=alltime, h2h=h2h, leaderboard=lb)

def playoff_games(E, reg, weeks, played):
    """Finished playoff-week games with a label: Playoffs / Semifinal / Championship / 3rd place / Consolation."""
    alive = {t['id'] for t in E['teams'] if t['seed'] <= E['settings']['playoffTeams']}
    rounds = 3; semi_losers = set(); out = []
    for w in sorted(weeks):
        rd = w - reg; lost = set()
        for m in played(w):
            home = m['win'] == 'HOME'
            wt, lt = (m['h'], m['a']) if home else (m['a'], m['h'])
            ws, ls = (m['hs'], m['as']) if home else (m['as'], m['hs'])
            if wt in alive and lt in alive:
                kind = {rounds: 'Championship', rounds - 1: 'Semifinal'}.get(rd, 'Playoffs'); lost.add(lt)
            elif rd == rounds and {wt, lt} == semi_losers: kind = '3rd place'
            else: kind = 'Consolation'
            out.append({'s': E['season'], 'w': w, 'win': OWN[wt], 'lose': OWN[lt], 'ws': float(ws), 'ls': float(ls), 'kind': kind})
        if rd == rounds - 1: semi_losers = set(lost)
        alive -= lost
    return out

def shotgun_rank(L):
    sg = L['shotgun']
    order = sorted(sg, key=lambda o: (-sg[o]['total'], sg[o]['avg']))
    new = {}
    for i, o in enumerate(order):
        new[o] = dict(sg[o], rank=i + 1)
    L['shotgun'] = new

def main():
    html_path, espn_path = sys.argv[1], sys.argv[2]; check = '--check' in sys.argv
    x = open(html_path, encoding='utf-8').read()
    L = json.loads(re.search(PAT, x, re.S).group(2))
    E = json.load(open(espn_path))
    season = E['season']; reg = E['settings']['regWeeks']
    ip = L.get('inProgress') or {}
    if ip.get('season') != season: sys.exit(f'STOP: site inProgress season {ip.get("season")} != ESPN file season {season}')
    # 1) self-check
    D = derive(L); bad = [k for k in D if json.dumps(D[k], sort_keys=True) != json.dumps(L[k], sort_keys=True)]
    if bad: sys.exit('STOP: derived data does not match the live site before any change: ' + ', '.join(bad))
    # 2) finished weeks
    byw = defaultdict(list)
    for m in E['schedule']: byw[m['w']].append(m)
    # playoff byes appear as a home-only entry with win UNDECIDED: ignore them (only real matchups count)
    played = lambda w: [m for m in byw[w] if m.get('a')]
    done = lambda w: bool(played(w)) and all(m.get('win') not in (None, 'UNDECIDED') for m in played(w)) and (w > reg or len(played(w)) == len(byw[w]))
    thru = ip['thruWeek']
    sg_done = L.get('shotgunWeeks', {}).get(str(season))
    new_reg = [w for w in range(thru + 1, reg + 1) if done(w)]
    # stop at the first unfinished week so weeks are added in order
    out = []
    for w in new_reg:
        if out and w != out[-1] + 1: break
        out.append(w)
    new_reg = out
    sthru = ip.get('shotgunThru', thru)
    po_weeks = [w for w in sorted(byw) if w > max(reg, sthru) and done(w)]
    summary = dict(season=season, thruBefore=thru, addRegular=new_reg, finishedPlayoffWeeks=po_weeks)
    if check:
        print(json.dumps(summary)); return
    shot = []
    def low_of(w):
        scores = [(float(m['hs']), OWN[m['h']]) for m in played(w)] + [(float(m['as']), OWN[m['a']]) for m in played(w)]
        low = min(scores); ties = [o for s, o in scores if s == low[0]]
        return {'week': w, 'owner': low[1], 'score': low[0], 'tie': ties if len(ties) > 1 else None, 'playoffs': w > reg}
    for w in new_reg:
        for m in byw[w]:
            h, a = OWN[m['h']], OWN[m['a']]
            win, lose, ws, ls = (h, a, float(m['hs']), float(m['as'])) if m['win'] == 'HOME' else (a, h, float(m['as']), float(m['hs']))
            L['games'].append({'s': season, 'w': w, 'win': win, 'lose': lose, 'ws': ws, 'ls': ls})
        shot.append(low_of(w))
    if not new_reg or new_reg[-1] == reg:
        shot += [low_of(w) for w in po_weeks]
    if new_reg:
        L['inProgress']['thruWeek'] = new_reg[-1]
        D = derive(L)
        for k, v in D.items(): L[k] = v
    if shot:
        for s in shot:
            o = s['owner']; z = L['shotgun'][o]
            z['total'] += 1; z['pts'] = round(z['pts'] + s['score'], 2); z['avg'] = round(z['pts'] / z['total'], 2)
            bs = L['shotgunBySeason'].setdefault(o, {}); bs[str(season)] = bs.get(str(season), 0) + 1
        shotgun_rank(L)
        L['shotgun'] = dict(sorted(L['shotgun'].items(), key=lambda kv: kv[1]['rank']))
        last = max(s['week'] for s in shot)
        if last > L['inProgress']['thruWeek']: L['inProgress']['shotgunThru'] = last
    fin_po = []
    if L['inProgress']['thruWeek'] == reg:
        for w in sorted(w for w in byw if w > reg):
            if not done(w): break
            fin_po.append(w)
    if fin_po: L['playoffGames'] = playoff_games(E, reg, fin_po, played)
    summary.update(playoffGames=L.get('playoffGames', []), thruAfter=L['inProgress']['thruWeek'], shotguns=shot,
                   games=[g for g in L['games'] if g['s'] == season and g['w'] in new_reg])
    blob = json.dumps(L, indent=1)
    x = re.sub(PAT, lambda m: m.group(1) + blob + m.group(3), x, count=1, flags=re.S)
    open(html_path, 'w', encoding='utf-8').write(x)
    print(json.dumps(summary))

if __name__ == '__main__':
    main()
