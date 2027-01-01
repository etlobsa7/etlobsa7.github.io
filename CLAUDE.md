## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `bash tools/refresh_code_map.sh` to keep the graph current (AST-only, no API cost). Do not run a bare `graphify update .`: it drops the app, website and demo code from the graph.
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
- If `graphify` is missing in this machine, install it first: `uv tool install graphifyy`.
- The app, website and demo code lives in inline `<script>` blocks of app/index.html, index.html and demo/index.html. In the graph it appears as page-scripts/app.js, page-scripts/site.js and page-scripts/demo.js, which exist only while the graph is built. Line numbers are the same as in the page: page-scripts/app.js line 900 is app/index.html line 900.

## The agent team

This project has a team of specialist agents in `.claude/agents/`, with shared house rules in `.claude/TEAM.md`. Use them for every job they fit:
- The main session is the lead: it plans, hands out jobs, joins the work, and is the only one that pushes, merges or deploys.
- A choice between options goes to `decision-maker`. Design goes to `ui-designer`, numbers to `inventory-expert`, page code to `app-engineer`, speed to `speed-auditor`, server and Paymob to `payments-security`, words to `copywriter`, launch and ads to `growth-marketer`, teaching to `docs-teacher`.
- Nothing is called finished before `qa-tester` has tried to break it and `fact-checker` has checked its claims. They never check their own work.
- Give each agent that edits files its own work copy (git worktree), and put the graphify rule above in its prompt.
