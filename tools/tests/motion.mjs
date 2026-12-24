// motion.mjs <repo> <out> : measures the motion instead of guessing: question slide, price switch, layout shift, long frames, everything visible at the end
import { serve, launch } from './rig.mjs'; const [root,out]=process.argv.slice(2);const s=serve(root),b=await launch();let bad=0;const fail=(...a)=>{bad++;console.log('PROBLEM',...a)};
for(const [lang,w,theme] of [['en',1280,'light'],['ar',1280,'dark'],['ar',390,'light']]){
const c=await b.newContext({viewport:{width:w,height:900},colorScheme:theme});await c.addInitScript(l=>{try{localStorage.setItem('etlob-site-lang',l)}catch(e){}window.__cls=0;new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.__cls+=e.value}).observe({type:'layout-shift',buffered:true});},lang);
const p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.route('**/functions/v1/app',r=>r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"ready":true,"prices":{"basic":1295,"pro":2850,"store":5440},"yearMonths":10,"trialDays":{"basic":14,"pro":14,"store":5},"checkEGP":1,"foundingLeft":30,"foundingSpots":30}'}));
await p.goto(s.url+'/');await p.waitForTimeout(900);
const hero=await p.evaluate(()=>[...document.querySelectorAll('#p-home .hero .wrap > *')].map(e=>+getComputedStyle(e).opacity));if(Math.min(...hero)<.95)fail(lang,'hero not settled at 0.9 s',hero);
// price switch
await p.evaluate(()=>document.querySelector('.pint').scrollIntoView({behavior:'instant',block:'center'}));await p.waitForTimeout(900);
const clip=()=>p.evaluate(()=>getComputedStyle(document.querySelector('.pint'),'::before').clipPath);const c0=await clip();await p.locator('.pint').screenshot({path:`${out}/pint0-${lang}-${w}.png`});
await p.click('.pint [data-int="year"]');await p.waitForTimeout(110);const c1=await clip();await p.waitForTimeout(500);const c2=await clip();await p.locator('.pint').screenshot({path:`${out}/pint1-${lang}-${w}.png`});
if(c0===c2||c1===c0||c1===c2)fail(lang,'pill did not slide',c0,c1,c2);console.log(lang,w,'pill',c0,'->',c1,'->',c2);
const fit=await p.evaluate(()=>{const w=document.querySelector('.pint'),b=w.querySelector('[aria-checked=true]'),W=w.getBoundingClientRect(),B=b.getBoundingClientRect();const m=getComputedStyle(w,'::before').clipPath.match(/[\d.]+px/g).map(parseFloat);return [Math.abs((B.left-W.left-w.clientLeft-3)-(m.length>3?m[3]:m[1])).toFixed(1)]});console.log('   pill offset from button',fit.join());
// question slide
await p.evaluate(()=>{const d=[...document.querySelectorAll('details:not(.pmore)')].filter(d=>d.offsetHeight&&!d.open)[0];d.id='dq';d.scrollIntoView({behavior:'instant',block:'center'})});await p.waitForTimeout(500);
const h=()=>p.evaluate(()=>document.getElementById('dq').offsetHeight);const h0=await h();await p.click('#dq summary');const hs=[];for(let i=0;i<6;i++){hs.push(await h());await p.waitForTimeout(45)}await p.waitForTimeout(300);const h1=await h();await p.click('#dq summary');await p.waitForTimeout(80);const hm=await h();await p.waitForTimeout(400);const h2=await h();
console.log('   question',h0,hs.join(','),h1,'closing',hm,h2);if(!(h1>h0+20)||Math.abs(h2-h0)>1||!hs.some(x=>x>h0+2&&x<h1-2))fail(lang,'question slide');
// slow scroll: long frames, layout shift, nothing left hidden
const r=await p.evaluate(async()=>{scrollTo({top:0,behavior:'instant'});await new Promise(r=>setTimeout(r,400));const H=document.documentElement.scrollHeight;let last=performance.now(),slow=0,n=0,worst=0;for(let y=0;y<H;y+=60){scrollTo({top:y,behavior:'instant'});await new Promise(requestAnimationFrame);const t=performance.now(),d=t-last;last=t;n++;if(d>50)slow++;worst=Math.max(worst,d)}await new Promise(r=>setTimeout(r,1500));
const hid=[...document.querySelectorAll('#p-home *')].filter(e=>{if(!e.offsetHeight||e.closest('[aria-hidden=true],.sh-ui,.shelf3d,.belt,.ow-hid,details:not([open])'))return false;const o=+getComputedStyle(e).opacity;return o<.2&&(e.textContent||'').trim()}).map(e=>e.className||e.tagName);return {slow,n,worst:Math.round(worst),cls:window.__cls.toFixed(4),hid:[...new Set(hid)].slice(0,6),over:document.documentElement.scrollWidth-innerWidth}});
console.log('   scroll',JSON.stringify(r),'errors',errs.length,errs[0]||'');if(r.hid.length||r.over>0||errs.length||+r.cls>.1)fail(lang,'scroll');await c.close();}
await b.close();s.close();console.log(bad?'PROBLEMS '+bad:'all fine');
