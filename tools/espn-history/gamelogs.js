// NFL game logs for players who left a fantasy roster mid-season (used by the injury analytics).
// Usage: node gamelogs.js <dir with espn_<year>.json> <years: "2026", "2025,2026" or "all"> [season]
// For each season, finds every QB/RB/WR/TE who was on an owner's roster one week and off it the next
// (dropped or moved) during the regular season, and saves which regular-season NFL weeks he played:
//   <dir>/gamelogs_<year>.json = { espnPlayerId: [week, week, ...], ... }
// Source: ESPN's public NFL game logs (no cookies needed). A player with no NFL games after a drop is how the
// injury log tells "dropped because he got hurt" apart from "dropped and still playing".
const fs = require('fs');
const [, , DIR, YEARS_ARG = 'all', SEASON_ARG] = process.argv;
const CUR = +(SEASON_ARG || process.env.SEASON || 2026);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } });
      if (r.status === 404) return null;
      if (r.ok) return r.json();
    } catch (e) { /* retry */ }
    await sleep(800 * (i + 1));
  }
  return undefined;   // gave up (network)
}
const FLEX = new Set(['QB', 'RB', 'WR', 'TE', 1, 2, 3, 4]);
(async () => {
  const years = YEARS_ARG === 'all' ? Array.from({ length: CUR - 2017 }, (_, i) => 2018 + i) : YEARS_ARG.split(',').map(Number);
  for (const y of years) {
    const f = `${DIR}/espn_${y}.json`;
    if (!fs.existsSync(f)) { console.log(`${y}: no espn_${y}.json, skipped`); continue; }
    const E = JSON.parse(fs.readFileSync(f, 'utf8'));
    const reg = E.settings?.regWeeks || 14;
    const weeks = Object.keys(E.weeks).map(Number).filter(w => w <= reg).sort((a, b) => a - b);
    const cand = new Set();
    for (const w of weeks) {
      const next = E.weeks[w + 1]; if (!next || w + 1 > reg) continue;
      for (const [t, L] of Object.entries(E.weeks[w])) {
        const nextIds = new Set((next[t] || []).map(e => e[0]));
        for (const e of L) {
          const pos = (E.players[e[0]] || {}).pos;
          if (FLEX.has(pos) && !nextIds.has(e[0])) cand.add(e[0]);
        }
      }
    }
    const out = {}; let ok = 0, miss = 0;
    const ids = [...cand]; let i = 0;
    async function worker() {
      while (i < ids.length) {
        const pid = ids[i++];
        const j = await get(`https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/${pid}/gamelog?season=${y}`);
        if (j === undefined) { miss++; continue; }
        const ev = (j && j.events) || {}, wks = new Set();
        for (const st of ((j && j.seasonTypes) || [])) {
          if (!/Regular/.test(st.displayName || '')) continue;
          for (const cat of (st.categories || [])) for (const e of (cat.events || [])) { const m = ev[e.eventId]; if (m && m.week) wks.add(m.week); }
        }
        out[pid] = [...wks].sort((a, b) => a - b); ok++;
      }
    }
    await Promise.all(Array.from({ length: 6 }, worker));
    fs.writeFileSync(`${DIR}/gamelogs_${y}.json`, JSON.stringify(out));
    console.log(`${y}: ${ids.length} players left a roster mid-season; game logs saved for ${ok}${miss ? `, ${miss} failed` : ''}`);
    if (miss > ids.length * 0.1) { console.error(`${y}: too many game-log failures`); process.exitCode = 1; }
  }
})();
