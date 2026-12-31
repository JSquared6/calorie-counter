# CLAUDE.md

**FMF Calories**: an offline-first calorie counter. A static site, no build step, no server, on GitHub Pages at `jsquared6.github.io/calorie-counter/`. Built from `offline-pwa-starter`; design and nutrition rules come from the FMF Program.

Load the `offline-pwa-core` and `mobile-tactile-ux` skills before editing app files. They come from `offline-pwa-starter` (`./install-skills.sh`).

Multi-step work keeps a log in `.agents/handoff/` (rules in its README.md).

## Layout
Native ES modules in layers. A module imports from its own layer or an earlier one, never a later one: `config → core → data → state → domain → ui → app → scanner → screens → main.js`. `npm run check` holds that. A new file goes in `ASSETS` in `sw.js`. Read `docs/ARCHITECTURE.md` first; `docs/CODEBASE_MAP.md` follows the main flows, and `CONTRIBUTING.md` says how to add things and how the code is written.

| Path | What it is |
| --- | --- |
| `js/config.js` | Names and versions |
| `start-guard.js` | Plain script before the modules: opens the page again when a file got lost on the way |
| `js/core/` | Dates, numbers, text, page helpers, nutrients, limits, barcodes, reading labels |
| `js/data/` | `foods-data.js`, the built-in food list. Generated: `tools/build-foods.py` with the tables in `tools/foods/`. Also ingredient facts (`grocery-data.js`), other names for foods (`synonyms.js`) and what each release changed (`news.js`) |
| `js/state/` | The saved record: its shape (`model.js`), checking it (`hydrate.js`), migrating, saving (`store.js`, `database.js`) |
| `js/domain/` | Search, the log, recipes read from text, products, targets, learned burn, the weekly check-in, water |
| `js/ui/` | Router, bottom sheet, charts, ruler, toasts, sound |
| `js/app/` | Backup, updates and install, theme, news |
| `js/scanner/` | Camera and readers. `js/workers/bent-barcode.js` reads codes bent round cans, as a classic Worker that imports nothing |
| `js/screens/` | One folder per screen |
| `css/` | The styles, one file for each part of the app. `index.html` links them, and their order counts |
| `barcodes/` | The product list, in 64 files. Generated: `tools/build-barcodes.js`. A new list needs a new `BARCODES` name in `sw.js`. It isn't in `ASSETS`: the service worker fetches it after the app has opened |
| `docs/reference/` | TypeDoc output of `npm run docs`. Not in git |
| `icons/` | The app icon, made from `tools/icon.svg`. New artwork needs **new file names**: Android looks for a new icon only when the manifest changes |
| `welcome/` | The page to share with people who don't have the app. It stands alone: not in `ASSETS`, and it loads nothing from the app. Its pictures are screenshots with sample data: retake them when Today, the Log tray or Progress change. Share with a friend (`js/screens/you/share-sheet.js`) sends its link and shows it as a QR code, `icons/welcome-code.png`: if the address changes, make a new picture. It makes no offline claims (the owner's choice, and the same goes for the app's own banners, descriptions and README; messages that help when there is no signal are fine) |
| `vendor/` | zxing-wasm 3.1.9, self-hosted barcode reader |

## Rules
1. **`APP_ID` never starts with `fmf-`.** The FMF Program shares the origin, and its service worker deletes old `fmf-` caches. `APP_ID` is frozen once released.
2. **No outside requests at all** (the owner's rule). A scan looks at the person's own products first, then at `barcodes/`, then asks them to copy the label. `connect-src` is `'self'`, and `npm run check` and the smoke test hold it there.
3. **Weights are stored in kg, lengths in cm, water in ml,** whatever is shown. Nutrients are lists of eight in the order of `NUTRIENTS`; unknown is `null`, never 0.
4. **`changeRecord()` is the only way to change `state`,** and it saves too. Only `js/state/` and `js/domain/` call it; screens call the named functions there. Nothing is written before `isLoaded` is true: otherwise closing the app while it opens saves an empty record over the real one.
5. **What's on screen must survive a reload:** check typed values against `LIMITS` before saving (`stateFaults()` in `tests/monkey.js` catches it).
6. **Safe targets:** the goal is maintaining until the person answers lose, maintain or gain (`goalSet`); never suggest under 1,200 (women) or 1,500; no deficit under 18 or at a low healthy weight; at most 750 a day; check-ins move the burn by at most 250. The Monte Carlo test holds these.
7. **Look:** minimal and cozy. One accent colour (sage green) plus one each for protein, carbs and fat (bars and rings only, never text). No colour change for eating over or under, plain and kind words, no streaks to break. Colours only through the tokens in `css/tokens.css`.
8. The day is grouped by the time eaten (`mealGroupsOn`). Time and meal are the user's to give: never suggest a meal, and both can stay blank. New saved fields go in `createBlankState()` and `hydrate()`. After release, a changed shape bumps `SCHEMA_VERSION` with a migration. Scanned products are `state.barcodes` in memory and the `custom_barcodes` store on disk; a new store bumps `DATABASE_VERSION`. Backups hold the whole record, so a new field is in them by itself.
9. Anything a person can delete or add in bulk gets an Undo: `showToast(message, undo)`. `showMoment()` is only for setup, a saved meal and a new target.
10. No inline styles or scripts: use classes, or a `data-` attribute with `applyDataStyles()`.
11. Every bug fixed gets a test that fails without the fix.
12. **Before a release:** bump `APP_VERSION` and `VERSION` together, add a `CHANGELOG.md` entry and a plain-words `NEWS` entry in `js/data/news.js` (people see it after updating), run `npm run gate -- --full`, and get the owner's go-ahead: `main` is the live site. Every change that goes live has its own version, git tag (`vX.Y.Z`) and GitHub release. To bring one back, restore its files and release them under a new number.
