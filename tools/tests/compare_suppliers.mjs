// Compare suppliers, the owner's question: "should THIS product come from the other supplier?"
// One product at a time is moved to a second supplier (its own price, delivery time, minimum and cartons) and the whole
// shop is played for the real year, with and without the move, on the same days and the same random delays.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { loadStore, pickProducts, replay, SUPPLIERS, LINE, mulberry } from './sim.mjs';
const [dir, seed = '2015', per = '10', runs = '2', kind = 'alike'] = process.argv.slice(2), sum = a => a.reduce((x, y) => x + y, 0);
if (isMainThread) {
  const jobs = []; for (const st of (process.env.ST || 'CA_1,CA_2,CA_3,CA_4,TX_1,TX_2,TX_3,WI_1,WI_2,WI_3').split(',')) for (const y of [2014, 2015]) jobs.push([st, y]);
  const E = []; let i = 0; const next = w => i < jobs.length ? w.postMessage(jobs[i++]) : w.terminate();
  await Promise.all([1, 2, 3, 4].map(() => new Promise(res => { const w = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) }); w.on('message', m => { m && E.push(...m); next(w); }); w.on('exit', res); w.on('error', e => { console.error(e); res(); }); })));
  if (process.env.OUT) (await import('node:fs')).writeFileSync(process.env.OUT, JSON.stringify(E));
  const near = e => Math.abs(e.real) < .01 * e.base, q = E.filter(e => !near(e)), share = f => +(100 * q.filter(f).length / q.length).toFixed(1), best = sum(E.map(e => Math.max(0, e.real)));
  console.log(JSON.stringify({ products: E.length, tooCloseToCall: E.length - q.length, right: share(e => (e.est > 0) === (e.real > 0)), byPriceAlone: share(e => (e.f < 1) === (e.real > 0)),
    savedOfPossible: +(100 * sum(E.map(e => e.est > 0 ? e.real : 0)) / best).toFixed(1), savedByPriceAlone: +(100 * sum(E.map(e => e.f < 1 ? e.real : 0)) / best).toFixed(1), estimateMinusReal: +(sum(E.map(e => e.est - e.real)) / E.length).toFixed(1) }));
} else {
  const { Engine } = await import(process.env.ENGINE);
  parentPort.on('message', ([st, y]) => {
    const d = loadStore(dir, st), pk = pickProducts(d, y, 40, +seed), r = mulberry(y * 31 + st.charCodeAt(3) * 7 + st.charCodeAt(0) + +seed), out = [];
    /* "import": the other supplier is cheaper but slower and later, with a big minimum and big cartons */
    SUPPLIERS.length = 3; if (kind === 'import') SUPPLIERS.push({ ...SUPPLIERS[2], id: 'imp', name: 'Importer', lt: 25 + Math.floor(r() * 30), ltv: 4 + Math.floor(r() * 9), moq: Math.round(20 * Math.pow(12, r())), pack: [6, 12, 24][Math.floor(r() * 3)] });
    const alt = pk.picked.map((_, i) => kind === 'import' ? { s: 'imp', f: .84 + .16 * r() } : { s: SUPPLIERS[(i + 1 + Math.floor(r() * 2)) % 3].id, f: .90 + .2 * r() }), c0 = p => Math.round(p * 55) / 100, c1 = (i, p) => Math.round(p * 55 * alt[i].f) / 100;
    let first = null;
    const play = (o) => [...Array(+runs)].map((_, k) => replay({ ...Engine, compute: (w, t) => { const q = Engine.compute(w, t); first = first || q; return q; } }, d, { year: y, run: k + 1, products: pk.picked, ...o }));
    const cost = (z, i) => { const p = z.perProduct[i]; return p.served * p.cost + p.stockValue * .25 + p.lost * (p.price - p.cost) + 20 * (z.orders + LINE * z.lines); };
    const A = play({ altOf: (i, p) => [{ supplierId: alt[i].s, cost: c1(i, p) }] }), rows = first.rows;
    const step = Math.max(1, Math.floor(40 / +per));
    for (let j = 0; j < 40; j += step) {
      const cmp = rows[j].compare; if (cmp.length < 2) continue;
      const B = play({ supOf: i => i === j ? alt[i].s : undefined, costOf: (i, p) => i === j ? c1(i, p) : c0(p) });
      const real = sum(A.map(z => cost(z, j))) / A.length - sum(B.map(z => cost(z, j))) / B.length, cur = cmp.find(x => x.current), al = cmp.find(x => !x.current);
      out.push({ st, y, j, f: alt[j].f, base: cur.total, est: cur.total - al.total, real, lt: [cur.lt, al.lt], annual: rows[j].annual, price: cur.cost - al.cost, aic: [cur.aic, al.aic], runReal: real - A[0].perProduct[j].served * (cur.cost - al.cost) });
    }
    parentPort.postMessage(out);
  });
  parentPort.postMessage(null);
}
