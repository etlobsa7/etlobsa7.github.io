// Untagged products with noisy sales: does the engine find a Ramadan lift when there is one, and stay quiet when there is none?
// The demand here is made day by day with shapes the engine does not know (its own guess is a flat 33-day lift).
import { mulberry, LIMITS } from './sim.mjs';
const { Engine } = await import(process.env.ENGINE); const DAY = 864e5, PROF = process.env.PROF || 'flat', MON = +(process.env.MON || 24);
const HOLY = [['2023-03-23', '2023-04-21'], ['2024-03-11', '2024-04-10'], ['2025-03-01', '2025-03-30'], ['2026-02-18', '2026-03-20'], ['2027-02-08', '2027-03-10'], ['2028-01-28', '2028-02-26'], ['2029-01-16', '2029-02-14']].map(h => h.map(x => Date.parse(x)));
const cal = { flat: Array(12).fill(1), winter: [1.55, 1.35, 1, .7, .5, .4, .4, .55, .9, 1.25, 1.6, 1.8], summer: [.45, .5, .85, 1.6, 2.05, 1.85, 1.15, .6, .4, .35, .4, .75], spring: [.8, 1.1, 1.7, 1.8, 1.2, .9, .8, .8, .8, .8, .8, .9], school: [.8, .9, .7, .6, .5, .5, .8, 1.6, 2.4, 1.7, .7, .8] };
// [calendar season, lift before Ramadan (10 days), lift in first half, lift in the second half]
const KINDS = { 'gifts, last two weeks': ['flat', 1, 2.1, 3.4], 'food, before and early': ['flat', 2.2, 1.9, 1.3], 'mild lift': ['flat', 1, 1.4, 1.7], 'winter clothes + Eid': ['winter', 1, 1.3, 2.4], 'summer clothes + Eid': ['summer', 1, 1.3, 2.4], 'quiet in Ramadan': ['flat', 1, .7, .7], 'no Ramadan: flat': ['flat', 1, 1, 1], 'no Ramadan: winter': ['winter', 1, 1, 1], 'no Ramadan: summer': ['summer', 1, 1, 1], 'no Ramadan: spring peak': ['spring', 1, 1, 1], 'no Ramadan: school': ['school', 1, 1, 1] };
const pois = (l, r) => { if (l > 60) { let u = 0; for (let i = 0; i < 12; i++) u += r(); return Math.max(0, Math.round(l + (u - 6) * Math.sqrt(l))); } let k = 0, p = Math.exp(-l), s = p, x = r(); while (x > s && k < 400) { k++; p *= l / k; s += p; } return k; };
const gauss = r => { let u = 0; for (let i = 0; i < 12; i++) u += r(); return u - 6; };
const out = {}, N = +(process.env.N || 40), SIG = +(process.env.SIG || .15);
for (const [name, [c, a, b, d]] of Object.entries(KINDS)) {
  const m = { eR: 0, aR: 0, e12: 0, a12: 0, on: 0, n: 0, e3: 0, a3: 0 }, r = mulberry(11);
  const RUSHY = +(process.env.MATES || 0);
  for (const y0 of [2025, 2026, 2027]) for (const lm of [2, 5, 8, 11, 12]) for (let p = 0; p < N; p++) {
    const base = 15 + 150 * r() * r(), tr = 1 + (r() - .4) * .3, w = {};
    const mean = (y, mo) => { const n = new Date(Date.UTC(y, mo, 0)).getUTCDate(); let s = 0; for (let q = 1; q <= n; q++) { const t = Date.UTC(y, mo - 1, q); let k = 1; for (const h of HOLY) { const dd = (t - h[0]) / DAY, half = (h[1] - h[0]) / DAY / 2; if (dd >= -10 && dd < 0) k = a; else if (dd >= 0 && dd < half) k = b; else if (dd >= half && t < h[1] + 2 * DAY) k = d; } s += k; } return base * n / 30 * cal[c][mo - 1] * s / n * Math.pow(tr, (y - y0) + (mo - lm) / 12); };
    const share = (y, mo) => { const n = new Date(Date.UTC(y, mo, 0)).getUTCDate(); let s = 0; for (let q = 1; q <= n; q++) { const t = Date.UTC(y, mo - 1, q); if (HOLY.some(h => t >= h[0] - 10 * DAY && t < h[1])) s++; } return s / n; };
    const at = i => { let y = y0, mo = lm + i; while (mo < 1) { mo += 12; y--; } while (mo > 12) { mo -= 12; y++; } return [y, mo]; };
    const h = []; for (let i = -35; i <= 0; i++) { const [y, mo] = at(i); h.push(i <= -MON ? null : pois(mean(y, mo) * Math.exp(SIG * gauss(r) - SIG * SIG / 2), r)); }
    const ws = Engine.blankWorkspace(); ws.settings.lastMonth = lm; ws.suppliers = [{ id: 's', name: 's', lt: 21, ltv: 3, moq: 0, pack: 1, terms: '', depositPct: 0, balanceDays: 0 }];
    ws.products = [{ id: 'p', name: 'p', supplierId: 's', profileId: PROF, sales: h.slice(24), older: h.slice(0, 24), cost: 10, price: 20, onHand: 50, onOrder: 0, sl: 95, altSuppliers: [], fcHist: [] }];
    const [ny, nm] = at(1), now = Date.UTC(ny, nm - 1, 10), res = Engine.compute(Engine.sanitize(ws, LIMITS, now).ws, now).rows[0];
    res.fc12.forEach((f, i) => { const [y, mo] = at(i + 1), tru = mean(y, mo), e = Math.abs(f - tru); m.e12 += e; m.a12 += tru; if (i < 3) { m.e3 += e; m.a3 += tru; } if (share(y, mo) > .3) { m.eR += e; m.aR += tru; } });
    m.n++; if (res.ramadanLift > 0) m.on++;
  }
  out[name] = [100 * (1 - m.eR / m.aR), 100 * (1 - m.e3 / m.a3), 100 * (1 - m.e12 / m.a12), 100 * m.on / m.n];
}
console.log(process.env.LABEL || '', process.env.FX || ''); for (const [k, v] of Object.entries(out)) console.log('  ' + k.padEnd(26), 'Ramadan months ' + v[0].toFixed(1), ' next 3 ' + v[1].toFixed(1), ' year ' + v[2].toFixed(1), ' lift found in ' + v[3].toFixed(0) + '%');
