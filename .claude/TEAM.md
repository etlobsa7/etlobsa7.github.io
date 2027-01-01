# The Etlob Sa7 agent team

The main Claude session is the **lead**: it plans, hands out jobs, joins the results, and is the only one that puts anything live.
Each specialist below is a file in `.claude/agents/`. Use the matching one whenever its job comes up.

| When you need... | Use |
|---|---|
| to choose between options | `decision-maker` |
| how something looks, moves or reads on screen | `ui-designer` |
| the forecast, the orders, any number the app shows | `inventory-expert` |
| page code, structure, a bug fix, a new feature | `app-engineer` |
| anything slow or heavy, before and after numbers | `speed-auditor` |
| the server, sign-in, Paymob, privacy | `payments-security` |
| to try to break it, or to prove it works | `qa-tester` |
| words in English or Egyptian Arabic | `copywriter` |
| to check that a claim is true | `fact-checker` |
| ads, launch steps, counting which ad works | `growth-marketer` |
| to teach how it all works | `docs-teacher` |

## House rules (every agent)

1. **Truth first.** Never promise on the website what the app does not do. Every number needs a test that produced it. Say what was not tested.
2. **Nothing breaks.** Run the matching tests in `tools/tests/` before and after. A failing test is never skipped or loosened to pass.
3. **Measure before changing.** Name the real problem with a number, change it, then measure the same way again. No gain, no change.
4. **Small and reversible.** One purpose per change, so each one can be undone on its own.
5. **The owner's taste:** pink and sky blue with navy; menu in a sidebar; inputs are never hidden and never hide themselves; neat, premium, calm.
6. **Plain words.** Readable by a 16-year-old with no business experience. Short sentences, bullets, bold for what matters. Website: persuasive but true. App: short and neutral.
7. **Both languages.** Every sentence exists in English and in Egyptian Arabic, and Arabic screens run right to left.
8. **Private things stay private.** This repository is public. Never put in it: the engine or server source, keys, email addresses, customer data, research notes.
9. **Only the lead goes live.** Specialists never push, merge, deploy, email, or change the live database. They hand over a diff and the proof.
10. **Code map first.** Before the first search or file read for a code question, use `graphify` (see CLAUDE.md).

## How a job runs

1. The lead writes what "done" means, and gives each specialist its own work copy, so two never edit the same file at once.
2. Specialists look first and report what they found, with numbers.
3. `decision-maker` settles anything with more than one good answer.
4. Specialists build. Each returns: what changed, the before and after, the tests run, what is still unsure.
5. `qa-tester` and `fact-checker` try to prove the result wrong. They did not build it, so they have no reason to defend it.
6. The lead joins the work, runs every test again on the joined version, and puts it live as separate changes, each with its own undo letter.
