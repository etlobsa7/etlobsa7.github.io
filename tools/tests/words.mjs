// words.mjs <repo> [output folder] : every word a customer can read, English and Arabic side by side, and a check that
// the two languages match. Fails when a text exists in only one language, when a {placeholder} or a number is in one
// language and not in the other, or on a long dash. With an output folder it also writes site.txt and app.txt to read.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const root = process.argv[2], out = process.argv[3], bad = [];
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
/** The object written after `mark` in a page, read by running just that piece of it. */
const obj = (src, mark) => { const i = src.indexOf(mark); if (i < 0) throw new Error('not found: ' + mark);
  for (let e = src.indexOf('\n};', i); e > 0; e = src.indexOf('\n};', e + 3)) { try { return vm.runInNewContext('(' + src.slice(i + mark.length, e + 2) + ')'); } catch (x) { if (!(x instanceof SyntaxError)) throw x; } }
  throw new Error('cannot read ' + mark); };
const latin = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٬/g, ',').replace(/٫/g, '.');
const plain = s => latin(String(s)).replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;|&#\d+;/g, ' ');
// Numbers written as words count as numbers. 1 and 2 are left out: Arabic says them inside the word itself (يوم، يومين).
const WORDS = [[3, 'three|third', 'تلات|تلاتة|التلات|تالت|التالت|التالتة'], [4, 'four|fourth', 'أربع|أربعة|الأربعة|الرابع'], [5, 'five', 'خمس|خمسة'], [6, 'six', 'ست|ستة'], [7, 'seven', 'سبع|سبعة'], [8, 'eight', 'تمن(?= شهور)|تمانية'], [9, 'nine', 'تسع|تسعة'],
  [10, 'ten|tenth', 'عشر|العشر|عشرة'], [12, 'twelve', 'اتناشر'], [14, 'fourteen', 'أربعتاشر'], [15, 'fifteen', 'خمستاشر|ربع ساعة'], [30, 'half an hour', 'نص ساعة']];
const nums = s => { let x = plain(s).replace(/Etlob Sa7|\{\w+\}/g, ' ');
  for (const [n, en, ar] of WORDS) x = x.replace(new RegExp('\\b(?:' + en + ')\\b', 'gi'), ' ' + n + ' ').replace(new RegExp('(?<![\\u0620-\\u065F])(?:و)?(?:' + ar + ')(?![\\u0620-\\u065F])', 'g'), ' ' + n + ' ');
  return [...new Set((x.match(/\d[\d,.]*\d|\d/g) || []).map(v => v.replace(/,/g, '')))].filter(v => v !== '1' && v !== '2').sort().join(' '); };
// Same meaning, said without the number in one language: "perfectly" is 100%, "quarterly" is every 3 months.
const FINE = ['site lg_privacy_22', 'app pol.CY'];
const holes = s => [...new Set(String(s).match(/\{\w+\}/g) || [])].sort().join(' ');
const site = read('index.html'), app = read('app/index.html');
const EN = obj(site, 'var SITE_EN = '), AR = obj(site, 'var SITE_AR = '), T = obj(app, 'const T = ');
const order = [...new Set([...site.matchAll(/data-t(?:-html)?="([^"]+)"/g)].map(m => m[1]))];
const keys = [...order, ...Object.keys(EN).filter(k => !order.includes(k))];
const sets = { site: [EN, AR, keys], app: [T.en, T.ar, Object.keys(T.en)] };
for (const [name, [en, ar, ks]] of Object.entries(sets)) {
  for (const k of new Set([...ks, ...Object.keys(ar)])) {
    if (en[k] == null || ar[k] == null) { if (en[k] != null || !/\.(one|two|few|many)$/.test(k)) bad.push(`${name} ${k}: only in ${en[k] == null ? 'Arabic' : 'English'}`); continue; }
    if (nums(en[k]) !== nums(ar[k]) && !FINE.includes(name + ' ' + k)) bad.push(`${name} ${k}: numbers differ [${nums(en[k])}] [${nums(ar[k])}]`);
    if (holes(en[k]) !== holes(ar[k])) bad.push(`${name} ${k}: placeholders differ ${holes(en[k])} | ${holes(ar[k])}`);
    for (const s of [en[k], ar[k]]) if (/[—–]/.test(s)) bad.push(`${name} ${k}: long dash`);
  }
  if (out) fs.writeFileSync(path.join(out, name + '.txt'), ks.map(k => `## ${k}${name === 'site' && !order.includes(k) ? ' (from code)' : ''}\n${en[k]}\n${ar[k]}`).join('\n') + '\n');
}
bad.forEach(x => console.log(x)); console.log(`${keys.length} website texts and ${Object.keys(T.en).length} app texts read, ${bad.length} to look at`); process.exit(bad.length ? 1 : 0);
