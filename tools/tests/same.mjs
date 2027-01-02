if (process.env.FX) globalThis.__FX = JSON.parse(process.env.FX);
// The compact engine that goes live must give exactly the answers of the readable one that was tested. Compares every
// result on thousands of shops that together reach every branch: 1 to 3 years of sales, products and whole shops that peak
// around Ramadan, every season tag, all plans' features, many different days, several suppliers, gaps and new products.
// Usage: node same.mjs <engine A> <engine B> [shops=1200]
import { mulberry, LIMITS } from './sim.mjs'; const [a, b, N = 1200] = process.argv.slice(2); const A = (await import(a)).Engine, B = (await import(b)).Engine;
const DAY = 86400000, RAM = { 2023: [2, 23], 2024: [2, 11], 2025: [2, 1], 2026: [1, 18], 2027: [1, 8] }; let bad = 0, shown = 0; const seen = {};
const nearRam = (y, m) => { const r = RAM[y] || [2, 1]; const s = Date.UTC(y, r[0], r[1]), a0 = Date.UTC(y, m, 1), b0 = Date.UTC(y, m + 1, 1); return Math.max(0, Math.min(b0, s + 32 * DAY) - Math.max(a0, s - 10 * DAY)) / (b0 - a0); };
for (let n = 0; n < +N; n++) {
  const r = mulberry(n * 7919 + 13), t = Date.UTC(2026, Math.floor(r() * 12), 1 + Math.floor(r() * 28)) + (r() < .3 ? 365 * DAY : 0), now = new Date(t), ws = A.blankWorkspace();
  const last = (now.getUTCMonth() + 11) % 12 + 1, shopRush = r() < .35 ? .5 + 2 * r() : 0, years = 1 + Math.floor(r() * 3), noise = .03 + .3 * r(), profs = A.sampleWorkspace().profiles.map(p => p.id);
  Object.assign(ws.settings, { orderCost: 5 + r() * 300, holdRate: 10 + r() * 30, lastMonth: r() < .9 ? last : 1 + Math.floor(r() * 12), budget: r() < .5 ? 500 + r() * 60000 : 0, shareDelivery: r() < .8 });
  ws.profiles = A.sampleWorkspace().profiles; ws.suppliers = [0, 1, 2, 3].slice(0, 1 + Math.floor(r() * 4)).map(i => ({ id: 's' + i, name: 'S' + i, lt: Math.floor(r() * 45), ltv: Math.floor(r() * 9), moq: Math.floor(r() * 30), pack: 1 + Math.floor(r() * 12), depositPct: 10 * Math.floor(r() * 6), balanceDays: Math.floor(r() * 60), terms: '' }));
  ws.products = Array.from({ length: 1 + Math.floor(r() * 25) }, (_, i) => { const base = Math.pow(10, .3 + 2.2 * r()), grow = 1 + (r() - .5) * .03, rush = shopRush || (r() < .3 ? .5 + 3 * r() : 0), seas = r() < .4 ? r() : 0, ph = r() * 12, len = Math.max(1, years * 12 - (r() < .3 ? Math.floor(r() * 11) : 0));
    const h = Array.from({ length: 36 }, (_, k) => { const back = 36 - k, d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)); if (back > len) return null; if (r() < .02) return null; return Math.max(0, Math.round(base * Math.pow(grow, k) * (1 + seas * Math.sin((d.getUTCMonth() + ph) / 12 * 6.283)) * (1 + rush * nearRam(d.getUTCFullYear(), d.getUTCMonth())) * (1 + noise * (r() + r() + r() - 1.5)))); });
    const cost = 1 + r() * 300; return { id: 'p' + i, name: 'P' + i, supplierId: 's' + Math.floor(r() * ws.suppliers.length), profileId: r() < .4 ? profs[Math.floor(r() * profs.length)] : 'flat', sales: h.slice(24), older: h.slice(0, 24), cost, price: cost * (1.05 + r()), onHand: Math.floor(r() * base * 4), onOrder: r() < .2 ? Math.floor(r() * base) : 0, sl: [90, 95, 98][Math.floor(r() * 3)], altSuppliers: r() < .3 && ws.suppliers.length > 1 ? [{ supplierId: 's0', cost: cost * (.8 + .4 * r()) }] : [], fcHist: [] }; });
  const go = E => { const s = E.sanitize(JSON.parse(JSON.stringify(ws)), LIMITS, t).ws, x = E.compute(s, t); return [s.products, x, E.proof(s, t), E.season(s, x, t)]; };
  const x = go(A), y = go(B); x[1].rows.forEach(q => { const k = (q.ramadanLift ? 'rush ' : '') + q.seasonSource + ' ' + years + 'y'; seen[k] = (seen[k] || 0) + 1; }); if (JSON.stringify(x) !== JSON.stringify(y)) { bad++; if (shown++ < 3) console.log('shop', n, 'differs', years, 'years, whole-shop rush', !!shopRush); }
}
console.log('products reached:', JSON.stringify(seen)); console.log('shops', N, 'different answers', bad); process.exit(bad ? 1 : 0);
