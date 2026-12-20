// Test 2: confirm injuries from ESPN's per-game injury reports (game summary -> "injuries"),
// plus two other injury paths. For each dropped player, check the first missed regular-season weeks after the drop.
const fs = require('fs');
const C = JSON.parse(fs.readFileSync(__dirname + '/cands.json', 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } });
      if (r.status === 404) return { status: 404 };
      if (!r.ok) { await sleep(700 * (i + 1)); if (i === tries - 1) return { status: r.status }; continue; }
      return { status: 200, json: await r.json() };
    } catch (e) { await sleep(700 * (i + 1)); if (i === tries - 1) return { status: 'ERR ' + e.message }; }
  }
}
const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
async function gl(pid, y) {
  const r = await get(`https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/${pid}/gamelog?season=${y}`);
  if (r.status !== 200) return null;
  const ev = r.json.events || {}; const games = [];
  for (const st of (r.json.seasonTypes || [])) for (const cat of (st.categories || [])) for (const e of (cat.events || [])) {
    const m = ev[e.eventId] || {}; games.push({ id: e.eventId, wk: m.week, reg: /Regular/.test(st.displayName), team: m.team && (m.team.id || m.team.abbreviation), teamAbbr: m.team && m.team.abbreviation });
  }
  return games;
}
const sched = (team, y) => memo('s' + team + y, async () => {
  const r = await get(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/${team}/schedule?season=${y}&seasontype=2`);
  if (r.status !== 200) return null;
  return (r.json.events || []).map(e => ({ id: e.id, wk: e.week && e.week.number }));
});
const summary = id => memo('e' + id, async () => {
  const r = await get(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=${id}`);
  if (r.status !== 200) return { status: r.status };
  const inj = [];
  for (const t of (r.json.injuries || [])) for (const x of (t.injuries || [])) inj.push({ aid: x.athlete && x.athlete.id, n: x.athlete && x.athlete.displayName, status: x.status, type: x.type && (x.type.description || x.type.name), detail: x.details && (x.details.type || x.details.detail), ret: x.details && x.details.returnDate });
  return { status: 200, n: inj.length, inj };
});
(async () => {
  const uniq = [...new Map(C.map(c => [c.y + '|' + c.pid, c])).values()];
  // alternate injury paths, a few players only
  const alt = [];
  for (const c of uniq.filter(c => /Achane|Chubb|Saquon/.test(c.n)).slice(0, 3)) {
    for (const u of [`https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/seasons/${c.y}/athletes/${c.pid}/injuries`,
                     `https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/${c.pid}/overview`]) {
      const r = await get(u); alt.push({ n: c.n, u, status: r.status, keys: r.json ? Object.keys(r.json).slice(0, 12) : null, inj: r.json && (r.json.injuries || r.json.items) ? JSON.stringify(r.json.injuries || r.json.items).slice(0, 400) : null });
    }
  }
  const res = []; let i = 0;
  async function worker() {
    while (i < uniq.length) {
      const c = uniq[i++];
      const g = await gl(c.pid, c.y);
      if (!g) { res.push({ y: c.y, pid: c.pid, n: c.n, err: 'gamelog' }); continue; }
      const regG = g.filter(x => x.reg);
      const lastG = regG.filter(x => x.wk <= c.drop).sort((a, b) => b.wk - a.wk)[0] || regG[0];
      const team = lastG && lastG.team;
      const played = new Set(regG.map(x => x.wk));
      const after = regG.filter(x => x.wk > c.drop).map(x => x.wk).sort((a, b) => a - b);
      let checks = [];
      if (team) {
        const s = await sched(team, c.y) || [];
        const missed = s.filter(e => e.wk > c.drop && e.wk <= c.reg + 4 && !played.has(e.wk)).slice(0, 3);
        for (const e of missed) {
          const sm = await summary(e.id);
          const hit = sm.inj ? sm.inj.find(x => String(x.aid) === String(c.pid)) : null;
          checks.push({ wk: e.wk, ev: e.id, repStatus: sm.status, repN: sm.n, onReport: hit || null });
        }
      }
      res.push({ y: c.y, pid: c.pid, n: c.n, team: lastG && lastG.teamAbbr, drop: c.drop, playedAfter: after, checks });
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  fs.mkdirSync('out', { recursive: true });
  fs.writeFileSync('out/probe2.json', JSON.stringify({ alt, res }));
  const rep = res.filter(r => r.checks && r.checks.length);
  const line = `players ${res.length}; with missed weeks checked ${rep.length}; reports fetched ok ${rep.filter(r => r.checks.some(c => c.repStatus === 200)).length}; reports with any injuries listed ${rep.filter(r => r.checks.some(c => c.repN > 0)).length}; player on report ${rep.filter(r => r.checks.some(c => c.onReport)).length}`;
  console.log(line); fs.writeFileSync('out/SUMMARY2.txt', line + '\n');
  console.log(JSON.stringify(alt).slice(0, 2000));
})();
