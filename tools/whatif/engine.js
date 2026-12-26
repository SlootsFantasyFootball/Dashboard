/* What-if replay engine. Pure functions, no DOM. Embedded in index.html between the WHATIF-ENGINE markers
   (tools/whatif/embed.py) and tested with node (tools/whatif/test.js). */
var WIE=(function(){
  let D,DB,PO,SHOT;            // whatif.json, league-data, playoff-data, shotgun weeks [[y,w,reg,shot?,...]]
  const C={};                  // per-season cache
  function init(data,db,po,shot){D=data;DB=db;PO=po;SHOT=shot||[];for(const k in C)delete C[k];}
  const r2=v=>Math.round(v*100)/100;
  function S(y){
    if(C[y])return C[y];
    const s=D.seasons[y];if(!s)return null;
    const weeks=Object.keys(s.wk).map(Number).sort((a,b)=>a-b);
    const score={},pts={},ply={},where={};
    for(const w of weeks){score[w]={};
      for(const o in s.wk[w]){let t=0;for(const [p,sl,v,pl] of s.wk[w][o]){if(sl!==20&&sl!==21)t+=v||0;(pts[p]=pts[p]||{})[w]=v;(ply[p]=ply[p]||{})[w]=pl;((where[w]=where[w]||{})[p]=o);}score[w][o]=r2(t);}}
    const games=DB.games.filter(g=>g.s===+y);
    return C[y]={s,weeks,score,pts,ply,where,games,owners:Object.keys(s.wk[weeks[0]]),avgB:{}};
  }
  // season average going into week w (weeks he played, any roster)
  function avgBefore(c,p,w){const k=p+'|'+w;if(k in c.avgB)return c.avgB[k];let t=0,n=0;const P=c.pts[p]||{},L=c.ply[p]||{};for(const x in P){if(+x<w&&L[x]){t+=P[x]||0;n++;}}return c.avgB[k]=n?t/n:((c.s.pj||{})[p]||0);}   // before his first game: ESPN's projection for it
  const DUMMY=-1;              // a waiver-level RB/WR/TE filling a freed roster spot
  const elig=(p,sl)=>p===DUMMY?(sl===2||sl===4||sl===23):(D.players[p][3]>>>sl)&1;
  // best lineup by "choice" value; returns {tot: actual points of the chosen, ch: chosen players}
  function lineup(c,list){ // list: [{p, choose, score}]
    const SL=c.s.slots,n=SL.length,F=1<<n;let best=new Map([[0,{c:0,a:0,ch:[]}]]);
    for(const it of list){const nb=new Map(best);
      for(const [m,v] of best){for(let j=0;j<n;j++){if(m&(1<<j)||!elig(it.p,SL[j]))continue;
        // fill slots of one type left to right so equal states don't multiply
        let dup=false;for(let k=0;k<j;k++)if(SL[k]===SL[j]&&!(m&(1<<k))){dup=true;break;}if(dup)continue;
        const nm=m|(1<<j),cv=v.c+it.choose+1000,o=nb.get(nm);if(!o||cv>o.c)nb.set(nm,{c:cv,a:v.a+it.score,ch:v.ch.concat(it.p)});}}
      best=nb;}
    let top=null;for(const v of best.values())if(!top||v.c>top.c)top=v;return {tot:top.a,ch:top.ch};
  }
  // rule-based lineup for an owner's roster in week w. overrides: {p:{choose,score,play}}; roster: array of players
  function ruleScore(c,w,roster,ov){
    ov=ov||{};const list=[];
    for(const p of roster){if(p===DUMMY){list.push({p,choose:c.s.wl||0,score:c.s.wl||0});continue;}const o=ov[p];const plays=o?o.play:(c.ply[p]&&c.ply[p][w]);if(!plays)continue;
      list.push({p,choose:(o&&o.choose!=null?o.choose:avgBefore(c,p,w))+Math.abs(D.players[p][0])%1000*1e-9,score:o&&o.score!=null?o.score:((c.pts[p]||{})[w]||0)});}
    return lineup(c,list);
  }
  const roster=(c,w,o)=>(c.s.wk[w][o]||[]).map(e=>e[0]);

  /* ---------- scenarios: each returns {delta:{w:{owner:d}}, notes:[...]} ---------- */
  function injury(y,o,p,sample){ // sample: function(week)->score, or null for healthy average
    const c=S(y),s=c.s,cs=s.inj.find(r=>r[0]===o&&r[1]===p);if(!cs)return null;
    const h=s.havg[p]||0,delta={},weeks=[];
    for(const w of cs[2]){if(!s.wk[w]||!s.wk[w][o])continue;
      const R=roster(c,w,o),R2=R.includes(p)?R:R.concat(p);
      const base=ruleScore(c,w,R),sc=sample?sample(w):h;
      const alt=ruleScore(c,w,R2,{[p]:{play:1,choose:Math.max(avgBefore(c,p,w),h),score:sc}});
      const d=alt.tot-base.tot;(delta[w]=delta[w]||{})[o]=d;weeks.push({w,d,start:alt.ch.includes(p),sc});}
    return {delta,weeks,havg:h};
  }
  // precomputed pieces for fast odds runs: per week, whether he starts and the rest of the lineup
  function injuryFast(y,o,p){
    const c=S(y),s=c.s,cs=s.inj.find(r=>r[0]===o&&r[1]===p);if(!cs)return null;const h=s.havg[p]||0,out=[];
    for(const w of cs[2]){if(!s.wk[w]||!s.wk[w][o])continue;const R=roster(c,w,o),R2=R.includes(p)?R:R.concat(p);
      const base=ruleScore(c,w,R).tot,alt=ruleScore(c,w,R2,{[p]:{play:1,choose:Math.max(avgBefore(c,p,w),h),score:0}});
      out.push({w,start:alt.ch.includes(p),rest:alt.tot,base});}
    return out;
  }
  function lineupCall(y,w,o,outP,inP){
    const c=S(y),row=c.s.wk[w]&&c.s.wk[w][o];if(!row)return null;
    const a=row.find(e=>e[0]===outP),b=inP==null?null:row.find(e=>e[0]===inP);if(!a)return null;
    const d=(b?(b[2]||0):0)-(a[2]||0);return {delta:{[w]:{[o]:d}},d};
  }
  function trade(t){ // t = D.trades row
    const [y,w0,A,pa,B,pb,veto]=t,c=S(y),delta={},weeks=[];
    for(const w of c.weeks){if(w<w0)continue;
      const RA=roster(c,w,A),RB=roster(c,w,B);
      let nA=RA.slice(),nB=RB.slice();
      if(veto){ // let it go through: A gets pa, B gets pb (if still on either team)
        const pool=new Set(RA.concat(RB));
        nA=RA.filter(p=>!pb.includes(p)).concat(pa.filter(p=>pool.has(p)&&!RA.includes(p)));
        nB=RB.filter(p=>!pa.includes(p)).concat(pb.filter(p=>pool.has(p)&&!RB.includes(p)));
      }else{ // undo: players A got go back to B, and vice versa (only while they're still on the receiving team)
        const backToB=pa.filter(p=>RA.includes(p)),backToA=pb.filter(p=>RB.includes(p));
        nA=RA.filter(p=>!backToB.includes(p)).concat(backToA);nB=RB.filter(p=>!backToA.includes(p)).concat(backToB);
      }
      // keep each roster its real size: drop the least useful extras, fill gaps with a waiver-level player (same as tools/analytics/trades.py)
      const size=(L,n)=>{const v=p=>avgBefore(c,p,w);if(L.length>n)return L.slice().sort((a,b)=>v(a)-v(b)).slice(L.length-n);return L.concat(Array(n-L.length).fill(DUMMY));};
      if(nA.length!==RA.length)nA=size(nA,RA.length);if(nB.length!==RB.length)nB=size(nB,RB.length);
      const dA=ruleScore(c,w,nA).tot-ruleScore(c,w,RA).tot,dB=ruleScore(c,w,nB).tot-ruleScore(c,w,RB).tot;
      if(Math.abs(dA)>1e-9||Math.abs(dB)>1e-9){delta[w]={[A]:dA,[B]:dB};}weeks.push({w,dA,dB});}
    return {delta,weeks};
  }

  /* ---------- replay a season with score changes ---------- */
  function bracketPlan(y){
    const c=S(y);if(c.plan!==undefined)return c.plan;
    const P=PO[y];if(!P)return c.plan=null;
    const real=standings(y,{}),seed={};real.order.forEach((o,i)=>seed[o]=i+1);
    const games=[];
    P.tracks.forEach((t,ti)=>t.rounds.forEach((r,ri)=>{const wk=(r.meta.match(/\d+/g)||[]).map(Number);const ws=wk.length>1?range(wk[0],wk[1]):wk;
      r.games.forEach(g=>{if(g.bye)return;games.push({t:ti,track:t.title,round:r.name,ri,ws,a:g.a,b:g.b,win:g.win,as:g.as,bs:g.bs});});}));
    games.forEach((g,i)=>g.i=i);games.sort((x,z)=>x.ws[0]-z.ws[0]||x.t-z.t||x.i-z.i);
    const last={};
    for(const g of games){g.src=[g.a,g.b].map(tm=>last[tm]?{g:last[tm].g,won:last[tm].g.win===tm}:{seed:seed[tm]});last[g.a]={g};last[g.b]={g};}
    const rank={};(P.standings||[]).forEach(s=>{const L=last[s.team];rank[s.rk]=L?{g:L.g,won:L.g.win===s.team}:{seed:seed[s.team]};});
    return c.plan={games,rank,seed};
  }
  function range(a,b){const r=[];for(let i=a;i<=b;i++)r.push(i);return r;}
  function weekScore(c,delta,w,o){return r2((c.score[w]&&c.score[w][o]||0)+((delta[w]&&delta[w][o])||0));}
  // standings order: wins, then points. 2018 broke ties on record among the tied teams first.
  function sorter(y,rec,hh){const h=o=>Object.keys(rec).reduce((s,t)=>s+(rec[t].w===rec[o].w?(hh[o+'|'+t]||0):0),0);
    return Object.keys(rec).sort((x,z)=>rec[z].w-rec[x].w||(+y===2018?h(z)-h(x):0)||rec[z].pf-rec[x].pf);}
  function standings(y,delta){
    const c=S(y),rec={};c.owners.forEach(o=>rec[o]={w:0,l:0,pf:0,pa:0});const res=[],hh={};
    for(const g of c.games){const a=g.win,b=g.lose,sa=r2(g.ws+((delta[g.w]&&delta[g.w][a])||0)),sb=r2(g.ls+((delta[g.w]&&delta[g.w][b])||0));
      const aw=sa>sb||(sa===sb);const W=aw?a:b,L=aw?b:a;rec[W].w++;rec[L].l++;hh[W+'|'+L]=(hh[W+'|'+L]||0)+1;rec[a].pf+=sa;rec[a].pa+=sb;rec[b].pf+=sb;rec[b].pa+=sa;
      res.push({w:g.w,a,b,sa,sb,win:W,flip:W!==a,ra:g.ws,rb:g.ls});}
    const order=sorter(y,rec,hh);
    return {rec,order,res};
  }
  function replay(y,delta,opt){
    delta=delta||{};const c=S(y),st=standings(y,delta),plan=bracketPlan(y),out={y,st,games:[],rank:null,shot:{}};
    // standings after each week (for the animation)
    const by={},hist=[],hh={};c.owners.forEach(o=>by[o]={w:0,l:0,pf:0});
    const wks=opt&&opt.fast?[]:[...new Set(st.res.map(r=>r.w))].sort((a,b)=>a-b);
    for(const w of wks){for(const r of st.res.filter(r=>r.w===w)){const L=r.win===r.a?r.b:r.a;by[r.win].w++;by[L].l++;hh[r.win+'|'+L]=(hh[r.win+'|'+L]||0)+1;by[r.a].pf+=r.sa;by[r.b].pf+=r.sb;}
      hist.push({w,order:sorter(y,by,hh),rec:JSON.parse(JSON.stringify(by))});}
    out.hist=hist;
    if(plan&&c.s.thru>=Math.max(...plan.games.map(g=>g.ws[g.ws.length-1]))){
      const team=src=>src.seed?st.order[src.seed-1]:(src.won?src.g._w:src.g._l);
      for(const g of plan.games){const A=team(g.src[0]),B=team(g.src[1]);
        const sa=r2(g.ws.reduce((t,w)=>t+weekScore(c,delta,w,A),0)),sb=r2(g.ws.reduce((t,w)=>t+weekScore(c,delta,w,B),0));
        const aw=sa>sb||(sa===sb&&st.order.indexOf(A)<st.order.indexOf(B));g._w=aw?A:B;g._l=aw?B:A;
        out.games.push({gi:plan.games.indexOf(g),track:g.track,round:g.round,ws:g.ws,a:A,b:B,sa,sb,win:g._w,real:{a:g.a,b:g.b,as:g.as,bs:g.bs,win:g.win}});}
      out.rank={};out.decides={};for(const k in plan.rank){const r=plan.rank[k];out.rank[k]=r.seed?st.order[r.seed-1]:(r.won?r.g._w:r.g._l);
        if(r.g){const gi=plan.games.indexOf(r.g);(out.decides[gi]=out.decides[gi]||{})[r.won?'w':'l']=+k;}}
    }
    if(!(opt&&opt.fast))for(const s of SHOT){if(s[0]!==+y||!s[3]||!c.score[s[1]])continue;let lo=null,lv=1e9;for(const o of c.owners){const v=weekScore(c,delta,s[1],o);if(v<lv){lv=v;lo=o;}}out.shot[s[1]]=[lo,lv,s[4][0][0]];}
    out.pt=c.s.pt;out.done=!!out.rank;
    return out;
  }

  /* ---------- shared story helpers (used by the page and by top.js) ---------- */
  const ord=n=>{const s=['th','st','nd','rd'],v=n%100;return n+(s[(v-20)%10]||s[v]||s[0]);};
  const finish=(r,o)=>{if(!r.rank)return null;const k=Object.keys(r.rank).find(k=>r.rank[k]===o);return k?+k:null;};
  function headline(R0,R,o){ // biggest single consequence beyond one game, or null → [weight, text]
    const pl=n=>n===1?'wins the title':n===2?'finishes runner-up':`finishes ${ord(n)}`;
    if(R.rank&&R0.rank){
      if(R.rank[1]!==R0.rank[1])return [100,`${R.rank[1]} wins the title instead of ${R0.rank[1]}`];
      if(R.rank[12]!==R0.rank[12])return [100,`${R0.rank[12]} avoids last place (${R.rank[12]} finishes last)`];
      const P0=new Set(R0.st.order.slice(0,R0.pt)),P1=new Set(R.st.order.slice(0,R.pt));
      const inn=[...P1].find(t=>!P0.has(t));if(inn)return [60,`${inn} makes the playoffs instead of ${[...P0].find(t=>!P1.has(t))}`];
      const f0=finish(R0,o),f1=finish(R,o);if(f0!==f1)return [30,`${o} ${pl(f1)} instead of ${ord(f0)}`];
      const ch=Object.keys(R.rank).filter(k=>R.rank[k]!==R0.rank[k]);if(ch.length)return [25,`${R.rank[ch[0]]} finishes ${ord(+ch[0])} instead of ${R0.rank[ch[0]]}`];
      const s0=R0.st.order.slice(0,R0.pt).join(),s1=R.st.order.slice(0,R.pt).join();
      if(s0!==s1){const a=R0.st.order.indexOf(o)+1,b=R.st.order.indexOf(o)+1;return [20,a!==b&&b<=R.pt?`${o} moves to the ${b} seed (was ${a})`:'playoff seeding changes'];}
    }else if(R.st&&R0.st){const a=R0.st.order.indexOf(o)+1,b=R.st.order.indexOf(o)+1;if(a!==b)return [20,`${o} moves to ${ord(b)} in the standings (now ${ord(a)})`];}
    return null;
  }
  function drama(R0,R,focus){ // how big a change is, for ranking scenarios
    if(!R.rank||!R0.rank)return 0;let s=0;const AT=DB.alltime||{};
    if(R.rank[1]!==R0.rank[1]){s+=100;if(!(AT[R.rank[1]]||{}).champs)s+=15;if(((AT[R0.rank[1]]||{}).champs||0)<=1)s+=15;}
    if(R.rank[12]!==R0.rank[12]){s+=100;if(!(AT[R.rank[12]]||{}).loser)s+=15;if(((AT[R0.rank[12]]||{}).loser||0)<=1)s+=15;}   // last place counts as much as the title
    const P0=new Set(R0.st.order.slice(0,R0.pt));s+=20*R.st.order.slice(0,R.pt).filter(t=>!P0.has(t)).length;
    for(const k in R.rank){const o=R.rank[k],f0=finish(R0,o);s+=Math.abs(f0-k)*(focus.includes(o)?2:1);}
    return s;
  }
  function calls(y){ // single bench swaps that flip a lost game and change something beyond it
    const c=S(y);if(c.calls)return c.calls;const out=[],plan=bracketPlan(y),R0=replay(y,{},{fast:1});
    const tryGame=(w,o,margin,label,stake)=>{const row=c.s.wk[w]&&c.s.wk[w][o];if(!row)return;let best=null;
      const st=row.filter(e=>e[1]!==20&&e[1]!==21),bn=row.filter(e=>e[1]===20);
      for(const s of st){for(const b of bn){if(!elig(b[0],s[1]))continue;const g=(b[2]||0)-(s[2]||0);if(g>margin&&(!best||g>best.g))best={g,s,b};}
        if((s[2]||0)<0&&-(s[2]||0)>margin&&(!best||-(s[2]||0)>best.g))best={g:-(s[2]||0),s,b:null};}
      if(!best)return;const R=replay(y,{[w]:{[o]:best.g}},{fast:1}),rip=headline(R0,R,o);if(!rip)return;
      out.push({w,o,out:best.s[0],in:best.b?best.b[0]:null,g:best.g,margin,label,stake,ps:best.s[2],pb:best.b?best.b[2]:0,rip:rip[1],imp:rip[0],drama:drama(R0,R,[o])});};
    for(const g of c.games)tryGame(g.w,g.lose,g.ws-g.ls,`Wk ${g.w} vs ${g.win}`,0);
    if(plan&&c.s.thru>=Math.max(...plan.games.map(g=>g.ws[g.ws.length-1])))for(const g of plan.games){if(g.ws.length>1)continue;const L=g.win===g.a?g.b:g.a,m=Math.abs(g.as-g.bs);
      const st=g.track==='Championship bracket'?(g.round==='Championship'?3:g.round==='Semifinals'?2:1):0.5;
      tryGame(g.ws[0],L,m,`${g.track==='Championship bracket'?g.round:g.track==='Consolation ladder'?'Consolation':'Placement game'} vs ${g.win}`,st);}
    return c.calls=out.sort((a,b)=>a.w-b.w||a.margin-b.margin);
  }
  function chain(R0,R){ // step-by-step story of how the change spread
    const steps=[],f1=v=>v.toFixed(1);
    for(const r of R.st.res.filter(r=>r.flip)){const W=r.win,L=W===r.a?r.b:r.a,sw=W===r.a?r.sa:r.sb,sl=W===r.a?r.sb:r.sa;
      steps.push({k:'flip',w:r.w,t:`${W} beats ${L} ${f1(sw)}–${f1(sl)}`,s:`Real life: ${r.a} won ${f1(r.ra)}–${f1(r.rb)}`});}
    if(R.done&&R0.done){
      const pt=R.pt,o0=R0.st.order,o1=R.st.order,P0=new Set(o0.slice(0,pt)),P1=new Set(o1.slice(0,pt));
      const inn=o1.slice(0,pt).filter(t=>!P0.has(t)),out=o0.slice(0,pt).filter(t=>!P1.has(t));
      const mv=a=>a.map(t=>`${t} ${ord(o1.indexOf(t)+1)} (was ${ord(o0.indexOf(t)+1)})`).join(', ');
      if(inn.length)steps.push({k:'seed',t:`${inn.join(' and ')} make${inn.length>1?'':'s'} the playoffs; ${out.join(' and ')} miss${out.length>1?'':'es'} out`,s:'Seeds: '+mv(o1.slice(0,pt).filter(t=>o1.indexOf(t)!==o0.indexOf(t)))});
      else{const m=o1.slice(0,pt).filter(t=>o1.indexOf(t)!==o0.indexOf(t));if(m.length)steps.push({k:'seed',t:'Playoff seeds change',s:mv(m)});}
      const mb=o1.slice(pt).filter(t=>o1.indexOf(t)!==o0.indexOf(t)&&!out.includes(t));if(mb.length)steps.push({k:'seed',t:'Consolation seeds change',s:mv(mb)});
      const same=g=>g.win===g.real.win&&((g.a===g.real.a&&g.b===g.real.b)||(g.a===g.real.b&&g.b===g.real.a));
      for(const g of R.games){if(same(g)||g.win===g.real.win)continue;   /* same winner in that slot = noise */
        const d=R.decides[g.gi]||{},L=g.win===g.a?g.b:g.a,sw=g.win===g.a?g.sa:g.sb,sl=g.win===g.a?g.sb:g.sa;
        const lbl=g.track==='Championship bracket'?(g.round==='Championship'?'Championship':g.round):d.w?(d.l===12?'Last-place game':`For ${ord(d.w)}`):g.track==='Consolation ladder'?'Consolation':'Placement game';
        const rl=g.real.win===g.real.a?g.real.b:g.real.a;
        steps.push({k:'game',w:g.ws[0],t:`${lbl}: ${g.win} beats ${L} ${f1(sw)}–${f1(sl)}`,s:`Real life: ${g.real.win} beat ${rl}`});}
      const fin=[];for(const k of Object.keys(R.rank).map(Number).sort((a,b)=>a-b)){const o=R.rank[k],f0=finish(R0,o);if(f0===k)continue;
        fin.push(k===1?`${o} wins the title`:k===12?`${o} finishes last (was ${ord(f0)})`:`${o} ${ord(k)} (was ${f0===1?'champion':ord(f0)})`);}
      if(fin.length)steps.push({k:'final',t:'Final standings',s:fin.join(' · ')});
    }
    return steps;
  }
  return {headline,drama,calls,chain,ord,finish,init,S,replay,injury,injuryFast,lineupCall,trade,standings,bracketPlan,avgBefore,lineup,ruleScore};
})();
if(typeof module!=='undefined')module.exports=WIE;
