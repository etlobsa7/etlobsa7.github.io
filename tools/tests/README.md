# Tests behind the numbers on the website

These scripts replay real store sales through the app's engine, week by week, and score every
prediction against what really happened. They are kept here so the proof can always be re-run.

## What you need

1. **The data**: the public Walmart M5 files `sales_train_evaluation.csv`, `sell_prices.csv` and
   `calendar.csv` (Makridakis, Spiliotis, Assimakopoulos; kaggle.com/c/m5-forecasting-accuracy).
   The sales file's SHA-256 is `4b4a47c44c38380d2a9168216fea8c9ff2f31b1ddb772f8a0995952a038b8aa0`.
2. **The engine**: the file `engine.js` from the server function `app`. It is not stored in this
   repository. Every test loads that exact file; the scripts only feed it a shop.
3. Node 20 or newer and Python 3.

## Run

```
python3 prep_m5.py <folder with the three M5 files> data/
ENGINE=/full/path/engine.js node smoke.mjs data WI_2 2015
ENGINE=/full/path/engine.js node run_tests.mjs data results.json 40 10 3
```

`run_tests.mjs` writes one JSON with: the two stores shown on the website (40 runs each), all 20
store-years (10 runs each), and the cash-short test. `node show.mjs old.json new.json` prints them side by side.

Other scripts:

| Script | What it does |
|---|---|
| `prep_uci.py`, `run_hard.mjs`, `show_hard.mjs` | Hard cases: a UK online gift retailer with one year of history (UCI "Online Retail II"), slow sellers, products with gaps, new products, a stockout before the test year |
| `fuzz.mjs` | Crash test: 5,000 random messy shops through the engine, every number checked |
| `ramadan_test.mjs` | Synthetic check that the Ramadan season follows the calendar |
| `ram_noise.mjs`, `ram_shop.mjs` | Made-up products and whole shops with noisy sales and nobody telling the app about Ramadan: does it find a real Ramadan peak, and stay quiet when there is none? The peaks are drawn day by day in shapes the app does not know |
| `ram_replay.mjs` | Made-up seasonal shops played day by day for a year, through Ramadan and both Eids: what the orders cost and how much is sold |
| `ram_probe.mjs` | One strong Ramadan product of the demo shop, forecast against what it was made to sell |
| `site_shop.mjs` | The made-up Cairo clothing shop on the website: prints every order the engine places on the road to Eid 2027 and the stock on the shelf each day |
| `same.mjs` | Run before every release: the compact engine that goes live must give exactly the answers of the readable one that was tested, on 1,200 shops that reach every branch |
| `links.mjs` | Every link and button on the website, demo and app leads somewhere real; fails on any empty `#` link |
| `phone.mjs` | The Arabic phone check: 90 screens of the website, sign-in, sign-up and app at 360 and 390 px; fails on sideways scroll, words cut off, small buttons, tiny text and English left on an Arabic screen |
| `rig.mjs`, `app_smoke.mjs` | Opens the real app in Chromium against the engine file (no live server) and checks every page, plan, language and width |
| `menu.mjs` | The menu: Results and Inputs are both always on screen, on laptops, tablets and phones, also after scrolling, in both languages, in the app and the demo; the whole menu fits from 641 px tall; every item opens its page |
| `a11y.mjs` | axe scan (WCAG 2.1 A and AA) of website, demo and app; needs `npm i axe-core` in this folder |
| `build_demo.mjs` | Rebuilds the demo's pages from the app with the demo shop (`DEMO_DATE=YYYY-MM-DD` fixes the date, `SERVER=/path/index.ts` makes the Sunday email preview with the server's own email code). Also copies over any app style the demo is missing |
| `demo_pages.mjs` | Opens all 17 demo pages in both languages, wide and phone, and fails on sideways scroll or script errors |
| `server_test.mjs` | The real server and payment code against a pretend Paymob, database and mailbox: signing in, the six prices, a trial from card page to open app, renewals, failed cards, stopping, plan changes, lost messages, refunds. Also tries all one million sign-in codes against what the database stores, which must give nothing away, and checks that a plan is never sent results it does not include (`SERVER=/path/index.ts HOOK=/path/webhook/index.ts`) |
| `signin.mjs` | What the sign-in screen says and offers for an unknown email, a typo, a closed account and a normal one |
| `import_test.mjs` | Writes real Walmart daily sales as Shopify, WooCommerce, till and Excel files (with cancelled orders, refunds, blank cells and mixed date styles), imports them on the real screen and compares every month of every product with totals added up separately. Also checks that customer details never leave the browser. |
| `language.mjs` | The language chosen on the website is the one the demo and the app open in |
| `words.mjs` | Every word on the website and in the app, English and Arabic: fails when a text exists in one language only, when a number or a `{placeholder}` differs, or on a long dash. `node words.mjs <repo> <folder>` also writes both languages side by side to read |
| `demo_shop.mjs` | The demo shop: 11 products and 4 suppliers chosen so every feature on every plan has something to show; its forecast history is what the engine really forecast over the last 6 months |
| `demo_copy.mjs` | The demo's own words: the page of every feature by plan, and the explainer under the trial box on every page (English and Egyptian Arabic; every claim must stay true) |
| `site_numbers.py` | Writes every test number and chart of the website from the results file, in English and Arabic: `python3 site_numbers.py <repo> results/walmart_v37.json` |
| `siteshot.mjs` | Pictures of the website's proof parts, with a check for script errors and sideways scroll |
| `bench.mjs`, `cmp.mjs` | A quick version of the main test (seconds, 4 workers) and a side-by-side print, used while tuning on other products than the published ones |
| `policy.mjs` | The app against simple habits played on the same shops and days: a low-stock alert, keeping two months, reordering last month's sales, topping up to N months once a month |
| `cash.mjs` | Cash-short shops: the budget plan against buying the most urgent first and cutting everything evenly |
| `compare_suppliers.mjs` | Moves one product at a time to a second supplier, plays the whole shop for the real year with and without the move and checks which one was really cheaper: `<data> [seed] [products per store-year] [repeats] [alike or import]` (`import` = cheaper but slower, with big minimums) |
| `features.mjs` | Overstock flags with a known truth, the year-ahead range, cash flow totals, learned delivery times |
| `typing_mistakes.mjs`, `health_test.mjs` | Eight mistakes owners make, put in one at a time: is each one caught? And how many correct products get a mark? |
| `own_shop_proof.mjs` | Is the score "tested on your own shop" shows from the last 6 months a fair guide to the next 6? |
| `dead.mjs` | Dead stock flags against what sold in the next 3 months |
| `models_export.mjs`, `compare_models.py` | The app's forecast against standard forecasting models (Nixtla statsforecast) on the same products and months |
| `prep_foods.py` | The same Walmart stores with food products, a set never used for tuning |
| `speed.mjs` | Time to compute a 200-product shop |

`results/` holds the last full runs for v36 and v37. The live engine is v38: it gives the same answers as v37
everywhere except the supplier comparison, whose own results are in `suppliers.txt`. The folder also has the app against simple ordering habits (`habits_v37.txt`, also with cheaper and dearer orders and storage), and the
forecast against standard models (`models_v37.txt`).
The website's numbers use product seed 2015. Tuning only ever used other seeds. Those other picks come from the same ten
stores and years, and about 1 product in 10 is in both, so the published numbers are not fully independent of the
tuning. `results/foods_v38.txt` is the separate check: food products, which no tuning run has used.

## Method

- Each store-year uses 40 hobby and household products, picked at random with a fixed seed from
  those that sold in every month of the two learning years.
- The app sees only the two learning years. The test year is then played day by day. On the 1st of
  each month the owner starts a new month and types what last month sold. Every Sunday the owner
  opens the app and orders exactly what it says.
- The data has no suppliers or costs, so three suppliers are assumed (7, 14 and 21 days; cartons of
  1, 6 and 12; deliveries run a little late with random delays) and cost is 55% of shelf price.
- Customers buy the real quantities sold that day. A sale is lost when the shelf is empty.
- Accuracy means 100% minus the total gap between predicted and real, as a share of real.
- Yearly cost = placing orders + holding stock (25% of its value a year) + profit lost to empty shelves. Placing an
  order costs 20 per delivery plus a tenth of that for every product line on it.
- Runs differ only in the random delivery delays.

## Website motion and layout

- `node motion.mjs <repo> <pictures folder>`: measures the sliding questions, the monthly/yearly switch, page jumps and anything left hidden after a full scroll.
- `node cls.mjs <repo>`: lists every page jump and what caused it, in English and Arabic.
- `node newsecs.mjs <repo> <pictures folder>`: the "how do you order today", Ramadan and "test it on your own shop" sections, in use, on 5 layouts.
