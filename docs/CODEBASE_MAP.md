# Codebase map

How the app hangs together, which paths run through it, and which places need care. Drawn up on 2026-12-30 by reading the code of version 0.7.1, and brought up to date with 0.7.4. `npm run check` fails when a file or function named here is no longer there.

Every claim carries a tag. **[EXTRACTED]** was read in the code or measured. **[INFERRED]** is a conclusion from it. **[AMBIGUOUS]** could not be settled from the code alone.

## Architecture Overview

**Tech stack** [EXTRACTED]: plain JavaScript as native ES modules, one HTML page (`index.html`), style sheets by part of the app (`css/`), a service worker (`sw.js`), IndexedDB and localStorage. No runtime dependencies except a self-hosted barcode reader (`vendor/`, zxing-wasm 3.1.9). Development tools only: Vitest, Playwright, ESLint, Prettier, TypeScript (as a checker), TypeDoc, and Python for the food list.

**Entry points** [EXTRACTED]:

| Entry | What starts there |
| --- | --- |
| `index.html` → `js/main.js` `start()` | The app |
| `start-guard.js` | Runs before the modules, and opens the page again when a file it needs got lost |
| `sw.js`, the `addEventListener` calls | Install, activate, messages and fetches of the service worker |
| `js/workers/bent-barcode.js` | The second barcode reader, started as a Worker by `js/scanner/readers.js` |
| `welcome/index.html` | The page to share with friends. It stands alone |
| `tools/gate.js` | The release checks |

**Layers** [EXTRACTED], from the first to the last. `tools/check/architecture.js` fails the build when a module imports from a later layer, or in a circle.

```mermaid
flowchart BT
  config --> core --> data --> state --> domain --> ui --> app --> scanner --> screens --> main
```

The arrow reads "may be used by". The reasons behind the design are in [ARCHITECTURE.md](ARCHITECTURE.md).

## Key Flows

### 1. Opening the app [EXTRACTED]

```mermaid
sequenceDiagram
  participant M as main.js
  participant D as state/database.js
  participant H as state/hydrate.js
  participant S as state/store.js
  participant R as ui/router.js
  M->>D: read()
  D-->>M: the newest of IndexedDB and the localStorage copy
  M->>H: hydrate(saved)
  H->>H: migrate(), then check every field
  M->>S: replaceState(), setLoaded(true)
  M->>R: render()
  R->>R: html() and wire() of the screen in the address
```

`start()` is at `js/main.js`, reading at `js/state/database.js`, checking at `js/state/hydrate.js`, drawing at `js/ui/router.js`. When IndexedDB doesn't answer within 2.5 seconds (`js/state/database.js`), the app opens from the localStorage copy.

### 2. Logging a food by scanning it [EXTRACTED]

1. `openScanner()` (`js/screens/log/scan.js`) opens the camera sheet and starts a `LiveScan` (`js/scanner/live-scan.js`).
2. `#readPicture()` (`js/scanner/live-scan.js`) tries the phone's own reader, then zxing, and after a while the reader for bent codes (`js/scanner/readers.js`). A short code has to be read twice.
3. `lookUpProduct()` (`js/screens/log/product-lookup.js`) looks at the person's own products, then at an older scan, then in the shipped list (`findShippedProduct()`, `js/domain/shipped-products.js`). When none has it, the person copies the label (`js/screens/log/product-label.js`).
4. `openPortion()` (`js/screens/log/portion.js`) asks how much. A product with no known size, or with numbers that can't be right, can't be added until the calories from the label or an amount in grams are in.
5. Saving calls `logFood()` (`js/domain/food-log.js`), which adds the entry with its nutrients (`addEntry()`) through `changeRecord()` (`js/state/store.js`). That writes 150 ms later, and at once when the app is put away (`flush()`).

Searching (`openAddFood()`, `js/screens/log/add-food.js`, with `searchFoods()`, `js/domain/food-search.js`) joins this path at step 4.

### 3. From a pasted recipe to nutrients [EXTRACTED]

1. `openRecipe()` (`js/screens/recipe/recipe.js`) opens the text sheet.
2. `parseRecipeText()` (`js/domain/recipe-text.js`) finds the ingredient lines, the servings and the name in what was pasted.
3. `parseRecipeLine()` (`js/domain/recipe-line.js`) reads one line: `parseAmount()` (`js/domain/ingredient-amount.js`) for "1½ cups", `matchIngredient()` (`js/domain/ingredient-food.js`) for the food, and `js/domain/ingredient-weight.js` for its weight in grams. Whatever is a guess is marked, and the review sheet asks.
4. `saveRecipe()` (`js/screens/recipe/draft.js`) stores it among the person's own foods.
5. When the recipe was made while adding food, `logNewRecipe()` (`js/screens/log/new-recipe.js`) adds one serving to the log.

### 4. The daily target [EXTRACTED]

`planFor()` (`js/domain/targets.js`) suggests calories and macros, within the safe limits. `learnBurn()` (`js/domain/checkin.js`) compares what was eaten with how the weight moved, `checkinOffer()` decides once a week whether to offer an adjustment, and `acceptCheckin()` saves it.

## Component Map

All rows [EXTRACTED]. Dependencies name the nearest layers a component uses.

| Component | Path | Responsibility | Dependencies |
| --- | --- | --- | --- |
| Configuration | `js/config.js` | App name, versions, addresses | none |
| Dates, numbers, text | `js/core/` | Helpers with no knowledge of the app. Also reading barcodes and labels | config |
| Food list | `js/data/foods-data.js` | 11,615 foods. Generated by `tools/build-foods.py` | none |
| Ingredient tables | `js/data/grocery-data.js`, `synonyms.js` | What ingredients weigh, and other names for foods | none |
| Store | `js/state/store.js` | The record in memory, and when it is saved | database, hydrate |
| Database | `js/state/database.js` | IndexedDB, the localStorage copy, and what happens when one fails | config |
| Record checks | `js/state/hydrate.js`, `migrations.js`, `js/core/limits.js` | Turns saved or imported data into a record the app can trust | core |
| Search | `js/domain/food-search.js`, `typos.js` | Finds foods by other names and through typing mistakes | data, state |
| Food log | `js/domain/food-log.js`, `foods.js` | Entries, sums, foods by key | state |
| Products | `js/domain/shipped-products.js`, `js/core/product-facts.js` | Barcodes to foods, and catching wrong numbers | state |
| Recipes | `js/domain/recipe-*.js`, `ingredient-*.js` | Reads ingredient lines | data |
| Targets | `js/domain/targets.js`, `checkin.js`, `goals.js`, `body.js` | Daily targets, learned burn, weekly check-in | state |
| Router | `js/ui/router.js` | Shows the screen in the address. A crash shows a card, not a blank page | core |
| Sheet | `js/ui/sheet.js` | The bottom sheet, focus and closing | core |
| Charts, ruler, toasts | `js/ui/` | Shared pieces | core, state |
| Backup | `js/app/backup.js`, `replace-record.js` | Export, import, undo, start over | state, ui |
| Updates | `js/app/updates.js` | Offers a new version, and applies it on a tap | ui, `sw.js` |
| Text size | `js/app/text-room.js` | Marks the page `narrow` or `tiny` for `css/small-screens.css`, by its width compared with its text | none |
| Scanner | `js/scanner/` | Camera, zoom, light, and three readers | core, worker |
| Screens | `js/screens/` | Today, logging, recipes, progress, water, you, setup | all above |
| Service worker | `sw.js` | Keeps the app's files, updates, the barcode list | none |
| Release checks | `tools/check/`, `tools/gate.js` | One file per kind of check | repository files |

**Most used modules** [EXTRACTED]: `core/dom.js` and `core/numbers.js` (56 importers each), `state/store.js` (50), `core/dates.js` (39), `ui/router.js` (36). A change there reaches everywhere, so run the whole test suite.

## Hotspots

| Where | Why it needs care | Tag |
| --- | --- | --- |
| `js/workers/bent-barcode.js` (703 lines) | Image processing with one unit test of 8 kinds of picture. The file is long because a Worker can't share the app's modules here | [EXTRACTED] |
| `js/core/serving-size.js` `parseServingSize()` | The most branches of any function (18). Labels come in many shapes | [EXTRACTED] |
| `js/domain/ingredient-amount.js`, `ingredient-food.js`, `recipe-text.js` | Many patterns that work together. They are built from named word lists, and one word more can change how other lines are read. Add a test line for each change | [EXTRACTED] |
| `js/domain/targets.js` `planFor()` | The safe limits for people live here. Change it only with `npm run montecarlo` | [EXTRACTED] |
| `js/screens/progress/` | 10 files and 4 unit tests of their own. The browser tests and the clumsy user cover the rest | [EXTRACTED] |
| Screens written as text | A missing `escapeHtml()` would show typed text as HTML. The security policy stops scripts, not layout damage. `npm run fuzz` types hostile text | [INFERRED] |
| `APP_ID` and `VERSION` at the top of `sw.js` | Repeats the app's name and version, since a service worker can't read the app's modules. `npm run check` compares them | [EXTRACTED] |
| `js/ui/ruler.js` `TICK_WIDTH` | The same 12 pixels as in `css/ruler.css`. `npm run check` compares them | [EXTRACTED] |
| `js/ui/ruler.js` | A key pressed before the ruler has a scale would fail. No way to reach it by hand was found | [AMBIGUOUS] |
| The order of the style files in `index.html` | Where two rules weigh the same, the later file wins. `npm run check` sees that every file is linked, not that the order is right | [EXTRACTED] |
| `package.json` | `npm audit` lists 2 moderate advisories: TypeDoc uses an old `minimatch`. A newer one breaks `npm run docs`, and none of it is part of what people download | [EXTRACTED] |

There are no `TODO` or `FIXME` notes in the app: `npm run check` refuses them [EXTRACTED]. Put-off work is in `.agents/handoff/LATER.md`.

## Recommendations

1. **Give the bent barcode reader more pictures to test against.** `tests/barcode-bars.js` draws them already.
2. **Add more unit tests to `js/screens/progress/`** before changing a chart there.

---

Codebase mapped: FMF Calories
Scope: the whole repository, except generated data (`js/data/foods-data.js`, `barcodes/`) and `vendor/`
Tech stack: JavaScript ES modules, HTML, CSS, a service worker, IndexedDB, no framework and no build step
Layers identified: 10
Key flows traced: 4
Hotspots flagged: 11
Next: [audits](audits/) for how maintainable the code is, [CONTRIBUTING.md](../CONTRIBUTING.md) to make a change, `npm run docs` for every function
