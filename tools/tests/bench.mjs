// Parallel bench: every store-year on 4 workers. Usage: ENGINE=.. node bench.mjs <data> <out.json> [runs] [seed] [kind] [years]
import { Worker, isMainThread, workerData, parentPort } from 'worker_threads';
import fs from 'fs'; import os from 'os';
const STORES = ['CA_1','CA_2','CA_3','CA_4','TX_1','TX_2','TX_3','WI_1','WI_2','WI_3'];
if (isMainThread) {
  const [dir, out, runs = '3', seed = '2015', kind = 'steady', years = '2014,2015'] = process.argv.slice(2);
  const jobs = STORES.map(s => ({ store: s, years: years.split(',').map(Number) })), R = [], t0 = Date.now();
  await Promise.all([...Array(Math.min(4, os.cpus().length))].map(() => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { dir, runs: +runs, seed: +seed, kind }, env: process.env });
    w.on('message', m => { if (m.r) R.push(...m.r); const j = jobs.shift(); if (j) w.postMessage(j); else w.postMessage(null); });
    w.on('error', no); w.on('exit', ok);
  })));
  R.sort((a, b) => (a.key < b.key ? -1 : 1));
  const avg = {}, worst = {}; Object.keys(R[0].avg).forEach(k => { const v = R.map(x => x.avg[k]).filter(x => typeof x === 'number'); avg[k] = v.reduce((a, b) => a + b, 0) / v.length; worst[k] = Math.min(...v); });
  const res = { seed: +seed, kind, runs: +runs, avg, worst, byKey: Object.fromEntries(R.map(x => [x.key, x.avg])) };
  fs.writeFileSync(out, JSON.stringify(res)); console.log(out.split('/').pop(), ((Date.now() - t0) / 1000).toFixed(0) + 's');
} else {
  const { loadStore, pickProducts, replay, score, mean } = await import('./sim.mjs'); const { Engine } = await import(process.env.ENGINE);
  const { dir, runs, seed, kind } = workerData, sum = a => a.reduce((x, y) => x + y, 0);
  const cashAcc = o => { const P = o.cashPlan, R = o.spendMonth, e = [0,0,0,0], a = [0,0,0,0]; P.forEach(p => { for (let j = 0; j < 3; j++) if (p.m + j < 12) { e[j] += Math.abs(p.spend[j] - R[p.m + j]); a[j] += R[p.m + j]; } if (p.m + 2 < 12) { const f = sum(p.spend), r = R[p.m] + R[p.m+1] + R[p.m+2]; e[3] += Math.abs(f - r); a[3] += r; } }); return e.map((x, j) => a[j] > 0 ? Math.max(0, 1 - x / a[j]) : null); };
  parentPort.on('message', j => {
    if (!j) process.exit(0);
    const d = loadStore(dir, j.store), r = [];
    for (const y of j.years) { const pk = pickProducts(d, y, 40, seed, kind), sc = [];
      for (let k = 1; k <= runs; k++) { const o = replay(Engine, d, { year: y, run: k, products: pk.picked }), c = cashAcc(o); sc.push({ ...score(o), cashM1: c[0], cashQ: c[3] }); }
      const avg = {}; Object.keys(sc[0]).forEach(k => { const v = sc.map(s => s[k]).filter(x => typeof x === 'number'); if (v.length) avg[k] = mean(v); }); r.push({ key: j.store + ':' + y, avg }); }
    parentPort.postMessage({ r });
  });
  parentPort.postMessage({});
}
