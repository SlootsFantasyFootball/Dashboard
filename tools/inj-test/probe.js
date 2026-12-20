// Test probe: for each candidate (player dropped mid-season), fetch public ESPN data:
//  1) NFL game log for that season (which weeks he played)
//  2) NFL injury records (date, status, type) around that season
// Writes out/probe.json. No cookies needed: these are public ESPN endpoints.
const fs = require('fs');
const C = JSON.parse(fs.readFileSync(__dirname + '/cands.json', 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } });
      if (r.status === 404) return { status: 404 };
      if (!r.ok) { await sleep(800 * (i + 1)); if (i === tries - 1) return { status: r.status }; continue; }
      return { status: 200, json: await r.json() };
    } catch (e) { await sleep(800 * (i + 1)); if (i === tries - 1) return { status: 'ERR ' + e.message }; }
  }
}
async function gamelog(pid, y) {
  const r = await get(`https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/${pid}/gamelog?season=${y}`);
  if (r.status !== 200) return { status: r.status };
  const j = r.json, ev = j.events || {}, out = [];
  for (const st of (j.seasonTypes || [])) {
    for (const cat of (st.categories || [])) {
      for (const e of (cat.events || [])) {
        const m = ev[e.eventId] || {};
        out.push({ id: e.eventId, wk: m.week, type: st.displayName, date: m.gameDate, opp: m.opponent && m.opponent.abbreviation });
      }
    }
  }
  return { status: 200, games: out };
}
async function injuries(pid, y) {
  const r = await get(`https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/athletes/${pid}/injuries?limit=200`);
  if (r.status !== 200) return { status: r.status };
  const items = (r.json.items || []).map(x => x.$ref).filter(Boolean);
  const out = []; let fetched = 0;
  for (const ref of items) {
    if (fetched >= 60) break;
    const d = await get(ref.replace('http://', 'https://')); fetched++;
    if (d.status !== 200) continue;
    const j = d.json, dt = j.date || '';
    const yr = +dt.slice(0, 4), mo = +dt.slice(5, 7);
    const season = mo >= 3 ? yr : yr - 1;
    if (season < y - 0 && out.length) break;   // refs come newest first; stop once past the season
    if (season === y) out.push({ date: dt, status: j.status, type: j.type && (j.type.description || j.type.name), detail: j.details && (j.details.type || j.details.detail), side: j.details && j.details.side, ret: j.details && j.details.returnDate, short: j.shortComment, long: (j.longComment || '').slice(0, 200) });
  }
  return { status: 200, total: items.length, recs: out };
}
(async () => {
  const seen = new Map(); const res = [];
  const uniq = [...new Map(C.map(c => [c.y + '|' + c.pid, c])).values()];
  let i = 0;
  async function worker() {
    while (i < uniq.length) {
      const c = uniq[i++];
      const [g, inj] = await Promise.all([gamelog(c.pid, c.y), injuries(c.pid, c.y)]);
      res.push({ y: c.y, pid: c.pid, n: c.n, gl: g, inj });
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  fs.mkdirSync('out', { recursive: true });
  fs.writeFileSync('out/probe.json', JSON.stringify(res));
  const ok = k => res.filter(r => r[k].status === 200).length;
  const line = `players ${res.length}; gamelog ok ${ok('gl')}; injuries ok ${ok('inj')}; with in-season injury records ${res.filter(r => r.inj.recs && r.inj.recs.length).length}`;
  console.log(line); fs.writeFileSync('out/SUMMARY.txt', line + '\n');
  // spot check
  for (const r of res.filter(r => /Achane|Chubb|Zach Wilson|Saquon/.test(r.n))) console.log(JSON.stringify(r).slice(0, 1500));
})();
