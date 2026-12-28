// The menu: Results and Inputs are both always on the page, in the app and the demo. Checks, in English and Arabic, on
// laptops, tablets and phones: every input is on screen without pointing at anything, also after scrolling down; the
// sidebar is on the left in English and on the right in Arabic; the whole menu fits from 641 px tall; on shorter screens
// only the results list scrolls and the page you are on stays in sight; every item opens its page, by mouse and keyboard.
// Usage: ENGINE=/path/engine.js node menu.mjs <repo dir>
import { serve, launch, openApp } from './rig.mjs';
const { Engine } = await import(process.env.ENGINE); const s = serve(process.argv[2]), b = await launch(); let good = 0; const bad = [];
const ok = (c, m) => { if (c) good++; else bad.push(m); };
const WIDE = [[1366, 560], [1366, 641], [1280, 720], [1024, 768], [901, 700], [1440, 900], [1920, 1080]], PHONE = [[360, 740], [390, 844], [820, 1180]], INPUTS = 5;
// what a person sees: the element under the middle of each menu item is that item
const look = page => page.evaluate(() => {
  const nav = [...document.querySelectorAll('nav.nav')].find(n => n.getClientRects().length), seen = e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h)); };
  const items = q => [...nav.querySelectorAll(q + ' button:not(.nav-help)')], side = document.querySelector('.side').getBoundingClientRect(), box = nav.querySelector('.nav-row.out .nav-items'), cur = nav.querySelector('[aria-current="page"]');
  return { out: items('.nav-row.out').map(seen), in: items('.nav-row.in').map(seen), labels: [...nav.querySelectorAll('.nav-label')].map(seen), cur: cur ? seen(cur) : false, left: Math.round(side.left), right: Math.round(innerWidth - side.right), w: innerWidth, listScrolls: box.scrollHeight - box.clientHeight, sideways: document.documentElement.scrollWidth - innerWidth };
});
async function check(page, name, lang, setTop) {
  for (const [w, h] of WIDE) {
    await page.setViewportSize({ width: w, height: h }); await page.mouse.move(w / 2, h - 5); await page.waitForTimeout(40);
    for (const y of [0, 700]) {
      await page.evaluate(v => window.scrollTo(0, v), y); await page.waitForTimeout(40); const m = await look(page), at = `${name} ${w}x${h} scrolled ${y}`;
      ok(m.in.length === INPUTS && m.in.every(Boolean), at + ': an input is hidden ' + m.in); ok(m.labels.every(Boolean), at + ': a group title is hidden');
      ok(lang === 'ar' ? m.right === 0 : m.left === 0, at + ': sidebar on the wrong side'); ok(m.sideways <= 0, at + ': sideways scroll ' + m.sideways);
      if (h >= 641) ok(m.out.length === 11 && m.out.every(Boolean) && m.listScrolls <= 1, at + ': the results list does not fit, ' + m.listScrolls);
    }
  }
  for (const [w, h] of PHONE) for (const y of [0, 700]) { await page.setViewportSize({ width: w, height: h }); await page.evaluate(v => window.scrollTo(0, v), y); await page.waitForTimeout(80); const m = await look(page), at = `${name} ${w} scrolled ${y}`; ok(m.labels.length === 2 && m.labels.every(Boolean) && m.in.some(Boolean) && m.out.some(Boolean), at + ': a menu row is off screen'); ok(m.sideways <= 0, at + ': sideways scroll'); }
}
await Promise.all(['en', 'ar'].flatMap(lang => [async () => {
  const { page, ctx, errors } = await openApp(b, s.url, Engine, { plan: lang === 'en' ? 'basic' : 'store', lang, width: 1366, height: 768, still: true });
  await check(page, 'app ' + lang, lang);
  await page.setViewportSize({ width: 1366, height: 560 }); const ids = await page.evaluate(() => TABS.map(x => x.id));
  for (const id of ids) { await page.click(`#nav [data-tab="${id}"]`, { timeout: 2000 }).catch(() => {}); await page.waitForTimeout(30); ok(await page.evaluate(id => S.tab === id && document.querySelector('#nav [aria-current="page"]').dataset.tab === id, id), `app ${lang}: ${id} did not open`); ok((await look(page)).cur, `app ${lang}: ${id} is open but out of sight in the menu`); }
  // a phone turned sideways: one list that scrolls, with the open page in sight
  await page.setViewportSize({ width: 932, height: 430 }); for (const id of ['settings', 'health', 'ordered', 'dash']) { await page.evaluate(id => goTab(id), id); await page.waitForTimeout(30); const m = await look(page); ok(m.cur, `app ${lang} 932x430: ${id} is out of sight`); ok(m.sideways <= 0, `app ${lang} 932x430: sideways scroll`); }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.focus('#nav [data-tab="products"]'); await page.keyboard.press('Enter'); ok(await page.evaluate(() => S.tab === 'products'), `app ${lang}: Enter on Products`);
  // phones: drawing the menu again must not move the page, the open page is in sight in its row, and a failed save brings the top bar back
  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => goTab('products')); await page.waitForTimeout(400); await page.evaluate(() => window.scrollTo(0, 500)); await page.waitForTimeout(80);
  const at = await page.evaluate(() => { const a = scrollY; renderNav(); renderNav(); return [a, scrollY]; }); ok(at[0] > 100 && at[0] === at[1], `app ${lang} phone: the page jumped ${at}`); ok((await look(page)).cur, `app ${lang} phone: the open page is out of sight in its row`);
  const top = () => page.evaluate(() => ({ bar: Math.round(document.querySelector('#app > .topbar').getBoundingClientRect().bottom), side: Math.round(document.querySelector('.side').getBoundingClientRect().top) })); ok((await top()).bar <= 0, `app ${lang} phone: the logo bar should scroll off`);
  await page.evaluate(() => setStatus('error')); await page.waitForTimeout(60); const e = await top(); ok(e.bar >= 50 && e.side >= e.bar - 1, `app ${lang} phone: a failed save is not shown ${JSON.stringify(e)}`); await page.evaluate(() => setStatus('saved')); await page.setViewportSize({ width: 1366, height: 768 }); await page.evaluate(() => goTab('dash')); await page.waitForTimeout(300);
  // the page's name appears in the top bar once its own title has scrolled away
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(80); const vis = () => page.evaluate(() => getComputedStyle(document.querySelector('#bar-title')).visibility); ok(await vis() === 'hidden', 'title at the top'); await page.evaluate(() => window.scrollTo(0, 400)); await page.waitForTimeout(80); ok(await vis() === 'visible', 'title after scrolling');
  ok(!errors.length, `app ${lang}: script errors ${errors[0]}`); await ctx.close();
}, async () => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' }), errors = []; await ctx.addInitScript(l => localStorage.setItem('es7.lang', l), lang); const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e)));
  await page.goto(s.url + '/demo/'); await page.waitForTimeout(500); await check(page, 'demo ' + lang, lang); await page.setViewportSize({ width: 1366, height: 768 });
  for (const v of await page.evaluate(l => [...document.querySelectorAll(`nav.nav[data-lang="${l}"] [data-v]`)].map(x => x.dataset.v), lang)) { await page.click(`nav.nav[data-lang="${lang}"] [data-v="${v}"]`, { timeout: 2000 }).catch(() => {}); ok(await page.evaluate(([l, v]) => !document.querySelector(`.demo-view[data-lang="${l}"][data-v="${v}"]`).hidden, [lang, v]), `demo ${lang}: ${v} did not open`); }
  ok(!errors.length, `demo ${lang}: script errors ${errors[0]}`); await ctx.close();
}]).map(f => f()));
console.log(`menu: ${good} checks passed, ${bad.length} failed`); bad.slice(0, 25).forEach(x => console.log('  FAIL', x)); await b.close(); s.close(); process.exit(bad.length ? 1 : 0);
