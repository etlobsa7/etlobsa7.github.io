// The Arabic phone check: opens every screen of the website, the sign-in and sign-up pages and the app in Arabic at phone
// widths, and presses every kind of button once. Fails on sideways scroll, words cut off, buttons too small for a thumb,
// text too small to read, and English sentences left on an Arabic screen.
// Usage: ENGINE=/path/engine.js node phone.mjs <repo dir> [pictures folder]
import { serve, launch, openApp, goTab } from './rig.mjs';
const { Engine } = await import(process.env.ENGINE); const [root, out] = process.argv.slice(2), s = serve(root), b = await launch();
const TABS = ['dash', 'start', 'plan', 'orders', 'demand', 'trends', 'incoming', 'ordered', 'score', 'dead', 'cash', 'accuracy', 'health', 'products', 'suppliers', 'seasons', 'settings'];
const found = new Map(); let screens = 0; const add = (where, l) => l.forEach(x => { const k = x.w + ' | ' + x.t; if (!found.has(k)) found.set(k, where); });
const look = page => page.evaluate(() => {
  const bad = [], top = document.querySelector('.overlay:not([hidden])') || document.body, seen = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 1 && r.height > 1 && c.visibility !== 'hidden' && +c.opacity > .05; };
  const say = (w, e, more) => bad.push({ w, t: (e.className && typeof e.className === 'string' ? e.tagName.toLowerCase() + '.' + e.className.split(' ')[0] : e.tagName.toLowerCase()) + ' "' + (e.innerText || e.value || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 60) + '" ' + (more || '') });
  const over = document.documentElement.scrollWidth - innerWidth; if (over > 0) bad.push({ w: 'SIDEWAYS', t: 'page is ' + over + 'px too wide' });
  const inScroll = e => { for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX) && q.scrollWidth > q.clientWidth) return true; return false; };
  top.querySelectorAll('*').forEach(e => { if (e.closest('svg') || !seen(e)) return; const r = e.getBoundingClientRect(), c = getComputedStyle(e), own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (own && (e.scrollWidth > e.clientWidth + 2) && /hidden|clip/.test(c.overflowX) && !/sr|skip|vh/.test(e.className)) say('CUT OFF', e, e.scrollWidth + '>' + e.clientWidth);
    if (own && (r.left < -2 || r.right > innerWidth + 2) && !inScroll(e) && c.position !== 'absolute') say('OUTSIDE', e, Math.round(r.left) + '..' + Math.round(r.right));
    if (own && parseFloat(c.fontSize) < 11.5) say('TINY TEXT', e, c.fontSize);
    if (e.matches('button,a.btn,select,input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file])') && !e.disabled && !e.closest('.pmethod') && (r.height < 32 || r.width < 28)) say('SMALL BUTTON', e, Math.round(r.width) + 'x' + Math.round(r.height));
    if (own && e.innerText.trim() && !/^Supabase:/.test(e.innerText.trim()) && !e.closest('bdi,[dir=ltr],[lang=en],textarea,option,code')) { const t = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').trim(); if (/[A-Za-z]{2,}(\s+[A-Za-z]{2,}){2,}/.test(t)) say('ENGLISH', e); }
  }); return bad; });
const shot = async (page, name, full) => { screens++; if (out) await page.screenshot({ path: `${out}/${name}.png`, fullPage: !!full }); };
/* 1. the app */
for (const w of [360, 390]) for (const plan of w === 360 ? ['store', 'basic'] : ['store']) {
  const { page, ctx, errors } = await openApp(b, s.url, Engine, { plan, lang: 'ar', width: w, height: 780, theme: 'light', still: true });
  for (const t of TABS) { await goTab(page, t); await shot(page, `${plan}-${w}-${t}`, true); add(`${plan} ${w} ${t}`, await look(page));
    const acts = await page.evaluate(() => { const S = new Set(); document.querySelectorAll('#view [data-act]').forEach(e => { if (e.offsetParent) S.add(e.getAttribute('data-act')); }); return [...S].filter(a => !/tab|del|logout|lang|theme|sample|reset|clear|export|download|csv|print|copy|wa|save|undo|walk|month|recv|sent/i.test(a)); });
    for (const a of acts) { const did = await page.evaluate(x => { const e = [...document.querySelectorAll('#view [data-act="' + x + '"]')].find(q => q.offsetParent && !q.disabled); if (!e) return false; e.click(); return true; }, a); if (!did) continue; await page.waitForTimeout(200);
      if (await page.evaluate(() => !document.querySelector('#overlay').hidden)) { await shot(page, `${plan}-${w}-${t}-${a}`); add(`${plan} ${w} ${t} > ${a}`, await look(page)); await page.keyboard.press('Escape'); await page.waitForTimeout(120); if (await page.evaluate(() => !document.querySelector('#overlay').hidden)) await page.evaluate(() => { const q = document.querySelector('#overlay [data-act*="lose"],#overlay [data-act="cancel"]'); if (q) q.click(); }); await page.waitForTimeout(80); }
      else add(`${plan} ${w} ${t} > ${a}`, await look(page)); await goTab(page, t); } }
  if (errors.length) add(`${plan} ${w}`, errors.map(e => ({ w: 'SCRIPT ERROR', t: e }))); await ctx.close(); }
/* 2. sign in and sign up, with and without the card page switched on; and the website */
for (const w of [360, 390]) { for (const ready of [true, false]) for (const q of ['', '?start=pro', '?start=basic&every=year']) {
    const c = await b.newContext({ viewport: { width: w, height: 780 }, reducedMotion: 'reduce', colorScheme: 'light' }); await c.addInitScript(() => { localStorage.setItem('es7.lang', 'ar'); localStorage.setItem('es7.theme', 'light'); }); const p = await c.newPage();
    await p.route('**/functions/v1/**', r => { const f = JSON.parse(r.request().postData() || '{}').fn; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(f === 'requestCode' ? { ok: false, error: 'NO_ACCOUNT' } : { ok: true, ready, prices: { basic: 1295, pro: 2850, store: 5440 }, yearPrices: { basic: 12950, pro: 28500, store: 54400 }, yearMonths: 10, trialDays: { basic: 14, pro: 14, store: 5 }, checkEGP: 1, foundingLeft: 30, foundingSpots: 30 }) }); });
    const n = `sign-${w}-${ready ? 'ready' : 'notready'}-${q.replace(/\W+/g, '_') || 'in'}`; await p.goto(s.url + '/app/' + q); await p.waitForTimeout(700); await shot(p, n, true); add(n, await look(p));
    if (!q) { await p.fill('#email', 'new@shop.eg'); await p.click('#b-send'); await p.waitForTimeout(300); await shot(p, n + '-noaccount', true); add(n + ' no account', await look(p)); const btn = p.locator('#login-msg .btn').first(); if (await btn.count()) { await btn.click(); await p.waitForTimeout(400); await shot(p, n + '-trial', true); add(n + ' trial', await look(p)); } }
    await c.close(); }
  const c = await b.newContext({ viewport: { width: w, height: 780 }, reducedMotion: 'reduce', colorScheme: 'light' }); await c.addInitScript(() => localStorage.setItem('etlob-site-lang', 'ar')); const p = await c.newPage(); await p.route('**/functions/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"ready":true}' }));
  for (const h of ['', '#how', '#thanks', '#privacy', '#terms', '#cookies', '#refunds']) { await p.goto('about:blank'); await p.goto(s.url + '/' + h); await p.waitForTimeout(600); await shot(p, `site-${w}-${h.slice(1) || 'home'}`, true); add(`site ${w} ${h}`, await look(p)); } await c.close(); }
await b.close(); s.close(); const L = [...found].sort(); L.forEach(([k, w]) => console.log(k, '  <', w)); console.log(`${screens} Arabic phone screens, ${L.length} things to fix`); process.exit(L.length ? 1 : 0);
