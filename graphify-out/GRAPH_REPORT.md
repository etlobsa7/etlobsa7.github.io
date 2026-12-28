# Graph Report - etlobsa7.github.io  (2026-12-28)

## Corpus Check
- 64 files · ~251,111 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .xml 1)

## Summary
- 736 nodes · 1514 edges · 38 communities (33 shown, 5 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 34 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e0d21382`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- run_tests.mjs
- site.js
- menu.mjs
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
- same.mjs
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
- bench.mjs
- app_smoke.mjs
- smoke.mjs
- phone.mjs
- accessGranted
- fuzz.mjs
- renderLoginMode
- signIn
- CLAUDE.md
- _config.yml
- refresh_code_map.sh

## God Nodes (most connected - your core abstractions)
1. `t()` - 85 edges
2. `esc()` - 56 edges
3. `Q` - 22 edges
4. `saleRender()` - 21 edges
5. `money()` - 19 edges
6. `boot()` - 19 edges
7. `launch()` - 18 edges
8. `serve()` - 18 edges
9. `save()` - 17 edges
10. `init()` - 17 edges

## Surprising Connections (you probably didn't know these)
- `cashTest()` --calls--> `pickProducts()`  [EXTRACTED]
  tools/tests/run_tests.mjs → tools/tests/sim.mjs
- `cashTest()` --calls--> `replay()`  [EXTRACTED]
  tools/tests/run_tests.mjs → tools/tests/sim.mjs
- `runSet()` --calls--> `pickProducts()`  [EXTRACTED]
  tools/tests/run_tests.mjs → tools/tests/sim.mjs
- `runSet()` --calls--> `replay()`  [EXTRACTED]
  tools/tests/run_tests.mjs → tools/tests/sim.mjs
- `runSet()` --indirect_call--> `score()`  [INFERRED]
  tools/tests/run_tests.mjs → tools/tests/sim.mjs

## Import Cycles
- None detected.

## Communities (38 total, 5 thin omitted)

### Community 0 - "run_tests.mjs"
Cohesion: 0.16
Nodes (17): avgScores(), cache, cashAcc(), cashTest(), [dir, outFile], doJob(), JOBS, res (+9 more)

### Community 1 - "site.js"
Cohesion: 0.05
Nodes (34): applyLang(), bars(), clamp(), close(), countUp(), day(), draw(), ease() (+26 more)

### Community 2 - "menu.mjs"
Cohesion: 0.32
Nodes (7): bad, check(), look(), ok(), PHONE, s, WIDE

### Community 3 - "app.js"
Cohesion: 0.05
Nodes (48): ACTIONS, addDays(), arrival(), blankProduct(), CFG, cut(), dayDiff(), DOMAINS (+40 more)

### Community 4 - "boot"
Cohesion: 0.09
Nodes (46): afterBillingChange(), barsHtml(), billMsg(), boot(), call(), cellAt(), confirmReturn(), countUpEl() (+38 more)

### Community 5 - "site_numbers.py"
Cohesion: 0.07
Nodes (13): addk(), band(), big(), fill(), key_lines(), over(), path(), product() (+5 more)

### Community 6 - "import_test.mjs"
Cohesion: 0.07
Nodes (30): ALL, bad, blank(), csv(), dayList, NAMES, noise(), ok() (+22 more)

### Community 7 - "server_test.mjs"
Cohesion: 0.05
Nodes (26): c1, c2, DEF, dir, ENV, good, got, handlers (+18 more)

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
Cohesion: 0.09
Nodes (24): ST, band, bandY, [dir,seed='2015'], flow, lead, O, O2 (+16 more)

### Community 12 - "launch"
Cohesion: 0.10
Nodes (16): [root], s, [root,out,...want], s, [root, out, lang = 'en', w = '1280', theme = 'light'], s, s, [root,out] (+8 more)

### Community 13 - "same.mjs"
Cohesion: 0.40
Nodes (3): [a, b, N = 1200], RAM, seen

### Community 14 - "Results comparison"
Cohesion: 0.33
Nodes (3): files, KEYS, R

### Community 15 - "impFiles"
Cohesion: 0.17
Nodes (20): arDigits(), cleanTitle(), dateOrder(), fullYear(), headKey(), headMonth(), headRow(), impBuild() (+12 more)

### Community 16 - "esc"
Cohesion: 0.15
Nodes (18): btn(), checklist(), dataSection(), dialog(), emptyBox(), esc(), head(), importedBar() (+10 more)

### Community 17 - "money"
Cohesion: 0.29
Nodes (17): agreeText(), billingSection(), billInt(), billSummary(), cancelDialog(), chooserHtml(), fmtDate(), foundingNote() (+9 more)

### Community 18 - "site_shop.mjs"
Cohesion: 0.06
Nodes (36): cal, HOLY, KINDS, out, { HOLY, cal, KINDS, pois, gauss, DAY }, SHOPS, src, T (+28 more)

### Community 19 - "sim.mjs"
Cohesion: 0.19
Nodes (9): [dir, seed = '2015', per = '10', runs = '2', kind = 'alike'], drawLead(), gauss(), iso(), LINE, priceOf(), replay(), RULES (+1 more)

### Community 20 - "saleRender"
Cohesion: 0.24
Nodes (17): impApply(), impBtn(), impClose(), impCols(), impDialog(), impFoot(), impKey(), impNotes() (+9 more)

### Community 21 - "ref_fs"
Cohesion: 0.14
Nodes (8): axe, s, seen, F, K, raw, K, R

### Community 22 - "demo.js"
Cohesion: 0.43
Nodes (5): countUp(), fmt(), step(), enter(), show()

### Community 23 - "bandChart"
Cohesion: 0.20
Nodes (12): bandChart(), calMonth(), cashPlanHtml(), monthName(), niceStep(), productsCsv(), profName(), rowById() (+4 more)

### Community 24 - "rig.mjs"
Cohesion: 0.18
Nodes (9): [root, out], s, bad, s, gate(), mime, openApp(), pack() (+1 more)

### Community 25 - "dead.mjs"
Cohesion: 0.17
Nodes (7): cand, [dir], gapType, R, rule, T, trickType

### Community 26 - "run_hard.mjs"
Cohesion: 0.20
Nodes (9): avg(), bands, cache, [dir, outFile], res, runSet(), STORES, uk (+1 more)

### Community 28 - "app_smoke.mjs"
Cohesion: 0.25
Nodes (7): bad, check(), COMBOS, ok(), [root, shots], s, TABS

### Community 29 - "smoke.mjs"
Cohesion: 0.22
Nodes (8): Walmart M5 sales data, engine.js (server function app, not in repo), d, [dir, store, year], o, pk, t, Walmart M5 replay test (proof behind website numbers)

### Community 30 - "phone.mjs"
Cohesion: 0.13
Nodes (11): base, inp, s, scroll(), ws, found, L, [root, out] (+3 more)

### Community 32 - "fuzz.mjs"
Cohesion: 0.48
Nodes (6): bad, junk(), num(), pick(), r, walk()

### Community 33 - "renderLoginMode"
Cohesion: 0.33
Nodes (6): applyStatic(), legalLink(), legalLinks(), planOption(), renderBilling(), renderLoginMode()

### Community 35 - "signIn"
Cohesion: 0.40
Nodes (6): call(), last(), openApp(), signIn(), skip(), toHour()

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Walmart M5 replay test (proof behind website numbers)` connect `smoke.mjs` to `run_tests.mjs`, `sim.mjs`, `site_numbers.py`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **Should `site.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05325814536340852 - nodes in this community are weakly interconnected._
- **Why does `Q` connect `Q` to `server_test.mjs`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05052790346907994 - nodes in this community are weakly interconnected._
- **Why does `engine.js (server function app, not in repo)` connect `smoke.mjs` to `build_demo.mjs`, `fuzz.mjs`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Should `boot` be split into smaller, more focused modules?**
  _Cohesion score 0.09435707678075855 - nodes in this community are weakly interconnected._
- **Should `site_numbers.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07419712070874862 - nodes in this community are weakly interconnected._