// The sample shop on the website: a made-up Cairo clothing shop on the road to Ramadan and Eid 2027.
// The shop and its sales are invented; every decision is the engine's. Prints the numbers the page shows.
// Usage: ENGINE=/path/engine.js node site_shop.mjs [out.json]
import fs from 'fs'; import { mulberry, LIMITS } from './sim.mjs';
const { Engine } = await import(process.env.ENGINE); const DAY = 864e5, D = s => Date.parse(s + 'T00:00:00Z'), iso = t => new Date(t).toISOString().slice(0, 10);
const TODAY = D('2026-12-24'), EID = D('2027-03-10');
const HOLY = [['2025-03-01', '2025-03-30'], ['2026-02-18', '2026-03-20'], ['2027-02-08', '2027-03-10']].map(h => h.map(D));
// how busy a day is: Eid clothes sell a little more in early Ramadan and most in its last two weeks
const rush = (t, a, b) => { for (const [r, e] of HOLY) { if (t >= r && t < e - 14 * DAY) return a; if (t >= e - 14 * DAY && t < e) return b; } return 1; };
const P = [
  { id: 'kaftan', name: 'Embroidered kaftan', day: 1.5, a: 1.5, b: 3.2, cost: 520, price: 950, seed: 5 },
  { id: 'abaya', name: 'Black abaya', day: 1.9, a: 1.3, b: 2.1, cost: 430, price: 790, seed: 6 },
  { id: 'tee', name: 'Cotton tee', day: 2.6, a: 1, b: 1.3, cost: 140, price: 320, seed: 7 },
  { id: 'lipgloss', name: 'Lip gloss', day: 3.1, a: 1, b: 1.6, cost: 65, price: 150, seed: 8 },
];
const daily = p => { const r = mulberry(p.seed), o = {}; for (let t = D('2024-12-01'); t <= EID; t += DAY) { const l = p.day * rush(t, p.a, p.b); let k = 0, q = Math.exp(-l), s = q, x = r(); while (x > s) { k++; q *= l / k; s += q; } o[iso(t)] = k; } return o; };
const sales = Object.fromEntries(P.map(p => [p.id, daily(p)]));
const month = (p, y, m) => { let s = 0; for (let t = Date.UTC(y, m - 1, 1); t < Date.UTC(y, m, 1); t += DAY) s += sales[p.id][iso(t)] || 0; return s; };
const LT = 21, START = { kaftan: 38, abaya: 75, tee: 120, lipgloss: 150 };
const shop = (t, on, way) => { // what the owner would have typed on day t
  let y = new Date(t).getUTCFullYear(), m = new Date(t).getUTCMonth(); if (!m) { m = 12; y--; } const ws = Engine.blankWorkspace(); Object.assign(ws.settings, { lastMonth: m, orderCost: 350, holdRate: 25 });
  ws.suppliers = [{ id: 'mahalla', name: 'Mahalla workshop', lt: LT, ltv: 3, moq: 0, pack: 1, terms: '', depositPct: 0, balanceDays: 0 }];
  ws.products = P.map(p => { const h = []; for (let i = 35; i >= 0; i--) { let yy = y, mm = m - i; while (mm < 1) { mm += 12; yy--; } h.push(yy < 2025 && !(yy === 2024 && mm === 12) ? null : month(p, yy, mm)); } return { id: p.id, name: p.name, supplierId: 'mahalla', profileId: 'flat', sales: h.slice(24), older: h.slice(0, 24), cost: p.cost, price: p.price, onHand: on[p.id], onOrder: way[p.id], sl: 95, altSuppliers: [], fcHist: [] }; });
  return Engine.compute(Engine.sanitize(ws, LIMITS, t).ws, t);
};
function run(policy) { const on = { ...START }, way = { kaftan: 0, abaya: 0, tee: 0, lipgloss: 0 }, pipe = [], log = [], lost = {}, line = {}, sold = {}; P.forEach(p => { lost[p.id] = 0; sold[p.id] = 0; line[p.id] = []; });
  let first = null;
  for (let t = TODAY, d = 0; t < EID; t += DAY, d++) {
    pipe.filter(o => o.due === t).forEach(o => { on[o.id] += o.q; way[o.id] -= o.q; });
    if (policy === 'app' && d % 7 === 0) { const r = shop(t, on, way); if (!first) first = r; r.rows.forEach(x => { if (x.qty > 0 && ['CRITICAL', 'ORDER', 'JOIN'].includes(x.decision)) { pipe.push({ id: x.id, q: x.qty, due: t + LT * DAY }); way[x.id] += x.qty; log.push({ on: iso(t), id: x.id, q: x.qty, v: x.decision }); } }); }
    if (policy === 'last' && (d === 0 || new Date(t).getUTCDate() === 1)) P.forEach(p => { const dt = new Date(t), q = month(p, dt.getUTCMonth() ? dt.getUTCFullYear() : dt.getUTCFullYear() - 1, dt.getUTCMonth() || 12); if (d === 0 || true) { pipe.push({ id: p.id, q, due: t + LT * DAY }); way[p.id] += q; log.push({ on: iso(t), id: p.id, q }); } });
    P.forEach(p => { const w = sales[p.id][iso(t)], s = Math.min(w, on[p.id]); on[p.id] -= s; sold[p.id] += s; lost[p.id] += w - s; line[p.id].push(on[p.id]); });
  }
  return { log, lost, sold, line, end: on, first };
}
const A = run('app'), B = run('last'), k = A.first.rows.find(x => x.id === 'kaftan');
console.log('today', A.first.rows.map(x => [x.name, x.decision, x.qty, x.onHand, 'rop ' + x.rop, 'fc ' + x.fc12.slice(0, 4).map(Math.round).join('/'), 'rush ' + x.ramadanLift].join(' ')).join('\n      '));
for (const [n, R] of [['app', A], ['last month', B]]) { console.log(n, 'orders', JSON.stringify(R.log.filter(l => l.id === 'kaftan')), 'kaftan lost', R.lost.kaftan, 'sold', R.sold.kaftan, 'end', R.end.kaftan, '| shop lost units', JSON.stringify(R.lost), 'lost sales EGP', P.reduce((s, p) => s + R.lost[p.id] * p.price, 0), 'end stock EGP', P.reduce((s, p) => s + R.end[p.id] * p.cost, 0)); console.log('   ', R.line.kaftan.filter((_, i) => i % 3 === 0).join(' ')); }
for (const m of [[2025, 1], [2025, 2], [2025, 3], [2025, 4], [2026, 1], [2026, 2], [2026, 3], [2026, 11]]) process.stdout.write(m.join('-') + ':' + month(P[0], ...m) + ' '); console.log();
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ app: A.line.kaftan, last: B.line.kaftan, appLog: A.log, lastLog: B.log, lost: [A.lost, B.lost], sold: [A.sold, B.sold], fc: k.fc12, hist: k }));
