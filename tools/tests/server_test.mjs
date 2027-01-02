// Runs the real server code (index.ts, billing.ts, engine.js) and the real webhook against a pretend Paymob, database and
// mailbox kept in memory, and checks every step of signing in, paying, renewing and stopping. Nothing leaves this machine.
// Usage: SERVER=/path/index.ts HOOK=/path/webhook/index.ts node server_test.mjs
import fs from 'fs'; import path from 'path'; import os from 'os'; import { pathToFileURL } from 'url'; import crypto from 'crypto';
const dir = path.dirname(process.env.SERVER), hookFile = process.env.HOOK;
let pass = 0, fail = 0; const ok = (c, name, got) => { if (c) pass++; else { fail++; console.log('FAIL', name, got === undefined ? '' : JSON.stringify(got)); } };

/* ---- a clock that can be moved ---- */
const RealDate = Date; let shift = 0; const DAY = 86400000;
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + shift); } static now() { return RealDate.now() + shift; } };
const skip = d => { shift += d * DAY; };

/* ---- database: the few supabase-js calls the server makes, with the live table rules ---- */
const T = { subscribers: [], checkouts: [], billing_events: [], paymob_plans: [], event_log: [], sessions: [], sign_in_codes: [], workspaces: [], app_config: [], visit_counts: [] };
const PK = { subscribers: 'id', checkouts: 'order_id', billing_events: 'transaction_id', paymob_plans: 'key', event_log: 'id', sessions: 'token_hash', sign_in_codes: 'email', workspaces: 'subscriber_id', app_config: 'key', visit_counts: 'id' };
const now = () => new Date().toISOString(); let ids = 0;
const DEF = { subscribers: () => ({ id: crypto.randomUUID(), status: 'active', sign_in_count: 0, created_at: now(), cancel_at_period_end: false, billing_interval: 'month', trial_ends_at: null, paid_until: null, paymob_subscription_id: null, founding_no: null, locked_prices: null, lang: null, digest_off: false, reminded_for: null, is_test: false }),
  checkouts: () => ({ created_at: now(), state: 'open', last_result: null, transaction_id: null, paid_at: null, replaces_subscription_id: null, is_test: false }), billing_events: () => ({ created_at: now() }), event_log: () => ({ id: ++ids, at: now() }), sessions: () => ({ created_at: now() }), paymob_plans: () => ({ created_at: now() }) };
const RULES = { subscribers: r => r.email === r.email.toLowerCase() && ['basic', 'pro', 'store'].includes(r.plan) && ['manual', 'paddle', 'trial', 'paymob'].includes(r.source), checkouts: r => ['trial', 'paid'].includes(r.kind) && ['open', 'paid'].includes(r.state) && ['month', 'year'].includes(r.billing_interval) };
const FOUNDING_RULE = r => !(r.is_test && r.founding_no); { const was = RULES.subscribers; RULES.subscribers = r => was(r) && FOUNDING_RULE(r); }
const same = (a, b) => a === b || (a != null && b != null && String(a) === String(b)), cmp = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a) < String(b) ? -1 : 1);
class Q {
  constructor(t) { this.t = t; this.f = []; this.op = 'select'; }
  select(c, o) { this.want = true; this.o = o || {}; return this; } insert(v) { this.op = 'insert'; this.v = v; return this; } update(v) { this.op = 'update'; this.v = v; return this; } upsert(v) { this.op = 'upsert'; this.v = v; return this; } delete() { this.op = 'delete'; return this; }
  eq(k, v) { this.f.push(r => same(r[k], v)); return this; } neq(k, v) { this.f.push(r => !same(r[k], v)); return this; } gt(k, v) { this.f.push(r => r[k] != null && cmp(r[k], v) > 0); return this; } gte(k, v) { this.f.push(r => r[k] != null && (same(r[k], v) || cmp(r[k], v) > 0)); return this; } lt(k, v) { this.f.push(r => r[k] != null && cmp(r[k], v) < 0); return this; } in(k, v) { this.f.push(r => v.some(x => same(x, r[k]))); return this; }
  not() { return this; } or() { return this; } is(k, v) { this.f.push(r => (r[k] ?? null) === v); return this; }
  order(k, o) { this.ord = [k, o && o.ascending === false ? -1 : 1]; return this; } limit(n) { this.n = n; return this; } range(a, b) { this.cut = [a, b + 1]; return this; } maybeSingle() { this.one = true; return this; } single() { this.one = true; return this; }
  then(a, b) { return Promise.resolve(this.run()).then(a, b); }
  run() {
    const tab = T[this.t]; if (!tab) throw new Error('no table ' + this.t);
    const bad = m => ({ data: null, error: { message: m } });
    if (this.op === 'insert') { const r = { ...(DEF[this.t] ? DEF[this.t]() : {}), ...this.v }; if (tab.some(x => same(x[PK[this.t]], r[PK[this.t]])) || (this.t === 'subscribers' && tab.some(x => x.email === r.email))) return bad('duplicate key'); if (RULES[this.t] && !RULES[this.t](r)) return bad('check constraint'); tab.push(r); return { data: [r], error: null }; }
    if (this.op === 'upsert') { const i = tab.findIndex(x => same(x[PK[this.t]], this.v[PK[this.t]])); if (i >= 0) Object.assign(tab[i], this.v); else tab.push({ ...(DEF[this.t] ? DEF[this.t]() : {}), ...this.v }); return { data: null, error: null }; }
    let rows = tab.filter(r => this.f.every(f => f(r)));
    if (this.op === 'update') { for (const r of rows) { const n = { ...r, ...this.v }; if (RULES[this.t] && !RULES[this.t](n)) return bad('check constraint'); if (this.v.email && tab.some(x => x !== r && x.email === this.v.email)) return bad('duplicate key'); Object.assign(r, this.v); } return { data: rows.map(r => ({ ...r })), error: null }; }
    if (this.op === 'delete') { T[this.t] = tab.filter(r => !rows.includes(r)); return { data: null, error: null }; }
    if (this.ord) rows = rows.slice().sort((x, y) => cmp(x[this.ord[0]], y[this.ord[0]]) * this.ord[1]);
    if (this.o && this.o.count) return { data: null, count: rows.length, error: null };
    if (this.cut) rows = rows.slice(...this.cut); if (this.n) rows = rows.slice(0, this.n);
    rows = rows.map(r => ({ ...r })); return this.one ? { data: rows[0] || null, error: null } : { data: rows, error: null };
  }
}
// the same rules as the database file (sql/2027-01-02_up.sql), which has its own proof on a real database
const RPC = {
  count_visit: a => { const V = T.visit_counts, day = V.filter(x => x.day === a.p_day); if (!/^[a-z0-9_]{1,24}$/.test(a.p_label)) return { error: { message: 'check constraint' } }; const l = !day.some(x => x.label === a.p_label) && new Set(day.map(x => x.label)).size >= a.p_labels ? 'other' : a.p_label; let r = day.find(x => x.step === a.p_step && x.label === l); if (!r) V.push(r = { id: ++ids, day: a.p_day, step: a.p_step, label: l, n: 0 }); if (r.n < a.p_max) r.n++; return { data: null }; },
  visit_totals: a => { const o = {}; for (const v of T.visit_counts) if (v.day >= a.p_from) { const k = v.label + '|' + v.step; (o[k] = o[k] || { label: v.label, step: v.step, n: 0 }).n += v.n; } return { data: Object.values(o) }; },
};
globalThis.__client = () => ({ from: t => new Q(t), rpc: async (n, a) => { if (RPC[n]) return RPC[n](a); const s = T.subscribers.find(x => x.id === a.p_sub); if (s.founding_no) return { data: s.founding_no }; const c = T.subscribers.filter(x => x.founding_no).length; if (c >= a.p_max) return { data: null }; s.founding_no = c + 1; s.locked_prices = a.p_prices; return { data: c + 1 }; } });

/* ---- Paymob and the mailbox ---- */
const P = { n: 1000, plans: {}, orders: {}, tx: {}, subs: {}, calls: [], down: false, lists: 'ok', refuse: {} }, mails = [];
P.integrations = [{ id: 11, integration_type: 'online', gateway_type: 'VPC', live: true }, { id: 22, integration_type: 'moto', gateway_type: 'VPC', live: true }, { id: 111, integration_type: 'online', gateway_type: 'VPC', live: false }, { id: 122, integration_type: 'moto', gateway_type: 'VPC', live: false }, { id: 33, integration_type: 'online', gateway_type: 'UIG', live: true }];
const R = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
globalThis.fetch = async (url, o = {}) => {
  url = String(url); const m = o.method || 'GET', b = o.body ? JSON.parse(o.body) : null, h = o.headers || {};
  if (url.startsWith('https://api.resend.com/')) { mails.push({ to: b.to[0], subject: b.subject, html: b.html }); return R({ id: 'm' + mails.length }); }
  if (!url.startsWith('https://accept.paymob.com')) throw new Error('unexpected address ' + url);
  if (P.down) return R({ detail: 'down' }, 503);
  const p = url.slice(25); P.calls.push(m + ' ' + p);
  if (p === '/api/auth/tokens') return b.api_key === 'key' ? R({ token: 'tok' }) : R({}, 403);
  if (p === '/v1/intention/') { if (!['Token egy_sk_live_x', 'Token egy_sk_test_x'].includes(h.Authorization)) return R({}, 401); const live = h.Authorization.includes('_live_'), it = P.integrations.find(x => x.id === b.payment_methods[0]); if (!it || it.live !== live) return R({ detail: 'Integration ID/Name does not exist in our system' }, 404);
    if (b.items.reduce((t, x) => t + x.amount * x.quantity, 0) !== b.amount) return R({ detail: 'items do not add up' }, 400); if (b.subscription_plan_id && !P.plans[b.subscription_plan_id]) return R({ detail: 'no such plan' }, 400); const id = ++P.n; P.orders[id] = b; return R({ client_secret: 'cs' + id, intention_order_id: id, payment_methods: [{ integration_id: it.id, live: it.live }] }); }
  if (h.Authorization !== 'Bearer tok') return R({}, 401);
  if (p.startsWith('/api/ecommerce/integrations?')) return P.lists === 'ok' ? R({ results: P.integrations.filter(x => p.endsWith('is_live=' + x.live)).map(({ live, ...x }) => x) }) : R({ detail: 'not found' }, P.lists);
  if (p === '/api/acceptance/subscription-plans' && P.refuse.plan) return R(P.refuse.plan, 403); if (p === '/api/acceptance/subscription-plans' && !/moto/.test((P.integrations.find(x => x.id === b.integration) || {}).integration_type)) return R({ integration: 'must be a MOTO integration' }, 400);
  if (p === '/api/acceptance/subscription-plans') { const id = ++P.n; P.plans[id] = b; return R({ id }); }
  let q = p.match(/^\/api\/acceptance\/transactions\/(\d+)$/); if (q) return P.tx[q[1]] ? R(P.tx[q[1]]) : R({}, 404);
  q = p.match(/^\/api\/acceptance\/subscriptions\/(\d+)$/); if (q) return P.subs[q[1]] ? R(P.subs[q[1]]) : R({}, 404);
  q = p.match(/^\/api\/acceptance\/subscriptions\/(\d+)\/(suspend|resume|cancel)$/); if (q) { const s = P.subs[q[1]]; if (!s) return R({}, 404); s.state = { suspend: 'suspended', resume: 'active', cancel: 'canceled' }[q[2]]; return R(s); }
  q = p.match(/^\/api\/acceptance\/subscriptions\?transaction=(\d+)$/); if (q) return R({ results: Object.values(P.subs).filter(s => s.initial_transaction === Number(q[1])) });
  if (p === '/api/ecommerce/orders/transaction_inquiry') { const t = Object.values(P.tx).filter(t => String(t.order.id) === b.order_id).pop(); return t ? R(t) : R({}, 404); }
  throw new Error('unexpected Paymob call ' + m + ' ' + p);
};
// the shopper types a card on Paymob's page
function pay(order, { good = true, amount } = {}) {
  const o = P.orders[order], id = ++P.n; P.tx[id] = { id, success: good, pending: false, currency: 'EGP', amount_cents: amount ?? o.amount, order: { id: Number(order) } }; let sub = null;
  if (good) { sub = ++P.n; P.subs[sub] = { id: sub, plan_id: o.subscription_plan_id, state: 'active', initial_transaction: id, next_billing: o.subscription_start_date }; }
  return { tx: id, sub };
}
function charge(sub, { good = true } = {}) { // Paymob charges a renewal
  const s = P.subs[sub], plan = P.plans[s.plan_id], id = ++P.n; P.tx[id] = { id, success: good, pending: false, currency: 'EGP', amount_cents: plan.amount_cents, order: { id: ++P.n }, payment_key_claims: { subscription_info: { subscription_id: sub } } };
  if (good) s.next_billing = new Date(Date.now() + plan.frequency * DAY).toISOString().slice(0, 10); return id;
}

/* ---- start the two real functions ---- */
const ENV = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'svc', RESEND_API_KEY: 'r', PAYMOB_API_KEY: 'key', PAYMOB_SECRET_KEY: 'egy_sk_live_x', PAYMOB_PUBLIC_KEY: 'egy_pk_live_x', PAYMOB_CARD_INTEGRATION_ID: '11', PAYMOB_MOTO_INTEGRATION_ID: '22' };
const quiet = console.error; console.error = () => {}; const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'es7srv')); fs.writeFileSync(tmp + '/package.json', '{"type":"module"}'); let copies = 0;
// starts a fresh copy of both functions, the way Supabase does after a change of keys
async function start(keys = {}) {
Object.assign(ENV, keys); const handlers = [], at = tmp + '/v' + ++copies; fs.mkdirSync(at); globalThis.Deno = { env: { get: k => ENV[k] }, serve: h => { handlers.push(h); } };
for (const [name, file, from] of [['app', process.env.SERVER, dir], ['hook', hookFile, path.dirname(hookFile)]]) {
  fs.mkdirSync(at + '/' + name); for (const f of ['engine.js', 'billing.ts']) if (fs.existsSync(from + '/' + f)) fs.copyFileSync(from + '/' + f, at + '/' + name + '/' + f);
  const src = fs.readFileSync(file, 'utf8'); const line = /import \{ createClient \} from "npm:@supabase\/supabase-js@2";/; if (!line.test(src)) throw new Error('import line changed in ' + file);
  fs.writeFileSync(at + '/' + name + '/index.ts', src.replace(line, 'const createClient = () => globalThis.__client();')); await import(pathToFileURL(at + '/' + name + '/index.ts').href);
}
return handlers;
}
let handlers = await start();
const call = async (fn, ...args) => (await handlers[0](new Request('https://x/app', { method: 'POST', body: JSON.stringify({ fn, args }) }))).json();
const hook = async body => { const r = await handlers[1](new Request('https://x/hook', { method: 'POST', body: JSON.stringify(body) })); return (await r.text()); };
const paid = tx => hook({ type: 'TRANSACTION', obj: { id: tx, success: true } }), who = e => T.subscribers.find(s => s.email === e), last = to => mails.filter(m => m.to === to).pop(), logs = e => T.event_log.filter(x => x.event === e);
const form = (email, plan, interval) => ({ email, plan, interval, name: 'Mona Adel', phone: '01012345678', agree: true, termsVersion: '1' });
const signIn = async email => { const a = await call('requestCode', email, 'en', ''); if (!a.ok) return a; const code = (last(email).subject.match(/\d{6}/) || [])[0]; const v = await call('verifyCode', email, code); skip(1 / 1440 * 1.1); return v; };
const openApp = async email => { const v = await signIn(email); return v.sid ? { sid: v.sid, r: await call('api', v.sid, 'load', null, 'en') } : { v }; };

/* 1. signing in: no dead ends, and the sign-in box cannot be used to list customers */
T.subscribers.push({ ...DEF.subscribers(), email: 'closed@shop.eg', plan: 'pro', source: 'paymob', status: 'blocked' });
ok((await call('requestCode', 'nobody@shop.eg', 'ar', '')).error === 'NO_ACCOUNT', 'an unknown email is told there is no account'); ok(logs('code_unknown_email')[0].detail === 'told', 'which answer was shown is logged');
ok((await call('requestCode', 'closed@shop.eg', 'en', '')).error === 'BLOCKED', 'a closed account is told so'); ok(mails.length === 0, 'no email is sent to either'); ok((await call('requestCode', 'not an email', 'en', '')).error === 'BAD_EMAIL', 'a broken email is refused');
let told = 0; for (let i = 0; i < 60; i++) if ((await call('requestCode', 'guess' + i + '@shop.eg', 'en', '')).error === 'NO_ACCOUNT') told++; ok(told === 28, 'after 30 clear answers in an hour, everyone gets the neutral answer', told);
ok((await call('requestCode', 'guess999@shop.eg', 'en', '')).ok === true, 'neutral answer past the limit'); skip(1 / 24 * 1.1); ok((await call('requestCode', 'nobody@shop.eg', 'en', '')).error === 'NO_ACCOUNT', 'clear answers come back an hour later');

const cairoDay = (n = 0) => { const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).forEach(x => { p[x.type] = x.value; }); return new RealDate(RealDate.parse(`${p.year}-${p.month}-${p.day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10); };

/* 2. the six prices: plan by plan, month and year */
for (const [plan, m] of [['basic', 1295], ['pro', 2850], ['store', 5440]]) for (const [int, price, freq] of [['month', m, 30], ['year', m * 10, 360]]) {
  const e = plan + int + '@shop.eg', r = await call('startTrial', form(e, plan, int), 'en'); ok(r.ok && r.url.startsWith('https://accept.paymob.com/unifiedcheckout/?publicKey=egy_pk_live_x&clientSecret=cs'), 'card page opens for ' + plan + ' ' + int, r);
  const ck = T.checkouts.find(c => c.reference === r.ref), pl = P.plans[ck.paymob_plan_id], o = P.orders[ck.order_id], days = plan === 'store' ? 5 : 14;
  ok(pl.amount_cents === price * 100 && pl.frequency === freq, `Paymob is told ${price} EGP every ${freq} days for ${plan} ${int}`, pl); ok(o.amount === 100, 'only a 1 EGP card check is taken today', o.amount);
  ok(o.subscription_start_date === cairoDay(days), `first charge of ${plan} after ${days} days`, o.subscription_start_date); ok(!accessGranted(e), 'no access before the card is confirmed');
}
function accessGranted(e) { return !!who(e).paid_until; }
ok(T.paymob_plans.length === 6, 'the plans table fills itself: 6 plan prices', T.paymob_plans.length);

/* 3. a trial from the card page to the open app */
const E = 'promonth@shop.eg', ref = T.checkouts.find(c => c.subscriber_id === who(E).id).reference, order = T.checkouts.find(c => c.reference === ref).order_id;
ok((await call('trialStatus', ref)).state === 'open', 'waiting for the card'); const no = pay(order, { good: false }); await paid(no.tx); ok((await call('trialStatus', ref)).state === 'failed' && !accessGranted(E), 'a declined card is told so and opens nothing, even if the message claims success');
const wrong = pay(order, { amount: 50 }); ok(await paid(wrong.tx) === 'mismatch' && !accessGranted(E), 'a payment of the wrong amount opens nothing'); delete P.subs[wrong.sub];
ok(await paid(987654) === 'tx_missing', 'a made-up payment is ignored'); const good = pay(order), before = mails.length;
ok(await paid(good.tx) === 'initial', 'the confirmed card is accepted'); ok(T.billing_events.filter(x => x.transaction_id === good.tx && x.kind === 'initial').length === 1, 'one row is written in billing_events'); ok(who(E).plan === 'pro' && who(E).source === 'paymob' && Number(who(E).paymob_subscription_id) === good.sub, 'the plan is switched on');
ok(await paid(good.tx) === 'dup' && T.billing_events.length === 1 && mails.length === before + 1, 'the same message twice changes nothing and sends no second email'); ok(/free trial has started/.test(last(E).subject) && /2,850 EGP/.test(last(E).html), 'the trial email names the price');
const st = await call('trialStatus', ref); ok(st.state === 'paid' && st.trial && st.access, 'the "card saved" screen', st); let a = await openApp(E); ok(a.r && a.r.ok && a.r.me.plan === 'pro' && a.r.me.billing.state === 'trial', 'signs in and the app opens on a trial', a.r && a.r.error);
ok((await call('startTrial', form(E, 'basic', 'month'), 'en')).error === 'HAS_ACCOUNT', 'no second free trial'); ok((await call('api', a.sid, 'checkout', form(E, 'pro', 'month'), 'en')).error === 'ALREADY', 'never charged twice for the same plan');
const token = 'c'.repeat(40); T.app_config.push({ key: 'cron_token_hash', value: crypto.createHash('sha256').update(token).digest('hex') }); ok((await call('cron', 'wrong'.repeat(8))).error === 'AUTH', 'the hourly job needs its secret');
const toHour = h => { const c = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' }).format(new Date())); skip(((h - c + 24) % 24) / 24); };
skip(6); toHour(10); await call('cron', token); const early = logs('trial_reminder').filter(x => x.email === E).length; skip(1.2); toHour(10); await call('cron', token); await call('cron', token); ok(logs('trial_reminder').filter(x => x.email === E).length === 1, 'one reminder before the first charge', [early, logs('trial_reminder').map(x => x.email)]);

/* 4. the first charge, a failed one, the days of grace, and stopping */
skip(7); const c1 = charge(good.sub); ok(await paid(c1) === 'renewal', 'the first full charge'); ok(T.billing_events.some(x => x.transaction_id === c1 && x.amount_cents === 285000), '2,850 EGP is recorded'); ok(who(E).founding_no === 1 && who(E).locked_prices.pro === 2850, 'first paying shop is founding member 1');
ok(Math.abs(RealDate.parse(who(E).paid_until) - Date.now() - 30 * DAY) < 1.1 * DAY, 'open for another 30 days', who(E).paid_until); ok(await paid(c1) === 'dup', 'the same charge is counted once'); ok((await openApp(E)).r.me.billing.state === 'active', 'now a paying shop');
skip(31.1); const f = charge(good.sub, { good: false }); ok(await paid(f) === 'failed' && /could not renew/.test(last(E).subject), 'a failed charge is told by email'); a = await openApp(E); ok(a.r.ok && a.r.me.billing.state === 'past_due', 'the shop stays open while Paymob tries again', a.r && (a.r.error || a.r.me.billing.state));
skip(3.2); a = await openApp(E); ok(a.r.error === 'INACTIVE' && a.r.billing.state === 'expired', 'closed after 3 days without payment, with the way to pay shown'); const c2 = charge(good.sub); await paid(c2); a = await openApp(E); ok(a.r.ok, 'opens again once the charge goes through');
const cx = await call('api', a.sid, 'cancel', { reason: 'price' }, 'en'); ok(cx.ok && P.subs[good.sub].state === 'suspended' && cx.billing.state === 'active_canceling', 'stopping renewal stops it at Paymob', cx); ok((await call('api', a.sid, 'load', null, 'en')).ok, 'and the paid days stay open');
const rs = await call('api', a.sid, 'resume', null, 'en'); ok(rs.ok && P.subs[good.sub].state === 'active' && !who(E).cancel_at_period_end, 'renewal can be switched back on'); await call('api', a.sid, 'cancel', {}, 'en'); skip(31); a = await openApp(E); ok(a.r.error === 'INACTIVE', 'closed when the paid days end'); ok(T.billing_events.filter(x => x.subscriber_id === who(E).id && x.kind === 'renewal').length === 2, 'no charge after stopping');

/* 5. moving to a bigger plan: paid days carried over, the old plan stopped */
const U = 'upgrade@shop.eg'; let u = await call('startTrial', form(U, 'basic', 'month'), 'ar'); let uo = T.checkouts.find(c => c.reference === u.ref).order_id, up = pay(uo); await paid(up.tx); skip(14.2); await paid(charge(up.sub)); skip(10); a = await openApp(U);
u = await call('api', a.sid, 'checkout', form(U, 'store', 'month'), 'ar'); const uck = T.checkouts.find(c => c.reference === u.ref); ok(uck.amount_cents === 544000 && uck.kind === 'paid', 'the bigger plan is charged in full', uck);
const left = (RealDate.parse(who(U).paid_until) - Date.now()) / DAY, want = 30 + left * 1295 / 5440, gotDays = (RealDate.parse(uck.starts_on + 'T12:00:00Z') - Date.now()) / DAY; ok(Math.abs(gotDays - want) < 1.2, 'unused paid days become days on the new plan', [gotDays, want]);
const u2 = pay(uck.order_id); await paid(u2.tx); ok(who(U).plan === 'store' && P.subs[up.sub].state === 'canceled' && P.subs[u2.sub].state === 'active', 'one plan running, the old one cancelled at Paymob'); ok(/وصلنا الدفع/.test(last(U).subject), 'the receipt is in the language of the shop'); const stray = charge(up.sub); ok(await paid(stray) === 'stray' && logs('stray_renewal').length === 1, 'a late charge on the old plan raises an alert to refund it');

/* 6. when something is lost or down */
const L = 'lost@shop.eg'; let l = await call('startTrial', form(L, 'basic', 'year'), 'en'); pay(T.checkouts.find(c => c.reference === l.ref).order_id); ok((await call('trialStatus', l.ref)).state === 'paid' && who(L).paid_until, 'a payment message that never arrives is found by asking Paymob');
const fx = await call('fixTrialEmail', l.ref, 'right@shop.eg'); ok(fx.ok && who('right@shop.eg') && !who(L), 'a typo in the email can be corrected by the payer'); ok((await call('fixTrialEmail', 'es7_' + '0'.repeat(24), 'thief@shop.eg')).error === 'NOT_FOUND', 'but not by someone else');
P.down = true; const dn = await call('startTrial', form('down@shop.eg', 'pro', 'month'), 'en'); ok(dn.error === 'PAY_FAILED' || dn.error === 'SERVER', 'Paymob down: a clear error and no account opened', dn); P.down = false; ok(!who('down@shop.eg').paid_until, 'and no access');
const rf = ++P.n; P.tx[rf] = { id: rf, success: true, is_refund: true, parent_transaction: c1, amount_cents: 285000, order: { id: 1 } }; ok(await paid(rf) === 'refund' && logs('refund_or_void').length === 1, 'a refund raises an alert');
for (const [bad, err] of [[{ agree: false }, 'NEED_CONSENT'], [{ phone: '123' }, 'BAD_PHONE'], [{ name: '' }, 'BAD_NAME'], [{ plan: 'free' }, 'BAD_INPUT'], [{ email: 'x' }, 'BAD_EMAIL']]) ok((await call('startTrial', { ...form('v@shop.eg', 'pro', 'month'), ...bad }, 'en')).error === err, 'refused: ' + err);
ok((await call('api', 'f'.repeat(64), 'load', null, 'en')).error === 'AUTH', 'a made-up session opens nothing'); const w = await call('requestCode', U, 'en', ''); let tries = []; for (let i = 0; i < 6; i++) tries.push((await call('verifyCode', U, '00000' + i)).error); ok(w.ok && tries[4] === 'TOO_MANY' && tries[5] !== undefined && !tries.includes(undefined), 'five wrong codes and the code dies', tries);

/* 7. the emailed code cannot be worked out from the database: every one of the million codes is tried against what is stored */
const sha = v => crypto.createHash('sha256').update(v).digest('hex'), C = 'codes@shop.eg'; T.subscribers.push({ ...DEF.subscribers(), email: C, plan: 'basic', source: 'manual' }); skip(1);
await call('requestCode', C, 'en', ''); const sentCode = last(C).subject.match(/\d{6}/)[0], stored = T.sign_in_codes.find(x => x.email === C).code_hash; let worked = null;
for (let i = 0; i < 1e6 && !worked; i++) { const c = String(i).padStart(6, '0'); if (sha(C + '|' + c).startsWith(stored) || sha(c).startsWith(stored)) worked = c; }
ok(worked === null, 'someone reading the database cannot work out a fresh code', worked); ok(!JSON.stringify(T).includes('"' + sentCode + '"') && !JSON.stringify(T.event_log).includes(sentCode), 'the code itself is written nowhere');
const secret = ENV.SUPABASE_SERVICE_ROLE_KEY; ENV.SUPABASE_SERVICE_ROLE_KEY = 'another'; ok((await call('verifyCode', C, sentCode)).error === 'BAD_CODE', 'the stored form is tied to the secret of the server'); ENV.SUPABASE_SERVICE_ROLE_KEY = '';
ok((await call('verifyCode', C, sentCode)).error === 'SERVER', 'with no secret set, nobody gets in'); ENV.SUPABASE_SERVICE_ROLE_KEY = secret; ok((await call('verifyCode', C, sentCode)).ok, 'the right code still opens the app'); ok((await call('verifyCode', C, sentCode)).error === 'CODE_EXPIRED', 'and only once');

/* 8. what each plan is sent: figures of a bigger plan never leave the server, everything else is the same on every plan */
const only = { graphs: ['fcLo', 'fcHi'], scorecard: ['varUnits', 'varValue'], deadStock: ['isDead', 'monthsIdle', 'deadValue', 'deadCount'] }, has = { basic: [], pro: ['scorecard', 'cashFlow'], store: ['scorecard', 'cashFlow', 'graphs', 'deadStock'] }, got = {};
for (const plan of ['basic', 'pro', 'store']) {
  const e = 'sees' + plan + '@shop.eg'; T.subscribers.push({ ...DEF.subscribers(), email: e, plan, source: 'manual' }); a = await openApp(e);
  let r = await call('api', a.sid, 'save', { ws: {}, rev: a.r.ws.rev, sample: true }, 'en'); const ws = r.ws; // the sample shop, plus one product that stopped selling
  ws.products.push({ ...ws.products[0], id: 'old1', name: 'Old scarf', profileId: 'flat', sales: [40, 42, 38, 30, 20, 15, 10, 1, 0, 1, 0, 0], older: Array(24).fill(40), onHand: 60, onOrder: 0, altSuppliers: [], fcHist: [] });
  r = await call('api', a.sid, 'save', { ws, rev: r.rev }, 'en'); const l2 = await call('api', a.sid, 'load', null, 'en'); ok(r.ok && l2.ok && JSON.stringify(r.res) === JSON.stringify(l2.res), 'saving and opening send the same results on ' + plan);
  const res = got[plan] = r.res, inside = k => res.rows.some(x => k in x) || (!k.startsWith('fc') && k in res.dash), /* the whole shop's own range is on every plan */ on = has[plan];
  for (const [f, keys] of Object.entries(only)) for (const k of keys) ok(inside(k) === on.includes(f), `${plan}: ${k} is ${on.includes(f) ? 'sent' : 'not sent'}`);
  ok((res.scorecard.length > 0) === on.includes('scorecard'), plan + ': supplier scorecard'); ok(!!res.cashFlow === on.includes('cashFlow'), plan + ': cash flow'); ok((res.bands.length > 0) === on.includes('graphs'), plan + ': demand graphs');
  ok(!!res.cashPlan === (plan === 'store') && (res.budgetPlan === null || plan === 'store') && (plan === 'store' || (res.dash.riskProfit === 0 && res.rows.every(x => x.risk.profit === 0))), plan + ': 3-month cash, budget plan and profit at risk');
}
ok(got.store.dash.deadCount === 1 && got.store.rows.find(x => x.id === 'old1').isDead, 'Store finds the product that stopped selling', got.store.dash.deadCount);
const shared = x => x.rows.map(({ risk, compare, altSuppliers, ...o }) => { for (const k of Object.values(only).flat()) delete o[k]; return o; }); for (const p of ['basic', 'pro']) ok(JSON.stringify(shared(got[p])) === JSON.stringify(shared(got.store)), 'the forecasts, reorder points and orders on ' + p + ' are the same as on Store');

/* 9. test keys: a private rehearsal for our own addresses only */
const LIVE = { PAYMOB_API_KEY: 'key', PAYMOB_SECRET_KEY: 'egy_sk_live_x', PAYMOB_PUBLIC_KEY: 'egy_pk_live_x', PAYMOB_CARD_INTEGRATION_ID: '11', PAYMOB_MOTO_INTEGRATION_ID: '22' }, TEST = { ...LIVE, PAYMOB_SECRET_KEY: 'egy_sk_test_x', PAYMOB_PUBLIC_KEY: 'egy_pk_test_x', PAYMOB_CARD_INTEGRATION_ID: '111', PAYMOB_MOTO_INTEGRATION_ID: '122' };
const isOpen = async e => { const i = await call('trialInfo', ...(e ? [e] : [])); return [i.ready, i.testMode]; }, shut = JSON.stringify([false, false]);
handlers = await start(TEST); skip(1); const mine = 'boss+try1@etlob.eg', rowsBefore = [T.subscribers.length, T.checkouts.length, P.calls.length];
ok(JSON.stringify(await isOpen('boss@etlob.eg')) === shut, 'test keys and no list of addresses: closed for everyone'); T.app_config.push({ key: 'test_emails', value: 'Boss@etlob.eg,\n helper@etlob.eg' });
for (const e of ['stranger@shop.eg', 'boss@etlob.eg.evil.eg', 'xboss@etlob.eg', '', undefined]) ok(JSON.stringify(await isOpen(e)) === shut, 'test keys: a visitor sees payments as not open yet (' + e + ')');
for (const e of [mine, 'BOSS@etlob.eg', 'helper+2@etlob.eg']) ok(JSON.stringify(await isOpen(e)) === '[true,true]', 'test keys: open for ' + e);
ok((await call('startTrial', form('stranger@shop.eg', 'pro', 'month'), 'en')).error === 'BILLING_OFF' && JSON.stringify(rowsBefore) === JSON.stringify([T.subscribers.length, T.checkouts.length, P.calls.length]), 'a stranger cannot open a card page with test keys, and nothing is written or sent');
const places = T.subscribers.filter(x => x.founding_no).length; let m = await call('startTrial', form(mine, 'pro', 'month'), 'en'); ok(m.ok && /publicKey=egy_pk_test_x/.test(m.url), 'our own address can pay with a test card', m); let mo = T.checkouts.find(c => c.reference === m.ref); ok(mo.is_test && who(mine).is_test, 'the account and the payment are marked as tests');
const mp = pay(mo.order_id); await paid(mp.tx); a = await openApp(mine); ok(a.r && a.r.ok && a.r.me.billing.state === 'trial' && a.r.me.billing.testMode, 'the test shop opens like a real one', a.r && a.r.error); await call('api', a.sid, 'save', { ws: {}, rev: a.r.ws.rev, sample: true }, 'en');
ok((await call('fixTrialEmail', m.ref, 'stranger@shop.eg')).error !== undefined && !who('stranger@shop.eg'), 'a test account cannot be handed to a stranger by correcting the email'); { const m2 = await call('startTrial', form('helper+9@etlob.eg', 'basic', 'month'), 'en'), c2 = T.checkouts.find(c => c.reference === m2.ref); await paid(pay(c2.order_id).tx); ok((await call('fixTrialEmail', m2.ref, 'stranger@shop.eg')).error === 'BAD_EMAIL' && !who('stranger@shop.eg'), 'not even before its first sign-in'); }
skip(14.2); ok(await paid(charge(mp.sub)) === 'renewal' && who(mine).founding_no === null && T.subscribers.filter(x => x.founding_no).length === places, 'a test charge is rehearsed, and takes none of the 30 founding places');
ok(T.paymob_plans.filter(x => x.key.startsWith('test:')).length === 2 && T.paymob_plans.filter(x => !x.key.startsWith('test:')).length === 6, 'test plans are kept apart from live plans', T.paymob_plans.map(x => x.key));
const real = { ...DEF.subscribers(), email: 'helper@etlob.eg', plan: 'pro', source: 'paymob', paid_until: new Date(Date.now() + 9 * DAY).toISOString(), paymob_subscription_id: 77, trial_ends_at: '2026-01-01T00:00:00Z' }; T.subscribers.push(real); P.subs[77] = { id: 77, state: 'active', plan_id: Object.keys(P.plans)[0], next_billing: null };
a = await openApp(real.email); ok(a.r.ok && !real.is_test, 'a real paying shop keeps working while test keys are in'); ok((await call('api', a.sid, 'checkout', form(real.email, 'store', 'month'), 'en')).error === 'TEST_NEW_EMAIL' && !real.is_test, 'and is never turned into a test account'); ok(await paid(charge(77)) === 'renewal' && RealDate.parse(real.paid_until) > Date.now() + 29 * DAY, 'and its real renewals are still counted');
for (const [why, keys] of [['test secret with live public key', { ...LIVE, ...{ PAYMOB_SECRET_KEY: 'egy_sk_test_x' } }], ['live secret with test public key', { ...TEST, PAYMOB_SECRET_KEY: 'egy_sk_live_x' }], ['the two keys swapped', { PAYMOB_SECRET_KEY: 'egy_pk_live_x', PAYMOB_PUBLIC_KEY: 'egy_sk_live_x' }], ['something that is not a key', { ...LIVE, PAYMOB_PUBLIC_KEY: 'hello' }], ['one key missing', { ...LIVE, PAYMOB_PUBLIC_KEY: '' }]]) {
  handlers = await start(keys); const s2 = await call('startTrial', form('new@shop.eg', 'pro', 'month'), 'en'); ok(JSON.stringify(await isOpen('boss@etlob.eg')) === shut && s2.error === 'BILLING_OFF' && !JSON.stringify(s2).includes('sk_'), why + ': closed for everyone', s2); skip(1 / 24); const z = await openApp(mine); ok(z.r && z.r.error === 'AUTH', why + ': the test shop is closed too', z); }
handlers = await start(LIVE); ok((await call('trialStatus', m.ref)).error === 'NOT_FOUND', 'live keys: a test payment is worth nothing'); { const { accessOf } = await import(pathToFileURL(tmp + '/v' + copies + '/app/billing.ts').href); ok(!accessOf(who(mine)).ok && accessOf({ ...who(mine), is_test: false }).ok, 'live keys: a test plan gives no access anywhere'); } ok((await call('api', a.sid, 'load', null, 'en')).ok, 'live keys: the real shop never noticed'); const realRows = () => T.subscribers.filter(x => !x.is_test).length, were = realRows(), events = T.billing_events.filter(x => x.subscriber_id === real.id).length, late = charge(mp.sub);
ok(await paid(late) === 'test_over', 'live keys: a late test charge changes nothing'); await call('cron', token); ok(!T.subscribers.some(x => x.is_test) && !T.checkouts.some(x => x.is_test) && T.workspaces.every(w => T.subscribers.some(x => x.id === w.subscriber_id)) && !T.paymob_plans.some(x => x.key.startsWith('test:')), 'live keys: the next hourly job removes every test account, payment, shop and plan');
ok(realRows() === were && T.billing_events.filter(x => x.subscriber_id === real.id).length === events && T.paymob_plans.length === 6, 'and touches nothing real'); ok(['canceled', 'suspended'].includes(P.subs[mp.sub].state), 'the test subscription is stopped at Paymob');
m = await call('startTrial', form(mine, 'pro', 'month'), 'en'); ok(m.ok && !who(mine).is_test && /pk_live/.test(m.url), 'the same address can then start for real', m);

/* 10. the owner's Paymob check: every kind of mistake named, nothing secret in the answer, nobody else may ask */
const B = 'owner@etlob.eg'; T.subscribers.push({ ...DEF.subscribers(), email: B, plan: 'store', source: 'manual' }); a = await openApp(B); ok(a.r.ok && !('owner' in a.r.me), 'without the list of owners nobody is the owner'); ok((await call('api', a.sid, 'ownerCheck', null, 'en')).error === 'BAD_ACTION', 'and nobody can ask for the check');
T.app_config.push({ key: 'owner_emails', value: B }); ok((await call('api', a.sid, 'load', null, 'en')).r === undefined && (await call('api', a.sid, 'load', null, 'en')).me.owner === true, 'the owner is told so'); const ownerSid = a.sid, checkNow = async keys => { handlers = await start(keys); const r = await call('api', ownerSid, 'ownerCheck', null, 'en'), txt = JSON.stringify(r); ok(r.ok && !/sk_|pk_|"key"|tok"|svc|cs\d/.test(txt) && !Object.values(keys).some(v => String(v).length > 4 && txt.includes(v)), 'no key or token in the answer', txt); return r.check; };
for (const e of [real.email, 'seespro@shop.eg']) { a = await openApp(e); ok(a.r.ok && !('owner' in a.r.me) && (await call('api', a.sid, 'ownerCheck', null, 'en')).error === 'BAD_ACTION' && (await call('api', a.sid, 'ownerClearTests', null, 'en')).error === 'BAD_ACTION', 'another shop gets "no such action"'); }
const gist = c => [c.mode, c.api, c.card.state, c.moto.state, c.plan.state, c.page.state].join(' '), mailsWere = mails.length, accounts = T.subscribers.length, orders = T.checkouts.length; let c = await checkNow(LIVE);
ok(gist(c) === 'live ok ok ok ok ok' && c.webhook === 'https://db.test/functions/v1/paymob-webhook' && c.lastHook && c.lastHook.what === 'test_over' && c.missing.length === 0, 'live keys, all good', c); c = await checkNow(TEST); ok(gist(c) === 'test ok ok ok ok ok' && c.testers === 2, 'test keys, all good', c);
for (const [why, keys, want] of [['nothing set', { PAYMOB_API_KEY: '', PAYMOB_SECRET_KEY: '', PAYMOB_PUBLIC_KEY: '', PAYMOB_CARD_INTEGRATION_ID: '', PAYMOB_MOTO_INTEGRATION_ID: '' }, 'off skipped skipped skipped skipped skipped'], ['one missing', { ...LIVE, PAYMOB_MOTO_INTEGRATION_ID: '' }, 'off ok ok empty skipped skipped'], ['mixed keys', { ...LIVE, PAYMOB_PUBLIC_KEY: 'egy_pk_test_x' }, 'mixed ok ok ok skipped skipped'], ['a wrong API key', { ...LIVE, PAYMOB_API_KEY: 'nokey' }, 'live refused skipped skipped skipped skipped'],
  ['a wrong secret key', { ...LIVE, PAYMOB_SECRET_KEY: 'egy_sk_live_zzz' }, 'live ok ok ok ok key_refused'], ['test numbers with live keys', { ...LIVE, PAYMOB_CARD_INTEGRATION_ID: '111', PAYMOB_MOTO_INTEGRATION_ID: '122' }, 'live ok other_mode other_mode ok card_not_found'], ['the two numbers swapped', { ...LIVE, PAYMOB_CARD_INTEGRATION_ID: '22', PAYMOB_MOTO_INTEGRATION_ID: '11' }, 'live ok wrong_kind wrong_kind refused ok'], ['a wallet number for cards', { ...LIVE, PAYMOB_CARD_INTEGRATION_ID: '33' }, 'live ok wrong_kind ok ok ok'], ['a made-up number', { ...LIVE, PAYMOB_CARD_INTEGRATION_ID: '999' }, 'live ok not_listed ok ok card_not_found']]) { c = await checkNow(keys); ok(gist(c) === want, 'check: ' + why, gist(c)); }
c = await checkNow({ ...LIVE, PAYMOB_PUBLIC_KEY: '', PAYMOB_CARD_INTEGRATION_ID: '' }); ok(JSON.stringify(c.missing) === '["PAYMOB_PUBLIC_KEY","PAYMOB_CARD_INTEGRATION_ID"]', 'the missing secrets are named', c.missing);
P.lists = 404; c = await checkNow(LIVE); ok(gist(c) === 'live ok unknown unknown ok ok', 'a list Paymob does not give is "could not be checked", not a fault', gist(c)); P.lists = 'ok'; T.paymob_plans = T.paymob_plans.filter(x => !x.key.startsWith('basic:129500:22')); P.refuse.plan = { detail: 'Subscriptions are not enabled egy_sk_live_x ' + 'Z'.repeat(40) }; c = await checkNow(LIVE); ok(c.plan.state === 'refused' && c.plan.code === 403 && /not enabled/.test(c.plan.said) && !/ZZZ/.test(c.plan.said) && c.page.state === 'ok', 'subscriptions not switched on at Paymob: said in its own words', c.plan); P.refuse = {};
P.down = true; c = await checkNow(LIVE); ok(c.api === 'no_answer', 'Paymob down: no answer, not "wrong key"', c.api); P.down = false; ok(T.subscribers.length === accounts && T.checkouts.length === orders && mails.length === mailsWere, 'the check opens no account, no checkout and sends no email');
handlers = await start(TEST); await call('startTrial', form('helper+5@etlob.eg', 'pro', 'month'), 'en'); const cl = await call('api', ownerSid, 'ownerClearTests', null, 'en'); ok(cl.cleared === 1 && !T.subscribers.some(x => x.is_test) && T.subscribers.length === accounts, 'the owner can clear the test accounts by hand', cl); handlers = await start(LIVE);

/* 11. counting without spying: totals only, labels from our own links, and no way to fill the table */
handlers = await start(LIVE); skip(200); const visits = (l, s) => T.visit_counts.filter(x => x.label === l && x.step === s).reduce((t, x) => t + x.n, 0), hitRaw = async (step, label, headers) => (await handlers[0](new Request('https://x/app', { method: 'POST', headers, body: JSON.stringify({ fn: 'hit', args: [step, label] }) }))).json();
await hitRaw('site', 'fb_ramadan_ar', { 'x-forwarded-for': '41.33.7.9', 'user-agent': 'Secret Phone 9' }); await call('hit', 'site', 'fb_ramadan_ar'); await call('hit', 'demo', 'fb_ramadan_ar'); await call('hit', 'site'); ok(visits('fb_ramadan_ar', 'site') === 2 && visits('fb_ramadan_ar', 'demo') === 1 && visits('direct', 'site') === 1, 'each visit adds 1 to its own total');
ok(!/41\.33|Secret Phone/.test(JSON.stringify(T)) && Object.keys(T.visit_counts[0]).join() === 'id,day,step,label,n', 'nothing about the visitor is written anywhere'); for (const [raw, clean] of [['FB Ramadan-AR!', 'fb_ramadan_ar'], ['mona@shop.eg', 'other'], ['201012345678', 'other'], ['<script>x</script>', 'script_x_script'], ['a'.repeat(99), 'a'.repeat(24)], ['رمضان', 'direct']]) { const n = visits(clean, 'site'); await call('hit', 'site', raw); ok(visits(clean, 'site') === n + 1, 'label cleaned: ' + raw.slice(0, 20)); }
const size = T.visit_counts.length; await call('hit', 'admin', 'x'); await call('hit', { a: 1 }, { b: 1 }); ok(T.visit_counts.length === size, 'an unknown page is not counted'); for (let i = 0; i < 200; i++) await call('hit', 'site', 'junk' + i); ok(new Set(T.visit_counts.map(x => x.label)).size <= 41 && visits('other', 'site') > 100, 'junk labels end up together under "other"', new Set(T.visit_counts.map(x => x.label)).size); skip(1 / 1440 * 1.1); for (let i = 0; i < 700; i++) await call('hit', 'demo', 'flood'); ok(visits('flood', 'demo') + visits('other', 'demo') <= 600, 'a flood stops being counted after 600 a minute', visits('other', 'demo'));
skip(1); const numbers = async d => call('api', (await openApp(B)).sid, 'ownerNumbers', { days: d }, 'en'), of = (r, l) => r.sources.find(x => x.label === l) || {}, n0 = await numbers(7); const from = async (email, label, int) => { const r = await call('startTrial', { ...form(email, 'pro', int), from: label }, 'en'); return { r, order: T.checkouts.find(c => c.reference === r.ref).order_id }; };
const s1 = await from('one@ads.eg', 'FB_overstock_ar', 'month'), s3 = await from('two@ads.eg', 'fb_overstock_ar', 'year'); await from('three@ads.eg', 'fb_overstock_ar', 'month'); ok(who('one@ads.eg').came_from === 'fb_overstock_ar', 'a new account remembers the link it came from');
const s1p = pay(s1.order), s3p = pay(s3.order); await paid(s1p.tx); await paid(s3p.tx); let nb = await numbers(7); ok(of(nb, 'fb_overstock_ar').accounts === 3 && of(nb, 'fb_overstock_ar').trials === 2 && of(nb, 'fb_overstock_ar').paying === 0, 'accounts and trials per link', nb.sources);
skip(14.1); await paid(charge(s1p.sub)); await paid(charge(s3p.sub)); nb = await numbers(30); ok(of(nb, 'fb_overstock_ar').paying === 2 && of(nb, 'fb_overstock_ar').egp === Math.round(2850 + 28500 / 12), 'paying shops and money a month per link', of(nb, 'fb_overstock_ar')); ok(nb.now.paying === n0.now.paying + 2, 'and in all', [n0.now, nb.now]); ok(!of(await numbers(7), 'fb_overstock_ar').accounts && (await numbers(5)).days === 30, 'only the days asked for'); T.subscribers.push({ ...DEF.subscribers(), email: 'made@ads.eg', plan: 'pro', source: 'manual', came_from: 'byhand' }, { ...DEF.subscribers(), email: 'test@ads.eg', plan: 'pro', source: 'paymob', is_test: true, came_from: 'rehearsal', paid_until: new Date(Date.now() + 9 * DAY).toISOString() }); nb = await numbers(7); ok(!of(nb, 'byhand').label && !of(nb, 'rehearsal').label, 'hand-made and test accounts are left out'); T.subscribers.splice(-2); ok(!/@/.test(JSON.stringify(nb)), 'no email address in the numbers'); a = await openApp('one@ads.eg'); ok((await call('api', a.sid, 'ownerNumbers', { days: 7 }, 'en')).error === 'BAD_ACTION', 'and nobody else can read them');

/* 12. the day in every billing email is the day Paymob really charges: both languages, summer and winter, just after midnight and at noon */
const written = (d, ar) => new RealDate(d + 'T12:00:00Z').toLocaleDateString(ar ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), dayAfter = d => new RealDate(RealDate.parse(d + 'T12:00:00Z') + DAY).toISOString().slice(0, 10); let nth = 0;
for (const [season, month] of [['winter', '01'], ['summer', '07']]) for (const hour of [0, 12]) for (const lang of ['en', 'ar']) for (const [plan, int] of [['pro', 'month'], ['store', 'year']]) {
  let target = RealDate.parse(`2028-${month}-10T12:00:00Z`); while (target < Date.now() + DAY) target += 365 * DAY; skip((target - Date.now()) / DAY); toHour(hour); skip(0.02);
  const e = 'day' + ++nth + '@shop.eg', why = [season, hour + 'h', lang, plan, int].join(' '), ar = lang === 'ar', names = (m, d) => (m.subject + m.html).includes(written(d, ar)) && !(m.subject + m.html).includes(written(dayAfter(d), ar));
  const t0 = await call('startTrial', form(e, plan, int), lang), ck = T.checkouts.find(c => c.reference === t0.ref), D1 = P.orders[ck.order_id].subscription_start_date, pd = pay(ck.order_id); await paid(pd.tx);
  ok(D1 === cairoDay(plan === 'store' ? 5 : 14) && (await call('trialInfo')).startsOn[plan] === D1, why + ': the first charge is counted from the day in Cairo', D1); ok(names(last(e), D1), why + ': trial email', [D1, last(e).html.slice(0, 260)]);
  skip(plan === 'store' ? 2 : 7.1); toHour(11); const m0 = mails.length; await call('cron', token); const rem = mails.slice(m0).find(m => m.to === e); ok(rem && names(rem, D1) && rem.subject.includes(written(D1, ar)), why + ': reminder, also in its subject', rem && rem.subject);
  skip((RealDate.parse(D1 + 'T01:00:00Z') - Date.now()) / DAY); await paid(charge(pd.sub)); const D2 = P.subs[pd.sub].next_billing; ok(names(last(e), D2) && /receiv|وصلنا/.test(last(e).subject), why + ': receipt names the next payment', [D2, last(e).html.slice(0, 300)]);
  if (int === 'year' && hour === 12) { skip(353.2); toHour(11); const m1 = mails.length; await call('cron', token); const y = mails.slice(m1).find(m => m.to === e); ok(y && names(y, D2) && /yearly|السنوي/.test(y.subject), why + ': yearly reminder', y && y.subject); }
}

console.error = quiet; fs.rmSync(tmp, { recursive: true, force: true });
console.log(`server test: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
