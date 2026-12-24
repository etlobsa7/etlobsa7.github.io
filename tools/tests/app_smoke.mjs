// Opens every app page for each plan, in English and Arabic, on desktop and a phone; fails on any script error,
// sideways scroll or missing text key. Usage: ENGINE=/path/engine.js node app_smoke.mjs <repo dir> [shots dir]
import { serve, launch, openApp, goTab } from './rig.mjs';
const { Engine } = await import(process.env.ENGINE);
const [root, shots] = [process.argv[2], process.argv[3]];
const TABS = ['dash', 'plan', 'orders', 'demand', 'trends', 'incoming', 'score', 'dead', 'cash', 'accuracy', 'health', 'products', 'suppliers', 'ordered', 'seasons', 'settings', 'start', 'walk'];
const s = serve(root), b = await launch(); let pass = 0, fail = 0; const bad = [];
const ok = (c, name) => { if (c) pass++; else { fail++; bad.push(name); } };
// every plan, language and width is its own browser window; four run at a time
const COMBOS = ['store', 'pro', 'basic'].flatMap(plan => ['en', 'ar'].flatMap(lang => [1280, 390].map(width => ({ plan, lang, width })))).filter(c => c.plan === 'store' || c.width === 1280 || c.lang === 'ar');
async function check({ plan, lang, width }) {
  const { page, errors, ctx } = await openApp(b, s.url, Engine, { plan, lang, width });
  for (const tab of TABS) {
    await goTab(page, tab);
    const m = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, txt: document.querySelector('#view') ? document.querySelector('#view').innerText : '', dir: document.documentElement.dir }));
    const id = `${plan} ${lang} ${width} ${tab}`;
    ok(m.txt.length > 20, id + ' renders'); ok(m.over <= 1, id + ' no sideways scroll (' + m.over + ')');
    ok(!/\b[a-z]+\.[a-zA-Z0-9]+\b(?=\s|$)/.test(m.txt.split('\n').filter(l => /^[a-z]{2,8}\.[a-zA-Z0-9.]+$/.test(l.trim())).join(' ')), id + ' no raw text keys');
    ok(!/NaN|undefined|Infinity/.test(m.txt), id + ' no NaN/undefined');
    if (shots && plan === 'store' && ['dash', 'orders', 'products', 'settings', 'trends'].includes(tab)) await page.screenshot({ path: `${shots}/app_${lang}_${width}_${tab}.png` });
  }
  ok((lang === 'ar') === (await page.evaluate(() => document.documentElement.dir === 'rtl')), `${plan} ${lang} direction`);
  ok(errors.length === 0, `${plan} ${lang} ${width} no script errors: ${errors.slice(0, 2).join(' / ')}`);
  await ctx.close();
}
await Promise.all([0, 1, 2, 3].map(async () => { while (COMBOS.length) await check(COMBOS.shift()); }));
// Sunday summary: locked on Basic, switchable on Pro
for (const plan of ['basic', 'pro']) {
  const { page, state, ctx } = await openApp(b, s.url, Engine, { plan });
  await goTab(page, 'settings');
  const sw = page.locator('input[data-act="digestToggle"]');
  ok(await sw.count() === 1, plan + ' Sunday switch shown');
  if (plan === 'basic') { ok(await sw.isDisabled(), 'basic Sunday switch locked'); ok(!(await sw.isChecked()), 'basic Sunday switch off'); ok(await page.locator('#emails a[data-act="billOpen"]').count() === 1, 'basic Sunday upgrade link'); }
  else { ok(await sw.isChecked(), 'pro Sunday switch on'); await sw.uncheck(); await page.waitForTimeout(300); ok(state.digestOff === true, 'pro Sunday switch turns off on the server'); }
  await ctx.close();
}
// Your data: spreadsheet, backup, and putting a backup back
{
  const { page, state, ctx } = await openApp(b, s.url, Engine, { plan: 'pro', lang: 'ar' });
  await goTab(page, 'settings');
  const grab = async act => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(`#yourdata [data-act="${act}"]`)]); const f = await d.path(); return { name: d.suggestedFilename(), text: (await import('fs')).readFileSync(f, 'utf8') }; };
  const csv = await grab('dataCsv'), rows = csv.text.replace(/^﻿/, '').split('\r\n');
  ok(/^etlob-sa7-products-\d{4}-\d\d-\d\d\.csv$/.test(csv.name), 'csv file name'); ok(csv.text.charCodeAt(0) === 0xfeff, 'csv opens in Excel with Arabic (BOM)');
  ok(rows.length === state.ws.products.length + 1, 'csv has one row per product'); ok(rows[0].split(',').length === 22 && rows.every(r => r.split(',').length >= 22), 'csv has 22 columns'); ok(rows[1].includes('Wool scarf'), 'csv has product names');
  const bk = await grab('dataBackup'), j = JSON.parse(bk.text);
  ok(j.app === 'etlob-sa7' && j.ws.products.length === state.ws.products.length, 'backup holds the whole shop');
  const before = state.ws.products.length;
  state.ws.products = state.ws.products.slice(0, 2); state.rev++; await page.reload(); await page.waitForTimeout(900); await goTab(page, 'settings');
  ok(state.ws.products.length === 2, 'shop changed after the backup');
  const fs = await import('fs'), tmp = (await import('os')).tmpdir() + '/es7-backup.json'; fs.writeFileSync(tmp, bk.text);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#yourdata [data-act="dataRestore"]')]); await chooser.setFiles(tmp);
  await page.waitForTimeout(400); await page.locator('.dialog [data-r="1"]').click(); await page.waitForTimeout(1500);
  ok(state.ws.products.length === before, 'restore puts every product back (' + state.ws.products.length + ' of ' + before + ')');
  fs.writeFileSync(tmp, '{"hello":1}'); const [c2] = await Promise.all([page.waitForEvent('filechooser'), page.click('#yourdata [data-act="dataRestore"]')]); await c2.setFiles(tmp); await page.waitForTimeout(500);
  ok(state.ws.products.length === before, 'a wrong file changes nothing');
  await ctx.close();
}
// Compare suppliers: one clear winner is named; two suppliers that cost nearly the same are called equal; switching works
for (const lang of ['en', 'ar']) {
  const ws = Engine.sampleWorkspace(new Date()), p = ws.products[0], cur = ws.suppliers.find(x => x.id === p.supplierId);
  ws.suppliers.push({ ...cur, id: 'twin', name: 'Twin Mills' }, { ...cur, id: 'dear', name: 'Dear Mills' }); p.altSuppliers = [{ supplierId: 'dear', cost: Math.round(p.cost * 1.4) }];
  const { page, state, ctx } = await openApp(b, s.url, Engine, { plan: 'pro', lang, ws });
  const look = () => page.evaluate(() => { const d = document.querySelector('#overlay .dialog'); return { win: d.innerText.includes(t('cmp.cheapest')), near: [...d.querySelectorAll('.tag')].filter(e => e.textContent === t('cmp.near')).length, help: d.innerText.includes(t('cmp.nearH')), rows: d.querySelectorAll('tbody tr').length, first: d.querySelector('tbody tr').innerText.includes(t('cmp.current')) }; });
  await page.evaluate(id => { CMP_STATE.productId = id; renderCompare(); }, p.id);
  let r = await look(); ok(r.rows === 2 && r.win && r.first && !r.near && !r.help, lang + ' a 40% dearer supplier loses to the current one');
  await page.click('#overlay [data-act="removeAltSupplier"]'); await page.waitForTimeout(900); r = await look(); ok(r.rows === 1, lang + ' a compared supplier can be removed');
  const add = async cost => { await page.selectOption('#cmp-sup', 'twin'); await page.fill('#cmp-cost', String(cost)); await page.click('#overlay [data-act="addAltSupplier"]'); await page.waitForTimeout(900); };
  await add(p.cost); r = await look(); ok(r.win && r.first, lang + ' a second supplier with only one product costs its own deliveries, so the same price loses');
  const even = await page.evaluate(id => { const w = rowById(id), c = w.compare.find(x => x.current), o = w.compare.find(x => !x.current); return Math.round((o.cost - (o.total - c.total) / w.annual) * 100) / 100; }, p.id);
  await page.click('#overlay [data-act="removeAltSupplier"]'); await page.waitForTimeout(900); await add(even);
  r = await look(); ok(r.rows === 2 && !r.win && r.near === 2 && r.help, lang + ' two suppliers under 2% apart are called nearly equal ' + JSON.stringify(r));
  await page.click('#overlay [data-act="useSupplier"]'); await page.waitForTimeout(900);
  ok(state.ws.products[0].supplierId === 'twin' && state.ws.products[0].altSuppliers.some(a => a.supplierId === cur.id), lang + ' switching supplier is saved and keeps the old one to compare');
  await ctx.close();
}
console.log(`app smoke: ${pass} passed, ${fail} failed`); bad.slice(0, 25).forEach(x => console.log('  FAIL', x));
await b.close(); s.close(); process.exit(fail ? 1 : 0);
