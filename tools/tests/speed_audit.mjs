// Speed audit of the website, the demo and the app: loading, running, memory, idle work, and the engine.
// It serves the repository the way GitHub Pages does (https, HTTP/2, gzip, ETag, max-age=600) over a made-up phone line,
// and answers the app's server calls with the real engine file. Nothing leaves this machine.
//
//   ENGINE=/path/engine.js node speed_audit.mjs <repo dir> load  <page> [phone|laptop] [runs=5] [out.jsonl] [label]
//   ENGINE=/path/engine.js node speed_audit.mjs <repo dir> run   [phone|laptop]          typing, page changes, scrolling (200 products)
//   ENGINE=/path/engine.js node speed_audit.mjs <repo dir> save  [phone|laptop] [runs=5] a change until its result shows, over the phone line
//   ENGINE=/path/engine.js node speed_audit.mjs <repo dir> tour  <site|demo|app>          30 times through every page: does memory grow?
//   ENGINE=/path/engine.js node speed_audit.mjs <repo dir> idle  <site|demo|app>          what runs when nobody touches anything
//   ENGINE=/path/engine.js node speed_audit.mjs <repo dir> unused <page>                  CSS and JS that the first screen never uses
//   ENGINE=/path/engine.js node speed_audit.mjs <repo dir> engine                         time and sizes for 15, 50 and 200 products
//   ENGINE=/path/engine.js node speed_audit.mjs <repo dir> film  <page> <pictures folder> [phone|laptop]   a picture of every step while a page loads
//   node speed_audit.mjs <repo dir> table <out.jsonl>                                     the middle values side by side
// Pages for load: home-en home-ar legal demo signin app-small app-big
//
// What the made-up line is: phone = 1.6 Mbit/s down, 0.75 up, 150 ms round trip, processor slowed 4 times (Lighthouse's slow 4G
// phone); laptop = 10 Mbit/s, 40 ms, full speed. New connections pay for TCP and TLS, and start slowly (10 packets), like real ones.
// Not in it: looking up the address (DNS), lost packets, a busy server, a real phone's graphics chip.
// SERVER_MS below is an assumed thinking time for the live server; it is the same before and after, so differences stay fair.
import { chromium } from 'playwright';
import http2 from 'http2'; import net from 'net'; import fs from 'fs'; import os from 'os'; import path from 'path'; import zlib from 'zlib'; import crypto from 'crypto'; import { execFileSync } from 'child_process';
import { PLANS, results } from './rig.mjs';
import { demoWorkspace } from './demo_shop.mjs';

const [root, mode, a1, a2, a3, a4, a5] = process.argv.slice(2);
const DEVICES = {
  phone: { down: 1.6e6 / 8, up: 0.75e6 / 8, rtt: 150, cpu: 4, view: { width: 390, height: 844 }, mobile: true, dpr: 2 },
  laptop: { down: 10e6 / 8, up: 5e6 / 8, rtt: 40, cpu: 1, view: { width: 1366, height: 768 }, mobile: false, dpr: 1 },
};
const SERVER_MS = { OPTIONS: 30, load: 350, save: 300, trialInfo: 120, other: 100 };
const SITE = 'etlobsa7.com', API = 'wqbcxyswrqxvqrehelnw.supabase.co';
const mid = a => { const s = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const gz = s => zlib.gzipSync(s, { level: 6 }).length;

/* ================= the made-up line ================= */
function line(dev) {
  const L = { ...dev, bytesDown: 0, bytesUp: 0, free: 0, upFree: 0, active: [], busy: false };
  // answers in progress share the line: most urgent first (the browser says how urgent each is), then in turn
  L.pump = () => {
    if (L.busy) return;
    const ready = L.active.filter(x => x.sess.inflight < x.sess.cwnd); if (!ready.length) return;
    const top = Math.min(...ready.map(x => x.urgency)), i = L.active.findIndex(x => x.urgency === top && x.sess.inflight < x.sess.cwnd), x = L.active[i];
    L.active.splice(i, 1); L.active.push(x);
    const part = x.body.subarray(x.at, x.at + Math.max(1400, Math.round(L.down * 0.004))); x.at += part.length; x.sess.inflight += part.length;
    if (x.at >= x.body.length) L.active.splice(L.active.indexOf(x), 1);
    L.busy = true; const now = performance.now(); L.free = Math.max(now, L.free) + part.length / L.down * 1000;
    setTimeout(() => {
      L.busy = false; try { x.stream.write(part); if (x.at >= x.body.length) x.stream.end(); } catch (e) {}
      setTimeout(() => { x.sess.inflight -= part.length; x.sess.cwnd = Math.min(4e6, x.sess.cwnd + part.length); L.pump(); }, L.rtt);
      L.pump();
    }, Math.max(0, L.free - now));
  };
  L.send = (stream, body, urgency) => { const s = stream.session; if (!s) return; s.es7 = s.es7 || { inflight: 0, cwnd: 14600 }; L.active.push({ stream, body, at: 0, urgency, sess: s.es7 }); L.pump(); };
  // half a round trip each way, one more round trip before a new connection can carry anything, and the slow way up
  L.socks = new Set();
  L.front = port => new Promise(done => {
    const srv = net.createServer(c => {
      const u = net.connect(port, '127.0.0.1'), born = performance.now(); let lastUp = 0, lastDown = 0; L.socks.add(c); c.setNoDelay(true); u.setNoDelay(true);
      c.on('data', d => { L.bytesUp += d.length; const now = performance.now(); L.upFree = Math.max(now, L.upFree) + d.length / L.up * 1000;
        lastUp = Math.max(lastUp, L.upFree + L.rtt / 2, born + L.rtt * 1.5); setTimeout(() => u.destroyed || u.write(d), lastUp - now); });
      u.on('data', d => { L.bytesDown += d.length; const now = performance.now(); lastDown = Math.max(lastDown, now + L.rtt / 2); setTimeout(() => c.destroyed || c.write(d), lastDown - now); });
      const end = () => { L.socks.delete(c); c.destroy(); u.destroy(); }; for (const s of [c, u]) { s.on('error', end); s.on('close', end); }
    }).listen(0, '127.0.0.1', () => done(srv));
  });
  L.hangUp = () => { for (const c of L.socks) c.destroy(); };
  return L;
}

/* ================= the two servers ================= */
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const packNum = o => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 10000) / 10000 : v)));
const billing = () => ({ state: 'comp', access: true, plan: 'store', interval: 'month', trialEndsAt: null, paidUntil: null, renews: false, canCancel: false, trialOffer: false, checkEGP: 1, canResume: false, failedRenewal: false, prices: { basic: 1295, pro: 2850, store: 5440 }, yearPrices: { basic: 12950, pro: 28500, store: 54400 }, yearMonths: 10, listPrices: { basic: 1295, pro: 2850, store: 5440 }, trialDays: { basic: 14, pro: 14, store: 5 }, startsOn: {}, startsOnYear: {}, ready: true, testMode: false, founding: null, foundingLeft: 30, foundingSpots: 30, pending: null, name: '', phone: '' });
/** A shop of n products with everything the Store plan shows: the demo's 11 products, then more like them with their own sales and prices
 *  (copies would zip to almost nothing and make every answer look small). The same shop every time. */
export function shop(Engine, n) {
  const ws = demoWorkspace(Engine, new Date()), P = ws.products; let a = 7;
  const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }, KINDS = ['Cotton', 'Linen', 'Wool', 'Denim', 'Leather', 'Silk', 'Canvas', 'Knit'], THINGS = ['shirt', 'dress', 'belt', 'cap', 'jacket', 'socks', 'bag', 'scarf', 'skirt', 'hoodie', 'wallet'], COLOURS = ['navy', 'pink', 'sand', 'olive', 'white', 'black', 'sky', 'rust'];
  ws.products = Array.from({ length: n }, (_, i) => {
    if (i < P.length) return P[i]; const p = JSON.parse(JSON.stringify(P[i % P.length])), k = 0.4 + rnd() * 2.2, j = v => v == null ? null : Math.max(0, Math.round(v * k * (0.8 + rnd() * 0.4)));
    p.id = Math.floor(rnd() * 2e9).toString(36) + i.toString(36); p.name = `${KINDS[Math.floor(rnd() * 8)]} ${THINGS[Math.floor(rnd() * 11)]}, ${COLOURS[Math.floor(rnd() * 8)]} ${i + 1}`;
    p.sales = p.sales.map(j); p.older = p.older.map(j); p.onHand = j(p.onHand); p.onOrder = 0; p.cost = Math.round(p.cost * (0.6 + rnd())); p.price = Math.round(p.price * (0.7 + rnd())); p.fcHist = (p.fcHist || []).map(x => ({ ...x, f: Math.round(x.f * k * (0.85 + rnd() * 0.3) * 10) / 10 })); return p;
  });
  ws.orders = ws.orders.filter(o => o.lines.every(l => ws.products.some(p => p.id === l.productId)));
  return ws;
}
async function world(dev, Engine, o = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'es7-speed-')), K = dir + '/k.pem', C = dir + '/c.pem';
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', K, '-out', C, '-days', '2', '-subj', '/CN=' + SITE, '-addext', `subjectAltName=DNS:${SITE},DNS:${API}`], { stdio: 'ignore' });
  const tls = { key: fs.readFileSync(K), cert: fs.readFileSync(C) }; fs.rmSync(dir, { recursive: true });
  const spki = crypto.createHash('sha256').update(new crypto.X509Certificate(tls.cert).publicKey.export({ type: 'spki', format: 'der' })).digest('base64'); // trust this one certificate: with a general "ignore errors" the browser would store nothing
  const L = line(dev), W = { L, reqs: [], calls: [], age: 0, files: {} };
  const urg = h => { const m = /u=(\d)/.exec(h.priority || ''); return m ? +m[1] : 3; };
  const site = http2.createSecureServer(tls); site.on('sessionError', () => {}); site.on('error', () => {});
  site.on('stream', (st, h) => {
    st.on('error', () => {});
    let p = decodeURIComponent(h[':path'].split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(root, p); let F = W.files[p];
    if (!F && fs.existsSync(f) && fs.statSync(f).isFile()) { const raw = fs.readFileSync(f), ext = path.extname(f), zip = /^\.(html|js|css|json|svg)$/.test(ext); F = W.files[p] = { body: zip ? zlib.gzipSync(raw, { level: 6 }) : raw, zip, type: mime[ext] || 'application/octet-stream', tag: 'W/"' + crypto.createHash('md5').update(raw).digest('hex').slice(0, 16) + '"' }; }
    const common = F && { etag: F.tag, 'cache-control': 'max-age=600', age: String(W.age), vary: 'Accept-Encoding', 'access-control-allow-origin': '*', date: new Date().toUTCString() };
    const status = !F ? 404 : h['if-none-match'] === F.tag ? 304 : 200; W.reqs.push([p, status]);
    if (status !== 200) { st.respond({ ':status': status, ...(common || {}) }, { endStream: true }); return; }
    st.respond({ ':status': 200, 'content-type': F.type, ...common, ...(F.zip ? { 'content-encoding': 'gzip' } : {}), 'content-length': F.body.length }); L.send(st, F.body, urg(h));
  });
  const state = { ws: null, rev: 1 }, lim = PLANS.store, ready = {};
  const pre = ws => { const c = Engine.sanitize(ws, lim); c.ws.rev = state.rev; state.ws = c.ws; return c; };
  const answer = (kind, c) => packNum({ ok: true, ...(kind === 'load' ? { me: { email: 'shop@example.com', plan: 'store', limits: lim, billing: billing(), prefs: { digest: true } } } : { rev: state.rev }), ws: c.ws, res: results(Engine, c.ws, lim), notices: c.notices, ...(kind === 'save' ? { replaced: false } : {}) });
  if (o.ws) ready.load = JSON.stringify(answer('load', pre(o.ws)));
  const api = http2.createSecureServer(tls); api.on('sessionError', () => {}); api.on('error', () => {});
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization, apikey', 'access-control-allow-methods': 'POST, OPTIONS' };
  api.on('stream', (st, h) => {
    st.on('error', () => {}); const parts = []; st.on('data', d => parts.push(d));
    st.on('end', async () => {
      if (h[':method'] === 'OPTIONS') { W.calls.push(['OPTIONS', 0, 0]); await sleep(SERVER_MS.OPTIONS); if (!st.destroyed) { st.respond({ ':status': 200, ...cors }); st.end('ok'); } return; }
      const raw = Buffer.concat(parts), body = JSON.parse(raw.toString() || '{}'), act = body.fn === 'api' ? body.args[1] : body.fn; let out, t0 = performance.now();
      if (act === 'trialInfo') out = JSON.stringify({ ok: true, ...billing() });
      else if (act === 'load' && ready.load) out = ready.load;
      else if (act === 'save') { state.rev++; out = JSON.stringify(answer('save', pre(body.args[2].ws))); }
      else out = JSON.stringify({ error: 'AUTH' });
      const z = zlib.gzipSync(out); W.calls.push([act, raw.length, z.length, out.length]);
      await sleep(Math.max(0, (SERVER_MS[act] || SERVER_MS.other) - (performance.now() - t0))); if (st.destroyed) return;
      st.respond({ ':status': 200, 'content-type': 'application/json', 'content-encoding': 'gzip', ...cors }); L.send(st, z, 1);
    });
  });
  await new Promise(r => site.listen(0, '127.0.0.1', r)); await new Promise(r => api.listen(0, '127.0.0.1', r));
  const f1 = await L.front(site.address().port), f2 = await L.front(api.address().port);
  const args = ['--ignore-certificate-errors-spki-list=' + spki, '--no-proxy-server', '--enable-precise-memory-info', '--disable-background-networking',
    `--host-resolver-rules=MAP ${SITE}:443 127.0.0.1:${f1.address().port}, MAP ${API}:443 127.0.0.1:${f2.address().port}`];
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }).catch(() => chromium.launch({ args }));
  W.browser = b; W.state = state; W.lim = lim;
  W.close = async () => { await b.close(); L.hangUp(); for (const s of [f1, f2, site, api]) s.close(); };
  W.context = async (lang, signedIn, tab) => {
    const c = await b.newContext({ viewport: dev.view, deviceScaleFactor: dev.dpr, isMobile: dev.mobile, hasTouch: dev.mobile, locale: lang === 'ar' ? 'ar-EG' : 'en-US' });
    await c.addInitScript(([signedIn, tab]) => {
      try { if (signedIn) localStorage.setItem('es7.sid', 'a'.repeat(64)); if (tab) localStorage.setItem('es7.tab', tab); } catch (e) {}
      const m = window.__m = { cls: 0, long: [], lcp: 0, fcp: 0, usable: 0, ev: [] };
      const on = (type, fn, extra) => { try { new PerformanceObserver(l => l.getEntries().forEach(fn)).observe({ type, buffered: true, ...extra }); } catch (e) {} };
      on('paint', e => { if (e.name === 'first-contentful-paint') m.fcp = e.startTime; }); on('largest-contentful-paint', e => { m.lcp = e.startTime; m.lcpEl = e.element ? (e.element.id || e.element.className || e.element.tagName) + '' : ''; });
      on('layout-shift', e => { if (!e.hadRecentInput) m.cls += e.value; }); on('longtask', e => m.long.push([e.startTime, e.duration]));
      on('event', e => { if (/^(keydown|input|keyup|click|pointerup)$/.test(e.name)) m.ev.push([e.name, e.duration, e.processingEnd - e.processingStart]); }, { durationThreshold: 16 });
      // usable = the page this address stands for is on screen with its words, and its buttons answer
      const done = () => {
        if (!document.body) return false;
        const p = location.pathname, seen = el => el && el.offsetHeight > 0 && getComputedStyle(el).visibility !== 'hidden' && el.innerText.trim().length > 3;
        if (p.startsWith('/app/')) { if (signedIn) { try { return !!S.res && seen(document.querySelector('#view h1')); } catch (e) { return false; } } return seen(document.querySelector('#login-title')) && !!document.querySelector('#login-plans button') && document.readyState !== 'loading'; }
        if (p.startsWith('/demo/')) return document.readyState !== 'loading' && !!document.querySelector('.demo-view:not([hidden])') && seen(document.querySelector('.demo-view:not([hidden]) h1'));
        return document.readyState !== 'loading' && seen(document.querySelector('.page.on h1,.page.on h2')) && !document.documentElement.classList.contains('wait');
      };
      const tick = () => { if (done()) { requestAnimationFrame(() => { m.usable = performance.now(); }); return; } requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    }, [!!signedIn, tab || '']);
    return c;
  };
  return W;
}
const slow = async (page, rate) => { const c = await page.context().newCDPSession(page); await c.send('Performance.enable'); if (rate > 1) await c.send('Emulation.setCPUThrottlingRate', { rate }); return c; };
const perf = async c => Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
const PAGES = { 'home-en': ['/', 'en'], 'home-ar': ['/', 'ar'], legal: ['/#privacy', 'en'], demo: ['/demo/', 'en'], 'demo-ar': ['/demo/', 'ar'], signin: ['/app/', 'en'], 'app-small': ['/app/', 'en', 12], 'app-big': ['/app/', 'en', 200] };
const engine = async () => (await import(process.env.ENGINE)).Engine;

/* ================= loading ================= */
async function load(name, device, runs, out, label) {
  const [url, lang, n] = PAGES[name], dev = DEVICES[device], Engine = n ? await engine() : null, W = await world(dev, Engine, { ws: n && shop(Engine, n) });
  const rows = { first: [], 'next day': [], again: [] };
  for (let r = 0; r < runs; r++) {
    const ctx = await W.context(lang, !!n);
    // first: nothing stored. next day: everything stored is over 10 minutes old, so it is asked about again. again: inside the 10 minutes.
    for (const visit of Object.keys(rows)) {
      W.age = visit === 'first' ? 601 : 0; W.L.hangUp(); W.reqs.length = 0; W.calls.length = 0; await sleep(60);
      const page = await ctx.newPage(), cdp = await slow(page, dev.cpu); W.L.bytesDown = W.L.bytesUp = 0;
      await page.goto('https://' + SITE + url, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => window.__m.usable > 0, null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(device === 'phone' ? 1900 : 1300);
      const m = await page.evaluate(async () => { await document.fonts.ready; const f = performance.getEntriesByType('resource').filter(e => /woff2/.test(e.name)).map(e => e.responseEnd); return { ...window.__m, fonts: f.length ? Math.max(...f) : 0, els: document.getElementsByTagName('*').length, docEnd: performance.getEntriesByType('navigation')[0].responseEnd }; });
      const p = await perf(cdp);
      rows[visit].push({ kb: W.L.bytesDown / 1024, reqs: W.reqs.length + W.calls.length, fcp: m.fcp, lcp: m.lcp, usable: m.usable, fonts: m.fonts, cls: m.cls, tbt: m.long.filter(x => x[0] + x[1] > m.fcp).reduce((a, x) => a + Math.max(0, x[1] - 50), 0), longest: Math.max(0, ...m.long.map(x => x[1])),
        script: p.ScriptDuration * 1000, layout: (p.LayoutDuration + p.RecalcStyleDuration) * 1000, els: m.els, listeners: p.JSEventListeners, heap: p.JSHeapUsedSize / 1048576, docEnd: m.docEnd, lcpEl: m.lcpEl });
      if (process.env.FILES && !r) console.log('   ', visit, W.reqs.map(x => x[0].split('/').pop() + ' ' + x[1]).join(', '), '|', W.calls.map(x => x[0]).join(' '));
      await page.close();
    }
    await ctx.close();
  }
  for (const [visit, rs] of Object.entries(rows)) {
    const M = {}; for (const k of Object.keys(rs[0])) M[k] = typeof rs[0][k] === 'string' ? rs[rs.length - 1][k] : mid(rs.map(x => x[k]));
    const row = { label: label || '', page: name, device, visit, runs, ...Object.fromEntries(Object.entries(M).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(k === 'cls' ? 3 : k === 'heap' ? 1 : 0) : v])), spread: [Math.round(Math.min(...rs.map(x => x.fcp))), Math.round(Math.max(...rs.map(x => x.fcp)))] };
    if (out) fs.appendFileSync(out, JSON.stringify(row) + '\n'); show(row);
  }
  await W.close();
}
const COLS = ['kb', 'reqs', 'fcp', 'lcp', 'usable', 'fonts', 'cls', 'tbt', 'longest', 'script', 'layout', 'els', 'listeners', 'heap'];
const show = r => console.log(`${(r.label || '').padEnd(10)} ${r.page.padEnd(10)} ${r.device.padEnd(6)} ${r.visit.padEnd(8)} ` + COLS.map(c => c + ' ' + r[c]).join(' | ') + ` | first paint ran ${r.spread.join('-')} | largest: ${r.lcpEl}`);

async function film(name, out, device) {
  const [url, lang, n] = PAGES[name], dev = DEVICES[device], Engine = n ? await engine() : null, W = await world(dev, Engine, { ws: n && shop(Engine, n) }), ctx = await W.context(lang, !!n), page = await ctx.newPage(), cdp = await slow(page, dev.cpu);
  const shots = []; cdp.on('Page.screencastFrame', f => { shots.push([f.metadata.timestamp * 1000, f.data]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 400, maxHeight: 900 }); W.L.hangUp(); const t0 = Date.now();
  await page.goto('https://' + SITE + url, { waitUntil: 'load' }); await page.waitForTimeout(2500); fs.mkdirSync(out, { recursive: true });
  let last = -1e9; const kept = []; for (const [t, d] of shots) if (t - last > 90) { last = t; const f = `${out}/${name}-${String(Math.round(t - t0)).padStart(5, '0')}.jpg`; fs.writeFileSync(f, Buffer.from(d, 'base64')); kept.push(Math.round(t - t0)); }
  console.log(name, 'pictures at ms', kept.join(' ')); await ctx.close(); await W.close();
}

/* ================= typing, page changes, scrolling with 200 products ================= */
async function open(W, dev, tab) { const ctx = await W.context('en', true, tab), page = await ctx.newPage(); await page.goto('https://' + SITE + '/app/'); await page.waitForFunction(() => window.__m.usable > 0, null, { timeout: 30000 }); const cdp = await slow(page, dev.cpu); return { ctx, page, cdp }; }
const TABS = ['dash', 'plan', 'orders', 'demand', 'trends', 'incoming', 'score', 'dead', 'cash', 'accuracy', 'health', 'products', 'suppliers', 'ordered', 'seasons', 'settings', 'start', 'walk'];
const FAST = { down: 1e9, up: 1e9, rtt: 0 };
async function run(device) {
  const dev = DEVICES[device], Engine = await engine(), W = await world({ ...dev, ...FAST }, Engine, { ws: shop(Engine, 200) }), { page, ctx } = await open(W, dev, 'dash');
  await page.waitForTimeout(1500); const tabs = {};
  for (let r = 0; r < 5; r++) for (const t of TABS) {   // from the press until the new page is painted
    const ms = await page.evaluate(async t => { const t0 = performance.now(); goTab(t); const js = performance.now() - t0; await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); return [js, performance.now() - t0]; }, t);
    (tabs[t] = tabs[t] || []).push(ms); await page.waitForTimeout(t === 'products' ? 500 : 250);
  }
  console.log(device, 'opening a page (script, until painted, ms):', TABS.map(t => `${t} ${Math.round(mid(tabs[t].map(x => x[0])))}/${Math.round(mid(tabs[t].map(x => x[1])))}`).join('  '));
  console.log('elements per page:', await page.evaluate(async T => { const o = []; for (const t of T) { goTab(t); o.push(t + ' ' + document.querySelectorAll('#view *').length); } return o.join('  '); }, TABS));
  const scroll = async tab => { const v = []; for (let r = 0; r < 5; r++) { await page.evaluate(t => goTab(t), tab); await page.waitForTimeout(1300);
    v.push(await page.evaluate(async () => { const g = []; let last = 0, on = true; const tick = t => { if (last) g.push(t - last); last = t; if (on) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
      const w = document.querySelector('#view .tbl-wrap'), inner = w && w.scrollHeight > w.clientHeight + 200 ? w : null;
      for (let i = 0; i < 60; i++) { (inner || window).scrollBy(0, 160); await new Promise(r => setTimeout(r, 30)); } on = false; g.sort((a, b) => a - b); return [g[Math.floor(g.length * .5)], g[Math.floor(g.length * .95)], g[g.length - 1]]; })); }
    return [0, 1, 2].map(i => Math.round(mid(v.map(x => x[i])))).join(' / '); };
  for (const t of ['products', 'orders']) console.log(`scrolling ${t}: ms between frames, middle / slowest 5% / worst:`, await scroll(t));
  await page.evaluate(() => { goTab('products'); window.__m.ev.length = 0; }); await page.waitForTimeout(1300);
  await page.locator('#pgrid tbody tr').nth(20).locator('input').nth(4).click(); const ev = [];
  for (let k = 0; k < 24; k++) { await page.keyboard.press(k % 4 === 3 ? 'Tab' : String(1 + k % 9)); await page.waitForTimeout(140); }
  await page.waitForTimeout(600); const e = await page.evaluate(() => window.__m.ev.filter(x => x[0] === 'keydown' || x[0] === 'input').map(x => x[1]));
  console.log('typing in Products: key press to picture, middle', mid(e), 'worst', Math.max(...e), 'ms,', e.length, 'of 24 presses took over 16 ms');
  await ctx.close(); await W.close();
}

/* ================= one change until its result is on screen ================= */
async function save(device, runs) {
  const dev = DEVICES[device], Engine = await engine();
  for (const n of [12, 50, 200]) {
    const W = await world(dev, Engine, { ws: shop(Engine, n) }), { page, ctx } = await open(W, dev, 'products'); await page.waitForTimeout(1500); const rows = [];
    for (let r = 0; r < runs; r++) {
      W.calls.length = 0; await page.waitForTimeout(device === 'phone' ? 5600 : 5200);   // the browser forgets the permission question after 5 s
      const inp = page.locator('#pgrid tbody tr').nth(2).locator('input[data-f="onHand"]'); await inp.scrollIntoViewIfNeeded(); await inp.click();
      rows.push(await page.evaluate(async v => { const el = document.activeElement, rev = S.rev; el.value = v; const t0 = performance.now(); el.dispatchEvent(new Event('input', { bubbles: true })); while (S.rev === rev || S.saving) await new Promise(r => setTimeout(r, 4)); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); return performance.now() - t0; }, String(10 + r)));
    }
    const s = W.calls.find(c => c[0] === 'save'); console.log(`${device} ${n} products: change to result ${Math.round(mid(rows))} ms (0.9 s of it is the wait for more typing) | sent up ${(s[1] / 1024).toFixed(0)} KB, came back ${(s[2] / 1024).toFixed(0)} KB zipped (${(s[3] / 1024).toFixed(0)} KB) | calls ${W.calls.map(c => c[0]).join(' ')}`);
    // a fast typist goes along a row of months with Tab: how often does the whole shop travel?
    W.calls.length = 0; W.L.bytesUp = 0; await page.locator('#pgrid tbody tr').nth(1).locator('input').nth(1).click();
    for (let k = 0; k < 12; k++) { await page.keyboard.type('7'); await page.waitForTimeout(120); await page.keyboard.press('Tab'); await page.waitForTimeout(280); }
    await page.waitForFunction(() => !S.saving && !S.dirty, null, { timeout: 60000 }); console.log(`   12 cells typed in 5 s: ${W.calls.filter(c => c[0] === 'save').length} saves, ${(W.L.bytesUp / 1024).toFixed(0)} KB sent up`);
    await ctx.close(); await W.close();
  }
}

/* ================= 30 times through every page ================= */
async function tour(what) {
  const Engine = await engine(), dev = { ...DEVICES.laptop, ...FAST, cpu: 1 }, W = await world(dev, Engine, { ws: shop(Engine, 200) }), ctx = await W.context('en', what === 'app', 'dash'), page = await ctx.newPage(), cdp = await slow(page, 1);
  await page.goto('https://' + SITE + { site: '/', demo: '/demo/', app: '/app/' }[what]); await page.waitForFunction(() => window.__m.usable > 0); await page.waitForTimeout(1500);
  const count = async k => { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(200); await cdp.send('HeapProfiler.collectGarbage'); const p = await perf(cdp); console.log(what.padEnd(5), `after ${String(k).padStart(2)} rounds: elements kept ${p.Nodes}, listeners ${p.JSEventListeners}, memory ${(p.JSHeapUsedSize / 1048576).toFixed(1)} MB`); };
  const round = { app: async () => page.evaluate(async T => { for (const t of T) { goTab(t); await new Promise(r => setTimeout(r, 15)); } goTab('dash'); setLang(LANG === 'ar' ? 'en' : 'ar'); setLang(LANG === 'ar' ? 'en' : 'ar'); }, TABS),
    site: async () => page.evaluate(async () => { const P = ['how', 'privacy', 'terms', 'cookies', 'refunds', 'pricing', 'faq', 'home']; for (const p of P) { document.querySelector(`[data-go="${p}"]`).click(); await new Promise(r => setTimeout(r, 40)); } document.getElementById('langBtn').click(); await new Promise(r => setTimeout(r, 40)); document.getElementById('langBtn').click(); for (let y = 0; y < 20000; y += 900) { scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 12)); } }),
    demo: async () => page.evaluate(async () => { const B = [...document.querySelectorAll('nav.nav')].find(n => n.offsetHeight) || document; for (const b of B.querySelectorAll('button[data-v]')) { b.click(); await new Promise(r => setTimeout(r, 15)); } }) }[what];
  await count(0); for (let i = 1; i <= 30; i++) { await round(); if (i === 1 || i === 10 || i === 20 || i === 30) await count(i); }
  await ctx.close(); await W.close();
}

/* ================= nothing is happening: what still runs? ================= */
async function idle(what) {
  const Engine = await engine(), dev = { ...DEVICES.laptop, ...FAST, cpu: 1 }, W = await world(dev, Engine, { ws: shop(Engine, 50) });
  const spots = { site: [['/', 'top', 0], ['/', 'shelf', '#s-shelf'], ['/', 'bottom', 1e9]], demo: [['/demo/', 'top', 0]], app: [['/app/', 'sign-in', 0], ['/app/', 'dashboard', 0, true], ['/app/', 'products', 0, true, 'products']] }[what];
  const bc = await W.browser.newBrowserCDPSession(), cpu = async () => (await bc.send('SystemInfo.getProcessInfo')).processInfo.reduce((a, p) => { a[p.type] = (a[p.type] || 0) + p.cpuTime; return a; }, {});
  for (const [url, name, at, signed, tab] of spots) {
    const ctx = await W.context('en', signed, tab);
    await ctx.addInitScript(() => { const c = window.__run = { raf: 0, timers: 0 }, r = requestAnimationFrame, i = setInterval, t = setTimeout; window.requestAnimationFrame = f => r(x => { c.raf++; f(x); }); window.setInterval = (f, ms, ...a) => i(() => { c.timers++; f(); }, ms, ...a); window.setTimeout = (f, ms, ...a) => t((...z) => { c.timers++; typeof f === 'function' && f(...z); }, ms, ...a); });
    const page = await ctx.newPage(); await page.goto('https://' + SITE + url); await page.waitForFunction(() => window.__m.usable > 0); await page.waitForTimeout(1500);
    if (typeof at === 'string') { await page.evaluate(async s => { const e = document.querySelector(s); scrollTo({ top: e.offsetTop - 400, behavior: 'instant' }); await new Promise(r => setTimeout(r, 1500)); scrollTo({ top: e.offsetTop + (e.offsetHeight - innerHeight) * .5, behavior: 'instant' }); }, at); }
    else if (at) await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 20)); } });
    await page.waitForTimeout(3500);
    const look = async (label) => { await page.evaluate(() => { window.__run.raf = window.__run.timers = 0; }); const c0 = await cpu(); await sleep(6000); const c1 = await cpu();
      const s = await page.evaluate(() => { const an = document.getAnimations().filter(a => a.playState === 'running'), seen = an.filter(a => { const e = a.effect && a.effect.target; if (!e) return false; const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }); return { ...window.__run, run: an.length, seen: seen.length, names: [...new Set(an.map(a => a.animationName || 'transition'))].join(' '), vis: document.visibilityState }; });
      console.log(`${what} ${name} ${label}: in 6 s ${s.raf} drawing callbacks, ${s.timers} timers; ${s.run} animations running (${s.seen} on screen: ${s.names}); processor: page ${((c1.renderer - c0.renderer) / 6 * 100).toFixed(1)}%, drawing ${(((c1.GPU || 0) - (c0.GPU || 0)) / 6 * 100).toFixed(1)}% of one core; tab ${s.vis}`); };
    await look('open'); await ctx.close();
  }
  await W.close();
}

/* ================= what the first screen never uses, and what the page is made of ================= */
async function unused(name) {
  const [url, lang, n] = PAGES[name], Engine = n ? await engine() : null, W = await world({ ...DEVICES.phone, ...FAST, cpu: 1 }, Engine, { ws: n && shop(Engine, n) }), ctx = await W.context(lang, !!n), page = await ctx.newPage();
  await page.coverage.startJSCoverage({ resetOnNavigation: false }); await page.coverage.startCSSCoverage({ resetOnNavigation: false });
  await page.goto('https://' + SITE + url); await page.waitForFunction(() => window.__m.usable > 0); await page.waitForTimeout(1500);
  const js = await page.coverage.stopJSCoverage(), css = await page.coverage.stopCSSCoverage(); let used = 0, all = 0;
  for (const e of js) { if (!e.source || !/etlobsa7/.test(e.url)) continue; const u = new Uint8Array(e.source.length); for (const f of e.functions) for (const r of f.ranges) u.fill(r.count ? 1 : 0, r.startOffset, r.endOffset); all += u.length; used += u.reduce((a, b) => a + b, 0); }
  const cu = css.reduce((a, e) => a + e.ranges.reduce((x, r) => x + r.end - r.start, 0), 0), ca = css.reduce((a, e) => a + e.text.length, 0);
  console.log(`${name}: script ${(all / 1024).toFixed(0)} KB, ${Math.round(100 - 100 * used / all)}% not run by the first screen | styles ${(ca / 1024).toFixed(0)} KB, ${Math.round(100 - 100 * cu / ca)}% not used by it`);
  await ctx.close(); await W.close();
}

/* ================= the engine ================= */
async function engineTimes() {
  const Engine = await engine(), lim = PLANS.store, t = f => { const v = []; let r; for (let i = 0; i < 9; i++) { const t0 = performance.now(); r = f(); v.push(performance.now() - t0); } return [mid(v), r]; };
  for (const n of [15, 50, 200]) {
    const raw = shop(Engine, n); t(() => Engine.compute(Engine.sanitize(raw, lim).ws));
    const [a, c] = t(() => Engine.sanitize(raw, lim)), [b, r] = t(() => Engine.compute(c.ws)), [p] = t(() => Engine.proof(c.ws)), [s] = t(() => Engine.season(c.ws, r)), full = { ok: true, ws: c.ws, res: results(Engine, c.ws, lim) }, [k, packed] = t(() => packNum(full)), txt = JSON.stringify(packed), up = JSON.stringify({ fn: 'api', args: ['a'.repeat(64), 'save', { ws: c.ws, rev: 1 }] });
    const z = x => (gz(JSON.stringify(x)) / 1024).toFixed(0);
    console.log(`${n} products: check ${a.toFixed(1)} ms, results ${b.toFixed(0)}, own-shop proof ${p.toFixed(0)}, Ramadan ${s.toFixed(0)}, packing ${k.toFixed(0)} | sent up ${(up.length / 1024).toFixed(0)} KB (${(gz(up) / 1024).toFixed(0)} zipped) | answer ${(txt.length / 1024).toFixed(0)} KB (${(gz(txt) / 1024).toFixed(0)} zipped), of it the shop itself ${(JSON.stringify(packed.ws).length / 1024).toFixed(0)} (${z(packed.ws)}), results ${(JSON.stringify(packed.res).length / 1024).toFixed(0)} (${z(packed.res)})`);
    if (n === 200) { const R = packed.res, big = Object.keys(R).map(k => [k, JSON.stringify(R[k] ?? null).length]).concat(Object.keys(R.rows[0]).map(k => ['rows.' + k, R.rows.reduce((a, x) => a + JSON.stringify(x[k] ?? null).length + k.length + 4, 0)])).sort((x, y) => y[1] - x[1]).slice(0, 14); console.log('   biggest parts (KB):', big.map(x => x[0] + ' ' + (x[1] / 1024).toFixed(0)).join(', ')); }
  }
}

if (mode === 'load') await load(a1, a2 || 'phone', +(a3 || 5), a4, a5);
else if (mode === 'film') await film(a1, a2, a3 || 'phone');
else if (mode === 'run') await run(a1 || 'phone');
else if (mode === 'save') await save(a1 || 'phone', +(a2 || 5));
else if (mode === 'tour') await tour(a1);
else if (mode === 'idle') await idle(a1);
else if (mode === 'unused') await unused(a1);
else if (mode === 'engine') await engineTimes();
else if (mode === 'table') fs.readFileSync(a1, 'utf8').trim().split('\n').map(JSON.parse).sort((x, y) => (x.page + x.device + x.visit).localeCompare(y.page + y.device + y.visit)).forEach(show);
else console.log('see the top of this file');
process.exit(0);
