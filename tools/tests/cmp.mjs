import fs from 'fs'; const F = process.argv.slice(2).map(f => JSON.parse(fs.readFileSync(f)));
const K = ['fill','cycles','healthy','monthStore','monthStoreLastYear','monthProd','monthProdAvg3','yearForecast','revenue','cost','cover','reorderNear','reorderFar','overRight','risk','riskF','riskReal','leads','abc','xyzExact','direction','inside','deadFlags','deadRight','cashM1','cashQ','avgStockValue','lostProfit','totalCost'];
const raw = new Set(['riskF','riskReal','inside','deadFlags','deadRight','avgStockValue','lostProfit','totalCost']);
for (const k of K) console.log(k.padEnd(20), F.map(f => { const v = f.avg[k]; return (v == null ? '-' : raw.has(k) ? v.toFixed(1) : (100 * v).toFixed(1)).padStart(9); }).join(''));
