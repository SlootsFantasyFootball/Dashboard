// node tools/whatif/top.js index.html data/whatif.json — ranks every scenario in completed seasons and stores the top ones
// in whatif.json as `top`: [[score, kind, hashPath, question, detail], ...] (used by Analytics → What if → Biggest).
// Also stores each owner's own biggest what-if in index.html (wi-own block: owner → [hashPath, question, detail, outcome]) for the owner pages,
// so those pages don't have to load whatif.json. "Biggest" there = the largest change to that owner's own season.
const fs=require('fs');const WIE=require('./engine.js');
const html=fs.readFileSync(process.argv[2],'utf8'),F=process.argv[3];
const blk=k=>JSON.parse(html.match(new RegExp('id="'+k+'"[^>]*>([\\s\\S]*?)</script>'))[1]);
const DB=blk('league-data'),PO=blk('playoff-data').data,FO=blk('fo-data'),D=JSON.parse(fs.readFileSync(F,'utf8'));
WIE.init(D,DB,PO,FO.shot);
const P=p=>D.players[p],all=[],own={};
function mine(R0,R,o,row){ // how much a scenario changes this owner's finish: title, last place, playoff spot, then places moved
  const a=WIE.finish(R0,o),b=WIE.finish(R,o);if(!a||!b||a===b)return;const pt=R.pt,last=Object.keys(R.rank).length;
  const s=(a===1||b===1?100:0)+(a===last||b===last?60:0)+((a<=pt)!==(b<=pt)?40:0)+3*Math.abs(a-b);
  const t=b===1?`wins the title instead of finishing ${WIE.ord(a)}`:a===1?`loses the title and finishes ${WIE.ord(b)}`:`finishes ${WIE.ord(b)} instead of ${WIE.ord(a)}`;
  if(!own[o]||s>own[o][0]||(s===own[o][0]&&row[0]>own[o][1]))own[o]=[s,row[0],row[2],row[3],row[4],t];
}
for(const y of Object.keys(D.seasons).filter(y=>PO[y])){
  const R0=WIE.replay(y,{});const s=D.seasons[y];
  for(const [o,p,ws] of s.inj){const sc=WIE.injury(y,o,p);if(!sc)continue;const R=WIE.replay(y,sc.delta,{fast:1}),d=WIE.drama(R0,R,[o]);
    const row=[d,'inj',`wi-inj/${y}/${encodeURIComponent(o)}/${P(p)[0]}`,`What if ${P(p)[1]} stayed healthy?`,`${y} · ${o} · missed ${ws.length} game${ws.length>1?'s':''}`];mine(R0,R,o,row);if(d>=20)all.push(row);}
  for(const c of WIE.calls(y)){
    const row=[c.drama,'line',`wi-line/${y}/${c.w}/${encodeURIComponent(c.o)}/${P(c.out)[0]}/${c.in==null?0:P(c.in)[0]}`,c.in!=null?`What if ${c.o} started ${P(c.in)[1]} over ${P(c.out)[1]}?`:`What if ${c.o} benched ${P(c.out)[1]}?`,`${y} · ${c.label}`];mine(R0,WIE.replay(y,{[c.w]:{[c.o]:c.g}},{fast:1}),c.o,row);if(c.drama>=20)all.push(row);}
  const tl=D.trades.map((t,i)=>({t,i})).filter(r=>r.t[0]===+y).sort((a,b)=>a.t[1]-b.t[1]||a.t[7]-b.t[7]);
  tl.forEach(({t},n)=>{const sc=WIE.trade(t),R=WIE.replay(y,sc.delta,{fast:1}),d=WIE.drama(R0,R,[t[2],t[4]]);
    const row=[d,'trade',`wi-trade/${y}/${t[6]?'vetoed':n+1}`,t[6]?`What if the vetoed ${t[2]}/${t[4]} trade went through?`:`What if the ${t[2]}/${t[4]} trade never happened?`,`${y} · week ${t[6]?t[1]-1:t[1]}`];mine(R0,R,t[2],row);mine(R0,R,t[4],row);if(d>=20)all.push(row);});
}
all.sort((a,b)=>b[0]-a[0]);
D.top=all.slice(0,60);fs.writeFileSync(F,JSON.stringify(D));
console.log('top scenarios:',all.length,'ranked; kept',D.top.length);D.top.slice(0,8).forEach(r=>console.log(' ',r[0],r[1],r[3],'—',r[4]));
const O={};DB.owners.forEach(o=>{if(own[o])O[o]=own[o].slice(2);});
const B='<script id="wi-own" type="application/json">'+JSON.stringify(O)+'</script>',H=/<script id="wi-own"[^>]*>[\s\S]*?<\/script>/;
fs.writeFileSync(process.argv[2],H.test(html)?html.replace(H,()=>B):html.replace('<script id="changelog-data"',()=>B+'\n<script id="changelog-data"'));
