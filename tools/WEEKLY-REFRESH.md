# Weekly site refresh (Tuesday mornings, run by Claude)

Brings the Home page, Owners page and Analytics tab up to date with ESPN after each finished week.
Nothing goes live without the league owner's "push live": the run ends with a preview PR.

Repo: SlootsFantasyFootball/Dashboard (public). Site = `index.html` on `main` (GitHub Pages).
GitHub from Claude: `gh api` REST works (Actions, PRs, merge); `gh pr list` (GraphQL) does not.
Push with `git -c push.negotiate=true push`.

## 1. Pull the latest ESPN data
1. Start the workflow: `gh api -X POST repos/SlootsFantasyFootball/Dashboard/actions/workflows/espn-history.yml/dispatches -f ref=main -f 'inputs[years]=2026' -f 'inputs[season]=2026'`
2. Wait for it (`gh api "repos/SlootsFantasyFootball/Dashboard/actions/runs?per_page=3"`, about 1–2 minutes). If it fails with ESPN HTTP 401/403, the ESPN cookies (repo secrets `ESPN_S2` / `ESPN_SWID`) have expired: stop and tell the owner to update them in GitHub → Settings → Secrets → Actions. Never ask for the cookie values.
3. Fetch the data: `git fetch origin data/espn-history:refs/remotes/origin/data/espn-history` and copy all `espn_*.json` and `gamelogs_*.json` files into a scratch folder (not inside the repo). The game logs (NFL weeks played by players dropped mid-season, saved by the same workflow) let the injury log count players dropped while hurt.

## 2. Owners page (and through it the Home page and Analytics "Scores & luck")
- `python3 tools/add_weeks.py index.html <scratch>/espn_2026.json --check` first: it recomputes every derived stat from the games list and stops if anything doesn't match the live data. Then run it without `--check`.
- It adds every finished regular-season week after `inProgress.thruWeek` (a week is finished when ESPN has a winner for every matchup), rebuilds owner game logs, season rows, all-time, head-to-head and the leaderboard, adds each week's shotgun (lowest score that week) and bumps `thruWeek`. After the regular season it adds the shotgun for each finished playoff week (lowest score among teams that played a matchup; tracked with `inProgress.shotgunThru`) and saves the week's games in `playoffGames`, labelled Playoffs / Semifinal / Championship / 3rd place / Consolation. Only the Home page recap reads that list, so records never change. Check that the recap shows the newest finished week.
- Shotguns are assumed from the low score; list them in the summary so the owner can correct one (the league tally is the authority). On a tied low, stop and ask.
- Cross-check the new 2026 season rows (W–L, PF) against `teams[]` in espn_2026.json.
- Nothing new finished (e.g. a stat-correction-only week)? Say so and stop without a PR.

## 3. Analytics "Front office"
- Pull all seasons only if a past season's file is missing; otherwise 2026 alone is enough (the data branch keeps the rest).
- `pip install --break-system-packages numpy scipy` if needed, then `tools/analytics/run.sh index.html <scratch> 2026`. It rebuilds the `fo-data` block; its `thru` follows the owners page's last regular-season week.
- Look over new injury-log entries for the new weeks: absences that aren't injuries (suspension, exempt list, personal leave, COVID list) must be added to `EXCL` in `tools/analytics/injdraft.py` (commit that change in the same PR) and the build rerun.
- Check a few headline numbers didn't move in a way that makes no sense (all-time leaders usually shift by a little each week).

## 3b. Analytics "What if"
- `tools/analytics/run.sh` also rebuilds the owners page season rosters (`roster-data` block, via `rosters.py`) and must print `roster checks OK`. It also downloads this season's NFL rosters (nflverse) for player teams; commit `tools/analytics/nfl_teams.json` with `index.html`.
- `tools/whatif/run.sh index.html <scratch> 2026` (after steps 2 and 3). It rebuilds `data/whatif.json`, re-embeds the What-if code, and must end with `ALL GOOD` (a replay with no changes reproduces every real season). Commit `data/whatif.json` with `index.html`.

## 4. Check
- `python3 tools/whatif/embed.py index.html --inline data/whatif.json /tmp/check.html && node tools/analytics/check.js /tmp/check.html` (Playwright; the inline copy carries the What-if data, which a file:// page can't fetch). Expected output: only "Failed to load resource" lines for Google Fonts and `count 4`. Anything else: fix or stop and report.
- Screenshot the Home page (standings, recap, payouts) and the Owners page at 1280 and 390 px with real fonts (`npm install @fontsource/archivo @fontsource/inter` in /tmp; answer fonts.googleapis.com with @font-face rules from those files).

## 5. Preview PR
- Branch `preview/weekly-<YYYY-MM-DD>` from `main`, commit `index.html` (and any tool fix), open a PR titled "Weekly refresh: week N" whose body lists: weeks added, each game result, shotgun(s), standings top 6 + playoff line, anything flagged. End commit messages with the Co-Authored-By / Claude-Session lines and PR bodies with the Claude Code footer.
- Close any older open `preview/weekly-*` PR it replaces.
- Send the owner the summary, the screenshots and `index.html`. **Do not merge.** The owner says "push live" in the conversation; only then stamp the What's new dates (`python3 tools/changelog.py index.html --stamp` on the PR branch; commit and push if it stamped anything) and merge (`gh api -X PUT repos/.../pulls/N/merge -f merge_method=squash`) and confirm the "pages build and deployment" run succeeded.

## Not in this run
- No "What's new" entry: the panel lists new features and notable changes only, not data refreshes or small fixes (owner's call, Dec 8).
- The season wrap (playoff results, champion, payouts, ending `inProgress`) is done with the owner in a chat once the championship is final: when the run sees the final week is done, say so in the summary instead.
- The Trade Analyzer (hidden after the trade deadline) is not refreshed.
- Trades never need adding after the deadline (Dec 2, 2026).
