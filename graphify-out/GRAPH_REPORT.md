# Graph Report - etlobsa7.github.io  (2026-12-27)

## Corpus Check
- 63 files · ~252,038 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .xml 1)

## Summary
- 738 nodes · 1514 edges · 43 communities (37 shown, 6 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 39 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `20499500`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- run_tests.mjs
- site.js
- goTab
- app.js
- boot
- site_numbers.py
- import_test.mjs
- server_test.mjs
- build_demo.mjs
- Q
- t
- pickProducts
- launch
- mulberry
- Results comparison
- impFiles
- esc
- money
- site_shop.mjs
- sim.mjs
- saleRender
- ref_fs
- demo.js
- bandChart
- rig.mjs
- dead.mjs
- run_hard.mjs
- features.mjs
- app_smoke.mjs
- smoke.mjs
- phone.mjs
- ram_shop.mjs
- fuzz.mjs
- renderLoginMode
- saleBuild
- signIn
- a11y.mjs
- signin.mjs
- fullshot.mjs
- CLAUDE.md
- _config.yml
- refresh_code_map.sh
- hook

## God Nodes (most connected - your core abstractions)
1. `t()` - 85 edges
2. `esc()` - 56 edges
3. `Q` - 22 edges
4. `saleRender()` - 21 edges
5. `money()` - 19 edges
6. `boot()` - 19 edges
7. `serve()` - 17 edges
8. `launch()` - 17 edges
9. `init()` - 17 edges
10. `save()` - 17 edges

## Surprising Connections (you probably didn't know these)
- `check()` --calls--> `openApp()`  [EXTRACTED]
  tools/tests/app_smoke.mjs → tools/tests/rig.mjs
- `open()` --calls--> `openApp()`  [EXTRACTED]
  tools/tests/import_test.mjs → tools/tests/rig.mjs
- `check()` --calls--> `goTab()`  [EXTRACTED]
  tools/tests/app_smoke.mjs → tools/tests/rig.mjs
- `open()` --calls--> `goTab()`  [EXTRACTED]
  tools/tests/import_test.mjs → tools/tests/rig.mjs
- `scroll()` --calls--> `goTab()`  [EXTRACTED]
  tools/tests/perf.mjs → tools/tests/rig.mjs

## Import Cycles
- None detected.

## Communities (43 total, 6 thin omitted)

### Community 0 - "run_tests.mjs"
Cohesion: 0.16
Nodes (17): avgScores(), cache, cashAcc(), cashTest(), [dir, outFile], doJob(), JOBS, res (+9 more)

### Community 1 - "site.js"
Cohesion: 0.05
Nodes (34): applyLang(), bars(), clamp(), close(), countUp(), day(), draw(), ease() (+26 more)

### Community 2 - "goTab"
Cohesion: 0.22
Nodes (8): [root, out], s, base, inp, s, scroll(), ws, goTab()

### Community 3 - "app.js"
Cohesion: 0.05
Nodes (44): ACTIONS, addDays(), arrival(), CFG, dayDiff(), DOMAINS, downloadFile(), GR_COLORS (+36 more)

### Community 4 - "boot"
Cohesion: 0.09
Nodes (48): afterBillingChange(), barsHtml(), billMsg(), blankProduct(), boot(), call(), cellAt(), confirmReturn() (+40 more)

### Community 5 - "site_numbers.py"
Cohesion: 0.07
Nodes (13): addk(), band(), big(), fill(), key_lines(), over(), path(), product() (+5 more)

### Community 6 - "import_test.mjs"
Cohesion: 0.07
Nodes (30): ALL, bad, blank(), csv(), dayList, NAMES, noise(), ok() (+22 more)

### Community 7 - "server_test.mjs"
Cohesion: 0.05
Nodes (27): m(), accessGranted(), c1, c2, DEF, dir, ENV, good (+19 more)

### Community 8 - "build_demo.mjs"
Cohesion: 0.06
Nodes (36): check, digestMail, ensure(), html, ORDER, s, secRe(), src (+28 more)

### Community 9 - "Q"
Cohesion: 0.11
Nodes (4): cmp(), f, Q, same()

### Community 10 - "t"
Cohesion: 0.19
Nodes (22): bdi(), budgetPlanHtml(), compareRow(), itemsText(), learnedPanel(), limitMsg(), n0(), n1() (+14 more)

### Community 11 - "pickProducts"
Cohesion: 0.14
Nodes (16): ST, why, [dir,out], R, [dir,seed='2015'], R, [dir,seeds,pol='app,alert,twomonths,lastmonth,oracle',kind='steady'], T (+8 more)

### Community 12 - "launch"
Cohesion: 0.13
Nodes (12): [root], s, [root,out,...want], s, s, [root,out], s, [root,out] (+4 more)

### Community 13 - "mulberry"
Cohesion: 0.12
Nodes (12): cal, HOLY, KINDS, out, lift(), month(), r, RS (+4 more)

### Community 14 - "Results comparison"
Cohesion: 0.18
Nodes (5): files, K, R, KEYS, R

### Community 15 - "impFiles"
Cohesion: 0.20
Nodes (18): arDigits(), cleanTitle(), dateOrder(), fullYear(), headKey(), headMonth(), headRow(), impFiles() (+10 more)

### Community 16 - "esc"
Cohesion: 0.15
Nodes (18): btn(), checklist(), dataSection(), dialog(), emptyBox(), esc(), head(), importedBar() (+10 more)

### Community 17 - "money"
Cohesion: 0.29
Nodes (17): agreeText(), billingSection(), billInt(), billSummary(), cancelDialog(), chooserHtml(), fmtDate(), foundingNote() (+9 more)

### Community 18 - "site_shop.mjs"
Cohesion: 0.19
Nodes (16): A, B, D(), daily(), EID, HOLY, iso(), k (+8 more)

### Community 19 - "sim.mjs"
Cohesion: 0.19
Nodes (9): [dir, seed = '2015', per = '10', runs = '2', kind = 'alike'], drawLead(), gauss(), iso(), LINE, priceOf(), replay(), RULES (+1 more)

### Community 20 - "saleRender"
Cohesion: 0.26
Nodes (16): impBtn(), impChoose(), impClose(), impCols(), impDialog(), impFoot(), impKey(), impNotes() (+8 more)

### Community 21 - "ref_fs"
Cohesion: 0.13
Nodes (8): STORES, F, K, raw, { HOLY, cal, KINDS, pois, gauss, DAY }, SHOPS, src, T

### Community 22 - "demo.js"
Cohesion: 0.20
Nodes (8): countUp(), fmt(), step(), enter(), later(), pinned(), show(), sync()

### Community 23 - "bandChart"
Cohesion: 0.20
Nodes (12): bandChart(), calMonth(), cashPlanHtml(), monthName(), niceStep(), productsCsv(), profName(), rowById() (+4 more)

### Community 24 - "rig.mjs"
Cohesion: 0.23
Nodes (7): bad, s, gate(), mime, openApp(), pack(), results()

### Community 25 - "dead.mjs"
Cohesion: 0.17
Nodes (7): cand, [dir], gapType, R, rule, T, trickType

### Community 26 - "run_hard.mjs"
Cohesion: 0.20
Nodes (9): avg(), bands, cache, [dir, outFile], res, runSet(), STORES, uk (+1 more)

### Community 27 - "features.mjs"
Cohesion: 0.20
Nodes (7): band, bandY, [dir,seed='2015'], flow, lead, O, O2

### Community 28 - "app_smoke.mjs"
Cohesion: 0.25
Nodes (7): bad, check(), COMBOS, ok(), [root, shots], s, TABS

### Community 29 - "smoke.mjs"
Cohesion: 0.22
Nodes (8): Walmart M5 sales data, engine.js (server function app, not in repo), d, [dir, store, year], o, pk, t, Walmart M5 replay test (proof behind website numbers)

### Community 30 - "phone.mjs"
Cohesion: 0.22
Nodes (5): found, L, [root, out], s, TABS

### Community 31 - "ram_shop.mjs"
Cohesion: 0.32
Nodes (7): cal, gauss(), HOLY, KINDS, pois(), r, SHOPS

### Community 32 - "fuzz.mjs"
Cohesion: 0.48
Nodes (6): bad, junk(), num(), pick(), r, walk()

### Community 33 - "renderLoginMode"
Cohesion: 0.33
Nodes (6): applyStatic(), legalLink(), legalLinks(), planOption(), renderBilling(), renderLoginMode()

### Community 34 - "saleBuild"
Cohesion: 0.40
Nodes (6): cut(), hasSales(), impBuild(), placeMonths(), saleBuild(), tableMonths()

### Community 35 - "signIn"
Cohesion: 0.40
Nodes (6): call(), last(), openApp(), signIn(), skip(), toHour()

### Community 36 - "a11y.mjs"
Cohesion: 0.40
Nodes (3): axe, s, seen

## Knowledge Gaps
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Walmart M5 replay test (proof behind website numbers)` connect `smoke.mjs` to `run_tests.mjs`, `sim.mjs`, `site_numbers.py`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **Should `site.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05325814536340852 - nodes in this community are weakly interconnected._
- **Why does `Q` connect `Q` to `server_test.mjs`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.048265460030165915 - nodes in this community are weakly interconnected._
- **Why does `engine.js (server function app, not in repo)` connect `smoke.mjs` to `build_demo.mjs`, `fuzz.mjs`?**
  _High betweenness centrality (0.012) - this node is a cross-community bridge._
- **Should `boot` be split into smaller, more focused modules?**
  _Cohesion score 0.09013605442176871 - nodes in this community are weakly interconnected._
- **Should `site_numbers.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07419712070874862 - nodes in this community are weakly interconnected._