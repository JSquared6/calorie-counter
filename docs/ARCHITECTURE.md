# Architecture

FMF Calories is a static website that behaves like an app: it can be installed, it opens without a connection, and everything a person logs stays on their phone. There is no server, no account and no build step. The files in this repository are the files that people's phones run.

Start here, then read the module you need. Every module opens with a comment that says what it is for. The full list of functions is in the generated reference (`npm run docs`, then open `docs/reference/index.html`).

## The layers

The app is made of ES modules in ten layers. **A module may import from its own layer and from the ones earlier in this table, never from a later one.** `npm run check` enforces it, and refuses circles.

| Layer | What it holds | May touch the page? |
| --- | --- | --- |
| `js/config.js` | Names and version numbers | no |
| `js/core/` | Small tools that know nothing of the app's data: dates, numbers, text, barcodes, reading a label | only `dom.js` |
| `js/data/` | Tables: the food list, ingredient facts, synonyms, what each release changed | no |
| `js/state/` | The person's record: its shape, checking it, migrating it, saving it | no |
| `js/domain/` | What the app knows about food and bodies: targets, search, recipes, water | no |
| `js/ui/` | Pieces every screen uses: the router, the sheet, charts, the ruler, toasts, sound | yes |
| `js/app/` | Things around the app: backup, updates, install, theme, text size, what's new | yes |
| `js/scanner/` | The camera and the barcode readers | yes |
| `js/screens/` | One folder per screen or sheet | yes |
| `js/main.js` | Start-up. Imports every screen | yes |

`js/workers/bent-barcode.js` stands apart. It runs in a Worker, shares nothing, and talks to `js/scanner/readers.js` by messages. `sw.js` is the service worker, also on its own. `start-guard.js` is a plain script that runs before the modules: when one of them gets lost on the way, no other runs, and the guard opens the page again.

```mermaid
flowchart TB
  main[main.js: start-up] --> screens
  screens[screens: today, log, recipe, progress, you, setup, water] --> scanner[scanner: camera, readers]
  screens --> app[app: backup, updates, news]
  screens --> ui[ui: router, sheet, charts, ruler]
  screens --> domain[domain: targets, search, recipes, food log]
  app --> ui
  ui --> domain
  domain --> state[state: record, hydrate, migrate, save]
  domain --> data[data: foods, ingredients]
  state --> core[core: dates, numbers, text]
  scanner -. messages .-> worker[workers/bent-barcode.js]
  state --> idb[(IndexedDB and localStorage)]
  sw[sw.js: service worker] -. serves files .-> main
```

## The four ideas to know

### 1. One record, changed in one way

`state` in `js/state/store.js` is the person's whole record. Its shape is written down in `js/state/model.js`. Every module can read it. To the type checker it is read-only all the way down, and the one way to change it also saves it:

```js
changeRecord((record) => {
  record.body.push(weighIn);
});
```

Only `js/state/` and `js/domain/` do this. Each change has a function with a name there (`logFood()`, `setTarget()`, `removeRecord()`), and the screens call those: `npm run lint` refuses `changeRecord()` in a screen, and `npm run types` refuses `state.body.push(…)` anywhere.

`changeRecord()` waits 150 ms and then writes everything once, to IndexedDB and to a small copy in localStorage. Nothing is written until the saved record has been read (`isLoaded`): otherwise closing the app while it opens would save an empty record over the real one.

### 2. A screen is two functions

```js
registerScreen('progress', { html: progressHtml, wire: wireProgress });
```

`html()` returns the screen as text. `wire(view)` adds the handlers once it is on the page. After a change, `render()` draws the screen in the address again. There is no framework and no diffing: a screen is small enough to draw anew.

Everything that comes from saved data or from typing goes through `escapeHtml()` before it goes into HTML.

### 3. A sheet does the work

Almost everything a person does happens in the bottom sheet: `openSheet(title, html, options)` in `js/ui/sheet.js`. A function that opens one is called `openSomething`. A sheet that saves has a `saveSomething` that returns what still needs fixing, or `''` when it saved.

### 4. Unknown is null, never 0

Nutrients are lists of eight numbers in the order of `NUTRIENTS` (`js/core/nutrients.js`). A label that doesn't mention fibre gives `null`, and sums show it as unknown. Weights are always kept in kilograms, lengths in centimetres and water in millilitres, whatever unit is shown. `js/domain/units.js` and `js/domain/water.js` convert at the edge.

## The saved record

`AppState` in `js/state/model.js` describes every field. The short names in it (`q`, `ug`, `n`, `at`) are what sits on people's phones, so they stay.

| Field | What it is |
| --- | --- |
| `log` | Everything eaten: day, time, meal, amount, and its nutrients as they were that day |
| `body` | Weigh-ins and tape measurements, one record a day |
| `targets` | Daily targets, each from its date on |
| `water` | One total a day |
| `foods` | The person's own foods, favorites and recipes |
| `barcodes` | Scanned products. In IndexedDB they have a store of their own, `custom_barcodes` |
| `favs` | Starred foods, by key |
| `draft` | A recipe that isn't finished |
| `profile`, `settings` | About the person and their choices |

A food key says where a food lives: `u:01123` is in the built-in list, `c:…` is the person's own, `b:…` is a scanned product.

Reading goes through three steps, in this order: `migrate()` brings an older shape up to date, `hydrate()` checks every single field and replaces what makes no sense, and only then does the app use it. A backup file goes through the same steps.

## How it stays private and offline

- The service worker keeps every file in its `ASSETS` list. An install is all or nothing. The big barcode list (`barcodes/`) comes afterwards, in the background.
- A new version downloads in the background and waits until the person taps "Update now" in a popup. The app looks for one when it opens and when it comes back to the front. A version that waits is also installed when the app is closed completely and opened again: that is how browsers work. Either way, "What's new" shows once.
- The Content-Security-Policy in `index.html` allows no other website, no inline script and no inline style. Sizes and colours that depend on data go in `data-` attributes, which `applyDataStyles()` turns into styles.

## The rules behind the numbers

`js/domain/targets.js` suggests daily calories. Its limits are there to keep people safe, and thousands of simulated people check them (`npm run montecarlo`):

- never under 1,200 calories a day for women, or 1,500 for everyone else;
- no weight loss plan under 18, or at a low healthy weight;
- at most 750 calories a day under what the body burns;
- a weekly check-in moves the numbers by at most 250. There is one exception, for safety: someone who is under 18, or turns out to be at a low healthy weight, goes up to what they burn at once.

## Decisions, and why

| Decision | Reason | Cost |
| --- | --- | --- |
| No framework, no build step | The app is served as it is by GitHub Pages. Nothing to install, upgrade or break in five years | HTML is written as text, so escaping is up to the author |
| ES modules, over 120 small files | Each file says what it uses, and editors can follow it | More files to fetch on the first visit. Measured at 1.8 s on a slow phone and connection, against 3.5 s for the old scripts |
| Plain JavaScript with types in JSDoc | Editors and `npm run types` check it, and the browser runs it unchanged | Longer comments than TypeScript would need |
| One record in memory, no store library | One person, one record, one tab. The type checker and lint hold the one way to change it | A screen that changed something has to call `render()` itself |
| Style sheets by part of the app, linked one by one | A rule is easy to find, and the browser reads the files as they are | Their order in `index.html` matters |
| Whole screens are drawn again | Easy to follow: what you see is what `html()` returned | Animations have to remember what was shown before (`js/screens/today/animations.js`) |
| Exported names are unique | The tests can reach each by its name (`tests/modules.js`) | Now and then a longer name |
