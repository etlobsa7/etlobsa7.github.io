// newsecs.mjs <repo> <out> : the new sections with motion on, in several states
import { serve, launch } from './rig.mjs'; const [root,out]=process.argv.slice(2);const s=serve(root),b=await launch();let bad=0;
await Promise.all([['en',1280,'light'],['ar',390,'light'],['ar',1280,'dark'],['en',390,'dark'],['en',320,'light']].map(async([lang,w,theme])=>{
const c=await b.newContext({viewport:{width:w,height:900},colorScheme:theme});await c.addInitScript(l=>{try{localStorage.setItem('etlob-site-lang',l)}catch(e){}},lang);const p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.route('**/functions/v1/app',r=>r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"ready":true,"prices":{"basic":1295,"pro":2850,"store":5440},"yearMonths":10,"trialDays":{"basic":14,"pro":14,"store":5},"checkEGP":1,"foundingLeft":30,"foundingSpots":30}'}));
await p.goto(s.url+'/');await p.waitForTimeout(500);
for(const id of ['s-habits','s-ramadan','s-own']){await p.evaluate(i=>document.getElementById(i).scrollIntoView({behavior:'instant',block:'start'}),id);await p.waitForTimeout(3200);if(id==='s-habits'){await p.click('[data-hb="last"]');await p.keyboard.press(lang==='ar'?'ArrowLeft':'ArrowRight');await p.waitForTimeout(700);const st=await p.evaluate(()=>[hbWin.textContent,document.querySelector('[aria-checked=true][data-hb]').dataset.hb,document.activeElement.dataset.hb]);if(st.join()!=='22%,two,two'){bad++;console.log('radio',st)}}
if(id==='s-ramadan'){const seen=[];for(const v of ['3','41','60']){await p.evaluate(v=>{rmDays.value=v;rmDays.dispatchEvent(new Event('input'))},v);seen.push(await p.evaluate(()=>rmDate.textContent+' / '+rmLeft.textContent));}console.log(lang,seen.join(' | '));await p.evaluate(()=>{rmDays.value=30;rmDays.dispatchEvent(new Event('input'))});}
await p.locator('#'+id).screenshot({path:`${out}/${id}-${lang}-${w}-${theme}.png`});}
const over=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);console.log(lang,w,theme,'overflow',over,'errors',errs.length,errs[0]||'');if(over>0||errs.length)bad++;await c.close();}));
await b.close();s.close();console.log(bad?'PROBLEMS '+bad:'all fine');
