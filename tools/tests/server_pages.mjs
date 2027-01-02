// The real pages in a real browser, talking to the real server code (see server_rig.mjs for the pretend outside world).
// Usage: SERVER=/path/index.ts HOOK=/path/webhook/index.ts node server_pages.mjs <repo dir> [shots dir]
import { T, DEF, mails, start, done } from './server_rig.mjs';
import { serve, launch } from './rig.mjs';
const [root, shots] = [process.argv[2], process.argv[3]], s = serve(root), b = await launch(); let pass = 0, fail = 0;
const ok = (c, name, got) => { if (c) pass++; else { fail++; console.log('FAIL', name, got === undefined ? '' : JSON.stringify(got).slice(0, 400)); } };
let handlers = await start(); const server = async body => (await handlers[0](new Request('https://x/app', { method: 'POST', body: JSON.stringify(body) }))).json(), call = (fn, ...args) => server({ fn, args }), who = e => T.subscribers.find(x => x.email === e), shopOf = e => T.workspaces.find(w => w.subscriber_id === who(e).id).data;
const signIn = async email => { T.sign_in_codes = []; await call('requestCode', email, 'en', ''); return (await call('verifyCode', email, mails.filter(m => m.to === email).pop().subject.match(/\d{6}/)[0])).sid; };
async function open(path, { lang = 'en', width = 1280, sid, store = {}, session = {} } = {}) {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, locale: lang === 'ar' ? 'ar-EG' : 'en-US', reducedMotion: 'reduce', acceptDownloads: true }), page = await ctx.newPage(), errors = [], sent = [];
  await ctx.addInitScript(([lang, sid, store, session]) => { try { if (sessionStorage.getItem('t.init')) return; sessionStorage.setItem('t.init', '1'); localStorage.setItem('es7.lang', lang); localStorage.setItem('etlob-site-lang', lang); localStorage.setItem('es7.theme', 'light'); if (sid) localStorage.setItem('es7.sid', sid); for (const k in store) localStorage.setItem(k, store[k]); for (const k in session) sessionStorage.setItem(k, session[k]); } catch (e) {} }, [lang, sid, store, session]);
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await ctx.route('**/functions/v1/app', async r => { const q = JSON.parse(r.request().postData()); sent.push(q); await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(await server(q)) }); });
  await page.goto(s.url + path, { waitUntil: 'load' }); await page.waitForTimeout(700); return { page, ctx, errors, sent, text: () => page.evaluate(() => document.body.innerText) };
}
const shot = (page, name) => shots ? page.screenshot({ path: shots + '/' + name + '.png' }) : null;

/* 1. a smaller plan: one calm line says how many products are kept aside, and an edit on the page loses nothing */
const K = 'sixty@shop.eg'; T.subscribers.push({ ...DEF.subscribers(), email: K, plan: 'store', source: 'manual' }); let sid = await signIn(K), r = await call('api', sid, 'load', null, 'en'); r = await call('api', sid, 'save', { ws: {}, rev: r.ws.rev, sample: true }, 'en');
const one = r.ws.products[0]; r.ws.products = Array.from({ length: 60 }, (_, i) => ({ ...one, id: 'p' + i, name: 'Thing ' + i })); r.ws.suppliers = Array.from({ length: 12 }, (_, i) => ({ ...r.ws.suppliers[0], id: 'sup' + i, name: 'Supplier ' + i })); await call('api', sid, 'save', { ws: r.ws, rev: r.rev }, 'en');
for (const [lang, plan, width, want] of [['en', 'pro', 1280, 'Your plan covers 50 products. The rest of your list (10) is kept safe'], ['ar', 'pro', 390, 'باقتك بتغطي 50 منتج. باقي القايمة (10) محفوظ'], ['en', 'basic', 390, 'Your plan covers 15 products. The rest of your list (45)'], ['ar', 'basic', 1280, 'باقتك بتغطي 15 منتج. باقي القايمة (45)']]) {
  who(K).plan = plan; const o = await open('/app/', { lang, width, sid, store: { 'es7.tab': 'products' } }), line = await o.page.locator('.aside-line').allInnerTexts(); ok(line.length === 1 && line[0].includes(want), `${lang} ${plan}: the line`, line); await shot(o.page, `aside_${lang}_${plan}_${width}`);
  ok((await o.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, `${lang} ${plan}: fits the screen`); ok(!/Thing 5\d/.test(JSON.stringify(await o.page.evaluate(() => [S.ws, S.res]))), `${lang} ${plan}: the page holds nothing of the rest`);
  if (plan === 'basic') { await o.page.evaluate(() => goTab('suppliers')); await o.page.waitForTimeout(300); ok(/10.*\(2\)/.test((await o.page.locator('.aside-line').allInnerTexts()).join()), `${lang}: the same for suppliers`); await o.page.evaluate(() => goTab('products')); await o.page.waitForTimeout(300); }
  const cell = o.page.locator('#pgrid input[data-f="onHand"]').first(), v = String(70 + width % 7 + (lang === 'ar' ? 20 : 0)); await cell.fill(v); await cell.blur(); await o.page.waitForTimeout(1500); ok(shopOf(K).products.length === 60 && shopOf(K).products[0].onHand === Number(v), `${lang} ${plan}: one edit, all 60 still there`, [shopOf(K).products.length, shopOf(K).products[0].onHand, v]);
  if (lang === 'en') { const [dl] = await Promise.all([o.page.waitForEvent('download'), o.page.evaluate(() => ACTIONS.dataBackup())]); const f = JSON.parse((await import('fs')).readFileSync(await dl.path(), 'utf8')); ok(f.ws.products.length === 60, `${plan}: the backup file holds all 60`, f.ws.products.length); }
  ok(!o.errors.length, `${lang} ${plan}: no errors`, o.errors); await o.ctx.close();
}
who(K).plan = 'store'; { const o = await open('/app/', { sid, store: { 'es7.tab': 'products' } }); ok(!(await o.page.locator('.aside-line').count()) && (await o.page.evaluate(() => S.ws.products.length)) === 60, 'back on Store: 60 products and no line'); await o.ctx.close(); }

await b.close(); s.close(); done();
console.log(`server and pages test: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
