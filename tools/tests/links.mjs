// Every link and button on the website must lead somewhere real. Fails on an empty "#" link, a link to a missing page
// or section, a wrong WhatsApp number, and any link that does nothing when it is pressed.
// Usage: node links.mjs <repo dir>
import fs from 'fs'; import path from 'path';
import { serve, launch } from './rig.mjs';
const root = process.argv[2], s = serve(root), b = await launch(), bad = []; let n = 0, pressed = 0;
const PHONE = '201090099849';
for (const lang of ['en', 'ar']) for (const file of ['/', '/demo/', '/app/', '/404.html']) {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await c.addInitScript(l => { try { localStorage.setItem('etlob-site-lang', l); localStorage.setItem('etlob-lang', l); } catch (e) {} }, lang);
  const p = await c.newPage(); await p.route('**/functions/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"ready":false}' }));
  await p.goto(s.url + file); await p.waitForTimeout(700);
  const links = await p.evaluate(() => [...document.querySelectorAll('a')].map(a => ({ h: a.getAttribute('href'), go: a.getAttribute('data-go'), t: (a.textContent || a.getAttribute('aria-label') || '').trim().slice(0, 40) })));
  for (const a of links) { n++; const say = w => bad.push(`${lang} ${file} "${a.t}" ${a.h}: ${w}`);
    if (!a.h || a.h === '#' || /^javascript:/i.test(a.h)) { say('goes nowhere'); continue; }
    if (!a.t) say('has no words');
    if (/wa\.me/.test(a.h) && !a.h.includes('wa.me/' + PHONE)) say('wrong WhatsApp number');
    if (a.h[0] === '#' && a.go && a.h !== '#' + a.go) say('address and target differ');
    const u = a.h[0] === '/' && a.h.split(/[?#]/)[0]; if (u && !fs.existsSync(path.join(root, u.endsWith('/') ? u + 'index.html' : u))) say('page does not exist'); }
  if (file === '/') { // open every section address straight from the address bar, and by pressing: the right part must be on screen
    const goes = [...new Set(await p.evaluate(() => [...document.querySelectorAll('[data-go]')].map(e => e.getAttribute('data-go'))))];
    for (const g of goes) for (const how of ['address', 'press']) { pressed++;
      if (how === 'address') { await p.goto('about:blank'); await p.goto(s.url + '/#' + g); await p.waitForTimeout(400); }
      else { await p.goto('about:blank'); await p.goto(s.url + (g === 'home' ? '/#privacy' : '/')); await p.waitForTimeout(300); const did = await p.evaluate(x => { const e = [...document.querySelectorAll('[data-go="' + x + '"]')].find(q => q.offsetParent) || document.querySelector('[data-go="' + x + '"]'); if (!e) return false; e.click(); return true; }, g); if (!did) { bad.push(`${lang} ${g}: no button`); continue; } await p.waitForTimeout(1500); }
      const r = await p.evaluate(x => { const map = { provide: 's-what', proof: 's-example', example: 's-shop', shop: 's-shop', pricing: 's-pricing', faq: 's-faq', problem: 's-problem' }, e = document.getElementById(map[x] || 'p-' + x); if (!e) return 'no such part'; const q = e.getBoundingClientRect(); return !q.height ? 'part is hidden' : q.top > innerHeight * .7 || q.bottom < 60 ? 'did not move there (top ' + Math.round(q.top) + ')' : ''; }, g);
      if (r) bad.push(`${lang} #${g} by ${how}: ${r}`); } }
  await c.close();
}
await b.close(); s.close(); bad.forEach(x => console.log('BAD', x)); console.log(`${n} links and ${pressed} section jumps checked, ${bad.length} dead`); process.exit(bad.length ? 1 : 0);
