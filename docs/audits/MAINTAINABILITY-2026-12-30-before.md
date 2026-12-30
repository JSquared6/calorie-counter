# Maintainability audit: version 0.7.0

Can a developer without AI read, fix, extend and release this app from the repository alone? This is the state before the rewrite, at commit 98f4498. It was graded with the `maintainability-audit` rubric: seven fixed weights, numbers from its script and from ESLint, and a place in the code for every finding. File names and lines are those of 0.7.0 (`git show v0.7.0:js/core.js`).

Graded by the same AI session that then did the rewrite. The grade after it comes from a reviewer that took no part in it.

Not graded: generated lists (`js/foods-data.js`, `barcodes/`) and `vendor/`.

## Score: 53 of 100

| Area | Weight | Score (0 to 10) | Points |
| --- | ---: | ---: | ---: |
| Architecture and modularity | 20 | 5 | 10 |
| Navigability | 15 | 5.5 | 8.25 |
| Explicit intent | 15 | 3 | 4.5 |
| Documentation | 15 | 5.5 | 8.25 |
| Tests | 15 | 8 | 12 |
| Size and bloat | 10 | 3 | 3 |
| Lifecycle and operations | 10 | 7 | 7 |
| **Total** | **100** | | **53** |

The band 50 to 74 means: needs the author for some areas. The cross-check on the 1 to 10 scale gives 5, which agrees.

What decides it:

1. **The tests are good.** Behaviour, hostile input, a real browser, simulated people. That is what makes the code safe to change at all.
2. **The code is written to be short, not to be read.** 2,788 lines hold what takes about 15,000 when laid out: several statements in a line, one-letter names, nested conditions.
3. **Everything shares one scope.** What a file uses, and what uses it, can only be found by searching.

## Measurements

| Measure (`js/`, without the food list) | 0.7.0 |
| --- | ---: |
| Files, lines | 21 files, 2,788 lines |
| Longest line | 1,257 characters |
| Lines over 120 characters | 886 |
| Lines with several statements | 661 |
| One-letter names | 1,757 |
| Bare numbers | 713 |
| Functions with more than 10 branches | 48, the highest 60 |
| Conditions nested inside conditions | 66 |
| Functions over 50 lines, once laid out | 33, the longest 289 |

The audit script over `js/`, `tests/`, `tools/` and `sw.js`: 788 findings (716 long lines, 31 empty catches, 28 bare numbers, 7 missing docstrings, 6 long functions).

## Critical blockers

None. The app can be built, tested, released and rolled back, and no document was found that sends a developer the wrong way.

## Modularity and coupling

- **One shared scope.** 21 script tags load in a fixed order from `index.html`, and every name in them is global. Nothing states what depends on what, and a name used twice breaks the app when it loads.
- **Files with several jobs.** `js/core.js` holds names and versions, helpers, the shape of the saved data, migrations and storage. `js/plan.js` holds units, weight trend, targets and the weekly check-in. `js/you.js` holds the You screen, its sheets and the target editor.
- **Rules and pictures in one place.** `js/today.js:14` groups the day, formats times and builds HTML in a single expression.
- In its favour: the split into files by subject is sensible, and `CLAUDE.md` lists what each is for.

## Ambiguity and style

| Where | What | Fix |
| --- | --- | --- |
| `js/ingredients.js:391` | A line of 1,257 characters | One entry a line, or grouped |
| `js/foods.js:90` | 1,229 characters of synonyms in a string that is split at load | A table in a file of its own |
| `js/ingredients.js:411` | `readAmount()` has 60 branches | Split by the kind of amount |
| `js/core.js:127`, `:212`, `:238`, `:262` | Errors swallowed without a reason | A comment that says why, or handling |
| `js/plan.js` | `toW`, `fromW`, `wU`, `fmtW`, `LB`, `IN` | Whole words |
| `js/you.js:114` | A whole screen's handlers in one line | One statement a line |
| `tests/app.test.js` | 116 tests of every subject in one file, lines up to 686 characters | One file per subject |
| `tools/build-foods.py` | 28 bare numbers and 7 functions without a docstring | Names, docstrings |

Written down and deliberate, so not counted against it: no build step, no framework, no dependencies in the app, short field names in the saved data.

## Documentation

`README.md` (33 lines) covers use and checks. `CLAUDE.md` holds the rules and a file list, and is written for an AI tool. There is no overview of how data moves, no guide for a first change, no reference of functions, and nothing about types. The changelog is thorough.

## Lifecycle

`npm run gate` is one command with a clear verdict. The version, changelog and tag rules are written down. Two things only worked for someone who knew: how to run the app while changing it, and the exact steps to take a release back.

## Plan

| Phase | Work | How to show that nothing changed |
| --- | --- | --- |
| 1 | Formatter, linter, types in comments | Tests. The parsed code is the same |
| 2 | Modules in layers, one job per file, names for numbers | Tests, and a recording of thousands of steps of use, replayed on both versions |
| 3 | Tests by subject | The same number of checks |
| 4 | Architecture, contributing, releasing, reference | A reader who hasn't seen the code |

All four were done for 0.7.1. Its grade is in [MAINTAINABILITY-2026-12-30-after.md](MAINTAINABILITY-2026-12-30-after.md).
