const fs=require('fs');const {chromium}=require('/opt/npm-tools/node_modules/playwright');
let K,G,C,F,DR,CR,SH2,u=0;
const PAL={now:['#15171C','#E7B24C','#FFF3D6','#E7B24C','#E7B24C','#15171C','#DDBE7C'],white:['#1B1D22','#C6A15B','#FFFFFF','#FFFFFF','#C6A15B','#C6A15B','#D9DBDF'],navy:['#14253D','#BFA46A','#FFFFFF','#FFFFFF','#BFA46A','#BFA46A','#D5DBE3'],soft:['#2A2C31','#CDB37C','#F7F3EA','#CDB37C','#CDB37C','#2A2C31','#DDD3BD']};
const use=p=>{[K,G,C,F,DR,CR,SH2]=PAL[p];};
const f=(p,w)=>`url(data:font/woff2;base64,${fs.readFileSync(`/tmp/node_modules/@fontsource/${p}/files/${p}-latin-${w}-normal.woff2`).toString('base64')})`;
const font=`@font-face{font-family:Archivo;font-weight:800;src:${f('archivo',800)}}@font-face{font-family:Archivo;font-weight:500;src:${f('archivo',500)}}`;
// flat football, long axis horizontal, half-length 30


const GL=(()=>{const l=1.5,r=8.5,t=1.5,b=12.5,m=7,c=2;return {
O:`M${l+c} ${t}H${r-c}L${r} ${t+c}V${b-c}L${r-c} ${b}H${l+c}L${l} ${b-c}V${t+c}Z`,D:`M${l} ${t}H${r-c}L${r} ${t+c}V${b-c}L${r-c} ${b}H${l}Z`,
S:`M8.5 5.1V3.2L6.8 1.5H3.2L1.5 3.2V5.3L3.2 7H6.8L8.5 8.7V10.8L6.8 12.5H3.2L1.5 10.8V8.9`,
C:`M${r} 5.2V${t+c}L${r-c} ${t}H${l+c}L${l} ${t+c}V${b-c}L${l+c} ${b}H${r-c}L${r} ${b-c}V8.8`,L:`M${l} 0V${b}H9.6`,T:`M0 ${t}H10M5 ${t}V14`,F:`M${l} 14V${t}H9.8M${l} 7.2H8.4`,
A:`M${l} 14V${t+c}L${l+c} ${t}H${r-c}L${r} ${t+c}V14M${l} 8.9H${r}`,N:`M${l} 14V0M${r} 14V0M${l} 1.6L${r} 12.4`,Y:`M${l} 0V4.4L5 7.6L${r} 4.4V0M5 7V14`,
K:`M${l} 0V14M${r} 0V3.2L4 7L${r} 10.8V14M${l} 7H4.6`,B:`M${l} ${t}H${r-c}L${r} ${t+c}V5.7L${r-1.3} 7L${r} 8.3V${b-c}L${r-c} ${b}H${l}ZM${l} 7H${r-1.3}`,
R:`M${l} 14V${t}H${r-c}L${r} ${t+c}V6L${r-c} 8H${l}M5 8L${r} 11V14`,2:`M${l} 5V${t+c}L${l+c} ${t}H${r-c}L${r} ${t+c}V5.6L${l} 10V${b}H10`,0:`M${l+c} ${t}H${r-c}L${r} ${t+c}V${b-c}L${r-c} ${b}H${l+c}L${l} ${b-c}V${t+c}Z`,1:`M2 ${t}H5.4V14M1.6 ${b}H9.2`,7:`M0 ${t}H${r}V4.6L4.4 14`};})();
const g1=(ch,f,w=3)=>`<path d="${GL[ch]}" fill="none" stroke="${f}" stroke-width="${w}" stroke-miterlimit="3"/>`;
// straight line of block letters centred on x; tops(i) gives each letter's top so a word can follow a curve
const word=(t,x,base,h,gap,f,sx=1,tops)=>{const W=(t.length*10+(t.length-1)*gap)*h/14*sx;return [...t].map((ch,i)=>{const px=x-W/2+i*(10+gap)*h/14*sx,top=tops?tops(px+5*h/14*sx):base-h;return `<g transform="translate(${px.toFixed(2)} ${top.toFixed(2)}) scale(${(h/14*sx).toFixed(3)} ${((base-top)/14).toFixed(3)})">${g1(ch,f)}</g>`}).join('');};
// letters round a ring: r = middle of the letters
const ring=(t,r,h,gap,f,flip)=>{const k=h/14,st=(10+gap)*k/r*180/Math.PI,ad=[...t].map(c=>c===' '?.62:1),tot=ad.reduce((a,b)=>a+b,0)*st;let a=-tot/2;return [...t].map((c,i)=>{const q=a+ad[i]*st/2;a+=ad[i]*st;if(c===' ')return '';return `<g transform="translate(100 100) rotate(${(flip?-q:q).toFixed(2)}) translate(0 ${flip?r:-r}) scale(${k}) translate(-5 -7)">${g1(c,f)}</g>`}).join('');};
const BP='M-32 0C-26-9-13-18.5 0-18.5S26-9 32 0C26 9 13 18.5 0 18.5S-26 9-32 0Z';
const ball=(x,y,s,r,fill,line,simple,out=0)=>{const id='f'+(++u);return `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${out?`<path d="${BP}" fill="${line}" stroke="${line}" stroke-width="${out}" stroke-linejoin="round"/>`:''}<clipPath id="${id}"><path d="${BP}"/></clipPath><path d="${BP}" fill="${fill}"/><g clip-path="url(#${id})">${simple||fill!==C?'':`<path d="M-34 0C-20 11 20 11 34 0V24H-34Z" fill="${SH2}"/>`}${simple?'':`<path d="M-17-20Q-24.5 0-17 20M17-20Q24.5 0 17 20" fill="none" stroke="${line}" stroke-width="4"/>`}</g>
 <path d="M-12-3.6Q0-8.4 12-3.6" fill="none" stroke="${line}" stroke-width="${simple?4.6:3}" stroke-linecap="round"/><path d="${simple?'M-7-10.6L-6.2.8M0-12V-.2M7-10.6L6.2.8':'M-8.8-9.6L-7.8.4M-3-11L-2.7-.9M3-11L2.7-.9M8.8-9.6L7.8.4'}" stroke="${line}" stroke-width="${simple?4.2:2.9}" stroke-linecap="round"/></g>`;};
// foam drawn as a crown: five drops on a band
const crown=(x,y,s,fill)=>`<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}"><path d="M-28 0C-30-9-34-15-37-20C-31-18-26-15-22-11C-21-18-20-24-20-30C-15-24-12-19-9-14C-6-22-3-29 0-37C3-29 6-22 9-14C12-19 15-24 20-30C20-24 21-18 22-11C26-15 31-18 37-20C34-15 30-9 28 0Z"/><circle cx="-38" cy="-22.5" r="4.2"/><circle cx="-20.3" cy="-33" r="4.4"/><circle cy="-40.5" r="5.2"/><circle cx="20.3" cy="-33" r="4.4"/><circle cx="38" cy="-22.5" r="4.2"/></g>`;
const canP=(w,h,n=.2)=>{const a=w/2,b=a*(1-n),t=w*.13;return `M${-b} 0H${b}V${t*.5}C${b} ${t*.95} ${a} ${t*1.2} ${a} ${t*2}V${h-t*2}C${a} ${h-t*1.2} ${b} ${h-t*.95} ${b} ${h-t*.5}V${h}H${-b}V${h-t*.5}C${-b} ${h-t*.95} ${-a} ${h-t*1.2} ${-a} ${h-t*2}V${t*2}C${-a} ${t*1.2} ${-b} ${t*.95} ${-b} ${t*.5}Z`;};
const arc=(id,r,flip)=>`<path id="${id}" fill="none" d="${flip?`M${100-r} 100A${r} ${r} 0 0 0 ${100+r} 100`:`M${100-r} 100A${r} ${r} 0 0 1 ${100+r} 100`}"/>`;
const txt=(id,s,t,fill,ls)=>`<text font-family="Archivo" font-weight="800" font-size="${s}" letter-spacing="${ls}" fill="${fill}" text-anchor="middle"><textPath href="#${id}" startOffset="50%">${t}</textPath></text>`;
const star=(x,y,r,c)=>`<path fill="${c}" d="M${Array.from({length:10},(_,i)=>{const q=i%2?r*.42:r,t=(-90+i*36)*Math.PI/180;return (x+q*Math.cos(t)).toFixed(2)+' '+(y+q*Math.sin(t)).toFixed(2)}).join('L')}Z"/>`;
const num=(x,y,t,c=K)=>`<text x="${x}" y="${y}" text-anchor="middle" font-family="Archivo" font-weight="800" font-size="17" fill="${c}">${t}</text>`;
const SH='M100 3C124 12 156 15 186 11C190 40 190 78 184 106C176 150 141 182 100 199C59 182 24 150 16 106C10 78 10 40 14 11C44 15 76 12 100 3Z';
const shield=(sm,inner,door)=>{const c='s'+(++u),k=.91;return `<path d="${SH}" fill="${G}"/><path d="${SH}" transform="translate(100 98) scale(.965) translate(-100 -98)" fill="${K}"/><clipPath id="${c}"><path d="${SH}" transform="translate(100 97) scale(${k}) translate(-100 -97)"/></clipPath><g clip-path="url(#${c})">${sm?'':`<path d="M0 0H200V54H0Z" fill="${F}"/>`}${sm?(door?inner(38,148):inner(44,142)):(door?inner(72,159):inner(70,148))}</g>${sm?'':`<text x="101" y="45.5" text-anchor="middle" font-family="Archivo" font-weight="800" font-size="31" letter-spacing="2" fill="${K}">SLOOTS</text>`}`;};
const D={


 round(sm){const can=(w,h,l)=>`<path d="${canP(w,h,.17)}" fill="${K}"/>${l?`<path d="M${-w/2} ${h*.185}H${w/2}M${-w/2} ${h*.815}H${w/2}" stroke="${F}" stroke-width="${l}"/>`:''}`;
  if(sm)return `<circle cx="100" cy="100" r="100" fill="${G}"/><circle cx="100" cy="100" r="94" fill="${K}"/><circle cx="100" cy="100" r="83" fill="${F}"/><g transform="translate(100 69)">${can(82,98,0)}</g>${crown(100,64.6,.94,sm===2?CR:K)}${ball(100,118,1.12,-24,C,K,1)}`;
  return `<circle cx="100" cy="100" r="100" fill="${G}"/><circle cx="100" cy="100" r="96" fill="${K}"/><circle cx="100" cy="100" r="67" fill="${F===C?G:C}"/><circle cx="100" cy="100" r="64" fill="${F}"/>
  ${arc('ra'+(++u),75.2)}${arc('rb'+u,88.4,1)}${txt('ra'+u,19,'BACKDOOR SLOOTS',C,1.6)}${txt('rb'+u,17.4,'FANTASY FOOTBALL',G,1.4)}
  ${[18.6,181.4].map(x=>star(x,107,5.4,C)).join('')}
  <g transform="translate(100 72)">${can(58,82,2.8)}</g>${crown(100,69.2,.66,CR)}${ball(100,113,.83,-24,C,K)}
  ${num(54.6,119.4,'20')}${num(145.4,119.4,'17')}`;},
 door(sm){return shield(sm,(T,B)=>{const w=sm?92:72,x=100-w/2,h=B-T,m=sm?6:5;
   return `<path d="M${x-m*2} ${B}V${T-m*2}H${x+w+m*2}V${B}Z" fill="${C}"/><rect x="${x-m*.8}" y="${T-m*.8}" width="${w+m*1.6}" height="${h+m}" fill="${K}"/><rect x="${x}" y="${T}" width="${w}" height="${h}" fill="${DR}"/>
   ${sm?'':`<path d="M${x-13} ${B-.5}H${x+w+13}V${B+6}H${x-13}Z" fill="${C}"/>`}
   ${sm?`${[x+9,x+w/2+4.5].map(q=>`<rect x="${q}" y="${T+66}" width="${w/2-13.5}" height="${h-74}" fill="${K}"/>`).join('')}${ball(100,T+34,1.22,-24,C,K,1,9)}`
   :`${[x+8,x+w/2+4].map(q=>`<rect x="${q}" y="${T+57}" width="${w/2-12}" height="${h-64}" fill="none" stroke="${K}" stroke-width="3"/>`).join('')}<circle cx="${x+w-6}" cy="${T+50.5}" r="3" fill="${K}"/>${ball(100,T+27,1,-24,C,K,0,7)}${num(39.6,120,'20',C)}${num(160.4,120,'17',C)}`}`;},1);},
 ajar(sm){return shield(sm,(T,B)=>{const L=sm?72:78,R=sm?140:134,F=sm?38:50,m=sm?6:4.5;
   return `<path d="M${L} ${B-1}H${R}V${B}L${R+(sm?22:14)} 200H${L-6}L${L} ${B}Z" fill="${C}"/><path d="M${L-m} ${B}V${T-m}H${R+m}V${B}" fill="none" stroke="${G}" stroke-width="${m}"/><rect x="${L}" y="${T}" width="${R-L}" height="${B-T+.6}" fill="${C}"/>
   <path d="M${L} ${T}L${F} ${T-8}V${B+14}L${L} ${B}Z" fill="${G}" stroke="${K}" stroke-width="2.4" stroke-linejoin="round"/>
   ${[[.12,.44],[.54,.9]].map(([a,b])=>{const q=(f,t)=>{const X=L+(F-L)*f,t0=T-8*f,b0=B+14*f;return `${X.toFixed(1)} ${(t0+(b0-t0)*t).toFixed(1)}`};return `<path d="M${q(.24,a)}L${q(.74,a)}L${q(.74,b)}L${q(.24,b)}Z" fill="${sm?K:'none'}" stroke="${K}" stroke-width="2.4" stroke-linejoin="round"/>`}).join('')}<circle cx="${F+4}" cy="${(T+B)/2+2}" r="${sm?3:2.3}" fill="${K}"/>
   ${ball((L+R)/2,(T+B)/2+2,sm?1.2:.98,90,K,C,sm)}${sm?'':`<text x="103" y="176" text-anchor="middle" font-family="Archivo" font-weight="800" font-size="15" fill="${K}">2017</text>`}`;});}};
const svg=(k,s,sm)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${k==="can"?"-6 -8 212 212":"-4 -4 208 208"}" width="${s}" height="${s}">${D[k](sm)}</svg>`;

use('white');const OUT=process.argv[2];
const css=font+`@font-face{font-family:Inter;font-weight:500;src:${f('inter',500)}}*{margin:0;box-sizing:border-box}body{background:transparent}svg{display:block}`;
const icon=n=>`<div style="width:${n}px;height:${n}px;background:${K};display:grid;place-items:center">${svg('round',n*.93,2)}</div>`;
const card=`<div style="width:1200px;height:630px;background:radial-gradient(700px 420px at 92% 0,#2c271c,transparent),#0E0F12;display:flex;align-items:center;justify-content:space-between;padding:0 84px 0 80px;color:#F3F3F5"><div><div style="font:800 104px/1.02 Archivo;letter-spacing:-.025em">Sloots<br>Fantasy<br>Football</div><div style="font:500 31px/1.35 Inter;color:#B9BAC0;margin-top:30px">Standings, records, rivalries<br>and shotguns since 2018</div></div>${svg('door',500)}</div>`;
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1300,height:1100}});
 const shot=async(h,w,ht,path,t)=>{await p.setContent(`<style>${css}</style><div id=x style="width:${w}px;height:${ht}px">${h}</div>`);await p.waitForTimeout(250);await (await p.$('#x')).screenshot({path,omitBackground:!!t});};
 await shot(svg('round',32,1),32,32,OUT+'/icon-32.png',1);
 for(const n of [180,192,512])await shot(icon(n),n,n,`${OUT}/icon-${n}.png`);
 await shot(card,1200,630,OUT+'/link-card.png');
 await shot(svg('round',1000),1000,1000,(process.argv[3]||'/tmp')+'/sloots-badge.png',1);await shot(svg('door',1000),1000,1000,(process.argv[3]||'/tmp')+'/sloots-shield.png',1);
 fs.writeFileSync((process.argv[3]||'/tmp')+'/header.svg',svg('round',34,1).replace(/<clipPath id="f(\d+)">/g,'<clipPath id="brand-f$1">').replace(/url\(#f(\d+)\)/g,'url(#brand-f$1)').replace(/\n\s*/g,''));
 await b.close()})();
