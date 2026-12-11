// Analytics bug sweep: every view x season x switch at 1280/820/390/360 px, light and dark, plus taps, sliders, tooltips and links.
// Usage: node tools/analytics/check.js <index.html>   (Playwright; fonts from /tmp/node_modules/@fontsource if installed)
// Prints any problems found and "count N"; only Google Fonts load failures are expected in a sandbox.
const {chromium}=require(process.env.PLAYWRIGHT||'/opt/npm-tools/node_modules/playwright');const fs=require('fs');const path=require('path');
const PAGE='file://'+path.resolve(process.argv[2]||'index.html');
const FD='/tmp/node_modules/@fontsource';
const css=[['Archivo',[700,800,900],'archivo'],['Inter',[400,500,600,700,800],'inter']].map(([f,ws,d])=>ws.map(w=>{const p=`${FD}/${d}/files/${d}-latin-${w}-normal.woff2`;return fs.existsSync(p)?`@font-face{font-family:'${f}';font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(p).toString('base64')}) format('woff2')}`:''}).join('')).join('');
const issues=new Set();const add=s=>issues.add(s);
const CHECK=()=>{const out=[];const P=document.querySelector('#an-panel');const t=P.innerText;
  for(const bad of ['NaN','undefined','Infinity','null','[object','−0.0','-0.0 ','function'])if(t.includes(bad))out.push('text contains '+bad+': …'+t.slice(Math.max(0,t.indexOf(bad)-50),t.indexOf(bad)+20).replace(/\s+/g,' '));
  if(t.trim().length<40)out.push('panel nearly empty');
  if(document.documentElement.scrollWidth>innerWidth+1)out.push('page scrolls sideways by '+(document.documentElement.scrollWidth-innerWidth)+'px');
  // overflow: elements sticking out of their card (ignoring scroll wrappers)
  document.querySelectorAll('#an-panel .an-card, #an-panel .an-head, #an-panel .an-tiles').forEach(c=>{const cr=c.getBoundingClientRect();
    c.querySelectorAll('*').forEach(e=>{if(e.closest('.an-mx-wrap,.fo-fp-wrap,.lo-dg-wrap,[style*="overflow-x"],.an-odds-wrap'))return;const s=getComputedStyle(e);if(s.display==='none'||s.visibility==='hidden'||s.position==='absolute'||s.position==='fixed')return;
      const r=e.getBoundingClientRect();if(!r.width)return;if(r.right>cr.right+1.5||r.left<cr.left-1.5)out.push('overflow '+(e.className||e.tagName)+' "'+(e.innerText||'').slice(0,30).replace(/\s+/g,' ')+'" by '+Math.round(Math.max(r.right-cr.right,cr.left-r.left))+'px');});});
  // clipped text (ellipsis/overflow hidden truncation)
  document.querySelectorAll('#an-panel *').forEach(e=>{const s=getComputedStyle(e);if(s.display==='none')return;if((s.textOverflow==='ellipsis'||s.overflow==='hidden')&&e.scrollWidth>e.clientWidth+1&&e.children.length===0&&e.innerText.trim())out.push('truncated "'+e.innerText.slice(0,40)+'"');});
  // overlap of text siblings in tile/table cells roughly: label collisions in svg
  const ts=[...document.querySelectorAll('#an-panel svg text')].map(e=>({e,r:e.getBoundingClientRect()})).filter(o=>o.r.width&&getComputedStyle(o.e).opacity!=='0');
  for(let i=0;i<ts.length;i++)for(let j=i+1;j<ts.length;j++){const a=ts[i].r,b=ts[j].r;const ox=Math.min(a.right,b.right)-Math.max(a.left,b.left),oy=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);if(ox>2&&oy>2)out.push('svg labels overlap "'+ts[i].e.textContent+'" / "'+ts[j].e.textContent+'"');}
  // broken images
  document.querySelectorAll('#an-panel img').forEach(i=>{if(i.complete&&!i.naturalWidth)out.push('broken img '+i.src.slice(0,60))});
  return [...new Set(out)].slice(0,12);};
(async()=>{const b=await chromium.launch();
for(const [W,theme] of [[1280,'dark'],[1280,'light'],[820,'dark'],[390,'dark'],[360,'light']]){
 const ctx=await b.newContext({viewport:{width:W,height:900}});await ctx.route(/fonts\.googleapis/,r=>r.fulfill({status:200,contentType:'text/css',body:css}));await ctx.addInitScript(t=>localStorage.setItem('sloots-theme',t),theme);
 const p=await ctx.newPage();p.on('pageerror',e=>add(`[${W} ${theme}] JS error: ${e.message}`));p.on('console',m=>{if(m.type()==='error')add(`[${W}] console: ${m.text().slice(0,120)}`)});
 await p.goto(''+PAGE+'#/analytics');await p.waitForTimeout(800);
 await p.evaluate(()=>document.fonts.ready);
 const panels=await p.evaluate(()=>AN_PANELS.map(x=>x[0]));
 for(const k of panels){
  await p.evaluate(k=>{location.hash='#/analytics/'+k},k);await p.waitForTimeout(250);
  const hasSeason=await p.$('#an-season');const seasons=hasSeason?await p.$$eval('#an-season option',o=>o.map(x=>x.value)):[null];
  const segs=await p.$$eval('#an-panel .an-seg',ss=>ss.map(s=>[s.id,[...s.querySelectorAll('button')].map(b=>b.dataset.v)]));
  for(const s of seasons){ if(s!==null){await p.selectOption('#an-season',s);await p.waitForTimeout(120);}
   const combos=[[]];for(const [id,vs] of segs){const n=[];combos.forEach(c=>vs.forEach(v=>n.push([...c,[id,v]])));combos.splice(0,combos.length,...n);}
   for(const c of combos){for(const [id,v] of c){const btn=await p.$(`#${id} button[data-v="${v}"]`);if(btn){await btn.click();await p.waitForTimeout(80);}}
     const r=await p.evaluate(CHECK);r.forEach(x=>add(`[${W} ${theme}] ${k}${s?' '+s:''}${c.length?' '+c.map(z=>z[1]).join('/'):''}: ${x}`));}
  }
  if(hasSeason){await p.selectOption('#an-season','all');}
  // interactions
  const ths=await p.$$('#an-panel .an-tbl thead th');for(let i=0;i<ths.length;i++){const th=(await p.$$('#an-panel .an-tbl thead th'))[i];if(!th)break;try{await th.click({timeout:1000});await p.waitForTimeout(60)}catch(e){}}
  const rows=await p.$$('#an-panel tbody tr[data-o]');if(rows[0]){try{await rows[0].click({timeout:1000});await p.waitForTimeout(150)}catch(e){}}
  const r2=await p.evaluate(CHECK);r2.forEach(x=>add(`[${W} ${theme}] ${k} after clicks: ${x}`));
 }
 // specific interactions
 await p.evaluate(()=>location.hash='#/analytics/h2h');await p.waitForTimeout(250);
 const cells=await p.$$('.an-mx td[data-a]');for(const i of [0,5,30]){const c=(await p.$$('.an-mx td[data-a]'))[i];if(c){await c.click();await p.waitForTimeout(150);}}
 (await p.evaluate(CHECK)).forEach(x=>add(`[${W}] h2h cell: ${x}`));
 await p.evaluate(()=>location.hash='#/analytics/close');await p.waitForTimeout(250);
 for(const v of ['1','3','10']){await p.$eval('#an-close',(e,v)=>{e.value=v;e.dispatchEvent(new Event('change'))},v);await p.waitForTimeout(120);(await p.evaluate(CHECK)).forEach(x=>add(`[${W}] close ${v}: ${x}`));}
 await p.evaluate(()=>location.hash='#/analytics/odds');await p.waitForTimeout(250);
 for(const v of await p.$$eval('#an-era button',b=>b.map(x=>x.dataset.v))){await p.click(`#an-era button[data-v="${v}"]`);await p.waitForTimeout(100);
   const rng=await p.$('#an-oddsN');if(rng){const [mn,mx]=await rng.evaluate(e=>[+e.min,+e.max]);for(let n=mn;n<=mx;n++){await p.$eval('#an-oddsN',(e,n)=>{e.value=n;e.dispatchEvent(new Event('change'))},n);await p.waitForTimeout(60);(await p.evaluate(CHECK)).forEach(x=>add(`[${W}] odds era ${v} n=${n}: ${x}`));}}}
 await p.evaluate(()=>location.hash='#/analytics/arcs');await p.waitForTimeout(250);
 const chips=await p.$$eval('.an-chip[data-o]',c=>c.map(x=>x.dataset.o));for(const o of chips.slice(0,5)){await p.click(`.an-chip[data-o="${o}"]`);await p.waitForTimeout(80);}
 (await p.evaluate(CHECK)).forEach(x=>add(`[${W}] arcs chips: ${x}`));
 // tooltips
 for(const k of panels){await p.evaluate(k=>{location.hash='#/analytics/'+k},k);await p.waitForTimeout(200);const tips=await p.$$('#an-panel [data-tip]');for(const t of tips.slice(0,3)){try{await t.hover({timeout:800});await p.waitForTimeout(60);const tip=await p.$eval('#an-tip',e=>[e.innerText,getComputedStyle(e).opacity,e.getBoundingClientRect().right,e.getBoundingClientRect().left]);if(/NaN|undefined/.test(tip[0]))add(`[${W}] ${k} tooltip bad: ${tip[0]}`);if(tip[2]>W+1||tip[3]<-1)add(`[${W}] ${k} tooltip off-screen`);}catch(e){}}}
 // routing: back/forward, unknown panel, reload deep link
 await p.goto(''+PAGE+'#/analytics/nonsense');await p.waitForTimeout(300);const t=await p.$eval('#an-panel',e=>e.innerText.slice(0,20));if(!t)add(`[${W}] unknown panel blank`);
 await p.goto(''+PAGE+'#/analytics/trades');await p.waitForTimeout(300);await p.goto(''+PAGE+'#/home');await p.waitForTimeout(200);await p.goBack();await p.waitForTimeout(300);
 const act=await p.$eval('#an-tabs .on',e=>e.innerText).catch(()=>'none');if(act!=='Trades')add(`[${W}] back button lands on ${act}`);
 const grp=await p.$eval('#an-groups .on',e=>e.innerText).catch(()=>'none');if(!/front/i.test(grp))add(`[${W}] group highlight wrong: ${grp}`);
 await ctx.close();}
console.log([...issues].join('\n')||'NO ISSUES');console.log('count',issues.size);await b.close()})();
