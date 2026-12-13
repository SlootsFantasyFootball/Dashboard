/* ---------- ANALYTICS: What if (injuries, lineup calls, trades) ---------- */
const WI={data:null,loading:false,err:null,season:null,own:'all',sel:null,showAll:false,odds:null,play:null};
const WI_SLOT={0:'QB',2:'RB',4:'WR',6:'TE',16:'D/ST',17:'K',23:'FLEX',20:'Bench',21:'IR'};
function wiLoad(){
  if(WI.data||WI.loading)return;WI.loading=true;
  const done=d=>{WI.data=d;WI.loading=false;WIE.init(d,DB,PO.data,FO.shot);if(WI.pending){WI.pending();WI.pending=null;}if(/^#\/analytics\/wi-/.test(location.hash)||/^wi-/.test(AN.panel))anRender();};
  const inl=document.getElementById('wi-data');
  if(inl){try{return done(JSON.parse(inl.textContent));}catch(e){}}
  fetch('data/whatif.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json();}).then(done)
    .catch(e=>{WI.loading=false;WI.err=String(e);if(/^wi-/.test(AN.panel))anRender();});
}
const wiYears=()=>Object.keys(WI.data.seasons).map(Number).sort((a,b)=>b-a);
const wiP=p=>WI.data.players[p]||[0,'?','',0];
const wiPid=id=>WI.data.players.findIndex(r=>String(r[0])===String(id));
const wiWk=ws=>{if(!ws.length)return '';const r=[];let a=ws[0],b=ws[0];for(const w of ws.slice(1)){if(w===b+1)b=w;else{r.push(a===b?a:a+'–'+b);a=b=w;}}r.push(a===b?a:a+'–'+b);return (ws.length>1?'wks ':'wk ')+r.join(', ');};
const wiDone=y=>!!(PO.data[y]&&WI.data.seasons[y]);
function wiFinish(r,o){if(!r.rank)return null;const k=Object.keys(r.rank).find(k=>r.rank[k]===o);return k?+k:null;}
function wiPlace(n,done){if(!n)return '—';if(!done)return anOrd(n);return n===1?'Champion':n===2?'Runner-up':anOrd(n);}
function wiHead(k){
  const t={'wi-inj':['What if… he stayed healthy?','Pick an injury and replay the season as if he never got hurt. He counts at his healthy average for that season, and he goes into the lineup only where his average beats a starter’s, so no hindsight.'],
    'wi-line':['What if… you started someone else?','Every bench decision that would have changed more than that one game. Pick one to see what happens.'],
    'wi-trade':['What if… that trade never happened?','Undo any trade (or let the vetoed one go through) and replay the season. Both teams start their best lineup each week by season average going into that week.']}[k];
  return `<div class="an-head"><div><h2>${t[0]}</h2><p>${t[1]}</p></div><div class="an-ctl"><label>Season <select id="wi-season">${wiYears().map(y=>`<option value="${y}"${y===WI.season?' selected':''}>${anSeasonLbl(y)}</option>`).join('')}</select></label></div></div>`;
}
function wiImpact(sc){return sc>=200?5:sc>=150?4:sc>=110?3:sc>=70?2:1;}
function wiTopPanel(){
  const T=(WI.data.top||[]),f=WI.topF||'all',L=T.filter(r=>f==='all'||r[1]===f),n=WI.showAll?L.length:Math.min(L.length,15);
  const KN={inj:'Injury',line:'Lineup call',trade:'Trade'};
  return `<div class="an-head"><div><h2>The biggest what ifs</h2><p>Every injury, lineup call and trade since 2018, replayed and ranked by how much it would have changed: titles, last place, playoff spots and final places. Tap one to find out what happens.</p></div></div>
  <div class="an-card"><div class="wi-toph"><div class="an-chips">${[['all','All'],['inj','Injuries'],['line','Lineup calls'],['trade','Trades']].map(([v,l])=>`<button class="an-chip${f===v?' on':''}" style="--c:var(--gold)" data-wi="topf" data-v="${v}">${l}</button>`).join('')}</div><button class="wi-dice" data-wi="dice">🎲 Surprise me</button></div>
  <div class="an-list wi-pick wi-top">${L.slice(0,n).map((r,i)=>`<div class="fo-tap" data-wi="topgo" data-h="${anEsc(r[2])}"><span class="wi-rank">${i+1}</span><span><div class="nm">${anEsc(r[3])}</div><div class="mut"><span class="wi-kind k-${r[1]}">${KN[r[1]]}</span> ${anEsc(r[4])}</div></span><span class="wi-imp" title="Impact ${wiImpact(r[0])} of 5" aria-label="Impact ${wiImpact(r[0])} of 5">${'<i class="on"></i>'.repeat(wiImpact(r[0]))}${'<i></i>'.repeat(5-wiImpact(r[0]))}</span></div>`).join('')||'<div class="mut">Nothing to show.</div>'}</div>
  ${L.length>15?`<button class="wi-more" data-wi="more">${WI.showAll?'Show fewer':`Show all ${L.length}`}</button>`:''}</div>`;
}
function wiPanel(){
  const k=AN.panel;wiLoad();
  if(!WI.data)return `<div class="an-head"><div><h2>What if…</h2><p>${WI.err?'The what-if data couldn’t load. Refresh to try again.':'Loading every lineup since 2018…'}</p></div></div><div class="an-card"><div class="wi-load">${WI.err?'':'<i></i><i></i><i></i>'}</div></div>`;
  if(k==='wi-top')return wiTopPanel();
  if(!WI.season||!WI.data.seasons[WI.season])WI.season=wiYears().find(y=>wiDone(y))||wiYears()[0];
  const body=k==='wi-inj'?wiInjPick():k==='wi-line'?wiLinePick():wiTradePick();
  return wiHead(k)+body+`<div id="wi-out">${WI.sel&&WI.sel.k===k?wiOutShell():''}</div>`;
}
/* ----- pickers ----- */
function wiOwnChips(list,cur){const os=[...new Set(list)].sort((a,b)=>DB.owners.indexOf(a)-DB.owners.indexOf(b));
  const sel=`<div class="wi-row wi-own-sm"><label>Team <select id="wi-own">${[['all','Everyone'],...os.map(o=>[o,o])].map(([v,l])=>`<option value="${anEsc(v)}"${cur===v?' selected':''}>${anEsc(l)}</option>`).join('')}</select></label></div>`;
  return sel+`<div class="an-chips wi-own">${[['all','Everyone'],...os.map(o=>[o,o])].map(([v,l])=>`<button class="an-chip${cur===v?' on':''}" style="--c:var(--gold)" data-wi="own" data-v="${anEsc(v)}">${v==='all'?'':avatarHTML(v)}${anEsc(l)}</button>`).join('')}</div>`;}
function wiInjCases(y){const s=WI.data.seasons[y];return s.inj.map(([o,p,ws])=>({o,p,ws,h:s.havg[p]||0,imp:(s.havg[p]||0)*ws.length})).filter(c=>c.ws.length).sort((a,b)=>b.imp-a.imp);}
function wiInjPick(){
  const y=WI.season,all=wiInjCases(y),L=all.filter(c=>WI.own==='all'||c.o===WI.own),n=WI.showAll?L.length:Math.min(L.length,10);
  const sel=WI.sel&&WI.sel.k==='wi-inj'?WI.sel:null;
  return `<div class="an-card"><h3>Injuries in ${y}<span class="tag">biggest first · healthy average × games missed</span></h3>${wiOwnChips(all.map(c=>c.o),WI.own)}
  <div class="an-list wi-pick">${L.slice(0,n).map(c=>{const P=wiP(c.p),on=sel&&sel.o===c.o&&sel.p===c.p;
    return `<div class="fo-tap${on?' sel':''}" data-wi="inj" data-o="${anEsc(c.o)}" data-p="${c.p}">${avatarHTML(c.o)}<span><div class="nm">${anEsc(P[1])} <span class="mut">${P[2]}</span></div><div class="mut">${anEsc(c.o)} · missed ${wiWk(c.ws)} · ${c.h.toFixed(1)} pts a game healthy</div></span><span class="v wi-go">${on?'Playing':'Play ›'}</span></div>`;}).join('')||'<div class="mut">No injuries to show.</div>'}</div>
  ${L.length>10?`<button class="wi-more" data-wi="more">${WI.showAll?'Show fewer':`Show all ${L.length}`}</button>`:''}</div>`;
}
const wiRipple1=(R0,R,o)=>WIE.headline(R0,R,o);
const wiCalls=y=>WIE.calls(y);
function wiLinePick(){
  const y=WI.season,c=WIE.S(y),calls=wiCalls(y),sel=WI.sel&&WI.sel.k==='wi-line'?WI.sel:null;
  const n=WI.showAll?calls.length:Math.min(calls.length,8);
  const nm=p=>anEsc(wiP(p)[1]);
  return `<div class="an-card"><h3>Lineup calls in ${y}<span class="tag">one bench swap · in week order</span></h3>
  <div class="an-list wi-pick">${calls.slice(0,n).map((k,i)=>{const on=sel&&sel.w===k.w&&sel.o===k.o&&sel.out===k.out&&sel.in===k.in;
    return `<div class="fo-tap${on?' sel':''}" data-wi="call" data-i="${i}">${avatarHTML(k.o)}<span><div class="nm">${anEsc(k.o)} <span class="mut">${anEsc(k.label)}${k.stake>=1?' <span class="wi-tagp">playoffs</span>':''}</span></div><div class="mut">${k.in!=null?`${nm(k.in)} (${(k.pb||0).toFixed(1)}) on the bench over ${nm(k.out)} (${(k.ps||0).toFixed(1)})`:`benching ${nm(k.out)} (${(k.ps||0).toFixed(1)}) for nobody`} · lost by ${k.margin.toFixed(2)}</div></span><span class="v wi-go">${on?'Playing':'Play ›'}</span></div>`;}).join('')||'<div class="mut">No single swap would have flipped a game this season.</div>'}</div>
  ${calls.length>8?`<button class="wi-more" data-wi="more">${WI.showAll?'Show fewer':`Show all ${calls.length}`}</button>`:''}</div>`;
}
function wiTradeList(y){return WI.data.trades.map((t,i)=>({t,i})).filter(r=>r.t[0]===y).sort((a,b)=>a.t[1]-b.t[1]||a.t[7]-b.t[7]);}
function wiTradePick(){
  const y=WI.season,L=wiTradeList(y),sel=WI.sel&&WI.sel.k==='wi-trade'?WI.sel:null,nm=ps=>ps.map(p=>anEsc(wiP(p)[1])).join(', ');
  return `<div class="an-card"><h3>Trades in ${y}<span class="tag">${L.length} trade${L.length===1?'':'s'}</span></h3><div class="an-list wi-pick">${L.map(({t,i})=>{const on=sel&&sel.i===i;
    return `<div class="fo-tap${on?' sel':''}" data-wi="trade" data-i="${i}"><span class="wi-tw">Wk ${t[6]?t[1]-1:t[1]}</span><span><div class="nm">${avatarHTML(t[2])} ${anEsc(t[2])} <span class="mut">⇄</span> ${avatarHTML(t[4])} ${anEsc(t[4])}${t[6]?' <span class="wi-tagv">Vetoed</span>':''}</div><div class="mut">${anEsc(t[2])} gets ${nm(t[3])} · ${anEsc(t[4])} gets ${nm(t[5])}</div></span><span class="v wi-go">${on?'Playing':t[6]?'Let it through ›':'Undo ›'}</span></div>`;}).join('')||'<div class="mut">No trades this season.</div>'}</div></div>`;
}
/* ----- running a scenario ----- */
function wiRun(){
  const s=WI.sel;if(!s)return null;const y=s.y;let sc,title,focus=[],note='';
  if(s.k==='wi-inj'){sc=WIE.injury(y,s.o,s.p);if(!sc)return null;const P=wiP(s.p);title=`What if ${P[1]} stayed healthy?`;focus=[s.o];
    note=`${P[1]} counts at his ${y} healthy average (${sc.havg.toFixed(1)} a game) in the ${sc.weeks.length} week${sc.weeks.length===1?'':'s'} he missed while on ${s.o}’s roster. He starts only where his average beats a starter’s: ${sc.weeks.filter(w=>w.start).length} of ${sc.weeks.length} weeks. Everyone else’s scores are real.`;}
  else if(s.k==='wi-line'){sc=WIE.lineupCall(y,s.w,s.o,s.out,s.in);if(!sc)return null;title=s.in!=null?`What if ${s.o} started ${wiP(s.in)[1]} over ${wiP(s.out)[1]}?`:`What if ${s.o} benched ${wiP(s.out)[1]}?`;focus=[s.o];
    note=`Week ${s.w}: ${s.o}’s score changes by ${anSign(sc.d)}. Everything else is exactly what happened.`;}
  else{const t=WI.data.trades[s.i];sc=WIE.trade(t);title=t[6]?`What if the vetoed ${t[2]}/${t[4]} trade went through?`:`What if the week ${t[1]} ${t[2]}/${t[4]} trade never happened?`;focus=[t[2],t[4]];
    note=`From week ${t[1]}, ${t[6]?'the players switch teams':'the players go back to their old teams'} for as long as they’d still have been on those rosters. Both teams start their best lineup by season average going into each week; only the change from their real lineups is added to their real scores. Later moves stay as they happened.`;}
  const R=WIE.replay(y,sc.delta),R0=WIE.replay(y,{});
  return {sc,R,R0,title,focus,note,y};
}
function wiOutShell(){return `<div class="an-card wi-res-card"><div class="wi-title" id="wi-title"></div><div class="an-tiles wi-tiles" id="wi-tiles"></div></div>
  <div class="an-card"><h3>Season replay<span class="tag" id="wi-wk"></span></h3><div class="wi-ctl"><button class="wi-pp" id="wi-pp" aria-label="Pause">❚❚</button><input type="range" id="wi-scrub" min="0" value="0" aria-label="Week"><button class="wi-skip" id="wi-skip">Skip to end</button></div>
    <div class="wi-stage"><div class="wi-tbl" id="wi-tbl"></div><div class="wi-feed" id="wi-feed"></div></div></div>
  <div class="an-card" id="wi-brk-card" hidden><h3>Playoffs &amp; final places<span class="tag">gold = different from real life</span></h3><div class="wi-brk" id="wi-brk"></div></div>
  <div class="an-card" id="wi-chain-card" hidden><h3>How it happened<span class="tag">one change, step by step</span></h3><div class="wi-chain" id="wi-chain"></div></div>
  <div class="an-card" id="wi-rip-card"><h3>Ripple effects</h3><div class="an-list" id="wi-rip"></div><div class="an-note" id="wi-note"></div></div>
  <div class="an-card" id="wi-odds-card" hidden><h3>Odds<span class="tag">2,000 replays, his score drawn from his healthy games</span></h3><div id="wi-odds"></div></div>
  <div class="wi-share"><button class="an-share" id="wi-img" type="button"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="6" cy="7" r="1.3" fill="currentColor"/><path d="M3 12l3.5-3.5 2.5 2.5 2-2L14 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg><span>Share image</span></button>${anShare()}</div>`;}
function wiBind(){
  if(!/^wi-/.test(AN.panel)||!WI.data)return;
  const P=$('#an-panel');
  const ss=$('#wi-season');if(ss)ss.onchange=()=>{WI.season=+ss.value;WI.sel=null;WI.own='all';WI.showAll=false;anRender();};
  const wo=$('#wi-own');if(wo)wo.onchange=()=>{WI.own=wo.value;WI.showAll=false;anRender();};
  P.querySelectorAll('[data-wi]').forEach(el=>el.onclick=ev=>{ev.stopPropagation();const d=el.dataset,a=d.wi;let run=false;
    if(a==='own'){WI.own=WI.own===d.v?'all':d.v;WI.showAll=false;}
    else if(a==='more')WI.showAll=!WI.showAll;
    else if(a==='inj'){const p=+d.p;if(WI.sel&&WI.sel.k==='wi-inj'&&WI.sel.p===p&&WI.sel.o===d.o)WI.sel=null;else{WI.sel={k:'wi-inj',y:WI.season,o:d.o,p};run=true;}}
    else if(a==='call'){const k=wiCalls(WI.season)[+d.i];const same=WI.sel&&WI.sel.k==='wi-line'&&WI.sel.w===k.w&&WI.sel.o===k.o&&WI.sel.out===k.out&&WI.sel.in===k.in;WI.sel=same?null:{k:'wi-line',y:WI.season,w:k.w,o:k.o,out:k.out,in:k.in};run=!same;}
    else if(a==='trade'){const i=+d.i;if(WI.sel&&WI.sel.k==='wi-trade'&&WI.sel.i===i)WI.sel=null;else{WI.sel={k:'wi-trade',y:WI.season,i};run=true;}}
    else if(a==='odds'){wiOdds();return;}
    else if(a==='topf'){WI.topF=d.v;WI.showAll=false;}
    else if(a==='topgo'||a==='dice'){const T=WI.data.top||[];const h=a==='dice'?T[Math.floor(Math.random()*T.length)][2]:d.h;WI.jump=true;WI.showAll=false;go('#/analytics/'+h);return;}
    const y0=scrollY;anRender();scrollTo(0,y0);
    if(run){const o=$('#wi-out');if(o){const r=o.getBoundingClientRect();if(r.top>innerHeight*0.55||r.top<0)o.scrollIntoView({behavior:'smooth',block:'start'});}}
  });
  if(WI.sel&&WI.sel.k===AN.panel&&$('#wi-out .wi-res-card'))wiShow();
}
function wiShow(){
  const X=wiRun();if(!X){$('#wi-out').innerHTML='<div class="an-card"><div class="an-det mut">That scenario isn’t available.</div></div>';return;}
  const {R,R0,title,focus,y}=X,done=R.done,sh=n=>n?anOrd(n):'—';
  $('#wi-title').innerHTML=`<div class="wi-q">${anEsc(title)}</div><div class="mut">${y}${done?'':' · season in progress: standings through week '+WIE.S(y).s.thru}</div>`;
  // headline tiles
  const tiles=[];
  if(done){const c0=R0.rank[1],c1=R.rank[1];tiles.push(wiTile('Champion',c1,c0===c1?'same as real life':`real: ${c0}`,c0!==c1));
    focus.forEach(o=>{const f0=wiFinish(R0,o),f1=wiFinish(R,o);tiles.push(wiTile(o,wiPlace(f1,1),f0===f1?'same finish as real life':`real: ${wiPlace(f0,1)}`,f0!==f1,o));});
    const l0=R0.rank[12],l1=R.rank[12];if(l0!==l1)tiles.push(wiTile('Last place',l1,`real: ${l0}`,true));}
  else focus.forEach(o=>{const a=R0.st.order.indexOf(o)+1,b=R.st.order.indexOf(o)+1;tiles.push(wiTile(o,`${sh(b)} place`,a===b?'same spot as real life':`real: ${sh(a)}`,a!==b,o));});
  const bigChg=tiles.some(t=>t.includes('wi-chg'));
  focus.forEach(o=>{const a=R0.st.rec[o],b=R.st.rec[o];tiles.push(wiTile(`${o}’s record`,`${b.w}–${b.l}`,(a.w===b.w?'same as real life':`real: ${a.w}–${a.l}`)+` · ${anSign(b.pf-a.pf)} pts`,a.w!==b.w));});
  if(!bigChg){const rp=wiRipple1(R0,R,focus[0]);if(rp)tiles.splice(1,0,`<div class="an-tile wi-chg wi-big"><div style="min-width:0"><div class="k">Biggest change</div><div class="v">${anEsc(rp[1])}</div></div></div>`);}
  $('#wi-tiles').innerHTML=tiles.slice(0,4).join('');
  WI.last=X;wiChain(X);const ib=$('#wi-img');if(ib)ib.onclick=e=>{e.stopPropagation();wiImage(X,ib);};
  if(WI.jump){WI.jump=false;setTimeout(()=>{const o=$('#wi-out');if(o)o.scrollIntoView({behavior:'smooth',block:'start'});},60);}
  wiRipple(X);$('#wi-note').textContent=X.note+(done?'':' The playoffs haven’t been played yet.');
  if(WI.sel.k==='wi-inj'){$('#wi-odds-card').hidden=false;$('#wi-odds').innerHTML=WI.odds&&WI.odds.key===wiKey()?WI.odds.html:`<div class="an-det"><button class="wi-more" data-wi="odds" style="margin:0">Run 2,000 seasons</button> <span class="wi-on">His score each week is drawn from his real ${y} healthy games instead of his average.</span></div>`;
    const b=$('#wi-odds [data-wi="odds"]');if(b)b.onclick=e=>{e.stopPropagation();wiOdds();};}
  wiAnim(X);
}
function wiCause(X){const s=WI.sel,y=X.y;
  if(s.k==='wi-inj'){const P=wiP(s.p),w=X.sc.weeks;return {w:w[0]&&w[0].w,t:`${P[1]} stays healthy for ${s.o}`,s:`${X.sc.havg.toFixed(1)} a game in the ${w.length} week${w.length>1?'s':''} he missed (${wiWk(w.map(x=>x.w))}); starts in ${w.filter(x=>x.start).length}`};}
  if(s.k==='wi-line')return {w:s.w,t:s.in!=null?`${s.o} starts ${wiP(s.in)[1]} over ${wiP(s.out)[1]}`:`${s.o} benches ${wiP(s.out)[1]}`,s:`${anSign(X.sc.d)} points that week`};
  const t=WI.data.trades[s.i];return {w:t[1],t:t[6]?`The ${t[2]}/${t[4]} trade goes through`:`The ${t[2]}/${t[4]} trade never happens`,s:`${t[2]} ${t[6]?'gets':'keeps'} ${t[6]?t[3].map(p=>wiP(p)[1]).join(', '):t[5].map(p=>wiP(p)[1]).join(', ')}`};}
function wiChain(X){
  const st=[Object.assign({k:'cause'},wiCause(X))].concat(WIE.chain(X.R0,X.R));X.steps=st;
  const card=$('#wi-chain-card');card.hidden=st.length<2;if(st.length<2)return;
  const full=WI.chainAll,cut=8,show=full||st.length<=cut?st:st.slice(0,cut-1).concat(st.slice(-1));
  $('#wi-chain').innerHTML=show.map((x,i)=>`${!full&&st.length>cut&&i===cut-1?`<button class="wi-more wi-chmore" data-ch="1">Show all ${st.length} steps</button>`:''}<div class="wi-st k-${x.k}"><span class="dot"></span><span class="wk">${x.w?'Wk '+x.w:x.k==='final'?'End':''}</span><div><div class="t">${anEsc(x.t)}</div>${x.s?`<div class="s">${anEsc(x.s)}</div>`:''}</div></div>`).join('')+(full&&st.length>cut?`<button class="wi-more wi-chmore" data-ch="0">Show fewer</button>`:'');
  $('#wi-chain').querySelectorAll('[data-ch]').forEach(b=>b.onclick=e=>{e.stopPropagation();WI.chainAll=b.dataset.ch==='1';wiChain(X);});
}
/* ----- shareable image ----- */
async function wiImage(X,btn){
  const lbl=btn.querySelector('span'),old=lbl.textContent;lbl.textContent='Making image…';
  try{
    const W=1080,H=1350,cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');
    try{await Promise.all(['900 64px Archivo','700 30px Archivo','600 28px Inter','800 22px Inter'].map(f=>document.fonts.load(f)));}catch(e){}
    const img=o=>new Promise(r=>{if(!AVATARS[o])return r(null);const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=AVATARS[o];});
    const GOLD='#e3b341',INK='#f4f1ea',MUT='#9a9aa3',BG='#0f1115';
    g.fillStyle=BG;g.fillRect(0,0,W,H);
    const rg=g.createRadialGradient(W-120,80,40,W-120,80,760);rg.addColorStop(0,'rgba(227,179,65,.28)');rg.addColorStop(1,'rgba(227,179,65,0)');g.fillStyle=rg;g.fillRect(0,0,W,H);
    const av=async(o,x,y,r)=>{const im=await img(o);g.save();g.beginPath();g.arc(x+r,y+r,r,0,7);g.closePath();g.fillStyle='#2a2c33';g.fill();if(im){g.clip();g.drawImage(im,x,y,r*2,r*2);}else{g.fillStyle=INK;g.font=`800 ${r}px Archivo, sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText((o||'?')[0],x+r,y+r+2);g.textAlign='left';g.textBaseline='alphabetic';}g.restore();};
    const wrap=(t,x,y,mw,lh,max)=>{const w=t.split(' ');let line='',n=0;for(let i=0;i<w.length;i++){const tt=line?line+' '+w[i]:w[i];if(g.measureText(tt).width>mw&&line){g.fillText(line,x,y);y+=lh;line=w[i];if(++n>=max-1){const rest=w.slice(i).join(' ');let s=rest;while(g.measureText(s+'…').width>mw&&s.length)s=s.slice(0,-1);g.fillText(s+(s!==rest?'…':''),x,y);return y+lh;}}else line=tt;}g.fillText(line,x,y);return y+lh;};
    let y=96;g.fillStyle=GOLD;g.font='800 24px Inter, sans-serif';g.fillText('SLOOTS FANTASY FOOTBALL  ·  WHAT IF',72,y);
    y+=56;g.fillStyle=MUT;g.font='600 28px Inter, sans-serif';const kind={'wi-inj':'Injury','wi-line':'Lineup call','wi-trade':'Trade'}[WI.sel.k];g.fillText(`${kind} · ${X.y}${WI.sel.k==='wi-line'?' · week '+WI.sel.w:''}`,72,y);
    y+=86;g.fillStyle=INK;g.font='900 66px Archivo, sans-serif';y=wrap(X.title,72,y,W-144,76,4);
    y+=18;g.fillStyle='rgba(255,255,255,.12)';g.fillRect(72,y,W-144,2);y+=56;
    const {R,R0}=X,rows=[];
    if(R.done){if(R.rank[1]!==R0.rank[1])rows.push(['Champion',R.rank[1],R0.rank[1]]);
      X.focus.forEach(o=>{const a=WIE.finish(R0,o),b=WIE.finish(R,o);if(a!==b)rows.push([o,b===1?'Champion':b===12?'Last place':WIE.ord(b),a===1?'Champion':a===12?'Last place':WIE.ord(a),o]);});
      if(R.rank[12]!==R0.rank[12])rows.push(['Last place',R.rank[12],R0.rank[12]]);
      if(!rows.length){const h=WIE.headline(R0,R,X.focus[0]);rows.push(['Biggest change',h?h[1]:'Nothing changes','',null,1]);}}
    else X.focus.forEach(o=>{const a=R0.st.order.indexOf(o)+1,b=R.st.order.indexOf(o)+1;rows.push([o+' (standings)',WIE.ord(b),WIE.ord(a),o]);});
    for(const r of rows.slice(0,3)){g.fillStyle=MUT;g.font='800 22px Inter, sans-serif';g.fillText(r[0].toUpperCase(),72,y);y+=20;
      if(r[4]){g.fillStyle=GOLD;g.font='800 40px Archivo, sans-serif';y=wrap(r[1],72,y+40,W-144,48,2)+10;continue;}
      const isO=!!DB.alltime[r[1]]&&!r[3];
      if(isO){await av(r[1],72,y+8,38);}else if(r[3]){await av(r[3],72,y+8,38);}
      g.fillStyle=GOLD;g.font='900 50px Archivo, sans-serif';g.fillText(r[1],72+92,y+64);const wv=g.measureText(r[1]).width;
      g.fillStyle=MUT;g.font='600 28px Inter, sans-serif';g.fillText(`real life: ${r[2]}`,72+92+wv+24,y+62);y+=140;}
    const steps=(X.steps||[]).filter(s=>s.k!=='cause'&&s.k!=='final');
    if(steps.length&&y<H-260){g.fillStyle='rgba(255,255,255,.12)';g.fillRect(72,y,W-144,2);y+=54;g.fillStyle=MUT;g.font='800 22px Inter, sans-serif';g.fillText('HOW IT HAPPENED',72,y);y+=18;
      const key=steps.filter(s=>s.k==='game'&&/^(Championship|Last-place game|Semifinals)/.test(s.t)),pick=[...steps.filter(s=>s.k==='flip').slice(0,1),...key.slice(-2),...steps.filter(s=>s.k==='flip').slice(1),...steps.filter(s=>s.k==='game'&&!key.includes(s))].slice(0,3);
      for(const s of pick){if(y>H-230)break;g.fillStyle=GOLD;g.beginPath();g.arc(84,y+30,7,0,7);g.fill();g.fillStyle=INK;g.font='700 30px Archivo, sans-serif';y=wrap((s.w?'Wk '+s.w+' · ':'')+s.t,108,y+40,W-180,38,2);g.fillStyle=MUT;g.font='500 24px Inter, sans-serif';y=wrap(s.s,108,y,W-180,30,1)+14;}}
    const H2=Math.min(H,Math.max(1080,y+190)),out=document.createElement('canvas');out.width=W;out.height=H2;const o2=out.getContext('2d');o2.drawImage(cv,0,0);
    o2.fillStyle='rgba(255,255,255,.12)';o2.fillRect(72,H2-118,W-144,2);o2.fillStyle=MUT;o2.font='600 24px Inter, sans-serif';o2.fillText('slootsfantasyfootball.github.io/Dashboard',72,H2-66);
    o2.fillStyle=GOLD;o2.font='800 24px Inter, sans-serif';o2.textAlign='right';o2.fillText('Replay it yourself ›',W-72,H2-66);
    const blob=await new Promise(r=>out.toBlob(r,'image/png'));const name=`what-if-${X.y}.png`,file=new File([blob],name,{type:'image/png'});
    const url=location.href.split('#')[0]+anHash();
    if(navigator.canShare&&navigator.canShare({files:[file]})&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({files:[file],title:X.title,text:url});}catch(e){}lbl.textContent=old;return;}
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);
    lbl.textContent='Image saved';setTimeout(()=>lbl.textContent=old,1800);
  }catch(e){lbl.textContent='Couldn’t make image';setTimeout(()=>lbl.textContent=old,2000);}
}
function wiTile(k,v,sub,chg,o){return `<div class="an-tile${chg?' wi-chg':''}">${o||DB.alltime[v]?avatarHTML(o||v):''}<div style="min-width:0"><div class="k">${anEsc(k)}</div><div class="v">${anEsc(v||'—')}</div><div class="s">${anEsc(sub)}</div></div></div>`;}
function wiKey(){const s=WI.sel;return s?[s.k,s.y,s.o,s.p,s.w,s.out,s.in,s.i].join('|'):'';}
/* ----- animation: standings week by week, then the bracket ----- */
function wiAnim(X){
  const {R,R0}=X,H=R.hist,H0=R0.hist,tbl=$('#wi-tbl'),feed=$('#wi-feed'),sc=$('#wi-scrub'),pp=$('#wi-pp');
  if(WI.play&&WI.play.t)clearInterval(WI.play.t);
  const owners=H[0].order.slice(),rowH=innerWidth<620?34:36,focus=new Set(X.focus);
  tbl.style.height=(owners.length*rowH+4)+'px';
  tbl.innerHTML=owners.map(o=>`<div class="wi-r${focus.has(o)?' f':''}" data-o="${anEsc(o)}"><span class="rk"></span>${avatarHTML(o)}<span class="nm">${anEsc(o)}</span><span class="rc"></span><span class="pf"></span><span class="mv"></span></div>`).join('')+`<div class="wi-cut"></div>`;
  const rows={};tbl.querySelectorAll('.wi-r').forEach(el=>rows[el.dataset.o]=el);
  const steps=H.length+(R.done?1:0);sc.max=String(steps-1);
  const flips=R.st.res.filter(r=>r.flip||(X.focus.includes(r.a)||X.focus.includes(r.b))&&(Math.abs(r.sa-r.ra)>0.005||Math.abs(r.sb-r.rb)>0.005));
  const draw=i=>{
    if(!tbl.isConnected){if(WI.play&&WI.play.t){clearInterval(WI.play.t);WI.play.t=null;}return;}
    const k=Math.min(i,H.length-1),h=H[k],h0=H0[k];sc.value=String(i);
    $('#wi-wk').textContent=i>=H.length?'Playoffs':`Week ${h.w} of ${H.length}`;
    h.order.forEach((o,j)=>{const el=rows[o],r=h.rec[o],j0=h0.order.indexOf(o),d=j0-j;el.style.transform=`translateY(${j*rowH}px)`;
      el.querySelector('.rk').textContent=j+1;el.querySelector('.rc').textContent=`${r.w}–${r.l}`;el.querySelector('.pf').textContent=r.pf.toFixed(1);
      const mv=el.querySelector('.mv');mv.textContent=d>0?`▲${d}`:d<0?`▼${-d}`:'';mv.className='mv'+(d>0?' up':d<0?' dn':'');mv.title=d?`Real life: ${anOrd(j0+1)}`:'';
      el.classList.toggle('po',j<R.pt);});
    const cut=tbl.querySelector('.wi-cut');cut.style.transform=`translateY(${R.pt*rowH}px)`;
    const shown=flips.filter(r=>r.w<=h.w);
    feed.innerHTML=(shown.length?shown.slice().reverse().map(r=>{const W=r.win,L=W===r.a?r.b:r.a,sw=W===r.a?r.sa:r.sb,sl=W===r.a?r.sb:r.sa,rw=r.a,rl=r.b;
      return `<div class="wi-ev${r.flip?' flip':''}"><span class="w">Wk ${r.w}</span><span>${r.flip?`<b>${anEsc(W)}</b> beats ${anEsc(L)} <span class="mut">${sw.toFixed(1)}–${sl.toFixed(1)}</span><small>Real life: ${anEsc(rw)} won ${r.ra.toFixed(1)}–${r.rb.toFixed(1)}</small>`:`${anEsc(W)} beats ${anEsc(L)} <span class="mut">${sw.toFixed(1)}–${sl.toFixed(1)}</span><small>same result · real ${r.ra.toFixed(1)}–${r.rb.toFixed(1)}</small>`}</span></div>`;}).join(''):'<div class="mut wi-ev0">No games changed yet.</div>');
    $('#wi-brk-card').hidden=!(R.done&&i>=H.length);if(R.done&&i>=H.length)wiBracket(X);
  };
  let i=0;const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stop=()=>{if(WI.play&&WI.play.t){clearInterval(WI.play.t);WI.play.t=null;}pp.textContent='▶';pp.setAttribute('aria-label','Play');};
  const start=()=>{if(i>=steps-1)i=0;pp.textContent='❚❚';pp.setAttribute('aria-label','Pause');WI.play.t=setInterval(()=>{i++;draw(i);if(i>=steps-1)stop();},innerWidth<620?520:440);};
  WI.play={t:null};
  sc.oninput=()=>{stop();i=+sc.value;draw(i);};
  pp.onclick=()=>{if(WI.play.t)stop();else start();};
  $('#wi-skip').onclick=()=>{stop();i=steps-1;draw(i);};
  if(reduce){i=steps-1;draw(i);stop();}else{draw(0);start();}
}
function wiBracket(X){
  const {R,R0}=X,TR=[['Championship bracket','Championship'],["Winners' consolation",'Places 3–6'],['Consolation ladder','Consolation'],['_final','Final standings']];
  const same=g=>g.win===g.real.win&&((g.a===g.real.a&&g.b===g.real.b)||(g.a===g.real.b&&g.b===g.real.a));
  const chg={};for(const [t] of TR)chg[t]=t==='_final'?Object.keys(R.rank).some(k=>R.rank[k]!==R0.rank[k]):R.games.some(g=>g.track===t&&!same(g));
  if(!WI.btab||!TR.some(t=>t[0]===WI.btab))WI.btab='Championship bracket';
  const ord=n=>n===12?'last place':anOrd(n);
  const gm=g=>{const d=R.decides[g.gi]||{},lb=d.w?(d.w===1?'For the title':d.l?`For ${anOrd(d.w)}${d.l===12?' (loser finishes last)':''}`:`Winner finishes ${ord(d.w)}`):(d.l===12?'Loser finishes last':'');
    const rw=g.real.win,rl=g.real.win===g.real.a?g.real.b:g.real.a,rs=g.real.win===g.real.a?[g.real.as,g.real.bs]:[g.real.bs,g.real.as],sm=same(g);
    const t=(o,v)=>`<div class="t${o===g.win?' w':''}">${avatarHTML(o)}<span class="n">${anEsc(o)}</span><b>${v.toFixed(1)}</b></div>`;
    return `<div class="wi-g${sm?'':' chg'}">${lb?`<div class="lb">${lb}</div>`:''}${t(g.a,g.sa)}${t(g.b,g.sb)}<div class="rl">${sm?'Same as real life':`Real life: ${anEsc(rw)} ${rs[0].toFixed(1)}, ${anEsc(rl)} ${rs[1].toFixed(1)}`}</div></div>`;};
  let body;
  if(WI.btab==='_final'){body=`<div class="wi-fin"><div class="hd"><span></span><span>What if</span><span>Real life</span></div>${Object.keys(R.rank).map(Number).sort((a,b)=>a-b).map(k=>{const a=R.rank[k],b=R0.rank[k],c=a!==b;
      return `<div class="${c?'chg':''}"><span class="k">${k===1?'🏆':k===12?'🚽':anOrd(k)}</span><span class="o">${avatarHTML(a)}${anEsc(a)}</span><span class="o r">${avatarHTML(b)}${anEsc(b)}</span></div>`;}).join('')}</div>`;}
  else{const G=R.games.filter(g=>g.track===WI.btab),rounds=[...new Set(G.map(g=>g.round))];
    body=`<div class="wi-brk" style="--n:${Math.max(rounds.length,1)}">${rounds.map(r=>`<div class="wi-rd"><div class="h">${anEsc(r)}${G.find(g=>g.round===r).ws.length>1?' · 2 weeks':` · wk ${G.find(g=>g.round===r).ws[0]}`}</div>${G.filter(g=>g.round===r).map(gm).join('')}</div>`).join('')}</div>`;}
  $('#wi-brk').innerHTML=`<div class="wi-btabs" role="tablist">${TR.map(([t,l])=>`<button role="tab" class="${WI.btab===t?'on':''}" data-bt="${anEsc(t)}">${l}${chg[t]?'<i title="Different from real life"></i>':''}</button>`).join('')}</div>${body}`;
  $('#wi-brk').querySelectorAll('[data-bt]').forEach(b=>b.onclick=e=>{e.stopPropagation();WI.btab=b.dataset.bt;wiBracket(X);});
}
function wiRipple(X){
  const {R,R0}=X,done=R.done,rows=[],y=X.y;
  const owners=WIE.S(y).owners;
  const sg=r=>{const n={};Object.values(r.shot).forEach(v=>n[v[0]]=(n[v[0]]||0)+1);return n;};const s0=sg(R0),s1=sg(R);
  const pl=n=>n===1?'champion':n===2?'runner-up':anOrd(n);
  for(const o of owners){const bits=[];let imp=X.focus.includes(o)?5:0;
    if(done){const f0=wiFinish(R0,o),f1=wiFinish(R,o);
      if(f0!==f1){bits.push(f1===1?'<b>wins the title</b>':`finishes <b>${pl(f1)}</b> instead of ${f0===1?'winning the title':pl(f0)}`);imp+=Math.abs(f0-f1);}
      if(f0===1||f1===1)imp+=100;if(f0===12||f1===12)imp+=40;
      if(f1===1&&f0!==1){const n=(DB.alltime[o]||{}).champs||0;bits.push(n?`title #${n+1}`:'<b>first title</b>');}
      if(f0===1&&f1!==1){const n=(DB.alltime[o]||{}).champs||0;bits.push(n<=1?'loses <b>his only title</b>':`down to ${n-1} titles`);}
      if(f1===12&&f0!==12){const n=(DB.alltime[o]||{}).loser||0;bits.push(n?`last-place finish #${n+1}`:'<b>first last-place finish</b>');}
      if(f0===12&&f1!==12){const n=(DB.alltime[o]||{}).loser||0;bits.push(n<=1?'<b>avoids his only last place</b>':'one fewer last place');}}
    const p0=R0.st.order.indexOf(o)<R0.pt,p1=R.st.order.indexOf(o)<R.pt;
    if(done&&p0!==p1){bits.push(p1?'makes the playoffs':'misses the playoffs');imp+=20;}
    const a=R0.st.rec[o],b=R.st.rec[o];if(a.w!==b.w)bits.push(`${b.w}–${b.l} (real ${a.w}–${a.l})`);
    const d=(s1[o]||0)-(s0[o]||0);if(d){bits.push(`${d>0?'+':'−'}${Math.abs(d)} shotgun${Math.abs(d)>1?'s':''}`);imp+=3;}
    if(bits.length)rows.push([imp,`<div>${avatarHTML(o)}<span><div class="nm">${anEsc(o)}</div><div class="mut wi-bits">${bits.join(' · ')}</div></span></div>`]);}
  rows.sort((a,b)=>b[0]-a[0]);
  $('#wi-rip').innerHTML=rows.map(r=>r[1]).join('')||'<div class="mut">Nothing changes. Every result stays the same.</div>';
}
function wiOdds(){
  const s=WI.sel;if(!s||s.k!=='wi-inj')return;const box=$('#wi-odds');box.innerHTML='<div class="an-det mut">Running…</div>';
  setTimeout(()=>{
    const y=s.y,c=WIE.S(y),F=WIE.injuryFast(y,s.o,s.p);const hs=[];for(const w in (c.pts[s.p]||{}))if(+w<=c.s.reg&&c.ply[s.p][w])hs.push(c.pts[s.p][w]||0);
    if(!hs.length){box.innerHTML='<div class="an-det mut">Not enough healthy games.</div>';return;}
    const N=2000,fin={},champ={};let seedT=0;
    for(let n=0;n<N;n++){const delta={};for(const f of F){const v=hs[Math.floor(Math.random()*hs.length)];(delta[f.w]=delta[f.w]||{})[s.o]=(f.start?f.rest+v:f.rest)-f.base;}
      const R=WIE.replay(y,delta,{fast:1});
      if(R.rank){const f=wiFinish(R,s.o);fin[f]=(fin[f]||0)+1;champ[R.rank[1]]=(champ[R.rank[1]]||0)+1;}else{const f=R.st.order.indexOf(s.o)+1;fin[f]=(fin[f]||0)+1;}seedT+=R.st.order.indexOf(s.o)+1;}
    const done=wiDone(y),pct=v=>(100*v/N),bar=(l,v,cls)=>`<div class="wi-ob${cls?' '+cls:''}"><span class="l">${l}</span><span class="b"><i style="width:${pct(v).toFixed(1)}%"></i></span><span class="p">${pct(v)<0.5&&v?'<1':Math.round(pct(v))}%</span></div>`;
    const fk=Object.keys(fin).map(Number).sort((a,b)=>a-b);
    const html=`<div class="wi-odds"><div><div class="h">${anEsc(s.o)}’s finish</div>${fk.map(k=>bar(done?wiPlace(k,1):anOrd(k),fin[k],k===1?'g':'')).join('')}</div>
      ${done?`<div><div class="h">Who wins the title</div>${Object.entries(champ).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([o,v])=>bar(o,v,o===s.o?'g':'')).join('')}</div>`:''}</div>`;
    WI.odds={key:wiKey(),html};box.innerHTML=html;
  },30);
}
function wiHash(){if(AN.panel==='wi-top')return '#/analytics/wi-top';const s=WI.sel,k=AN.panel,p=[k,WI.season];
  if(s&&s.k===k){if(k==='wi-inj')p.push(s.o,wiP(s.p)[0]);else if(k==='wi-line')p.push(s.w,s.o,wiP(s.out)[0],s.in==null?0:wiP(s.in)[0]);else{const t=WI.data.trades[s.i];p.push(t[6]?'vetoed':wiTradeList(s.y).findIndex(r=>r.i===s.i)+1);}}
  return '#/analytics/'+p.map(v=>encodeURIComponent(v)).join('/');}
function wiRoute(k,rest){ // rest from the URL, applied once the data is in
  WI.pending=null;if(k==='wi-top'||!rest||!rest.length)return;
  const apply=()=>{const y=+rest[0];if(!WI.data.seasons[y])return;WI.season=y;WI.own='all';WI.showAll=false;
    if(k==='wi-inj'&&rest[1]&&rest[2]){const p=wiPid(rest[2]);if(p>=0&&WI.data.seasons[y].inj.some(r=>r[0]===rest[1]&&r[1]===p))WI.sel={k,y,o:rest[1],p};}
    else if(k==='wi-line'&&rest[3]){const w=+rest[1],o=rest[2],out=wiPid(rest[3]),inn=rest[4]&&rest[4]!=='0'?wiPid(rest[4]):null;if(out>=0)WI.sel={k,y,w,o,out,in:inn};}
    else if(k==='wi-trade'&&rest[1]){const L=wiTradeList(y);const r=rest[1]==='vetoed'?L.find(r=>r.t[6]):L[+rest[1]-1];if(r)WI.sel={k,y,i:r.i};}};
  if(WI.data)apply();else WI.pending=apply;
}
