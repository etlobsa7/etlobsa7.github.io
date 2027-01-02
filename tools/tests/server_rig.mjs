// The pretend outside world for testing the real server code: a movable clock, the database, Paymob and the mailbox, all in
// memory. start(keys) runs fresh copies of the two real functions (app and webhook). Nothing leaves this machine.
// Used by server_test.mjs and by the page tests that need the real server behind a real browser.
import fs from 'fs'; import path from 'path'; import os from 'os'; import { pathToFileURL } from 'url'; import crypto from 'crypto';
const dir = path.dirname(process.env.SERVER), hookFile = process.env.HOOK;

/* ---- a clock that can be moved ---- */
export const RealDate = Date; let shift = 0;
export const DAY = 86400000;
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + shift); } static now() { return RealDate.now() + shift; } };
export const skip = d => { shift += d * DAY; };

/* ---- database: the few supabase-js calls the server makes, with the live table rules ---- */
export const T = { subscribers: [], checkouts: [], billing_events: [], paymob_plans: [], event_log: [], sessions: [], sign_in_codes: [], workspaces: [], app_config: [], visit_counts: [] };
const PK = { subscribers: 'id', checkouts: 'order_id', billing_events: 'transaction_id', paymob_plans: 'key', event_log: 'id', sessions: 'token_hash', sign_in_codes: 'email', workspaces: 'subscriber_id', app_config: 'key', visit_counts: 'id' };
const now = () => new Date().toISOString(); let ids = 0;
export const DEF = { subscribers: () => ({ id: crypto.randomUUID(), status: 'active', sign_in_count: 0, created_at: now(), cancel_at_period_end: false, billing_interval: 'month', trial_ends_at: null, paid_until: null, paymob_subscription_id: null, founding_no: null, locked_prices: null, lang: null, digest_off: false, reminded_for: null, is_test: false }),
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
export const P = { n: 1000, plans: {}, orders: {}, tx: {}, subs: {}, calls: [], down: false, lists: 'ok', refuse: {} }, mails = [];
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
export function pay(order, { good = true, amount } = {}) {
  const o = P.orders[order], id = ++P.n; P.tx[id] = { id, success: good, pending: false, currency: 'EGP', amount_cents: amount ?? o.amount, order: { id: Number(order) } }; let sub = null;
  if (good) { sub = ++P.n; P.subs[sub] = { id: sub, plan_id: o.subscription_plan_id, state: 'active', initial_transaction: id, next_billing: o.subscription_start_date }; }
  return { tx: id, sub };
}
export function charge(sub, { good = true } = {}) { // Paymob charges a renewal
  const s = P.subs[sub], plan = P.plans[s.plan_id], id = ++P.n; P.tx[id] = { id, success: good, pending: false, currency: 'EGP', amount_cents: plan.amount_cents, order: { id: ++P.n }, payment_key_claims: { subscription_info: { subscription_id: sub } } };
  if (good) s.next_billing = new Date(Date.now() + plan.frequency * DAY).toISOString().slice(0, 10); return id;
}

/* ---- start the two real functions ---- */
export const ENV = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'svc', RESEND_API_KEY: 'r', PAYMOB_API_KEY: 'key', PAYMOB_SECRET_KEY: 'egy_sk_live_x', PAYMOB_PUBLIC_KEY: 'egy_pk_live_x', PAYMOB_CARD_INTEGRATION_ID: '11', PAYMOB_MOTO_INTEGRATION_ID: '22' };
const quiet = console.error; console.error = () => {}; const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'es7srv')); fs.writeFileSync(tmp + '/package.json', '{"type":"module"}'); let copies = 0;
export const copyOf = file => import(pathToFileURL(tmp + '/v' + copies + '/' + file).href); // a module of the copy that runs now
export const done = () => { console.error = quiet; fs.rmSync(tmp, { recursive: true, force: true }); };
// starts a fresh copy of both functions, the way Supabase does after a change of keys
export async function start(keys = {}) {
Object.assign(ENV, keys); const handlers = [], at = tmp + '/v' + ++copies; fs.mkdirSync(at); globalThis.Deno = { env: { get: k => ENV[k] }, serve: h => { handlers.push(h); } };
for (const [name, file, from] of [['app', process.env.SERVER, dir], ['hook', hookFile, path.dirname(hookFile)]]) {
  fs.mkdirSync(at + '/' + name); for (const f of ['engine.js', 'billing.ts']) if (fs.existsSync(from + '/' + f)) fs.copyFileSync(from + '/' + f, at + '/' + name + '/' + f);
  const src = fs.readFileSync(file, 'utf8'); const line = /import \{ createClient \} from "npm:@supabase\/supabase-js@2";/; if (!line.test(src)) throw new Error('import line changed in ' + file);
  fs.writeFileSync(at + '/' + name + '/index.ts', src.replace(line, 'const createClient = () => globalThis.__client();')); await import(pathToFileURL(at + '/' + name + '/index.ts').href);
}
return handlers;
}
