// Rebuilds the demo's pages from the real app: opens the app with the demo shop (demo_shop.mjs) on the Store plan
// and copies each page, in English and Arabic, into demo/index.html. The demo shell (texts, styles) is left alone,
// except the menu, which is copied from the app with the plan each paid page belongs to.
// The copy is made view-only: controls are taken out of the tab order and their actions removed, tables that
// scroll get a label, and the plan labels already on the demo's headings are carried over.
// Demo-only additions: Ordered stock as its own page, a supplier comparison under Products, a preview of the
// Sunday email under Settings, and a page listing every feature by plan (demo_copy.mjs).
// Usage: ENGINE=/path/engine.js SERVER=/path/index.ts node build_demo.mjs <repo dir> [--check]   (--check reports text differences only)
//        DEMO_DATE=2026-11-20 fixes the date the shop is built for (default: today).
import fs from 'fs';
import { serve, launch, openApp, goTab, PLANS } from './rig.mjs';
import { demoWorkspace } from './demo_shop.mjs';
import { plansPage, whyBlocks } from './demo_copy.mjs';
const { Engine } = await import(process.env.ENGINE);
const root = process.argv[2], check = process.argv.includes('--check'), file = root + '/demo/index.html';
const NOW = process.env.DEMO_DATE ? new Date(process.env.DEMO_DATE + 'T09:00:00Z') : new Date();
// a fixed date moves the engine's clock too, and the page's (now: NOW below), so every number belongs to the same day
if (process.env.DEMO_DATE) { const Real = Date, off = NOW - Real.now(); globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } }; }
let html = fs.readFileSync(file, 'utf8');

// page order in the demo; 'plans' is the demo's own page
const ORDER = ['dash', 'plan', 'orders', 'demand', 'trends', 'incoming', 'score', 'dead', 'cash', 'accuracy', 'health', 'products', 'ordered', 'suppliers', 'seasons', 'settings', 'plans'];
const secRe = (lang, v) => new RegExp('<section class="view demo-view" data-lang="' + lang + '" data-v="' + v + '" data-title="[^"]*" hidden>.*?</section>');
function ensure(lang, v, title) {         // adds an empty page after the one before it, if the demo lacks it
  if (secRe(lang, v).test(html)) return;
  const at = ORDER.indexOf(v); let prev = null;
  for (let i = at - 1; i >= 0 && !prev; i--) { const m = html.match(secRe(lang, ORDER[i])); if (m) prev = m[0]; }
  const sec = '<section class="view demo-view" data-lang="' + lang + '" data-v="' + v + '" data-title="' + title + '" hidden></section>';
  html = prev ? html.replace(prev, () => prev + '\n' + sec) : html.replace('<div class="demo-end">', () => sec + '\n    <div class="demo-end">');
}

// The Sunday email: the server's own digestMail function, taken from its source, so the words are always the live ones
if (!process.env.SERVER) throw new Error('SERVER=/path/index.ts is needed (the source of the supabase function "app")');
const src = fs.readFileSync(process.env.SERVER, 'utf8'), cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not in the server source: ' + a); return src.slice(i, j); };
const digestMail = new Function('escH', 'APP_URL', 'box', cut('const day = (iso, ar)', 'function digestMail') + cut('function digestMail', '/* ----------------') + '\nreturn digestMail;')(
  v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), '#', h => h);
const LIM = PLANS.store;
function sundayMail(res, ws, ar) {
  const h = digestMail(res, ws, LIM, ar, '#')
    .replace(/<a href="#" style="background[^"]*">(.*?)<\/a>/, '<span class="btn primary small" aria-hidden="true">$1</span>')
    .replace(/<a href="#"[^>]*>(.*?)<\/a>/g, '<u>$1</u>')
    .replace(/<p style="font-size:13px[^"]*">/g, '<p class="small muted">').replace(/ style="[^"]*"/g, '');
  const T = ar
    ? { h: 'ملخص يوم الأحد', p: 'ده الإيميل اللي بيوصلك كل يوم أحد الصبح، معمول من بيانات المحل التجريبي.', from: 'من', subj: 'الموضوع', s: 'محلك الأسبوع ده: Etlob Sa7' }
    : { h: 'Sunday summary email', p: 'This is the email that arrives every Sunday morning, made from the sample shop\'s data.', from: 'From', subj: 'Subject', s: 'Etlob Sa7: your shop this week' };
  return '<div class="section demo-mail"><h2>' + T.h + '<span class="plantag">Pro</span></h2><p class="small muted">' + T.p + '</p>' +
    '<div class="mail"' + (ar ? ' dir="rtl"' : '') + '><div class="mail-head"><span><b>' + T.from + ':</b> Etlob Sa7</span><span><b>' + T.subj + ':</b> ' + T.s + '</span></div><div class="mail-body">' + h + '</div></div></div>';
}

const s = serve(root), b = await launch(); let changed = 0, n = 0;
const ws = demoWorkspace(Engine, NOW);
for (const lang of ['en', 'ar']) {
  const { page, ctx, errors } = await openApp(b, s.url, Engine, { plan: 'store', lang, width: 1280, still: true, now: process.env.DEMO_DATE ? NOW : null, ws: JSON.parse(JSON.stringify(ws)) });
  // titles for pages the demo may not have yet, and the menu counts
  const meta = await page.evaluate(() => {
    const nav = document.querySelector('#nav').cloneNode(true), need = { score: 'Pro', cash: 'Pro', trends: 'Store', dead: 'Store' };
    nav.querySelectorAll('.nav-sub,.nav-help').forEach(e => e.remove());                                 // the demo has no help pages
    nav.querySelectorAll('[data-tab]').forEach(b => {
      const id = b.dataset.tab, lbl = b.querySelector('.lbl'); lbl.querySelectorAll('.plantag').forEach(e => e.remove());
      if (need[id]) lbl.insertAdjacentHTML('beforeend', '<span class="plantag' + (need[id] === 'Store' ? ' store' : '') + '">' + need[id] + '</span>');
      ['data-act', 'data-tab', 'aria-current'].forEach(a => b.removeAttribute(a)); b.setAttribute('data-v', id);
    });
    return { titles: { ordered: t('nav.ordered') }, nav: nav.innerHTML };
  });
  ensure(lang, 'ordered', meta.titles.ordered);
  ensure(lang, 'plans', lang === 'ar' ? 'كل المميزات حسب الباقة' : 'Every feature, by plan');
  html = html.replace(new RegExp('(<nav class="nav" data-lang="' + lang + '"[^>]*>)[\\s\\S]*?(</nav>)'), (all, a, z) => a + meta.nav + z);
  const re = new RegExp('(<section class="view demo-view" data-lang="' + lang + '" data-v="([a-z]+)" data-title=")([^"]*)(" hidden>)(.*?)(</section>)', 'g');
  for (const m of [...html.matchAll(re)]) {
    let extra = '';
    if (m[2] === 'plans') { extra = null; }
    else {
      await goTab(page, m[2]);
      await page.evaluate(async () => { for (let y = 0; y <= document.documentElement.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } scrollTo(0, 0); });
      await page.waitForTimeout(250);
    }
    if (m[2] === 'products') {
      // the comparison the app opens from "Compare suppliers", for the product that has a second supplier
      extra = await page.evaluate(() => {
        const p = S.ws.products.find(x => (x.altSuppliers || []).length); if (!p) return '';
        CMP_STATE.productId = p.id; renderCompare();
        const d = document.querySelector('#overlay .dialog').cloneNode(true);
        document.querySelector('#overlay').hidden = true; document.querySelector('#overlay').innerHTML = ''; CMP_STATE.productId = null;
        d.querySelectorAll('.cmp-add,.actions').forEach(e => e.remove());
        d.querySelectorAll('button').forEach(e => { if (e.dataset.act === 'removeAltSupplier') e.closest('div').remove(); });
        [...d.querySelectorAll('p')].filter(e => e.textContent === t('cmp.addHelp') || e.textContent === t('cmp.allUsed')).forEach(e => e.remove());
        const h = d.querySelector('h2'); h.insertAdjacentHTML('beforeend', '<span class="plantag">Pro</span>');
        return '<div class="section demo-compare">' + d.innerHTML + '</div>';
      });
    }
    if (m[2] === 'settings') extra = sundayMail(...await page.evaluate(() => [S.res, S.ws]), lang === 'ar');
    let got;
    if (extra === null) {
      const inner = plansPage(lang);
      got = { inner, text: inner, oldText: m[5], tags: 0, oldTags: 0 };
    } else got = await page.evaluate(([old, title, extra]) => {
      const v = document.querySelector('#view').cloneNode(true), prev = document.createElement('div'); prev.innerHTML = old;
      if (extra) v.insertAdjacentHTML('beforeend', extra);
      v.querySelectorAll('#billing,#emails,.gchips-hint,.pagehelp').forEach(e => e.remove());   // the demo has its own explainer
      v.querySelectorAll('.ani').forEach(e => e.classList.remove('ani'));
      v.querySelectorAll('[style]').forEach(e => { e.style.removeProperty('--r'); e.style.removeProperty('--i'); e.style.removeProperty('content-visibility'); if (!e.getAttribute('style')) e.removeAttribute('style'); });
      v.querySelectorAll('button,a,input,select,textarea').forEach(e => { e.setAttribute('tabindex', '-1'); ['data-act', 'data-tab', 'data-plan'].forEach(a => e.removeAttribute(a)); if (e.tagName === 'A') e.removeAttribute('href'); });
      v.querySelectorAll('input[type=file]').forEach(e => e.remove());
      v.querySelectorAll('.prof-head > input').forEach(e => e.insertAdjacentHTML('afterend', '<span class="plantag">Pro</span>'));   // a shape the owner made
      v.querySelectorAll('.tbl-wrap').forEach(e => { let h = e.previousElementSibling; while (h && !/^H[1-4]$/.test(h.tagName)) h = h.previousElementSibling; const sec = e.closest('.section'); const hh = h || (sec && sec.querySelector('h2,h3')); e.setAttribute('tabindex', '0'); e.setAttribute('role', 'region'); e.setAttribute('aria-label', (hh ? hh.firstChild.textContent : title).trim()); });
      const own = e => [...e.childNodes].filter(x => x.nodeType === 3).map(x => x.textContent).join('').trim();
      // every element with the same own text as a labelled one in the old demo gets the same label
      prev.querySelectorAll('.plantag').forEach(tag => { const p = tag.parentElement, key = own(p); if (!key) return; [...v.querySelectorAll(p.tagName)].filter(e => own(e) === key && !e.querySelector(':scope > .plantag')).forEach(t => t.appendChild(tag.cloneNode(true))); });
      const text = el => el.innerText === undefined ? el.textContent : el.textContent.replace(/\s+/g, ' ').trim();
      return { inner: v.innerHTML.replace(/\n/g, ' '), text: text(v), oldText: text(prev), tags: v.querySelectorAll('.plantag').length, oldTags: prev.querySelectorAll('.plantag').length };
    }, [m[5], m[3], extra]);
    n++;
    if (got.text !== got.oldText || got.tags !== got.oldTags) { changed++; if (check) { let i = 0; while (i < got.text.length && got.text[i] === got.oldText[i]) i++; console.log(lang, m[2], 'tags', got.oldTags, '->', got.tags, '| text differs at', i, '\n   demo:', got.oldText.slice(Math.max(0, i - 50), i + 110), '\n   app: ', got.text.slice(Math.max(0, i - 50), i + 110)); } }
    html = html.replace(m[0], () => m[1] + m[3] + m[4] + got.inner + m[6]);
  }
  if (errors.length) console.log('script errors', errors.slice(0, 3));
  await ctx.close();
}
// the explainer under the "Run this on your own shop" box, one per page and language (demo_copy.mjs)
const why = '<div class="demo-why" aria-live="polite">\n' + whyBlocks() + '\n    </div><!-- /demo-why -->';
if (/<div class="demo-why"[\s\S]*?<\/div><!-- \/demo-why -->/.test(html)) html = html.replace(/<div class="demo-why"[\s\S]*?<\/div><!-- \/demo-why -->/, () => why);
else html = html.replace(/(<div class="demo-end">[\s\S]*?<\/ul>\n    <\/div>)/, (m) => m + '\n    ' + why);
// the sentence that says which day the sample shop is from
const asof = ar => NOW.toLocaleDateString(ar ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
html = html.replace(/Dates are as of [^."]*\./, () => 'Dates are as of ' + asof(false) + '.').replace(/التواريخ لحد [^."]*\./, () => 'التواريخ لحد ' + asof(true) + '.');
// styles the app has and the demo lacks: each missing line goes in after the same neighbour it has in the app
{
  const css = h => [...h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  const A = css(fs.readFileSync(root + '/app/index.html', 'utf8')).split('\n'), D0 = css(html), has = c => new RegExp('\\.' + c.replace(/[^\w-]/g, '\\$&') + '(?![\\w-])');
  const used = new Set([...html.matchAll(/<section class="view demo-view"[\s\S]*?<\/section>/g)].flatMap(m => [...m[0].matchAll(/class="([^"]*)"/g)]).flatMap(m => m[1].split(/\s+/)).filter(Boolean));
  const miss = [...used].filter(c => !has(c).test(D0)), lines = A.map((l, i) => i).filter(i => miss.some(c => has(c).test(A[i])) && !D0.includes(A[i]));
  for (const i of lines) {
    let k = i - 1; while (k >= 0 && (A[k].length < 25 || html.split('\n' + A[k] + '\n').length !== 2)) k--;
    if (k < 0) { console.log('no place found for the style', A[i].slice(0, 80)); continue; }
    html = html.replace('\n' + A[k] + '\n', m => m + A[i] + '\n');
  }
  if (lines.length) console.log(lines.length, 'app style lines added to the demo for', miss.filter(c => A.some(l => has(c).test(l))).join(' '));
}
if (!check) fs.writeFileSync(file, html);
console.log(`${n} demo pages, ${changed} with different text or labels` + (check ? '' : ' (written)'));
await b.close(); s.close();
