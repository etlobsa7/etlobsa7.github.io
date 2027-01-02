#!/usr/bin/env python3
"""Writes the test numbers into the website (index.html), in English and Arabic, and redraws the proof charts.
Every number in the tables, the headline boxes and the charts is read from the results file, so none is typed by hand.
Usage: site_numbers.py <repo dir> <results json>
The longer paragraphs (t472, t558, t646, t693) are written below with the numbers filled in; read them again when a
result moves a lot, because the words around the numbers may need to change too."""
import json, re, sys
root, res = sys.argv[1], json.load(open(sys.argv[2]))
p = root + '/index.html'; s = open(p, encoding='utf8').read()
lines = s.split('\n')
WI, CA, ALL = res['site']['WI_2'], res['site']['CA_3'], res['allAvg']
C8 = res['cash']['0.8']
pc = lambda v, d=1: ('%.' + str(d) + 'f') % (100 * v)            # 0.928 -> 92.8
def short(v, d=1): t = pc(v, d); return t[:-2] if t.endswith('.0') else t
units = lambda v: '{:,}'.format(int(round(v)))
hund = lambda v: '{:,}'.format(int(round(v / 100.0)) * 100)       # money in the tables is rounded to the nearest 100
less = lambda a, b: '%.0f' % (100 * (1 - a / b))                  # how much smaller a is than b, in %

def key_lines(k):
    i = [n for n, l in enumerate(lines) if l.startswith('  ' + k + ':')]
    assert len(i) == 2, (k, i); return i
def setk(k, en, ar):
    i = key_lines(k); q = lambda t: "'" + t.replace("\\", "\\\\").replace("'", "\\'") + "',"
    lines[i[0]] = '  ' + k + ': ' + q(en); lines[i[1]] = '  ' + k + ': ' + q(ar)
def addk(k, after, en, ar):
    """a new text, placed right after an existing one in both languages (or refreshed when it is already there)"""
    if not any(l.startswith('  ' + k + ':') for l in lines):
        for n in reversed(key_lines(after)): lines.insert(n + 1, '  ' + k + ": '',")
    setk(k, en, ar)
NUM = re.compile(r'\d[\d,]*(?:\.\d+)?')
def fill(text, vals):
    """puts vals, in order, where the numbers of text are; None keeps the number that is there"""
    it = iter(vals)
    def one(m):
        v = next(it, None); return m.group(0) if v is None else v
    return NUM.sub(one, text)
ROW = re.compile(r'(<td class="pf">.*?</td><td>)(.*?)(</td><td>)(.*?)(</td><td class="pacc)(?: lo)?("><b>)(.*?)(</b><span class="pbar"><i style="--w:)[\d.]+(%"></i></span></td>)')
def row(k, bar, right, said=(), real=()):
    """one line of a results table: the bar, then the numbers in the last, second and third columns"""
    for n in key_lines(k):
        m = ROW.search(lines[n]); assert m, k
        g = m.groups()
        new = g[0] + fill(g[1], said) + g[2] + fill(g[3], real) + g[4] + (' lo' if bar < .65 else '') + g[5] + fill(g[6], right) + g[7] + pc(bar) + g[8]
        lines[n] = lines[n][:m.start()] + new + lines[n][m.end():]

def table(st, keys):
    a = st['avg']; K = keys
    row(K['month'], a['monthStore'], [pc(a['monthStore']), pc(a['monthStoreLastYear'])])
    row(K['fill'], a['fill'], [pc(a['fill'])])
    row(K['healthy'], a['healthy'], [pc(a['healthy'])])
    row(K['reorder'], a['reorderNear'], [pc(a['reorderNear']), None, None, pc(a['reorderFar'])])
    row(K['cost'], a['cost'], [pc(a['cost'])], [hund(a['costF'])], [hund(a['costReal'])])
    row(K['risk'], a['risk'], [pc(a['risk'])], [units(a['riskF'])], [units(a['riskReal'])])
    row(K['leads'], a['leads'], [pc(a['leads'])])
    row(K['revenue'], a['revenue'], [pc(a['revenue'])], [hund(a['revenueF'])], [hund(a['revenueReal'])])
    row(K['profit'], a['revenue'], [pc(a['revenue'])], [hund(a['revenueF'] * .45)], [hund(a['revenueReal'] * .45)])
    row(K['cycles'], a['cycles'], [pc(a['cycles'])], (), [pc(a['cycles'])])
    row(K['abc'], a['abc'], [short(a['abc'])])
    row(K['xyz'], a['xyzExact'], [short(a['xyzExact']), short(a['xyzNear'])])
    row(K['cover'], a['cover'], [pc(a['cover'])])
    row(K['year'], a['yearForecast'], [pc(a['yearForecast'])], [units(a['yearF'])], [units(a['units'])])
    row(K['inside'], a['inside'] / 12, ['%.0f' % a['inside']])
# "70.1% (3 month average: 67.2%)" has a 3 in English and none in Arabic, so this row is written out in full
def product(k, a):
    en, ar = key_lines(k)
    for n, tail in ((en, ' (3 month average: %s%%)'), (ar, ' (متوسط تلات شهور: %s%%)')):
        m = ROW.search(lines[n]); g = m.groups(); v = a['monthProd']
        lines[n] = lines[n][:m.start()] + g[0] + g[1] + g[2] + g[3] + g[4] + g[5] + pc(v) + '%' + tail % pc(a['monthProdAvg3']) + g[7] + pc(v) + g[8] + lines[n][m.end():]
WK = dict(month='t567', fill='t568', healthy='t569', leads='t571', cost='t573', cycles='t575', xyz='t576', abc='t577', year='t578', product='t579', reorder='t580', cover='t581', revenue='t582', profit='t655', risk='t654', inside='t645')
CK = dict(month='t475', fill='t476', healthy='t477', leads='t482', cost='t479', cycles='t486', xyz='t490', abc='t489', year='t474', product='t488', reorder='t478', cover='t491', revenue='t484', profit='t485', risk='t480', inside='t644')
for st, k in ((WI, WK), (CA, CK)):
    table(st, k); product(k['product'], st['avg'])
row('t492', CA['avg']['direction'], [pc(CA['avg']['direction'])])
# too much stock: the warning, and whether that stock really would have lasted more than 4 months
def over(k, after, a):
    f = '<td class="pf">%s</td><td>%s</td><td>%s</td><td class="pacc' + (' lo' if a['overRight'] < .65 else '') + '"><b>' + short(a['overRight']) + '%%</b><span class="pbar"><i style="--w:' + pc(a['overRight']) + '%%"></i></span></td>'
    addk(k, after, f % ('"Too much stock" warnings', 'More than 4 months of stock', 'It really would have lasted that long'), f % ('تنبيه "عندك بضاعة زيادة"', 'مخزون يكفي أكتر من 4 شهور', 'كان هيكفي المدة دي فعلا'))
over('t704', 't570', WI['avg']); over('t705', 't483', CA['avg'])

w, c = WI['avg'], CA['avg']
# ---------- the headline boxes ----------
setk('t524', '<b>%s%%</b><span>How close the app\'s forecast came to what the store really sold, each month of 2015</span>' % pc(w['monthStore']),
     '<b>%s%%</b><span>قد إيه توقع الأداة قرب من اللي المحل باعه فعلا، كل شهر في 2015</span>' % pc(w['monthStore']))
setk('t525', '<b>%.0f of 12</b><span>Months where real sales landed inside the low-to-high range the app gave a year in advance</span>' % w['inside'],
     '<b>%.0f من 12</b><span>شهر المبيعات الحقيقية فيهم وقعت جوه المدى (من أقل لأعلى رقم) اللي الأداة حددته قبلها بسنة</span>' % w['inside'])
SERVED = ('<b>%s%%</b><span>Of real demand served from stock, when a real Walmart store\'s sales were replayed against the app\'s orders</span>',
          '<b>%s%%</b><span>من الطلب الحقيقي اتلبى من المخزون، في محاكاة على مبيعات حقيقية لفرع وول مارت بطلبيات الأداة</span>')
setk('t526', SERVED[0] % pc(w['fill']), SERVED[1] % pc(w['fill'])); setk('t555', SERVED[0] % pc(c['fill']), SERVED[1] % pc(c['fill']))
setk('t554', '<b>%s%%</b><span>How close the app\'s forecast came to what the store really sold, each month of 2015</span>' % pc(c['monthStore']),
     '<b>%s%%</b><span>قد إيه توقع الأداة قرب من اللي المحل باعه فعلا، كل شهر في 2015</span>' % pc(c['monthStore']))
setk('t20', '<b>%s%%</b><small>Of what customers wanted was on the shelf, on average, when we replayed 2 years of real sales from 10 Walmart stores with the app\'s orders</small>' % pc(ALL['fill']),
     '<b>%s%%</b><small>من اللي الزباين طلبوه كان على الرف في المتوسط، في محاكاة على مبيعات سنتين حقيقيين من 10 فروع وول مارت بطلبيات الأداة</small>' % pc(ALL['fill']))
setk('t530', 'We gave the app two real years of a Walmart store\'s sales and it predicted the third: %.0f of 12 months landed inside the range it gave in advance, and month by month it was %s%% accurate for the whole store.' % (w['inside'], pc(w['monthStore'])),
     'إدينا الأداة سنتين مبيعات حقيقية من فرع وول مارت، وهي توقعت التالتة: %.0f من 12 شهر وقعوا جوه المدى اللي حددته من الأول، وشهر بشهر كانت دقتها %s%% للمحل كله.' % (w['inside'], pc(w['monthStore'])))
for n in key_lines('t640'):   # same words, the two averages refreshed (the food check has its own results file)
    en = 'The average of all 20' in lines[n]
    old, new = (r'all 20: [\d.]+% right for the whole store each month, and [\d.]+% of', 'all 20: %s%% right for the whole store each month, and %s%% of') if en else (r'متوسط الـ 20: صح بنسبة [\d.]+% للمحل كله كل شهر، و[\d.]+% من', 'متوسط الـ 20: صح بنسبة %s%% للمحل كله كل شهر، و%s%% من')
    lines[n], k = re.subn(old, new % (pc(ALL['monthStore']), pc(ALL['fill'])), lines[n]); assert k == 1

# ---------- where it falls short ----------
# dead stock flags over all 20 store-years; every run of a store-year has the same products, so runs are divided out
DEAD = [sum(round(v['dead'][k] / v['runs']) for v in res['all'].values()) for k in ('right', 'flags')]
yo = 100 * (w['yearF'] / w['units'] - 1)
# a result only belongs in the "under 80%" list while it is under 80%
under = w['overRight'] < .8
over_en = ' "too much stock" warnings (%s%%),' % pc(w['overRight']) if under else ''
over_ar = ' وتنبيه "عندك بضاعة زيادة" (%s%%)،' % pc(w['overRight']) if under else ''
setk('t472', "<strong>Plainly:</strong> these stay under 80%%: each product month by month (%s%%, a little better than a three month average at %s%%, because single products sell in lumps),%s profit at risk (%s%%, on a small amount of about %s USD a year), days of cover (%s%%), growing or shrinking (%s%%) and the predictability class (%s%% exact, %s%% within one class). This store's sales fell 9.3%% from 2013 to 2014, then fell another 10.6%% in 2015. The app expected the fall to slow, so its whole year forecast came in %.1f%% over the real year; %.0f of 12 months still landed inside its range and %s%% of real demand was served from stock. One product went quiet for five months, was flagged as dead stock, and then started selling again."
     % (pc(w['monthProd']), pc(w['monthProdAvg3']), over_en, pc(w['risk']), units(w['riskReal']), pc(w['cover']), short(w['direction']), short(w['xyzExact']), short(w['xyzNear']), yo, w['inside'], pc(w['fill'])),
     '<strong>بصراحة:</strong> دي النتايج اللي لسه تحت 80%%: كل منتج شهر بشهر (%s%%، أحسن شوية من متوسط تلات شهور %s%%، لأن المنتج الواحد بيتباع على دفعات)،%s والربح المعرض للخطر (%s%%، على مبلغ صغير حوالي %s دولار في السنة)، وأيام التغطية (%s%%)، وبيكبر ولا بيقل (%s%%)، وفئة الثبات (%s%% بالظبط، و%s%% في حدود فئة واحدة). مبيعات الفرع ده نزلت 9.3%% من 2013 لـ 2014، وبعدين نزلت كمان 10.6%% في 2015. الأداة توقعت إن النزول هيهدى، فتوقع السنة كلها طلع أعلى من الحقيقي بـ %.1f%%؛ ومع كده %.0f من 12 شهر فضلوا جوه المدى بتاعها، و%s%% من الطلب الحقيقي اتلبى من المخزون. ومنتج واحد هدي خمس شهور واتنبه عليه كبضاعة راكدة، وبعدها رجع يتباع.'
     % (pc(w['monthProd']), pc(w['monthProdAvg3']), over_ar, pc(w['risk']), units(w['riskReal']), pc(w['cover']), short(w['direction']), short(w['xyzExact']), short(w['xyzNear']), yo, w['inside'], pc(w['fill'])))
setk('t558', "<strong>Where it falls short.</strong> The whole-year forecast is the weakest headline here at %s%%. Six results are under 80%%: profit at risk (%s%%), each product month by month (%s%%, the same as a three month average at %s%%, because single products sell in lumps), days of cover (%s%%), revenue ranking (%s%%), the predictability class (%s%% exact, %s%% within one class) and whether a product grows or shrinks next year (%s%%, a coin toss, so the app shows it as last year's direction, not a promise). Dead stock flags are right only about half the time: across all 20 store-years, %d of the %d flagged products stayed quiet for the next three months, and the rest started selling again. For the whole store month by month the app beat repeating last year here (%s%% against %s%%), in Wisconsin (%s%% against %s%%), and across all 20 store-years (%s%% against %s%%)."
     % (pc(c['yearForecast']), pc(c['risk']), pc(c['monthProd']), pc(c['monthProdAvg3']), pc(c['cover']), short(c['abc']), short(c['xyzExact']), short(c['xyzNear']), short(c['direction']), *DEAD, pc(c['monthStore']), pc(c['monthStoreLastYear']), pc(w['monthStore']), pc(w['monthStoreLastYear']), pc(ALL['monthStore']), pc(ALL['monthStoreLastYear'])),
     '<strong>فين بتقصر.</strong> توقع السنة كلها %s%%، وهو أضعف رقم كبير هنا. وست نتايج تحت 80%%: الربح المعرض للخطر (%s%%)، وكل منتج شهر بشهر (%s%%، زي متوسط تلات شهور %s%%، لأن المنتج الواحد بيتباع على دفعات)، وأيام التغطية (%s%%)، وترتيب الإيراد (%s%%)، وفئة الثبات (%s%% بالظبط، و%s%% في حدود فئة واحدة)، وهل المنتج هيكبر ولا هيقل السنة الجاية (%s%%، زي رمي العملة، فالأداة بتعرضه كاتجاه السنة اللي فاتت مش كوعد). وتنبيه البضاعة الراكدة بيطلع صح حوالي نص المرات بس: في الـ 20 سنة فرع كلها، %d من %d منتج اتنبه عليهم فضلوا واقفين الـ 3 شهور اللي بعدها، والباقي رجع يتباع. وعلى مستوى المحل كله شهر بشهر، الأداة كانت أحسن من تكرار السنة اللي فاتت هنا (%s%% قصاد %s%%)، وفي ويسكونسن (%s%% قصاد %s%%)، وعلى الـ 20 سنة فرع كلها (%s%% قصاد %s%%).'
     % (pc(c['yearForecast']), pc(c['risk']), pc(c['monthProd']), pc(c['monthProdAvg3']), pc(c['cover']), short(c['abc']), short(c['xyzExact']), short(c['xyzNear']), short(c['direction']), *DEAD, pc(c['monthStore']), pc(c['monthStoreLastYear']), pc(w['monthStore']), pc(w['monthStoreLastYear']), pc(ALL['monthStore']), pc(ALL['monthStoreLastYear'])))
setk('t570', '<td class="pf">Dead stock flags</td><td>Product has stopped selling</td><td>One product went quiet for five months and was flagged; it then started selling again</td><td class="pacc lo"><b>1 false alarm</b><span class="pbar"><i style="--w:0%"></i></span></td>',
     '<td class="pf">تنبيه البضاعة الراكدة</td><td>المنتج وقف بيع</td><td>منتج واحد هدي خمس شهور واتنبه عليه؛ وبعدها رجع يتباع</td><td class="pacc lo"><b>إنذار كاذب واحد</b><span class="pbar"><i style="--w:0%"></i></span></td>')
yc = 100 * (c['yearF'] / c['units'] - 1)
for n in key_lines('t646'):   # same words, numbers refreshed
    en = 'came in' in lines[n]
    old, new = (r'came in [\d.]+% over', 'came in %.1f%% over' % yc) if en else (r'أعلى من الحقيقي بـ [\d.]+%', 'أعلى من الحقيقي بـ %.1f%%' % yc)
    lines[n], k = re.subn(old, new, lines[n]); assert k == 1
    for old, new in (((r'\d+ of 12 real months', '%.0f of 12 real months' % c['inside']), (r'it was [\d.]+% right, and [\d.]+% of', 'it was %s%% right, and %s%% of' % (pc(c['monthStore']), pc(c['fill'])))) if en else
                     ((r'\d+ من 12 شهر حقيقي', '%.0f من 12 شهر حقيقي' % c['inside']), (r'صح بنسبة [\d.]+%، و[\d.]+% من', 'صح بنسبة %s%%، و%s%% من' % (pc(c['monthStore']), pc(c['fill']))))):
        lines[n], k = re.subn(old, new, lines[n]); assert k == 1, old

# ---------- test 3: cash short ----------
def cut(st, other): return less(C8['site'][st]['plan']['lost'], C8['site'][st][other]['lost'])
u = sorted([int(cut('WI_2', 'urgent')), int(cut('CA_3', 'urgent'))]); q = sorted([WI['cash']['q'], CA['cash']['q']])
A8 = C8['all']; f8 = lambda st, k: pc(C8['site'][st][k]['fill'])
setk('t689', '<b>%d%% to %d%%</b><span>Less profit lost to empty shelves when cash covered only 80%% of the orders, compared with buying the most urgent orders first</span>' % tuple(u),
     '<b><bdi>%d%%</bdi> لـ <bdi>%d%%</bdi></b><span>ربح ضايع أقل بسبب نقص البضاعة لما الكاش غطى 80%% بس من الطلبيات، مقارنة بشراء الطلبيات المستعجلة الأول</span>' % tuple(u))
setk('t691', "<b>%s%% to %s%%</b><span>How close the app's estimate of the next 3 months of stock spending came to what was really spent</span>" % (pc(q[0], 0), pc(q[1], 0)),
     '<b><bdi>%s%%</bdi> لـ <bdi>%s%%</bdi></b><span>قد إيه تقدير الأداة لفلوس البضاعة في الـ 3 شهور الجاية قرب من اللي اتصرف فعلا</span>' % (pc(q[0], 0), pc(q[1], 0)))
V = (cut('CA_3', 'even'), cut('WI_2', 'even'), less(A8['plan']['lost'], A8['urgent']['lost']), less(A8['plan']['lost'], A8['even']['lost']), f8('CA_3', 'plan'), f8('WI_2', 'plan'), pc(c['fill']), pc(w['fill']),
     pc(WI['cash']['m1'], 0), pc(CA['cash']['m1'], 0), pc(WI['cash']['m2'], 0), pc(WI['cash']['m3'], 0), pc(CA['cash']['m2'], 0), pc(CA['cash']['m3'], 0))
setk('t693', "<strong>Plainly:</strong> with cash short, cutting every order by the same share also does better than buying the most urgent first. Against that, the budget plan lost %s%% less profit in California and %s%% less in Wisconsin. Across all 20 store-years it lost %s%% less profit than most urgent first and %s%% less than cutting evenly. It is not magic: with 80%% of the cash, %s%% of demand was served in California and %s%% in Wisconsin, against %s%% and %s%% with full cash. The cash plan is strongest for the 3-month total and next month (%s%% right in Wisconsin, %s%% in California); months 2 and 3 on their own were %s%% and %s%% right in Wisconsin, %s%% and %s%% in California." % V,
     '<strong>بصراحة:</strong> لما الكاش يقل، تقليل كل طلبية بنفس النسبة كمان أحسن من شراء المستعجل الأول. وقصاد التقليل بالتساوي، خطة الميزانية ضيعت ربح أقل بـ %s%% في كاليفورنيا و%s%% في ويسكونسن. وعلى الـ 20 سنة فرع كلها، ضيعت ربح أقل بـ %s%% من شراء المستعجل الأول، وأقل بـ %s%% من التقليل بالتساوي. ده مش سحر: بـ 80%% من الكاش اتلبى %s%% من الطلب في كاليفورنيا و%s%% في ويسكونسن، قصاد %s%% و%s%% بالكاش كامل. خطة الكاش أقوى في إجمالي الـ 3 شهور والشهر الجاي (صح بنسبة %s%% في ويسكونسن و%s%% في كاليفورنيا)؛ الشهر التاني والتالت لوحدهم طلعوا صح بنسبة %s%% و%s%% في ويسكونسن، و%s%% و%s%% في كاليفورنيا.' % V)
for n in key_lines('t696'):
    lines[n], k = re.subn(r'\d+% and \d+% less profit', '%s%% and %s%% less profit' % (cut('CA_3', 'urgent'), cut('WI_2', 'urgent')), lines[n])
    if not k: lines[n], k = re.subn(r'أقل بـ \d+% و\d+%', 'أقل بـ %s%% و%s%%' % (cut('CA_3', 'urgent'), cut('WI_2', 'urgent')), lines[n])
    assert k == 1
s = '\n'.join(lines)
# the two new lines of the results tables, and the big number on the front card
for k, after in (('t704', 't570'), ('t705', 't483')):
    if 'data-t-html="%s"' % k not in s:
        s, n = re.subn(r'(<tr data-t-html="' + after + r'"></tr>)', r'\1\n<tr data-t-html="' + k + '"></tr>', s); assert n == 1
s, n = re.subn(r'(<span class="rx-big">)[\d.]+%(</span>)', r'\g<1>' + pc(w['monthStore']) + r'%\2', s); assert n == 1
# texts nothing shows any more
for k in ('t527', 't556', 't557', 't561', 't562', 't620', 't621', 't622', 't623', 't624', 't625', 't690', 't692'):
    if 'data-t="%s"' % k not in s and 'data-t-html="%s"' % k not in s: s = re.sub(r'(?m)^  ' + k + r": '.*',\n", '', s)
# ---------- charts ----------
def path(vals, lo, hi, x0, x1, ytop, ybot):
    n = len(vals); return ' '.join(('M' if i == 0 else 'L') + '%.1f %.1f' % (x0 + (x1 - x0) * i / (n - 1), ybot - (v - lo) / (hi - lo) * (ybot - ytop)) for i, v in enumerate(vals))
def band(lo_v, hi_v, *a):
    up = path(lo_v, *a); n = len(hi_v); x0, x1 = a[2], a[3]
    back = ' '.join('L%.1f %.1f' % (x0 + (x1 - x0) * i / (n - 1), a[5] - (hi_v[i] - a[0]) / (a[1] - a[0]) * (a[5] - a[4])) for i in range(n - 1, -1, -1))
    return up + ' ' + back + ' Z'
def big(svg, c, lo, step):
    hi = lo + 3 * step; A = (lo, hi, 70.0, 760.0, 30.0, 250.0)
    ticks = re.findall(r'(<text class="rc-y"[^>]*>)[^<]*(</text>)', svg); assert len(ticks) == 4
    it = iter(['{:,}'.format(lo + k * step) for k in range(4)])
    svg = re.sub(r'(<text class="rc-y"[^>]*>)[^<]*(</text>)', lambda m: m.group(1) + next(it) + m.group(2), svg)
    for cls, d in (('rc-band', band(c['lo'], c['hi'], *A)), ('rc-l rc-act', path(c['real'], *A)), ('rc-l rc-year', path(c['year'], *A)), ('rc-l rc-mon', path(c['month'], *A))):
        svg, n = re.subn(r'(<path class="' + cls + r'" d=")[^"]*(")', lambda m: m.group(1) + d + m.group(2), svg); assert n == 1, cls
    for cls, vals in (('rc-d-act', c['real']), ('rc-d-mon', c['month'])):
        it2 = iter(vals); n = [0]
        def dot(m, it2=it2, n=n):
            v = next(it2); i = n[0]; n[0] += 1
            return '<circle class="%s" cx="%.1f" cy="%.1f" r="3.4"/>' % (cls, 70 + 690 * i / 11, 250 - (v - lo) / (hi - lo) * 220)
        svg, k = re.subn(r'<circle class="' + cls + r'"[^>]*/>', dot, svg); assert k == 12, (cls, k)
    return svg
figs = list(re.finditer(r'<figure class="realchart(?! ss-fig)[^"]*">.*?</figure>', s, flags=re.S)); assert len(figs) == 2
new2 = big(figs[1].group(0), res['site']['CA_3']['chart'], 1200, 400)
s = s[:figs[1].start()] + new2 + s[figs[1].end():]
figs = list(re.finditer(r'<figure class="realchart(?! ss-fig)[^"]*">.*?</figure>', s, flags=re.S))
s = s[:figs[0].start()] + big(figs[0].group(0), res['site']['WI_2']['chart'], 900, 250) + s[figs[0].end():]
mini = res['site']['WI_2']['chart']; M = (900, 1650, 8.0, 352.0, 16.0, 124.0)
for cls, d in (('rx-band', band(mini['lo'], mini['hi'], *M)), ('rx-act', path(mini['real'], *M)), ('rx-fc', path(mini['month'], *M))):
    s, n = re.subn(r'(<path class="' + cls + r'" d=")[^"]*(")', lambda m: m.group(1) + d + m.group(2), s); assert n == 1, cls
open(p, 'w', encoding='utf8').write(s); print('website numbers updated')
