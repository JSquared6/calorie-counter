# CLAUDE.md

**FMF Calories**: an offline-first calorie counter. A static site, no build step, no server, on GitHub Pages at `jsquared6.github.io/calorie-counter/`. Built from `offline-pwa-starter`; design and nutrition rules come from the FMF Program.

Load the `offline-pwa-core` and `mobile-tactile-ux` skills before editing app files. They come from `offline-pwa-starter` (`./install-skills.sh`).

Multi-step work keeps a log in `.agents/handoff/` (rules in its README.md).

## Layout
Classic scripts sharing one global scope, loaded in this order. A new file goes in `index.html` before `js/main.js` **and** in `ASSETS` in `sw.js`.

| Path | What it is |
| --- | --- |
| `js/core.js` | Names and versions, helpers, the saved shape (`BLANK`, `hydrate`, `MIGRATIONS`, `LIMITS`), storage, `save()` |
| `js/foods-data.js` | The built-in food list. Generated: `tools/build-foods.py` with `common-foods.tsv` (everyday names), `dishes.tsv` (prepared dishes) and `mixes.tsv` (simple meals from ingredients) |
| `js/foods.js` | Search (other names, typos, near matches), portions, the log |
| `js/ingredients.js` | Reads recipe lines typed or pasted by a person: the amount, the unit, and the food it most likely is (`GROCERY`). `ask` marks a guess |
| `js/recipe.js` | The recipe screens: paste, look it over, change one ingredient. A recipe is a saved meal with `recipe: { makes, lines }` |
| `js/barcodes.js` | Barcodes: the person's own products, reading serving sizes, catching wrong numbers, and `findProduct()` for the list that ships with the app |
| `barcodes/` | That list, in 64 files. Generated: `tools/build-barcodes.mjs`. A new list needs a new `BARS` name in `sw.js`. It isn't in `ASSETS`: the service worker fetches it after the app has opened |
| `js/plan.js` | Units, weight trend, targets, learned burn, the weekly check-in |
| `js/water.js` | Water: the card on Today, its sheet, and its chart on Progress. One total a day in ml (`S.water`), apart from the food log |
| `js/dials.js` | The calorie arc, the macro rings, and the ruler that sets an amount |
| `js/guide.js` | The walkthrough after setup, and the home screen steps for iPhone and Android |
| `js/sheet.js` | The bottom sheet, choices, charts, and `SCREENS` / `AFTER` |
| `js/bars.js` | A second barcode reader, for codes bent round cans. Runs as a Worker from `js/scan.js`, so it is in `ASSETS` but not `index.html` |
| `js/today.js` `add.js` `scan.js` `progress.js` `you.js` `welcome.js` | The screens |
| `js/backup.js` `release.js` `sound.js` | Backup, updates and install, sound and vibration |
| `js/main.js` | Router, theme, start-up. Loads last |
| `icons/` | The app icon, made from `tools/icon.svg`. New artwork needs **new file names**: Android looks for a new icon only when the manifest changes |
| `welcome/` | The page to share with people who don't have the app. It stands alone: not in `ASSETS`, and it loads nothing from the app. Its pictures are screenshots with sample data: retake them when Today, the Log tray or Progress change. Share with a friend (`js/you.js`) sends its link and shows it as a QR code, `icons/welcome-code.png`: if the address changes, make a new picture. It makes no offline claims (the owner's choice, and the same goes for the app's own banners, descriptions and README; messages that help when there is no signal are fine) |
| `vendor/` | zxing-wasm 3.1.9, self-hosted barcode reader |

## Rules
1. **`APP_ID` never starts with `fmf-`.** The FMF Program shares the origin, and its service worker deletes old `fmf-` caches. `APP_ID` is frozen once released.
2. **No outside requests at all** (the owner's rule). A scan looks at the person's own products first, then at `barcodes/`, then asks them to copy the label. `connect-src` is `'self'`, and `tools/check.sh` and the smoke test hold it there.
3. **Weights are stored in kg, lengths in cm, water in ml,** whatever is shown. Nutrients are lists of eight in the order of `NUTS`; unknown is `null`, never 0.
4. **Nothing is written before `loaded` is true.** Otherwise closing the app while it opens saves an empty record over the real one.
5. **What's on screen must survive a reload:** check typed values against `LIMITS` before saving (`stateFaults()` in `tests/monkey.js` catches it).
6. **Safe targets:** the goal is maintaining until the person answers lose, maintain or gain (`goalSet`); never suggest under 1,200 (women) or 1,500; no deficit under 18 or at a low healthy weight; at most 750 a day; check-ins move the burn by at most 250. The Monte Carlo test holds these.
7. **Look:** minimal and cozy. One accent colour (sage green) plus one each for protein, carbs and fat (bars and rings only, never text). No colour change for eating over or under, plain and kind words, no streaks to break. Colours only through the tokens in `styles.css`.
8. The day is grouped by the time eaten (`dayGroups`). Time and meal are the user's to give: never suggest a meal, and both can stay blank. New saved fields go in `BLANK()` and `hydrate()`. After release, a changed shape bumps `SCHEMA_VERSION` with a migration. Scanned products are `S.barcodes` in memory and the `custom_barcodes` store on disk; a new store bumps `DB_VERSION`. Backups hold the whole record, so a new field is in them by itself.
9. Anything a person can delete or add in bulk gets an Undo: `toast(message, undo)`. `moment()` is only for setup, a saved meal and a new target.
10. No inline styles or scripts: use classes, or `data-dash` with `paint()`.
11. Every bug fixed gets a test that fails without the fix.
12. **Before a release:** bump `APP_VERSION` and `VERSION` together, add a `CHANGELOG.md` entry and a plain-words `NEWS` entry in `js/release.js` (people see it after updating), run `npm run gate -- --full`, and get the owner's go-ahead: `main` is the live site. Every change that goes live has its own version, git tag (`vX.Y.Z`) and GitHub release. To bring one back, restore its files and release them under a new number.
