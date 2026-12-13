// node tools/whatif/top.js index.html data/whatif.json — ranks every scenario in completed seasons and stores the top ones
// in whatif.json as `top`: [[score, kind, hashPath, question, detail], ...] (used by Analytics → What if → Biggest).
const fs=require('fs');const WIE=require('./engine.js');
const html=fs.readFileSync(process.argv[2],'utf8'),F=process.argv[3];
const blk=k=>JSON.parse(html.match(new RegExp('id="'+k+'"[^>]*>([\\s\\S]*?)</script>'))[1]);
const DB=blk('league-data'),PO=blk('playoff-data').data,FO=blk('fo-data'),D=JSON.parse(fs.readFileSync(F,'utf8'));
WIE.init(D,DB,PO,FO.shot);
const P=p=>D.players[p],all=[];
for(const y of Object.keys(D.seasons).filter(y=>PO[y])){
  const R0=WIE.replay(y,{});const s=D.seasons[y];
  for(const [o,p,ws] of s.inj){const sc=WIE.injury(y,o,p);if(!sc)continue;const R=WIE.replay(y,sc.delta,{fast:1}),d=WIE.drama(R0,R,[o]);
    if(d>=20)all.push([d,'inj',`wi-inj/${y}/${encodeURIComponent(o)}/${P(p)[0]}`,`What if ${P(p)[1]} stayed healthy?`,`${y} · ${o} · missed ${ws.length} game${ws.length>1?'s':''}`]);}
  for(const c of WIE.calls(y)){if(c.drama<20)continue;
    all.push([c.drama,'line',`wi-line/${y}/${c.w}/${encodeURIComponent(c.o)}/${P(c.out)[0]}/${c.in==null?0:P(c.in)[0]}`,c.in!=null?`What if ${c.o} started ${P(c.in)[1]} over ${P(c.out)[1]}?`:`What if ${c.o} benched ${P(c.out)[1]}?`,`${y} · ${c.label}`]);}
  const tl=D.trades.map((t,i)=>({t,i})).filter(r=>r.t[0]===+y).sort((a,b)=>a.t[1]-b.t[1]||a.t[7]-b.t[7]);
  tl.forEach(({t},n)=>{const sc=WIE.trade(t),R=WIE.replay(y,sc.delta,{fast:1}),d=WIE.drama(R0,R,[t[2],t[4]]);
    if(d>=20)all.push([d,'trade',`wi-trade/${y}/${t[6]?'vetoed':n+1}`,t[6]?`What if the vetoed ${t[2]}/${t[4]} trade went through?`:`What if the ${t[2]}/${t[4]} trade never happened?`,`${y} · week ${t[6]?t[1]-1:t[1]}`]);});
}
all.sort((a,b)=>b[0]-a[0]);
D.top=all.slice(0,60);fs.writeFileSync(F,JSON.stringify(D));
console.log('top scenarios:',all.length,'ranked; kept',D.top.length);D.top.slice(0,8).forEach(r=>console.log(' ',r[0],r[1],r[3],'—',r[4]));
