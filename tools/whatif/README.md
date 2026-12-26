# What if (Analytics → What if)

Replays a season with one change and shows how it plays out: **Injuries** (he stays healthy),
**Lineup calls** (start someone else in one game), **Trades** (undo a trade, or let the vetoed 2022 one through).

## Files
- `build.py` → `data/whatif.json` (~150 KB gzipped): every team's weekly lineup and points since 2018,
  player list with eligible slots, bye weeks, healthy averages, injury cases, trades (matched by name to the
  Trade History tab, plus ESPN's canceled proposal from a week with ≥4 veto votes = the vetoed 2022 deal).
  The site fetches it only when someone opens What if.
- `engine.js` — replay engine (no DOM). Seeds by wins then points for; the bracket and consolation ladder are
  rebuilt from the `playoff-data` block (each game's two spots = a seed or the winner/loser of an earlier game),
  so every past format works (2018–19 two-week rounds included); final places 1–12 follow the same links.
  Shotguns = lowest score in each week the league had one (`fo-data.shot`).
- `ui.js`, `ui.css` — the Analytics panels (`wi-inj`, `wi-line`, `wi-trade`).
- `embed.py` — copies engine/ui/css into index.html between `WHATIF-*-START/END` markers (re-runnable).
  `--inline data/whatif.json out.html` writes a self-contained preview copy (data inside the page).
- `top.js` — replays every injury, lineup call and trade in completed seasons, scores how much each changes
  (`WIE.drama`: new champion 100 (+15 first title, +15 takes someone's only title); new last place 100 (+15 first
  last place, +15 escapes someone's only last place); +20 per team newly in the playoffs; +1 per place moved in the
  final 1–12, x2 for the owners involved) and stores the top 60 in whatif.json as `top`
  for the **Biggest** tab (questions only; no outcomes shown before you open one).
- `test.js` — a replay with no changes must reproduce every real season (scores, every playoff game,
  places 1–12, shotguns); also prints the three reference scenarios.
- `run.sh` — build + top + embed + test. Part of the weekly refresh (tools/WEEKLY-REFRESH.md step 3b).

## Rules shown to users
- Injury (rules shared with the injury log in `tools/analytics/injrule.py`): weeks he missed while on that roster
  (byes and the non-injury absences in `EXCL` left out). If the owner dropped him right after he got hurt (a missed
  week or under half his average) and NFL game logs show him out for 2+ games, his injury game and every week he
  stayed out count, until he plays again, another owner picks him up, or the regular season ends. He's worth his
  healthy value (healthy-game average blended with ESPN's projections: (n x avg + 3 x proj) / (n + 3)) and starts
  only where that beats a starter's average going into each week.
- Trades: from the trade week, players go back (or switch, for the vetoed deal) while they'd still be on those
  rosters; both teams start their best lineup by season average going into each week, and only the change
  from the same rule on their real rosters is added to the real score. Later moves stay as they happened.
- Lineup call: that week's score changes by bench − starter; everything else is real.
- Odds (injuries): 2,000 replays with his score drawn from his real healthy games that season.

## Results page
Headline tiles, season replay (animated standings + changed games), **How it happened** (`WIE.chain`: the change,
flipped games, seed changes, playoff/consolation games with a different winner, final places), Playoffs & final places
(Championship · Places 3–6 · Consolation · Final standings), ripple effects, odds (injuries). The address bar follows the scenario, so a copied URL reopens it.

`top.js` also writes each owner's biggest what-if into index.html (`wi-own` block), which the owner pages show. `run.sh` keeps it current; it only changes when a season is finished.

## Rules shared with the Analytics tab (keep in step)
- Trades: same roster balancing, waiver-level fill and no-hindsight lineups as `tools/analytics/trades.py`; `test.js` fails if a trade's value differs from the Trades tab.
- 2018 standings break ties on head-to-head record among the tied teams, then points; every other season uses points. `test.js` checks each playoff field.
- Byes come from `bye_weeks()` in `tools/analytics/base.py`: ESPN gives no score for a bye and 0 for an inactive player.
