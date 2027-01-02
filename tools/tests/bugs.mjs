// One check for every confirmed bug from the January 2027 bug hunt. Each one fails on the version it was found in and
// passes once the bug is fixed, whatever way it is fixed: a check looks at what the shop owner ends up with.
// Usage: ENGINE=/path/engine.js [SERVER=/path/index.ts] node bugs.mjs [repo folder] [only these, e.g. 3,7]
// Without SERVER the checks marked "server" are skipped and counted as skipped, never as passed.
import fs from 'fs'; import path from 'path'; import os from 'os'; import crypto from 'crypto'; import { pathToFileURL } from 'url';
process.env.TZ = 'Africa/Cairo';   // the shop's clock, for the page as well
/* a clock that can be set, for the engine and the server code */
const RealDate = Date; let fixed = null;
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(fixed ?? RealDate.now()); } static now() { return fixed ?? RealDate.now(); } };
const at = iso => { fixed = iso ? RealDate.parse(iso) : null; };
const { launch, serve, openApp, goTab, PLANS } = await import('./rig.mjs');
const { Engine } = await import(pathToFileURL(path.resolve(process.env.ENGINE)).href);
const root = path.resolve(process.argv[2] || new URL('../..', import.meta.url).pathname), only = (process.argv[3] || '').split(',').filter(Boolean);
const site = serve(root), browser = await launch(), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, skipped = 0; const failed = [], checks = [];
const check = (id, name, fn, needs) => checks.push({ id: String(id), name, fn, needs });
const sample = (edit = () => {}) => { const w = Engine.sampleWorkspace(); edit(w); return w; };
const open = (o = {}) => openApp(browser, site.url, Engine, { lang: 'en', theme: 'light', still: true, ...o });
const stock = (page, row) => page.locator(`#pgrid tbody tr:nth-child(${row}) input[data-f="onHand"]`);
const toastText = page => page.evaluate(() => { const x = document.querySelector('#toast'); return x.hidden ? '' : x.innerText; });
// waits until `fn` is true, up to `ms`
const until = async (fn, ms = 15000) => { const end = RealDate.now() + ms; while (RealDate.now() < end) { if (await fn()) return true; await sleep(250); } return !!(await fn()); };
// take over the page's server calls: `fn(action, payload, route)` returns true when it answered itself
const between = (page, fn) => page.route('**/functions/v1/app', async route => { const [, action, payload] = JSON.parse(route.request().postData() || '{}').args || []; if (!(await fn(action, payload, route))) await route.fallback(); });
const answer = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });

/* ---- work that must not get lost ---- */
// 3. The save arrives, its answer does not (weak mobile signal). What was typed meanwhile must still be saved.
check(3, 'a lost answer to a save does not throw away what is typed next', async () => {
  const { page, state, ctx } = await open({ tab: 'products' }); let armed = true;
  await between(page, async (a, p, route) => { if (a !== 'save' || !armed) return false; armed = false; state.ws = Engine.sanitize(p.ws, PLANS.store).ws; state.rev++; await sleep(1500); await route.abort('connectionreset'); return true; });
  await stock(page, 1).fill('101'); await sleep(1100); await stock(page, 2).fill('201'); await stock(page, 3).fill('301');
  const good = await until(() => state.ws.products.slice(0, 3).map(p => p.onHand).join() === '101,201,301');
  await ctx.close(); return good || 'saved: ' + state.ws.products.slice(0, 3).map(p => p.onHand).join();
});
// 4. Another device saved first. The change typed here must survive, and the other device's change too.
check(4, 'two devices: neither change is lost', async () => {
  const { page, state, ctx } = await open({ tab: 'products' });
  state.ws.products[0].onHand = 777; state.rev++;
  await stock(page, 2).fill('888'); await sleep(3000);
  const mine = await until(async () => state.ws.products[1].onHand === 888 || await page.evaluate(() => S.ws.products[1].onHand === 888 || !document.querySelector('#overlay').hidden), 8000);
  const good = mine && state.ws.products[0].onHand === 777; const got = `other device ${state.ws.products[0].onHand}, this one ${state.ws.products[1].onHand}`;
  await ctx.close(); return good || got;
});
// 5. Signed out while typing. Either the change comes back after signing in, or the page says plainly it was not saved.
check(5, 'signed out while typing: the last change is kept, or the shop is told', async () => {
  const { page, state, ctx } = await open({ tab: 'products' }); let out = true;
  await between(page, async (a, p, route) => { if (a !== 'save' || !out) return false; await answer(route, { error: 'AUTH' }); return true; });
  await stock(page, 1).fill('999'); await until(() => page.evaluate(() => !document.querySelector('#login').hidden), 5000);
  const said = await page.evaluate(() => document.querySelector('#login').innerText); out = false;
  await page.evaluate(() => localStorage.setItem('es7.sid', 'testsid')); await page.reload(); await sleep(2500);
  const back = state.ws.products[0].onHand === 999 || await page.evaluate(() => !!window.S === false ? false : S.ws && S.ws.products[0].onHand === 999).catch(() => false);
  await ctx.close(); return back || /(not|n't) (been |be )?saved|last change|unsaved/i.test(said) || 'change gone, message: ' + said.replace(/\s+/g, ' ').slice(0, 200);
});
// 6. Sign out with a change that could not be saved must ask first (or stay signed in).
check(6, 'signing out offline does not silently drop a change', async () => {
  const { page, ctx } = await open({ tab: 'products' }); let down = true;
  await between(page, async (a, p, route) => { if (!down) return false; await route.abort('internetdisconnected'); return true; });
  await stock(page, 1).fill('556'); await sleep(1300); await page.evaluate(() => { ACTIONS.logout(); }); await sleep(1500);
  const r = await page.evaluate(() => ({ asked: !document.querySelector('#overlay').hidden, login: !document.querySelector('#login').hidden, msg: document.querySelector('#login-msg').innerText }));
  await ctx.close(); return r.asked || !r.login || /(not|n't) (been |be )?saved|last change|unsaved/i.test(r.msg) || 'signed out, message: "' + r.msg + '"';
});
// 7. "Backup restored." only when it was.
check(7, 'a failed restore never says "Backup restored"', async () => {
  const { page, state, ctx } = await open({ tab: 'settings' }); const before = state.ws.products.length;
  await between(page, async (a, p, route) => { if (a !== 'save') return false; await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"SERVER"}' }); return true; });
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act="dataRestore"]')]);
  await fc.setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'etlob-sa7', savedAt: '2027-01-01T10:00:00Z', ws: sample(w => { w.products = w.products.slice(0, 3); }) })) });
  await page.click('#overlay [data-r="1"]'); let said = ''; await until(async () => { said = await toastText(page) || said; return /restored/i.test(said); }, 5000);
  await ctx.close(); return state.ws.products.length !== before || !/^backup restored/i.test(said.trim()) || 'said "' + said.trim() + '" and nothing changed';
});

/* ---- numbers mean what was typed ---- */
// 8. 12,5 is twelve and a half, not 125. A box marked red is fine too; a silent wrong number is not.
check(8, 'decimal comma is not read as thousands', async () => {
  const { page, ctx } = await open({ tab: 'products' }), box = page.locator('#pgrid tbody tr:nth-child(1) input[data-f="cost"]'), wrong = [];
  for (const [typed, want] of [['12,5', 12.5], ['12,50', 12.5], ['١٢,٥', 12.5], ['1.234,56', 1234.56], ['1,234.56', 1234.56], ['1,234', 1234], ['12,345,678', 12345678], ['١٢٫٥', 12.5], ['١٬٢٣٤', 1234]]) {
    await box.fill('7'); await box.fill(typed); const r = await page.evaluate(() => ({ v: S.ws.products[0].cost, bad: !!document.querySelector('#pgrid tbody tr:nth-child(1) input[data-f="cost"].bad') }));
    if (r.v !== want && !r.bad) wrong.push(typed + ' became ' + r.v);
  }
  await ctx.close(); return !wrong.length || wrong.join(', ');
});
// 9. The number on the screen is the number that is used: out of range is marked, or corrected where the owner can see it.
check(9, 'a number outside the limits is not changed behind the screen', async () => {
  const wrong = [], look = async (page, state, sel, typed, read) => { await page.fill(sel, typed); await page.evaluate(() => document.activeElement.blur()); await sleep(1600); const r = await page.evaluate(s => { const e = document.querySelector(s); return { v: e.value, bad: e.classList.contains('bad') || e.getAttribute('aria-invalid') === 'true' }; }, sel); if (Number(r.v) !== Number(read(state.ws)) && !r.bad) wrong.push(`${sel.match(/data-f="(\w+)"|st-(\w+)/).slice(1).find(Boolean)} shows ${r.v}, used ${read(state.ws)}`); };
  const a = await open({ tab: 'products' }); await look(a.page, a.state, '#pgrid tbody tr:nth-child(1) input[data-f="cost"]', '-5', w => w.products[0].cost);
  await goTab(a.page, 'settings'); await look(a.page, a.state, '#st-daysPerMonth', '10', w => w.settings.daysPerMonth); await look(a.page, a.state, '#st-overstockDays', '2', w => w.settings.overstockDays); await look(a.page, a.state, '#st-holdRate', '500', w => w.settings.holdRate);
  await goTab(a.page, 'suppliers'); await look(a.page, a.state, '#view tbody tr:nth-child(1) input[data-f="lt"]', '900', w => w.suppliers[0].lt);
  await a.ctx.close(); return !wrong.length || wrong.join(', ');
});
// 10. Emptying "cash available" means no cash limit (or the old number comes back into the box).
check(10, 'an emptied settings box does not keep the old number', async () => {
  const { page, state, ctx } = await open({ tab: 'settings', ws: sample(w => { w.settings.budget = 5000; }) });
  await page.fill('#st-budget', ''); await page.evaluate(() => document.activeElement.blur()); await sleep(1600);
  const shown = await page.inputValue('#st-budget'), used = state.ws.settings.budget; await ctx.close();
  return Number(shown.replace(/,/g, '')) === Number(used || 0) || `box "${shown}", used ${used}`;
});

/* ---- months and days ---- */
// 11. A shop that stopped adding months plans for months that are over. It must be told.
check(11, 'a shop months behind is told', async () => {
  const now = '2027-05-20T10:00:00Z'; at(now); const { page, ctx } = await open({ now, tab: 'dash', ws: sample(w => { w.settings.lastMonth = 12; }) });
  const text = await page.evaluate(() => document.querySelector('#view').innerText + ' ' + (document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').innerText)); await ctx.close();
  return /new month|out of date|(months?|sales) (is |are )?(missing|behind|old)|missing months?|not up to date|add .{0,30}(month|sales)|start (january|february|march|april)/i.test(text) || 'nothing on the dashboard says December is the newest month in May';
});
// 12. "Start a new month" can be pressed again by mistake. It must not run past the calendar with no way back.
check(12, 'a month that has not begun cannot be started by mistake', async () => {
  const now = '2027-01-02T10:00:00Z'; at(now); const { page, ctx } = await open({ now, tab: 'settings', ws: sample(w => { w.settings.lastMonth = 12; }) }); let undo = false;
  for (let i = 0; i < 2; i++) { await goTab(page, 'settings'); const b = page.locator('[data-act="rollMonth"]'); if (!(await b.count()) || await b.isDisabled()) break; await b.click(); await sleep(200); const go = page.locator('#overlay [data-r="1"]'); if (await go.count()) await go.click(); await sleep(500); undo = await page.evaluate(() => !document.querySelector('#toast').hidden && !!document.querySelector('#toast button')); }
  const last = await page.evaluate(() => S.ws.settings.lastMonth); await ctx.close(); return last !== 2 || undo || 'on 2 January the newest month is now February, and nothing offers to undo it';
});
// 13. Orders sent after midnight in Cairo carry today's date.
check(13, 'an order sent at 00:30 in Cairo is dated today', async () => {
  const now = '2026-12-31T22:30:00Z'; at(now); const { page, ctx } = await open({ now, tab: 'plan' });
  await page.click('[data-act="markSent"]'); await sleep(300); const d = await page.evaluate(() => S.ws.orders.at(-1).sentAt); await ctx.close(); return d === '2027-01-01' || 'dated ' + d;
});
// 14. A new shop starts at the last full month, so sales typed from January on land in the right months.
check(14, 'a new shop starts at the last full month', async () => {
  const wrong = [], said = []; for (const [now, want] of [['2027-02-01T10:00:00Z', 1], ['2027-05-20T10:00:00Z', 4], ['2027-12-31T22:30:00Z', 12], ['2028-03-01T00:30:00Z', 2]]) { at(now); const got = Engine.blankWorkspace().settings.lastMonth; if (got !== want) { wrong.push(now.slice(0, 10) + ' starts at month ' + got + ', not ' + want); } }
  return !wrong.length || wrong.join('; ');
});

/* ---- the server, with a pretend database and mailbox ---- */
// 1. The emails name the day Paymob charges, not the day after: "stop before that day and nothing is charged".
check(1, 'billing emails name the real charge day', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'es7bugs')); fs.writeFileSync(dir + '/package.json', '{"type":"module"}'); fs.copyFileSync(path.join(path.dirname(process.env.SERVER), 'billing.ts'), dir + '/billing.ts');
  const { makeBilling } = await import(pathToFileURL(dir + '/billing.ts').href), mails = [], env = { PAYMOB_API_KEY: 'k', PAYMOB_SECRET_KEY: 'egy_sk_test_x', PAYMOB_PUBLIC_KEY: 'egy_pk_test_x', PAYMOB_CARD_INTEGRATION_ID: '1', PAYMOB_MOTO_INTEGRATION_ID: '2' };
  const sub = { id: 's', email: 'shop@example.com', plan: 'pro', source: 'paymob', status: 'active', billing_interval: 'month', cancel_at_period_end: false, paymob_subscription_id: '9', paymob_plan_id: null, reminded_for: null, trial_ends_at: '2027-01-15T23:59:59.000Z', paid_until: '2027-01-15T23:59:59.000Z' }, wrong = [];
  for (const [lang, good, bad] of [['en', /15 January/, /16 January/], ['ar', /١٥ يناير|15 يناير/, /١٦ يناير|16 يناير/]]) {
    const q = t => { const o = new Proxy({}, { get: (x, k) => k === 'then' ? (a, b) => Promise.resolve({ data: t === 'subscribers' ? [{ ...sub, lang }] : null, error: null }).then(a, b) : () => o }); return o; };
    const now = RealDate.parse('2027-01-09T10:00:00Z'); at('2027-01-09T10:00:00Z'); mails.length = 0;
    await makeBilling({ db: { from: q, rpc: async () => ({ data: null }) }, env: (k, d = '') => env[k] ?? d, log: async () => {}, sendMail: async (to, subject, html) => { mails.push(subject + ' ' + html); return true; }, box: h => h, appName: 'Etlob Sa7' }).reminders(now);
    if (mails.length !== 1) wrong.push(lang + ': ' + mails.length + ' emails'); else if (!good.test(mails[0]) || bad.test(mails[0])) wrong.push(lang + ': ' + mails[0].replace(/<[^>]+>/g, ' ').slice(0, 90));
  }
  return !wrong.length || wrong.join('; ');
}, 'server');
// 2. A smaller plan hides what does not fit; it must never delete it. Everything is back on the bigger plan.
check(2, 'changing to a smaller plan and back loses no products', async () => {
  at(null); const now = new Date().toISOString(), T = { subscribers: [{ id: 's', email: 'shop@example.com', plan: 'store', source: 'manual', status: 'active', created_at: now, sign_in_count: 1 }], workspaces: [], sessions: [{ token_hash: crypto.createHash('sha256').update('sid').digest('hex'), subscriber_id: 's', created_at: now, expires_at: new Date(Date.now() + 9e8).toISOString() }] };
  const from = t => { const f = []; let v = null, one = false; T[t] = T[t] || []; const q = { then: (a, b) => { let rows = T[t].filter(r => f.every(x => x(r))); if (v && v.ins) { T[t].push({ ...v.ins }); rows = [v.ins]; } if (v && v.upd) rows.forEach(r => Object.assign(r, v.upd)); return Promise.resolve({ data: one ? rows[0] || null : rows.map(r => ({ ...r })), count: rows.length, error: null }).then(a, b); } };
    const o = new Proxy(q, { get: (x, k) => k === 'then' ? q.then : k === 'eq' ? (c, w) => { f.push(r => String(r[c]) === String(w)); return o; } : k === 'insert' || k === 'upsert' ? w => { v = { ins: w }; return o; } : k === 'update' ? w => { v = { upd: w }; return o; } : k === 'maybeSingle' || k === 'single' ? () => { one = true; return o; } : () => o }); return o; };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'es7bugs')), src = path.dirname(process.env.SERVER); fs.writeFileSync(dir + '/package.json', '{"type":"module"}'); for (const f of fs.readdirSync(src)) if (/\.(ts|js)$/.test(f) && f !== 'index.ts') fs.copyFileSync(src + '/' + f, dir + '/' + f);
  fs.writeFileSync(dir + '/index.ts', fs.readFileSync(process.env.SERVER, 'utf8').replace(/import \{ createClient \} from "npm:@supabase\/supabase-js@2";/, 'const createClient = () => globalThis.__bugsDb;'));
  let handler; globalThis.__bugsDb = { from, rpc: async () => ({ data: null }) }; globalThis.Deno = { env: { get: () => undefined }, serve: h => { handler = h; } }; await import(pathToFileURL(dir + '/index.ts').href);
  const api = async (action, payload) => (await handler(new Request('https://x/app', { method: 'POST', body: JSON.stringify({ fn: 'api', args: ['sid', action, payload || null, 'en'] }) }))).json();
  const big = sample(w => { const p = w.products[0]; while (w.products.length < 60) w.products.push({ ...p, id: 'x' + w.products.length, name: 'Product ' + w.products.length }); w.profiles.push({ id: 'mine', name: 'My season', builtin: false, f: [1, 1, 1, 2, 2, 1, 1, 1, 1, 1, 1, 1] }); w.products[1].profileId = 'mine'; });
  let r = await api('load'); r = await api('save', { ws: big, rev: r.ws.rev }); if (!r.ok || r.ws.products.length !== 60) return 'could not set the shop up: ' + JSON.stringify(r).slice(0, 200);
  const lost = []; for (const plan of ['pro', 'basic']) { T.subscribers[0].plan = plan; r = await api('load'); const w = r.ws; w.products[0].onHand = 43; await api('save', { ws: w, rev: r.ws.rev }); T.subscribers[0].plan = 'store'; r = await api('load'); if (r.ws.products.length !== 60) lost.push(`after one edit on ${plan}: ${r.ws.products.length} of 60 products`); if (!r.ws.profiles.some(p => p.id === 'mine')) lost.push(`own season gone after ${plan}`); }
  return !lost.length || lost.join('; ');
}, 'server');

for (const c of checks) {
  if (only.length && !only.includes(c.id)) continue;
  if (c.needs === 'server' && !process.env.SERVER) { skipped++; console.log('skip', c.id, c.name, '(needs SERVER)'); continue; }
  let r; try { r = await c.fn(); } catch (e) { r = 'the check itself broke: ' + String(e && e.message || e).split('\n')[0]; } at(null);
  if (r === true) { pass++; console.log('ok  ', c.id, c.name); } else { failed.push(c.id); console.log('FAIL', c.id, c.name, '->', r); }
}
await browser.close(); site.close();
console.log(`bugs: ${pass} passed, ${failed.length} failed${failed.length ? ' (' + failed.join(', ') + ')' : ''}, ${skipped} skipped`);
process.exit(failed.length ? 1 : 0);
