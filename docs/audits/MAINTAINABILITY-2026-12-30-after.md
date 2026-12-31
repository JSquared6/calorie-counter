# Maintainability audit: version 0.7.1

**Latest: 87 of 100, for commit `36d5383`. See [Second grade](#second-grade) at the end.** Everything before that section is the first grade, 83.

Can a developer without AI understand, change, test and release this app from the repository alone? This is the state after the rewrite, at commit `6ce9df7cdaf9150f3c972f73af9e8bca7e426c72` of `claude/maintainable-code`, read on 2026-12-30.

Graded with the `maintainability-audit` rubric by a separate AI session that took no part in the rewrite. No person was tested, so this is an estimate of what one would meet. The score was settled before the earlier audit's file was opened. Its total (53) had already been seen in passing, in a project note, but not its area scores.

Not graded: `js/data/foods-data.js`, `barcodes/` and `vendor/`. Nothing in the repository was changed. Every trial ran in a throwaway copy.

## 1. Score: 83 of 100

| Area | Weight | Score (0 to 10) | Points |
| --- | ---: | ---: | ---: |
| Architecture and modularity | 20 | 9 | 18 |
| Navigability | 15 | 8.5 | 12.75 |
| Explicit intent | 15 | 8 | 12 |
| Documentation | 15 | 9 | 13.5 |
| Tests | 15 | 7 | 10.5 |
| Size and bloat | 10 | 8.5 | 8.5 |
| Lifecycle and operations | 10 | 7.5 | 7.5 |
| **Total** | **100** | | **82.75, rounded to 83** |

The band 75 to 89 means: workable, a few hard spots. The 1 to 10 cross-check gives 8, which agrees. No critical blocker was found, so the cap of 69 does not apply.

What decides it:

1. **The structure is real and enforced.** Ten layers, no circles, one job per file, and a check that fails with the file name and what to do. The guides match the code almost everywhere.
2. **The tests cover a lot, but are the hardest code to read, and leave some rules unguarded.** They write app code inside strings, and 5 of 11 deliberate faults went unnoticed.
3. **The short names left the JavaScript but not the page.** Element ids, CSS classes and CSS variables such as `pU`, `lQ`, `.sw` and `--m-p` have no key anywhere.

### Measurements

| Measure | Result |
| --- | --- |
| Audit script, whole scope | 49 findings in 26 files: 41 lines over 200 characters (24 of them in tests), 3 long functions, 5 bare numbers. No swallowed Python exceptions, no file over 1,000 lines |
| Modules and imports (`npm run check`) | 119 modules, 761 imports, no import up the layers, no circles |
| Largest hand-written files in `js/` | `workers/bent-barcode.js` 691, `data/grocery-data.js` 673 (a table), `domain/ingredient-amount.js` 400, `domain/food-search.js` 386, `screens/log/portion.js` 377 |
| `npm install`, `npm test` | 4 s, then 162 tests passed in 20 s |
| `npm run gate` | `GATE OPEN`, 11 of 11, in 123 s |
| Type errors if `noImplicitAny` were on | 891 (it is off) |
| `npm audit` | 7 advisories, 2 critical, in development tools only |

`npm run gate -- --full` was not run.

### The newcomer trial

Following only `README.md`, `CONTRIBUTING.md` and `docs/ARCHITECTURE.md`, a new saved setting was added: a switch on You that hides Search and Scan on Today.

- "A new saved field" named the right files. The whole change was 10 lines in 4 app files, plus a test, and passed the tests, types, lint, layout and project check.
- Leaving out the `hydrate.js` step on purpose failed 4 tests **and** the type check, which named the missing field. That is excellent.
- A new file left out of `ASSETS`, and an import from a higher layer, were both reported by name.
- The documented way to take a release back (`git revert -m 1`) was tried on a simulated merge and gave back exactly the old files.
- Two ordinary pieces of JavaScript broke the tests with misleading errors: see finding 1.

## 2. Critical blockers

None. The nearest things to one, most serious first:

1. **Valid imports and exports break the tests, and nothing warns of it.** The tests don't load modules: `tests/modules.js:9`, `:10` and `:50` rewrite them with regular expressions.
   - `import { targetOn as targetFor } from …` passes check, lint and types and works in a browser. In the tests it gives `ReferenceError: targetFor is not defined`.
   - `export { name };` at the end of a file passes check and types. In the tests it gives `SyntaxError: Unexpected token 'export'` and "no tests".
   - `docs/ARCHITECTURE.md:118` mentions unique export names, not these two. `CONTRIBUTING.md` mentions none of the three.
   - *Fix:* have ESLint (`no-restricted-syntax`) or `tools/check/architecture.js` refuse both forms with a reason, and add a line to "How the code is written". A longer-term fix is to load real modules in the tests.
2. **Some rules can change without any test failing.** See the table in section 3.
3. **Nothing runs the checks by itself.** There is no `.github/workflows/`. `docs/RELEASING.md` says never to push to `main` without a green gate, and `main` is the live site, but only memory enforces it.
   - *Fix:* run `npm run gate` on every pull request.

## 3. Modularity, coupling and tests

**Good, and worth keeping**

- `js/domain/` holds no page code, so the calorie rules can be read alone. `js/domain/targets.js` is a model of the style: named limits with units, and a comment for each reason.
- `js/state/` separates shape, checking, migrating and saving. `docs/ARCHITECTURE.md` explains the mutable record and its cost (deliberate, documented).
- The device side (`js/scanner/`) is apart from the screens.
- `sw.js` repeats two names it can't import, and the check compares them.

**Findings**

| Place | What | Fix |
| --- | --- | --- |
| `js/state/store.js:18` | Any module may change `state` and must remember `save()`. Documented, but nothing checks it | Keep it. Move repeated changes, such as `setPreference` in `js/screens/you/you.js`, into named functions |
| `js/ui/sheet.js:25`, `:68` | Leaving out `onClose` keeps the *previous* sheet's handler. Documented in the type, but a surprising default | Ask for it by name, such as `onClose: KEEP_HANDLER` |
| `js/core/product-facts.js` `parseProduct()` | Used only by `tools/build-barcodes.js` and tests, yet shipped to every phone. `tools/build-barcodes.js` calls it "the app's own code", so a reader looks for a caller in the app | Move it beside the tool, or say so in its comment |
| `js/screens/today/today.js` `onTap()` | One handler decides between eight `data-` names, then looks up button ids in a table | Workable. Longer names would help most |
| `js/ui/ruler.js:13`, `js/ui/time-picker.js:25`, `js/ui/sheet.js:84` | Pixel sizes and a duration repeated from `styles.css`. Only comments link them | Set them as CSS variables from the script, or compare them in `npm run check` |

**Do the tests fail when behaviour breaks?** Eleven faults were put in by hand, one at a time. This is a small sample chosen by the reviewer, not a coverage figure.

| Fault | `npm test` |
| --- | --- |
| Last weigh-in may be any age (`js/domain/checkin.js`) | caught |
| Weight shown in kg whatever the unit (`js/screens/progress/weight-card.js`) | caught |
| No save when the app is hidden (`js/state/store.js`) | caught |
| Portion limits not checked (`js/screens/log/portion.js`) | caught |
| A setting dropped in `js/state/hydrate.js` | caught |
| Backups from a newer version accepted (`js/app/replace-record.js`) | caught |
| Protein at 1.2 g per kg instead of 1.8 (`js/domain/targets.js:94`) | **not caught**, nor by the simulation |
| Fat at 40% instead of 30% (`js/domain/targets.js:96`) | **not caught**, nor by the simulation |
| Check-in offered for a change of 5 calories instead of 50 (`js/domain/checkin.js`) | **not caught**, nor by the simulation |
| Backup reminder after 3,000 days instead of 30 (`js/app/backup.js`) | **not caught**, nor by the browser walk |
| Crash card replaced by a blank page (`js/ui/router.js:65`) | **not caught**, nor by the browser walk |

That is 6 caught and 5 not.

*Corrected later the same day:* this table first had a twelfth fault, `RECENT_ENTRIES = 0` in `js/domain/food-search.js`, listed as not caught. It changed nothing, because `slice(-0)` returns the whole list, so no test could have caught it. The score stays the same.

The crash card and the backup reminder matter most: both exist for the day something goes wrong.

## 4. Ambiguity and style

### Page and styles

| Place | What | Fix |
| --- | --- | --- |
| `js/screens/log/portion.js`, `js/screens/recipe/ingredient-sheet.js`, `js/screens/log/add-food.js` and others | Of about 154 element ids found in the code, about 122 have five letters or fewer: `pQ`, `pU`, `pM`, `lQ`, `lOk`, `aNew`, `yFt`, `tK`. `CONTRIBUTING.md` asks for full words and names only saved fields as an exception | Write `portion-quantity`, one screen at a time. At the least, list the prefixes in `CONTRIBUTING.md` |
| `js/screens/you/you.js:82` | The prefix `p` means "preference" here and "portion" in `portion.js` | Give each its own |
| `styles.css` | 40 of 122 class names have three letters or fewer: `.sw`, `.ic`, `.at`, `.lg`, `.f`, `.x` | Rename with the ids |
| `styles.css:21`, `:24`, `:31` | Token names such as `--m-p`, `--f-d` and `--r` say nothing alone | `--macro-protein`, `--font-display`, `--radius` |
| `styles.css:35` and `:59` | The dark colours are written out twice. A change to one is easily forgotten in the other | Compare the two blocks in `npm run check` |
| `styles.css:518` | Points to "ROW in js/sheet.js". It is now `ROW_HEIGHT` in `js/ui/time-picker.js` | Correct the comment |
| `styles.css:578`, `:761` | `.wide-btn` and `.pill` are not used by the app | Remove them |

### JavaScript

| Place | What | Fix |
| --- | --- | --- |
| `js/core/limits.js:24`, `js/core/product-facts.js:62` | Two constants named `UNIT_GRAMS`, with different lowest values (0.01 and 0.5) and different shapes | Rename the second, and say why it is stricter |
| `js/core/serving-size.js:118`, `js/screens/log/own-food.js:23` | More copies of the 5,000 g limit | Take it from `js/core/limits.js` |
| `js/state/migrations.js:22` to `:24`, `:65` | Bare hours (10.5, 15, 17, 21.5) and grams (0.1, 5000) | Name them, and note that a migration's values are frozen on purpose |
| `js/workers/bent-barcode.js:611` | `Math.max(8, Math.min(24, … / 40))` and `1e-6` at `:228`, in a file that otherwise names everything | Name them |
| `js/domain/recipe-text.js:30`, `js/domain/ingredient-amount.js:76`, `:80` | Patterns of over 200 characters in one line | Build them from word lists, as `MEASURE_SPELLINGS` already does |
| `js/ui/time-picker.js:95` `wireTime()` | About 90 lines of functions inside a function | Make it a small class, as `PortionSheet` is |
| `tsconfig.json:13`, `:16` | `strict` is off, and `tests/`, `tools/` and `sw.js` are not type-checked. Parameters without a type are silently `any` | Turn on `noImplicitAny` one layer at a time, `core` and `domain` first |

### Tests

| Place | What | Fix |
| --- | --- | --- |
| `tests/plan.test.js:65`, `tests/saved-data.test.js:13`, `tests/progress.test.js:59` | App code in strings, on single lines of up to 487 characters. Editors, lint and Prettier can't see inside | Move the setup into named helpers in `tests/app-driver.js`, such as `logMonth({ kcal, kgPerWeek })` |
| `tests/log-tray.test.js:7`, `tests/progress.test.js:35` | One-letter names (`e`, `i`, `p`, `r`, `h`), which the app itself no longer has | Apply the same naming rule to tests |
| `tests/food-log.test.js:160`, `tests/log-tray.test.js:9` | A bare 48 and 12 that must equal constants in `js/ui/` | Export and use the constants |

## 5. Documentation and lifecycle

All 30 or so line references checked in `docs/CODEBASE_MAP.md` were right. The mistakes are small:

| Place | What | Fix |
| --- | --- | --- |
| `README.md:5`, `:7` | "Once GitHub Pages is on", and steps to turn it on. The site has been live for several versions | Say it is live. Move the setup to `docs/RELEASING.md` |
| `docs/ARCHITECTURE.md:107` | "A weekly check-in moves the numbers by at most 250". The simulation printed a largest change of 380. `js/domain/targets.js:191` lifts people under 18 or at a low weight at once, on purpose | Add the exception |
| `js/state/hydrate.js:6` | Names a test "settings survive a reload" that doesn't exist. It is "everything survives a reload" | Correct the name |
| `docs/ARCHITECTURE.md:9`, `docs/CODEBASE_MAP.md:21` | One says a module may import from the layers *above* it, the other that this fails the build. Each is right for its own drawing, and together they confuse | Use "earlier" and "later" in both, as `CLAUDE.md` does |
| `docs/CODEBASE_MAP.md:107` | "One unit test" for the bent barcode reader. `tests/bent-barcode.test.js` has 8 | Correct it |
| `tools/gate.js:3` | "About a minute". It took two | Correct it |
| `docs/RELEASING.md:40` | `git revert -m 1` works only when the release was a merge commit, as all have been. After "Squash and merge" it fails | Say which merge button to use |
| `package.json` | Known advisories in the test tools, already listed as put off | Update them as a change of their own |

What works well: installing, starting, testing and gating each take one command, versions are compared by a check, the frozen names and version rules say why, and the way back from a bad release is written down and works.

## 6. Remediation plan, safest first

| Phase | Work | Size | How to prove nothing changed |
| --- | --- | --- | --- |
| 1. Words | The mistakes in section 5, `styles.css:518`, the two unused classes, and the import and export rule in `CONTRIBUTING.md` | Small | `npm run gate`. Only comments, documents and unused styles change |
| 2. Guards | Refuse aliased imports and export lists. Compare the dark colour blocks and the shared pixel sizes. Run the gate on pull requests | Small | Each new check fails on a deliberate mistake and passes on the present code |
| 3. Tests | Tests for the uncaught faults. Named helpers in place of code in strings | Medium | Put each fault back and see it fail |
| 4. Names in the script | One limit for a unit's grams, named hours in the migrations, the numbers in the barcode reader | Small | Unit tests and fuzzing. Values stay the same |
| 5. Types | `noImplicitAny` for `core` and `domain`, then the rest | Medium | Only comments change |
| 6. Names on the page | Full words for ids, classes and tokens, one screen per commit | Large | Unit tests and the browser walk after each. Compare screenshots |

Phases 1 to 3 would do most for a newcomer. By this reviewer's estimate they would bring the score to about 88, and phase 6 is what it would take to reach 90.

## Second grade

**87 of 100** (86.5 before rounding), up from 83. This grades commit `36d53830fa2e5ca55b8ee3db6f3a035f7d8c79b3`, the one that acts on the report above, on 2026-12-30. Same rubric, same scope, same AI reviewer, and again no person was tested. Nothing in the repository was changed.

| Area | Weight | First | Second | Points | Why |
| --- | ---: | ---: | ---: | ---: | --- |
| Architecture and modularity | 20 | 9 | 9 | 18 | Unchanged, and still the strongest part |
| Navigability | 15 | 8.5 | 9 | 13.5 | `CONTRIBUTING.md` now has a key to the short names. The names themselves stay |
| Explicit intent | 15 | 8 | 8.5 | 12.75 | One limit for a unit's grams, frozen numbers in the migrations named and explained |
| Documentation | 15 | 9 | 9.5 | 14.25 | The seven mistakes in the documents listed above are fixed. Two small ones remain |
| Tests | 15 | 7 | 7 | 10.5 | Much easier to read, but new faults still get through |
| Size and bloat | 10 | 8.5 | 9 | 9 | Unused styles gone, and lines over 200 characters down from 41 to 19 |
| Lifecycle and operations | 10 | 7.5 | 8.5 | 8.5 | The gate is set up to run on every pull request |
| **Total** | **100** | **83** | | **86.5, rounded to 87** | |

The band is still 75 to 89: workable, a few hard spots. The 1 to 10 cross-check gives 8 to 9, which agrees. There is no critical blocker.

### What was checked

| Check | Result |
| --- | --- |
| `npm run gate`, in a copy of the commit | All 11 checks pass, in 139 s. The documentation check failed at first because the copy had no git remote, and passed once it had one |
| `npm test` | 167 tests passed |
| Audit script | 27 findings in 18 files (was 49 in 26): 19 long lines, 3 long functions, 5 bare numbers |
| New lint rules | A renamed import and an export list are both refused, with the reason |
| New style check | A tick 13 pixels wide instead of 12 is reported by name |
| The earlier faults | The five uncaught ones were put back, and each now fails a test. So does the recent foods rule, tried with a real fault this time |
| Line references in `docs/CODEBASE_MAP.md` | Those checked still point to the right place |

Not checked: `npm run gate -- --full`, a run of the new workflow on GitHub, and whether GitHub refuses a merge while it fails. That last one is a setting outside the code.

### Twelve new faults

They were chosen before any of them was run, and none repeats an earlier one. As before, this is a small sample picked by the reviewer, not a coverage figure.

| Fault | `npm test` | Rest of the gate |
| --- | --- | --- |
| A second weigh-in on a day wipes that day's tape measurements (`js/domain/body.js:33`) | caught | |
| Undo brings back one record and loses those before it (`js/ui/undo.js:37`) | caught | |
| A food no longer opens with the amount used last (`js/domain/food-log.js:210`) | caught | |
| Up to 1,200 calories a day above the burn instead of 400 (`js/domain/targets.js:53`) | **not caught** | caught by the simulation |
| The older of two saved copies is opened, which loses the newest changes (`js/state/database.js:109`) | **not caught** | **not caught** |
| Protein goes by full weight, not a frame-sized one: 270 g instead of 140 g for someone of 150 kg and 170 cm (`js/domain/targets.js:100`) | **not caught** | **not caught** |
| The check-in trusts 14 days of food as much as 28 (`js/domain/checkin.js:79`) | **not caught** | **not caught** |
| An 8-digit barcode counts after one reading instead of two (`js/scanner/live-scan.js:115`) | **not caught** | only lint, because a function was left unused |
| An update reloads the app while a sheet is open (`js/app/updates.js:77`) | **not caught** | only lint, because of how the fault was written |
| Breakfast foods no longer come first at breakfast (`js/domain/food-log.js:169`) | **not caught** | **not caught** |
| Today, still unfinished, counts in the average day (`js/screens/progress/eating-card.js:26`) | **not caught** | **not caught** |
| Versions compared by the sum of their parts, so 0.6.0 counts as no newer than 0.5.1 and its news is skipped (`js/app/news.js:17`) | **not caught** | **not caught** |

`npm test` caught 3 of 12. The whole gate caught the change in behaviour in 4. Lint stopped 2 more by the way they were written, and 6 passed everything ("rest of the gate" here is lint, the simulation, fuzzing and the browser walk; types, speed and the long soak were not run on the faults).

This is why the tests area did not go up. The commit added a test for each fault the first report named. It did not find the others of the same kind: rules that are well named and explained in the code, but that no test holds in place. The first of these to guard is the choice between two saved copies, because a mistake there loses what people logged.

### What still costs points

| Area | Points lost | What | Fix |
| --- | ---: | --- | --- |
| Tests | 4.5 | Rules without a test, as in the table above | Go through the named constants and conditions in `js/domain/`, `js/state/` and `js/app/`. For each, change it and see whether a test fails. A mutation testing tool such as Stryker does this by itself, if it can be made to work with `tests/modules.js` |
| Explicit intent | 2.25 | `noImplicitAny` is off (891 errors if on), and `tests/`, `tools/` and `sw.js` have no type check. Patterns of over 200 characters in `js/domain/recipe-text.js` and `js/domain/ingredient-amount.js` | `core` and `domain` first. Build the patterns from word lists |
| Architecture | 2 | Any module can change `state` and must remember `save()`. Leaving out `onClose` in `js/ui/sheet.js` keeps the previous sheet's handler | Named functions for repeated changes. Ask for the old handler by name |
| Navigability | 1.5 | Short ids, classes and tokens now have a key, but several prefixes mean two things: `p`, `f`, `g`, `t` and `y`. 43 of 123 class names have three letters or fewer | Full words, one screen at a time |
| Lifecycle | 1.5 | 7 advisories in the test tools, 2 of them critical. A failing gate is not known to stop a merge | Update the tools. Make `gate` a required check on `main` |
| Size | 1 | `wireTime()` in `js/ui/time-picker.js` is about 90 lines. `styles.css` is one file of 2,190 lines | A small class. One style file for each part |
| Documentation | 0.75 | `docs/ARCHITECTURE.md:107` gives low weight as the one exception to the 250 calorie step, but `js/domain/targets.js` also lifts people under 18. `docs/CODEBASE_MAP.md:117` says `styles.css` has 2,197 lines; it has 2,190 | Correct both |

Reaching 90 needs 3.5 points more. Guarding the rules is the shortest way there: a tests score of 9 would give 3 of them.

## Afterwards

*Written by the author of the changes, not by the reviewer.*

- **After the first grade:** phases 1 to 4 of the plan were done, except that long patterns stayed as they are. Each uncaught fault now fails a test (commit `36d5383`, the one of the second grade).
- **After the second grade:** the nine faults that `npm test` missed were put back one at a time, and each now fails a test. The two mistakes in the documents are corrected. The first run on GitHub found two texts cut off on a small phone with a wide font, which is fixed.
- **For 0.7.4:** all that was still open at that time (the next line) was done, except the setting on GitHub. `npm run mutate` was written to find rules that no test guards, and over 200 tests were added from its lists. File names in this report are the ones of then: `styles.css` is now `css/`, and `save()` is `changeRecord()`.
- **After the third grade (89.75, at `7ca90c6`):** the error on a damaged record, the memory cap of the fuzzing and the wrong statements in the guides are fixed. The five faults that `npm test` missed now each fail a test, and `npm run mutate` tries those kinds of change too. Still open: checking for null (`strictNullChecks`), and `gate` as a required check on GitHub.
- **Still open after 0.7.1:** stricter types, long patterns, full words for ids, classes and tokens (`CONTRIBUTING.md` explains the short ones), named functions for changes to `state`, and updating the test tools. Making `gate` a required check is a setting on GitHub.
