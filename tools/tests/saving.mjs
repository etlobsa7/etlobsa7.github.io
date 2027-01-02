// Nothing typed is ever lost: the real app against a pretend server that is slow, loses answers, or is used from two
// devices at once. Also: what one shop typed never reaches the next account, late answers change nothing, and a
// backup only says "restored" when it was.
// Usage: ENGINE=/path/engine.js node saving.mjs <repo dir> [only this check]
import fs from 'fs'; import os from 'os';
import { serve, launch, PLANS, results } from './rig.mjs';
const { Engine } = await import(process.env.ENGINE);
const [root, only] = process.argv.slice(2), s = serve(root), b = await launch(); let pass = 0; const bad = [];
const ok = (c, name, got) => { if (c) pass++; else { bad.push(name); console.log('  FAIL', name, got === undefined ? '' : JSON.stringify(got)); } };
const copy = o => JSON.parse(JSON.stringify(o)), sleep = ms => new Promise(r => setTimeout(r, ms));
const PRICES = { basic: 1295, pro: 2850, store: 5440 };

/* the pretend server: accounts by email, one revision number each, like the real one */
function makeServer() {
  const acc = {}, sids = {}, sv = { acc, sids, calls: [], rule: null, held: [] };
  sv.add = (email, plan, ws) => { acc[email] = { email, plan, rev: 1, bill: {}, ws: Engine.sanitize(ws || Engine.sampleWorkspace(), PLANS[plan]).ws }; return acc[email]; };
  sv.signIn = email => { const sid = email.replace(/\W/g, '') + Object.keys(sids).length; sids[sid] = email; return sid; };
  const billing = a => ({ state: 'active', access: true, plan: a.plan, interval: 'month', trialEndsAt: null, paidUntil: '2027-03-01T23:59:59.000Z', renews: true, canCancel: true, trialOffer: false, checkEGP: 1, canResume: false, failedRenewal: false,
    prices: PRICES, yearPrices: { basic: 12950, pro: 28500, store: 54400 }, yearMonths: 10, trialDays: { basic: 14, pro: 14, store: 5 }, startsOn: { basic: '2027-03-01', pro: '2027-03-01', store: '2027-03-01' }, startsOnYear: { basic: '2028-03-01', pro: '2028-03-01', store: '2028-03-01' },
    ready: true, testMode: false, founding: null, foundingLeft: 30, foundingSpots: 30, pending: null, name: 'Mona', phone: '01012345678', ...a.bill });
  const send = (a, w, notices, extra) => copy({ ok: true, rev: a.rev, ws: { ...w, rev: a.rev }, res: results(Engine, copy(w), PLANS[a.plan]), notices, ...extra });
  sv.answer = ({ fn, args }) => {
    if (fn === 'trialInfo') return { ok: true, ready: true, prices: PRICES, yearMonths: 10, trialDays: { basic: 14, pro: 14, store: 5 }, checkEGP: 1, foundingLeft: 30, foundingSpots: 30 };
    if (fn === 'requestCode') return { ok: true };
    if (fn === 'verifyCode') return { ok: true, sid: sv.signIn(args[0]) };
    if (fn === 'trialStatus') return sv.trial || { error: 'NOT_FOUND' };
    const [sid, action, p] = args, a = acc[sids[sid]]; if (!a) return { error: 'AUTH' };
    if (action === 'logout') { delete sids[sid]; return { ok: true }; }
    if (action === 'billing') return { ok: true, billing: billing(a) };
    if (action === 'cancel') { a.bill = { state: 'active_canceling', renews: false, canCancel: false, canResume: true }; return { ok: true, billing: billing(a) }; }
    if (action === 'load') return send(a, a.ws, [], { me: { email: a.email, plan: a.plan, limits: PLANS[a.plan], billing: billing(a), prefs: { digest: true } } });
    if (action !== 'save') return { error: 'BAD_ACTION' };
    if (JSON.stringify(p.ws || {}).length > 2000000) return { error: 'TOO_BIG' };
    if (Number(p.rev) !== a.rev) return { error: 'CONFLICT' };
    const c = Engine.sanitize(p.sample === true ? Engine.sampleWorkspace() : p.sample ? Engine.walkthroughWorkspace() : p.ws, PLANS[a.plan]);
    a.rev++; a.ws = c.ws; return send(a, c.ws, c.notices, { replaced: !!p.sample || c.notices.length > 0 });
  };
  sv.count = action => sv.calls.filter(x => x === action).length;
  /* rule(action, nth) says what happens to that call: 'lose' (done, but the answer never arrives), 'down' (never arrives), 'hold' (answer waits for release()) */
  sv.release = () => { sv.held.splice(0).forEach(f => f()); };
  sv.handle = async route => {
    const body = JSON.parse(route.request().postData()), what = body.fn === 'api' ? body.args[1] : body.fn; sv.calls.push(what);
    const how = sv.rule && sv.rule(what, sv.count(what));
    if (how === 'down') return route.abort();
    const out = sv.answer(body);
    if (how === 'lose') return route.abort();
    if (how === 'hold') await new Promise(r => sv.held.push(r));
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(out) }).catch(() => {});
  };
  return sv;
}
async function open(sv, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US', reducedMotion: 'reduce' });
  await ctx.addInitScript(o => { if (!localStorage.getItem('es7.lang')) { localStorage.setItem('es7.lang', o.lang || 'en'); if (o.sid) localStorage.setItem('es7.sid', o.sid); localStorage.setItem('es7.tab', o.tab || 'products'); if (o.pending) localStorage.setItem('es7.pending', JSON.stringify({ ...o.pending, at: Date.now() })); } }, { ...o, sid: o.email ? sv.signIn(o.email) : '' });
  const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(String(e).slice(0, 200)));
  await page.route('**/functions/v1/app', sv.handle);
  await page.goto(s.url + '/app/' + (o.query || '')); if (o.email) await page.waitForSelector('#view > *'); await page.waitForTimeout(250);
  page.done = async () => { ok(!page.errs.length, name + ': no script errors', page.errs); await ctx.close(); };
  page.type2 = async (row, f, v) => { const el = page.locator(`#pgrid tbody tr:nth-child(${row}) [data-f="${f}"]`).first(); await el.fill(String(v)); };
  page.status = () => page.evaluate(() => S.statusKey);
  page.toastText = () => page.evaluate(() => document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').innerText);
  return page;
}
const signIn = async (page, email) => { await page.fill('#email', email); await page.click('#b-send'); await page.waitForSelector('#f-code:not([hidden])'); await page.fill('#code', '123456'); await page.waitForSelector('#app:not([hidden])'); await page.waitForTimeout(200); };
const A = 'a@shop.example', B = 'b@shop.example';
let name = '';
const check = async (title, fn) => { if (only && !title.includes(only)) return; name = title; try { await fn(); } catch (e) { bad.push(title); console.log('  FAIL', title, String(e).split('\n')[0]); } };
const T0 = 7500; // longer than the app's 6 second retry

await check('lost answer', async () => {
  const sv = makeServer(), a = sv.add(A, 'pro'), p = await open(sv, { email: A });
  sv.rule = (w, n) => (w === 'save' && n === 1 ? 'lose' : '');
  await p.type2(1, 'price', 111); await p.waitForTimeout(1300); ok(a.ws.products[0].price === 111, 'the first save did arrive');
  await p.type2(2, 'price', 222); await p.waitForTimeout(300); await p.type2(3, 'name', 'Typed while offline'); await p.waitForTimeout(T0);
  ok(a.ws.products[1].price === 222 && a.ws.products[2].name === 'Typed while offline', 'typed after a lost answer: still saved', [a.ws.products[1].price, a.ws.products[2].name]);
  ok(await p.status() === 'saved', 'status says saved', await p.status()); ok(!/another device/.test(await p.toastText()), 'nobody is blamed for another device');
  await p.done();
});
await check('two devices', async () => {
  const sv = makeServer(), a = sv.add(A, 'pro'), one = await open(sv, { email: A }), two = await open(sv, { email: A });
  await one.type2(1, 'price', 111); await one.type2(1, 'onHand', 44); await one.waitForTimeout(1300);
  await two.type2(2, 'price', 222); await two.evaluate(() => { ACTIONS.addProduct(); }); await two.locator('#pgrid tbody tr:last-child [data-f="name"]').fill('From two'); await two.waitForTimeout(1800);
  const P = a.ws.products; ok(P[0].price === 111 && P[0].onHand === 44, 'what the first device saved is kept', [P[0].price, P[0].onHand]); ok(P[1].price === 222 && P.some(x => x.name === 'From two'), 'what the second device typed is kept', [P[1].price, P.map(x => x.name)]);
  ok(await two.evaluate(() => S.ws.products[0].price) === 111, 'the second device shows the first one\'s change'); ok((await two.toastText()).length > 10, 'and says so');
  ok(await two.evaluate(() => document.activeElement && document.activeElement.value) === 'From two', 'the cursor stays where the person was typing');
  await one.evaluate(() => { S.ws.products.splice(3, 1); markDirty(); }); await one.waitForTimeout(2000); const left = a.ws.products.length;
  await two.type2(1, 'cost', 33); await two.waitForTimeout(2000); ok(a.ws.products.length === left && a.ws.products[0].cost === 33, 'a product deleted on one device does not come back from the other', [a.ws.products.length, left]);
  await one.done(); await two.done();
});
await check('two devices, new month', async () => {
  const sv = makeServer(), a = sv.add(A, 'pro'), one = await open(sv, { email: A }), two = await open(sv, { email: A });
  const m = a.ws.settings.lastMonth, old = a.ws.products[0].sales.slice();
  await one.evaluate(() => { rollOn(0); markDirty(); }); await one.waitForTimeout(1500); ok(a.ws.settings.lastMonth === m % 12 + 1, 'first device moved to a new month');
  await two.locator('#pgrid tbody tr:nth-child(1) [data-f="sales"][data-i="11"]').fill('9999'); await two.waitForTimeout(1800);
  ok(JSON.stringify(a.ws.products[0].sales) === JSON.stringify(old.slice(1, 11).concat([9999, null])), 'the number typed there lands in the same month, and no other month moves', a.ws.products[0].sales); ok((await two.toastText()).length > 10, 'the person is told');
  ok(await two.evaluate(() => S.ws.settings.lastMonth) === m % 12 + 1, 'and sees the new month');
  await one.done(); await two.done();
});
await check('sign out during a save', async () => {
  const sv = makeServer(), a = sv.add(A, 'pro'), p = await open(sv, { email: A });
  sv.rule = (w, n) => (w === 'save' && n === 1 ? 'hold' : '');
  await p.type2(1, 'price', 111); await p.waitForTimeout(1200); await p.type2(2, 'price', 222);
  await p.click('#app .topbar [data-act="logout"]'); await p.waitForTimeout(300); sv.release(); await p.waitForTimeout(1500);
  ok(a.ws.products[1].price === 222, 'the last edit is saved before signing out', a.ws.products[1].price); ok(await p.isVisible('#login'), 'then the sign-in screen shows');
  ok(!(await p.isVisible('#login-msg')), 'without a false "you were signed out" message'); await p.done();
});
await check('sign out while offline', async () => {
  const sv = makeServer(), a = sv.add(A, 'pro'), p = await open(sv, { email: A });
  sv.rule = w => (w === 'save' ? 'down' : ''); await p.type2(1, 'price', 111); await p.waitForTimeout(1300);
  await p.click('#app .topbar [data-act="logout"]'); await p.waitForTimeout(500);
  ok(await p.isVisible('.dialog') && await p.isVisible('#app'), 'asks before unsaved work is dropped'); await p.click('.dialog [data-r="0"]').catch(() => {}); await p.waitForTimeout(200);
  sv.rule = null; await p.waitForTimeout(T0); ok(a.ws.products[0].price === 111, 'staying signed in saves it', a.ws.products[0].price); await p.done();
});
await check('next account', async () => {
  const sv = makeServer(), a = sv.add(A, 'pro'), c = sv.add(B, 'pro', Engine.walkthroughWorkspace()), p = await open(sv, { email: A });
  await p.evaluate(() => { S.imported = { n: 1, a: '', b: '', undo: JSON.stringify({ products: S.ws.products, lastMonth: 3, period: 0 }) }; S.selectMode = true; S.selected.add(S.ws.products[0].id); S.filter = 'CRITICAL'; S.histYear = 1; goTab('ordered'); ACTIONS.osNew(); });
  await p.click('#app .topbar [data-act="logout"]'); await p.waitForSelector('#login:not([hidden])'); await signIn(p, B);
  ok(await p.evaluate(() => S.me.email) === B, 'the second account is open'); const left = await p.evaluate(() => [S.imported || null, S.draft || null, S.selected.size, S.filter, S.histYear || 0]);
  ok(JSON.stringify(left) === '[null,null,0,"ALL",0]', 'nothing of the first shop is left in the page', left.map(x => (x && typeof x === 'object' ? 'kept' : x)));
  sv.rule = w => (w === 'save' ? 'hold' : ''); await p.evaluate(() => { goTab('products'); S.ws.products[0].price = 5; markDirty(); }); await p.waitForTimeout(1100);
  await p.evaluate(() => toLogin()); sv.rule = null; await signIn(p, A); sv.release(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => S.res.rows.length) === a.ws.products.length, 'a late answer for the first account does not land in the second', await p.evaluate(() => S.res.rows.length)); ok(c.ws.products.length === 4, 'and its shop is untouched'); await p.done();
});
await check('signed out elsewhere', async () => {
  const sv = makeServer(), a = sv.add(A, 'pro'), p = await open(sv, { email: A });
  await p.type2(1, 'price', 77); for (const k of Object.keys(sv.sids)) delete sv.sids[k]; await p.waitForTimeout(1300);
  ok(await p.isVisible('#login'), 'asks to sign in again'); await signIn(p, A); await p.waitForTimeout(1500);
  ok(a.ws.products[0].price === 77, 'the edit that could not be saved is saved after signing in again', a.ws.products[0].price); await p.done();
});
await check('window over sign-in', async () => {
  const sv = makeServer(); sv.add(A, 'pro'); const p = await open(sv, { email: A });
  await p.evaluate(() => ACTIONS.importOpen()); await p.waitForSelector('.dialog'); for (const k of Object.keys(sv.sids)) delete sv.sids[k];
  await p.evaluate(() => markDirty()); await p.waitForTimeout(1500); ok(await p.isVisible('#login') && !(await p.isVisible('#overlay')), 'an open window closes when the sign-in screen comes'); await p.done();
});
await check('sample during a save', async () => {
  const sv = makeServer(), a = sv.add(A, 'pro'), p = await open(sv, { email: A });
  sv.rule = (w, n) => (w === 'save' && n === 1 ? 'hold' : ''); await p.type2(1, 'price', 111); await p.waitForTimeout(1200);
  await p.evaluate(() => { ACTIONS.loadWalk(); }); await p.click('.dialog [data-r="1"]'); await p.waitForTimeout(300); sv.release(); await p.waitForTimeout(1500);
  ok(a.ws.products.length === 4, 'the practice shop is loaded', a.ws.products.length); ok(await p.evaluate(() => S.ws.products.length) === 4, 'and shown'); ok(await p.status() === 'saved', 'status says saved', await p.status()); await p.done();
});
const restore = async (p, file) => { await p.evaluate(() => goTab('settings')); const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('#yourdata [data-act="dataRestore"]')]); await c.setFiles(file); await p.waitForSelector('.dialog'); };
await check('restore', async () => {
  const sv = makeServer(), a = sv.add(A, 'store'), p = await open(sv, { email: A }), tmp = os.tmpdir() + '/es7-saving.json';
  const put = ws => fs.writeFileSync(tmp, JSON.stringify({ app: 'etlob-sa7', savedAt: '2026-11-05T10:00:00Z', ws }));
  const old = copy(a.ws); old.products = old.products.slice(0, 3); put(old);
  sv.rule = w => (w === 'save' ? 'down' : ''); await restore(p, tmp);
  ok((await p.innerText('.dialog')).includes('2026-11-05') || (await p.innerText('.dialog')).includes('5 November 2026'), 'the question says when the backup was made', (await p.innerText('.dialog')).slice(0, 160));
  await p.click('.dialog [data-r="1"]'); await p.waitForTimeout(900); ok(!/restored/i.test(await p.toastText()), 'a restore that did not reach the server is not called done', await p.toastText());
  sv.rule = null; await p.waitForTimeout(T0); await restore(p, tmp); await p.click('.dialog [data-r="1"]'); await p.waitForTimeout(900); ok(a.ws.products.length === 3 && /restored/i.test(await p.toastText()), 'a restore that worked says so', [a.ws.products.length, await p.toastText()]);
  // a damaged or hostile file: the page only ever shows what the server cleaned
  put({ products: [{ id: '"><img src=x onerror="window.hit=1">', name: 'X', sales: [1] }] }); sv.rule = w => (w === 'save' ? 'hold' : '');
  await restore(p, tmp); await p.click('.dialog [data-r="1"]'); await p.waitForTimeout(300); await p.evaluate(() => goTab('products')); await p.waitForTimeout(300); ok(!(await p.evaluate(() => window.hit)), 'nothing from the file runs while it is being saved');
  sv.rule = null; sv.release(); await p.waitForTimeout(900); ok(a.ws.products.length === 1 && await p.evaluate(() => S.ws.products.length === 1 && Array.isArray(S.ws.suppliers) && !window.hit), 'a file with missing lists still opens');
  // more products than the plan covers: say what was left out
  const c = sv.add(B, 'basic'); const q = await open(sv, { email: B }), big = copy(c.ws); while (big.products.length < 20) big.products.push({ ...big.products[0], id: 'x' + big.products.length }); put(big);
  await restore(q, tmp); await q.click('.dialog [data-r="1"]'); await q.waitForTimeout(900); ok(/15 products/.test(await q.toastText()), 'products the plan does not cover are mentioned', await q.toastText()); await q.done(); await p.done(); fs.unlinkSync(tmp);
});
await check('compare window', async () => {
  const sv = makeServer(); sv.add(A, 'pro'); const p = await open(sv, { email: A }); const id = await p.evaluate(() => S.ws.products[0].id);
  sv.rule = w => (w === 'save' ? 'hold' : ''); await p.evaluate(id => { CMP_STATE.productId = id; renderCompare(); withSaveThen(() => {}); }, id); await p.waitForTimeout(200);
  await p.click('.dialog .actions [data-r="1"]'); await p.evaluate(() => { window.asked = dialog({ title: 'Q', body: 'sure?', ok: 'yes' }); window.asked.then(r => { window.said = r; }); }); sv.release(); await p.waitForTimeout(500);
  ok(await p.isVisible('.dialog') && (await p.innerText('.dialog h2')) === 'Q', 'a finished save does not close the next window'); await p.keyboard.press('Escape'); await p.waitForTimeout(100); ok(await p.evaluate(() => window.said) === false, 'and its question is answered'); await p.done();
});
await check('typing in billing', async () => {
  const sv = makeServer(), a = sv.add(A, 'pro'), p = await open(sv, { email: A, tab: 'settings' });
  sv.rule = w => (w === 'billing' ? 'hold' : ''); await p.click('#billing [data-act="billOpen"]'); await p.waitForSelector('#b-name');
  await p.click('#b-name'); await p.keyboard.press('End'); await p.keyboard.type(' Ali'); a.bill = { foundingLeft: 7 }; await p.waitForTimeout(100); sv.held.length = 0; const late = await p.evaluate(async () => 1);
  ok(late === 1 && (await p.inputValue('#b-name')) === 'Mona Ali', 'typed name'); await p.done();
  const q = await open(sv, { email: A, tab: 'settings' }); sv.rule = (w) => (w === 'billing' ? 'hold' : ''); await q.click('#billing [data-act="billOpen"]'); await q.waitForSelector('#b-name');
  await q.click('#b-name'); await q.keyboard.press('End'); await q.keyboard.type(' Al'); sv.release(); await q.waitForTimeout(300); await q.keyboard.type('i'); ok((await q.inputValue('#b-name')) === 'Mona Ali', 'the cursor stays in the name when the server answers', await q.inputValue('#b-name')); await q.done();
  const r = await open(sv, { email: A, tab: 'settings' }); sv.rule = (w, n) => (w === 'billing' ? 'hold' : ''); await r.click('#billing [data-act="billOpen"]'); await r.waitForTimeout(200);
  await r.evaluate(() => { ACTIONS.billCancel(); }); await r.click('.dialog [data-r="1"]'); await r.waitForTimeout(300); sv.release(); await r.waitForTimeout(400); ok(await r.evaluate(() => S.bill.state) === 'active_canceling', 'an older billing answer does not undo a newer one', await r.evaluate(() => S.bill.state)); await r.done();
});
await check('edit, then billing', async () => {
  const sv = makeServer(), a = sv.add(A, 'pro'), p = await open(sv, { email: A }); a.plan = 'store'; // the plan changed elsewhere, so opening billing loads the shop again
  await p.type2(1, 'price', 111); await p.evaluate(() => openBilling()); await p.waitForTimeout(1800); ok(a.ws.products[0].price === 111, 'an edit just before is saved', a.ws.products[0].price); ok(await p.evaluate(() => S.me.plan) === 'store', 'the new plan is on'); await p.done();
});
await check('late payment answer', async () => {
  const sv = makeServer(); sv.add(A, 'pro'); sv.trial = { ok: true, state: 'failed', email: A, plan: 'pro', signedInBefore: false }; sv.rule = w => (w === 'trialStatus' ? 'hold' : '');
  const p = await open(sv, { query: '?success=false&order=1', pending: { ref: 'es7_' + 'a'.repeat(24), email: A, plan: 'pro' } }); await signIn(p, A); sv.release(); await p.waitForTimeout(600);
  ok(await p.isVisible('#app') && !(await p.isVisible('#paywall')), 'a late answer about a payment does not replace the open app'); await p.done();
});
await check('hanging request', async () => {
  const sv = makeServer(), a = sv.add(A, 'pro'), ctx = null, p = await open(sv, { email: A }); await p.evaluate(() => { const real = window.setTimeout; window.setTimeout = (f, ms, ...x) => real(f, ms >= 20000 ? ms / 40 : ms, ...x); });
  sv.rule = (w, n) => (w === 'save' && n === 1 ? 'hold' : ''); await p.type2(1, 'price', 111); await p.waitForTimeout(1200); await p.type2(2, 'price', 222); await p.waitForTimeout(T0 + 2500);
  ok(a.ws.products[1].price === 222, 'a request that never ends does not block saving', a.ws.products[1].price); await p.done();
});
await check('small ones', async () => {
  const sv = makeServer(), a = sv.add(A, 'pro'), p = await open(sv, { email: A, tab: 'orders' });
  await p.evaluate(() => { S.filter = 'NOSUCH'; renderTab(); }); ok(await p.locator('.ord tbody').count() > 0 && await p.locator('.chip[aria-pressed="true"]').count() === 1, 'a filter with nothing left shows every product');
  await p.evaluate(() => { goTab('ordered'); S.ws.orders = [{ id: 'o1', supplierId: S.ws.suppliers[0].id, supplierName: 'x', status: 'sent', sentAt: isoToday(), receivedAt: '', lines: [] }]; renderTab(); const d = document.querySelector('.recdate'); d.removeAttribute('max'); d.value = '2030-01-01'; ACTIONS.receiveOrder(document.querySelector('[data-act="receiveOrder"]')); });
  ok(await p.evaluate(() => S.ws.orders[0].receivedAt <= isoToday()), 'an order cannot arrive in the future'); await p.waitForTimeout(1300);
  await p.evaluate(() => goTab('products')); await p.evaluate(() => ACTIONS.delProduct(document.querySelector('[data-act="delProduct"]'))); const n = await p.evaluate(() => S.ws.products.length);
  await p.click('#toast button'); ok(await p.evaluate(() => S.ws.products.length) === n + 1, 'undo brings the product back'); await p.done();
  const q = await open(sv, { email: A, tab: 'noSuchPage' }); ok((await q.innerText('#bar-title')) !== 'nav.noSuchPage' && await q.locator('#nav [aria-current="page"]').count() === 1, 'a page that no longer exists opens the dashboard'); await q.done();
});
console.log(`saving: ${pass} passed, ${bad.length} failed`); await b.close(); s.close(); process.exit(bad.length ? 1 : 0);
