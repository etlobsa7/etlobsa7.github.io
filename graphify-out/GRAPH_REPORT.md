# Graph Report - etlobsa7.github.io  (2026-12-08)

## Corpus Check
- 33 files · ~148,613 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 2, .xml 1)

## Summary
- 401 nodes · 906 edges · 20 communities (18 shown, 2 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 28 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Engine tests and data
- App page rendering
- Browser test tooling
- Website scripts
- App core and actions
- Python data prep
- App save and billing flow
- Demo page script
- Demo sample shop
- App startup and payments
- Demo words and plans page
- App navigation and import
- Sign-in flow
- Product editing
- Results comparison
- Delivery dates
- Menu bars pinning
- File import parsing
- Purchase plan cash
- Verdict refresh

## God Nodes (most connected - your core abstractions)
1. `t()` - 70 edges
2. `esc()` - 44 edges
3. `boot()` - 19 edges
4. `money()` - 18 edges
5. `save()` - 17 edges
6. `init()` - 17 edges
7. `renderTab()` - 15 edges
8. `chooserHtml()` - 14 edges
9. `replay()` - 12 edges
10. `btn()` - 12 edges

## Surprising Connections (you probably didn't know these)
- `scroll()` --calls--> `goTab()`  [EXTRACTED]
  tools/tests/perf.mjs → tools/tests/rig.mjs
- `runSet()` --indirect_call--> `score()`  [INFERRED]
  tools/tests/run_tests.mjs → tools/tests/sim.mjs
- `avg()` --calls--> `mean()`  [EXTRACTED]
  tools/tests/run_hard.mjs → tools/tests/sim.mjs
- `runSet()` --calls--> `replay()`  [EXTRACTED]
  tools/tests/run_hard.mjs → tools/tests/sim.mjs
- `runSet()` --calls--> `score()`  [EXTRACTED]
  tools/tests/run_hard.mjs → tools/tests/sim.mjs

## Import Cycles
- None detected.

## Communities (20 total, 2 thin omitted)

### Community 0 - "Engine tests and data"
Cohesion: 0.06
Nodes (52): Walmart M5 sales data, engine.js (server function app, not in repo), bad, junk(), num(), pick(), r, walk() (+44 more)

### Community 1 - "App page rendering"
Cohesion: 0.11
Nodes (58): agreeText(), bandChart(), bdi(), billingSection(), billInt(), billSummary(), btn(), budgetPlanHtml() (+50 more)

### Community 2 - "Browser test tooling"
Cohesion: 0.06
Nodes (34): axe, s, seen, bad, [root, shots], s, TABS, [root, out] (+26 more)

### Community 3 - "Website scripts"
Cohesion: 0.06
Nodes (30): applyLang(), clamp(), close(), countUp(), day(), ease(), esc(), flat() (+22 more)

### Community 4 - "App core and actions"
Cohesion: 0.05
Nodes (29): ACTIONS, CFG, emptyBox(), GR_COLORS, grHidden, GUESS, HOLY, IMP (+21 more)

### Community 5 - "Python data prep"
Cohesion: 0.14
Nodes (7): band(), big(), key_lines(), path(), setk(), swap(), UK gift retailer and hard-case tests

### Community 6 - "App save and billing flow"
Cohesion: 0.24
Nodes (17): afterBillingChange(), boot(), call(), confirmReturn(), labelGrid(), markDirty(), openBilling(), refreshResults() (+9 more)

### Community 7 - "Demo page script"
Cohesion: 0.20
Nodes (8): countUp(), fmt(), step(), enter(), later(), pinned(), show(), sync()

### Community 8 - "Demo sample shop"
Cohesion: 0.23
Nodes (12): build(), D(), demoWorkspace(), giftFactor(), HOLY, iso(), PRODUCTS, SCHOOL (+4 more)

### Community 9 - "App startup and payments"
Cohesion: 0.22
Nodes (11): applyStatic(), billMsg(), cellAt(), digits(), init(), onKey(), payNotice(), readPending() (+3 more)

### Community 10 - "Demo words and plans page"
Cohesion: 0.27
Nodes (10): esc(), FEATURES, fmt(), IN, PLANS_TX, plansPage(), TAG, ul() (+2 more)

### Community 11 - "App navigation and import"
Cohesion: 0.22
Nodes (9): arDigits(), countUpEl(), enterView(), goTab(), impApply(), impBuild(), impNum(), impRender() (+1 more)

### Community 12 - "Sign-in flow"
Cohesion: 0.42
Nodes (9): gs(), guestReturn(), loginMsg(), sendCode(), show(), toBilling(), toGuestCard(), toLogin() (+1 more)

### Community 13 - "Product editing"
Cohesion: 0.25
Nodes (8): barsHtml(), blankProduct(), limitMsg(), newId(), onEdit(), onPaste(), parseNum(), upsellText()

### Community 14 - "Results comparison"
Cohesion: 0.33
Nodes (3): files, KEYS, R

### Community 15 - "Delivery dates"
Cohesion: 0.40
Nodes (5): addDays(), arrival(), dayDiff(), isoToday(), supLt()

### Community 16 - "Menu bars pinning"
Cohesion: 0.67
Nodes (3): later(), pinned(), sync()

### Community 17 - "File import parsing"
Cohesion: 0.67
Nodes (3): loadXLSX(), parseCSV(), readRows()

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Walmart M5 replay test (proof behind website numbers)` connect `Engine tests and data` to `Python data prep`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `save()` (e.g. with `init()` and `markDirty()`) actually correct?**
  _`save()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Engine tests and data` be split into smaller, more focused modules?**
  _Cohesion score 0.05952380952380952 - nodes in this community are weakly interconnected._
- **Why does `engine.js (server function app, not in repo)` connect `Engine tests and data` to `Browser test tooling`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._
- **Should `App page rendering` be split into smaller, more focused modules?**
  _Cohesion score 0.10647307924984876 - nodes in this community are weakly interconnected._
- **Why does `t()` connect `App page rendering` to `App core and actions`, `App save and billing flow`, `App startup and payments`, `App navigation and import`, `Sign-in flow`, `Product editing`, `Delivery dates`?**
  _High betweenness centrality (0.012) - this node is a cross-community bridge._
- **Should `Browser test tooling` be split into smaller, more focused modules?**
  _Cohesion score 0.06108597285067873 - nodes in this community are weakly interconnected._