// ESPN player-level history pull for league 977488 (used by the Analytics tab).
// YEARS env: "all" (2018 to SEASON) or a comma list like "2026"; SEASON env = current season (default 2026).
// Saves slimmed per-season files: weekly rosters (player, slot, points), draft, transactions, teams, schedule.
const fs = require('fs');
const L = 977488;
const H = { Cookie: `espn_s2=${process.env.ESPN_S2}; SWID=${process.env.ESPN_SWID}`, Accept: 'application/json' };
const base = y => `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${y}/segments/0/leagues/${L}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, { headers: H });
    if (r.ok) return r.json();
    console.log('  HTTP', r.status, url);
    if (r.status === 401 || r.status === 403) throw new Error('ESPN refused the cookies');
    await sleep(1500 * (i + 1));
  }
  throw new Error('failed ' + url);
}
const POS = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 16: 'D/ST' };
(async () => {
  const CUR = +(process.env.SEASON || 2026);
  const YEARS = !process.env.YEARS || process.env.YEARS === 'all' ? Array.from({ length: CUR - 2017 }, (_, i) => 2018 + i) : process.env.YEARS.split(',').map(Number);
  fs.mkdirSync('out', { recursive: true });
  const summary = [];
  for (const y of YEARS) {
    const S = await get(base(y) + '?view=mSettings&view=mTeam&view=mMatchup&view=mDraftDetail&view=mStatus');
    const lastWeek = y === CUR ? S.scoringPeriodId : (S.status?.finalScoringPeriod || 17);
    const out = {
      season: y, pulledAt: new Date().toISOString(), currentWeek: S.scoringPeriodId, lastWeek,
      settings: {
        regWeeks: S.settings?.scheduleSettings?.matchupPeriodCount,
        playoffTeams: S.settings?.scheduleSettings?.playoffTeamCount,
        slots: S.settings?.rosterSettings?.lineupSlotCounts,
        scoring: (S.settings?.scoringSettings?.scoringItems || []).map(s => [s.statId, s.points, s.pointsOverrides]),
      },
      teams: (S.teams || []).map(t => ({ id: t.id, name: t.name || [t.location, t.nickname].join(' '), abbrev: t.abbrev,
        w: t.record?.overall?.wins, l: t.record?.overall?.losses, pf: t.record?.overall?.pointsFor, pa: t.record?.overall?.pointsAgainst,
        seed: t.playoffSeed, rank: t.rankCalculatedFinal, trades: t.transactionCounter?.trades, acq: t.transactionCounter?.acquisitions })),
      schedule: (S.schedule || []).map(m => ({ w: m.matchupPeriodId, tier: m.playoffTierType, h: m.home?.teamId, hs: m.home?.totalPoints, a: m.away?.teamId, as: m.away?.totalPoints, win: m.winner })),
      draft: (S.draftDetail?.picks || []).map(p => ({ o: p.overallPickNumber, r: p.roundId, rp: p.roundPickNumber, t: p.teamId, pid: p.playerId, keeper: p.keeper || undefined })),
      players: {}, weeks: {}, tx: [],
    };
    const seen = new Set();
    for (let w = 1; w <= lastWeek; w++) {
      const d = await get(base(y) + `?view=mRoster&view=mTransactions2&scoringPeriodId=${w}`);
      const wk = out.weeks[w] = {};
      (d.teams || []).forEach(t => {
        wk[t.id] = (t.roster?.entries || []).map(e => {
          const p = e.playerPoolEntry?.player || {};
          if (!out.players[p.id] || !out.players[p.id].n) out.players[p.id] = { n: p.fullName, pos: POS[p.defaultPositionId] || p.defaultPositionId, el: p.eligibleSlots, pro: p.proTeamId };
          const act = (p.stats || []).find(s => s.scoringPeriodId === w && s.statSourceId === 0 && s.statSplitTypeId === 1);
          const prj = (p.stats || []).find(s => s.scoringPeriodId === w && s.statSourceId === 1 && s.statSplitTypeId === 1);
          return [p.id, e.lineupSlotId, act ? Math.round(act.appliedTotal * 100) / 100 : null, prj ? Math.round(prj.appliedTotal * 100) / 100 : null,
            e.injuryStatus || p.injuryStatus || null, e.acquisitionType || null, e.acquisitionDate || null,
            act ? Object.values(act.stats || {}).filter(v => v !== 0).length : null];   // [7] = number of non-zero raw stats that week (0 = no recorded game activity)
        });
      });
      (d.transactions || []).forEach(x => {
        if (seen.has(x.id)) return; seen.add(x.id);
        out.tx.push({ id: x.id, type: x.type, status: x.status, w: x.scoringPeriodId, date: x.proposedDate || x.processDate, proc: x.processDate, team: x.teamId, bid: x.bidAmount,
          items: (x.items || []).map(i => ({ pid: i.playerId, type: i.type, from: i.fromTeamId, to: i.toTeamId, slot: i.toLineupSlotId })) });
        (x.items || []).forEach(i => { if (!out.players[i.playerId]) out.players[i.playerId] = { n: null }; });
      });
      await sleep(250);
    }
    fs.writeFileSync(`out/espn_${y}.json`, JSON.stringify(out));
    const line = `${y}: weeks 1-${lastWeek}, ${out.teams.length} teams, ${out.draft.length} picks, ${out.tx.length} transactions, ${Object.keys(out.players).length} players`;
    console.log(line); summary.push(line);
  }
  fs.writeFileSync('out/SUMMARY.txt', summary.join('\n') + '\n');
})().catch(e => { console.error(e); process.exit(1); });
