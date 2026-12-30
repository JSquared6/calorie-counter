# Maintainability audit: version 0.7.1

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
2. **The tests cover a lot, but are the hardest code to read, and leave some rules unguarded.** They write app code inside strings, and 6 of 12 deliberate faults went unnoticed.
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

**Do the tests fail when behaviour breaks?** Twelve faults were put in by hand, one at a time. This is a small sample chosen by the reviewer, not a coverage figure.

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
| Recently logged foods no longer ranked higher (`js/domain/food-search.js`) | **not caught**, nor by the browser walk |

That is 6 caught and 6 not. The crash card and the backup reminder matter most: both exist for the day something goes wrong.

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
| 3. Tests | Tests for the six uncaught faults. Named helpers in place of code in strings | Medium | Put each fault back and see it fail |
| 4. Names in the script | One limit for a unit's grams, named hours in the migrations, the numbers in the barcode reader | Small | Unit tests and fuzzing. Values stay the same |
| 5. Types | `noImplicitAny` for `core` and `domain`, then the rest | Medium | Only comments change |
| 6. Names on the page | Full words for ids, classes and tokens, one screen per commit | Large | Unit tests and the browser walk after each. Compare screenshots |

Phases 1 to 3 would do most for a newcomer. By this reviewer's estimate they would bring the score to about 88, and phase 6 is what it would take to reach 90.

## Afterwards

Phases 1 to 4 of the plan were done after this report, except that long patterns stayed as they are. All six uncaught faults now fail a test. The commits that follow `6ce9df7` have the details. Phase 5 (stricter types) and phase 6 (full words for ids, classes and tokens) are still open; until then `CONTRIBUTING.md` explains the short names.
