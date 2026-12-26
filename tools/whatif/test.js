// node tools/whatif/test.js index.html data/whatif.json — a replay with no changes must reproduce every real season.
const fs=require('fs');const WIE=require('./engine.js');
const html=fs.readFileSync(process.argv[2],'utf8');
const blk=k=>JSON.parse(html.match(new RegExp('id="'+k+'"[^>]*>([\\s\\S]*?)</script>'))[1]);
const DB=blk('league-data'),PO=blk('playoff-data').data,FO=blk('fo-data'),D=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
WIE.init(D,DB,PO,FO.shot);let bad=0;const fail=m=>{bad++;console.log('FAIL',m);};
for(const y of Object.keys(D.seasons)){
  const c=WIE.S(y);
  for(const g of c.games){if(Math.abs(c.score[g.w][g.win]-g.ws)>0.01||Math.abs(c.score[g.w][g.lose]-g.ls)>0.01)fail(`${y} wk${g.w} score ${g.win} ${c.score[g.w][g.win]} vs ${g.ws}`);}
  const r=WIE.replay(y,{});
  if(PO[y]){const f=new Set(PO[y].tracks[0].rounds.flatMap(q=>q.games.flatMap(g=>[g.bye,g.a,g.b])).filter(Boolean)),t=r.st.order.slice(0,r.pt);if(t.length!==f.size||t.some(o=>!f.has(o)))fail(`${y} playoff field ${t} vs ${[...f]}`);}
  if(r.st.res.some(x=>x.flip))fail(y+' regular-season flip with no change');
  if(PO[y]){
    if(!r.done){fail(y+' bracket not replayed');continue;}
    r.games.forEach(g=>{if(g.win!==g.real.win||g.a!==g.real.a&&g.a!==g.real.b)fail(`${y} ${g.track} ${g.round}: ${g.a}-${g.b} ${g.win} vs real ${g.real.win}`);if(Math.abs(g.sa-(g.a===g.real.a?g.real.as:g.real.bs))>0.02)fail(`${y} ${g.round} score ${g.a} ${g.sa}`);});
    PO[y].standings.forEach(s=>{if(r.rank[s.rk]!==s.team)fail(`${y} rank ${s.rk} ${r.rank[s.rk]} vs ${s.team}`);});
    // seeding sanity: 6-team years — seeds 1,2 have byes; 4-team — 1v4, 2v3
    const first=PO[y].tracks[0].rounds[0].games;const byes=first.filter(g=>g.bye).map(g=>g.bye);
    if(byes.length&&byes.some(b=>r.st.order.indexOf(b)>1))fail(y+' bye teams not top-2 by wins/PF: '+byes+' order '+r.st.order.slice(0,6));
  }
  // in-progress season: playoff shotguns past thru are not replayed (engine skips weeks without scores)
  for(const s of FO.shot.filter(s=>s[0]===+y&&s[3]&&(r.done||s[1]<=c.s.thru))){const v=r.shot[s[1]];if(!v||v[0]!==s[4][0][0])fail(`${y} wk${s[1]} shotgun ${v&&v[0]} vs ${s[4][0][0]}`);}
  console.log(y,'ok', r.done?'champion '+r.rank[1]+', last '+r.rank[12]:'(in progress)');
}
// a trade is worth the same here as on the Trades tab (regular-season points)
let nt=0;for(const t of D.trades){if(t[6])continue;const T=WIE.trade(t),reg=WIE.S(t[0]).s.reg,g=[0,0];for(const w of T.weeks)if(w.w<=reg&&w.w<=WIE.S(t[0]).s.thru){g[0]-=w.dA;g[1]-=w.dB;}
  const m=FO.trades.filter(q=>q.y===t[0]&&q.w===t[1]&&q.g[t[2]]!=null&&q.g[t[4]]!=null);nt++;
  if(!m.some(q=>Math.abs(q.g[t[2]]-g[0])<0.3&&Math.abs(q.g[t[4]]-g[1])<0.3))fail(`${t[0]} wk${t[1]} trade ${t[2]} ${g[0].toFixed(1)} / ${t[4]} ${g[1].toFixed(1)} vs Trades tab ${m.map(q=>q.g[t[2]]+' / '+q.g[t[4]])}`);}
console.log(nt,'trades match the Trades tab');
// spot checks
const tr=D.trades.find(t=>t[6]===1);const T=WIE.trade(tr),R=WIE.replay(tr[0],T.delta);
console.log('vetoed 2022 trade -> champion',R.rank[1],'last',R.rank[12],'Bryan',R.st.rec.Bryan.w+'-'+R.st.rec.Bryan.l,'Harrison',R.st.rec.Harrison.w+'-'+R.st.rec.Harrison.l);
const pid=n=>D.players.findIndex(p=>p[1]===n);
const L=WIE.lineupCall(2020,6,'Luke',pid('Cowboys D/ST'),null),R2=WIE.replay(2020,L.delta);console.log('Luke benches Cowboys -> last',R2.rank[12],'Luke',R2.st.rec.Luke.w+'-'+R2.st.rec.Luke.l);
const I=WIE.injury(2021,'Bryan',pid('Derrick Henry')),R3=WIE.replay(2021,I.delta);console.log('Henry healthy -> Bryan',R3.st.rec.Bryan.w+'-'+R3.st.rec.Bryan.l,'seed',R3.st.order.indexOf('Bryan')+1,'finish',Object.keys(R3.rank).find(k=>R3.rank[k]==='Bryan'),I.weeks.map(x=>x.w+':'+x.d.toFixed(1)).join(' '));
console.log(bad?bad+' FAILURES':'ALL GOOD');process.exit(bad?1:0);
