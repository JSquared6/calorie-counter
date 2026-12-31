# Working on this app

Everything you need is in this repository. You need Node.js 22 or newer, and Chrome or Chromium for the browser tests.

## Your first ten minutes

```sh
npm install      # the tools for checking. The app itself has no dependencies
npm start        # the app at http://127.0.0.1:8080/calorie-counter/
npm test         # about 30 seconds
```

Change a file, reload the page, and you see it. `npm start` leaves the service worker out, because it would keep showing the old files. `npm start -- --offline` includes it.

Then read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), which takes about ten minutes. [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md) follows the main paths through the code, and says which places need care.

## Where do I change…

| I want to… | Go to |
| --- | --- |
| change words on a screen | search for the words in `js/screens/` |
| change a colour or a distance | `css/tokens.css` |
| change how the daily target is worked out | `js/domain/targets.js`, then `npm run montecarlo` |
| teach the search another word for a food | `js/data/synonyms.js` |
| teach recipes an ingredient, or what it weighs | `js/data/grocery-data.js` |
| add a food to the built-in list | `tools/foods/*.tsv`, then `tools/build-foods.py` |
| change how something looks | the file in `css/` with the name of that part |
| change what is saved | "A new saved field" below |
| see what a function does | `npm run docs`, or hover over it in your editor |

## Recipes

### A new screen or sheet
1. Make a file in the folder of its screen in `js/screens/`, with a header like its neighbours'.
2. A sheet exports `openSomething()`. A screen calls `registerScreen()` and is imported in `js/main.js`.
3. Add the file to `ASSETS` in `sw.js`, or it is missing offline. `npm run check` tells you when you forget.

### A new saved field
1. Describe it in `js/state/model.js`, and give it a first value in `createBlankState()`.
2. Check it in `js/state/hydrate.js`. A field that isn't there is dropped the next time the app opens.
3. When old data has to change, raise `SCHEMA_VERSION` in `js/config.js` and add a step to `js/state/migrations.js`. Never drop what people logged.
4. Change it with a function in `js/domain/` that calls `changeRecord()`. That saves it too. Screens call your function: `state` is read-only for everyone else.
5. Backups hold the whole record, so there is nothing to do for them.

### A bug
Write a test that fails first, then fix it. The test stays.

## The checks

| Command | What it answers |
| --- | --- |
| `npm run check` | Is every file kept offline? Does nothing call another website? Do the version numbers agree? Do the layers hold? Do the guides name things that exist? |
| `npm run lint` | Are there mistakes, unused names, unexplained numbers, functions without a comment, or functions that are too long or tangled? |
| `npm run types` | Do the types in the comments agree with the code? It runs three times, because the app (`tsconfig.json`), the workers (`tsconfig.workers.json`) and the tools (`tsconfig.tools.json`) know different things: a page, a worker, Node. The tests aren't checked, apart from `tests/modules.js`. Nor is null: the compiler won't warn when a value that can be null is used as a number |
| `npm run format` | Lays the code out. Never argue about layout |
| `npm run docs:check` | Is every exported function described? |
| `npm test` | Do the parts and screens behave? |
| `npm run e2e` | Does a whole visit work in a real browser, offline too? |
| `npm run perf` | Is it quick on a slow phone with five years of data? Run it with nothing else running |
| `npm run fuzz` | Does it survive random and hostile input? |
| `npm run soak -- 10` | Does ten minutes of clumsy use lose data, leak memory or crash? |
| `npm run montecarlo -- 2000` | Are the targets of 2,000 simulated people safe? |
| `npm run mutate js/domain/targets.js` | Which rules in this file does no test guard? It changes them one at a time and runs the tests. Slow, so it isn't in the gate. Use it after writing tests |
| `npm run gate` | All of the above but `mutate`, in a few minutes. `-- --full` for the long version |

## How the code is written

- **One job per file.** When you can't say what a file is for in one sentence, it is two files.
- **Full words.** `quantity`, not `q`. The exceptions are the saved field names, which are on people's phones already.
- **Names for numbers.** `MAX_DEFICIT_KCAL`, with the unit in the name when it isn't obvious. `npm run lint` lets through only the plain ones, such as 0, 1, 2, 10 and 100.
- **A comment on every function** that says what it does, with its parameters. `npm run lint` asks for it.
- **Comments say why.** The code says what.
- **True or false reads as a question:** `isOpen`, `hasTouchedPage`, `canSend`.
- **The same work looks the same.** `openX()` opens a sheet, `saveX()` returns what needs fixing or `''`, `xHtml()` returns HTML, `wireX()` adds its handlers, `parseX()` reads text.
- **Escape what people type:** `escapeHtml()` around everything from `state` or a field.
- **No inline styles or scripts.** The security policy blocks them.
- **Import and export in the plain form only:** `import { a, b } from './file.js'` and `export const a`. No `import { a as b }`, no `import *`, no `export { a }` at the end. Browsers can read those, but `tests/modules.js` can't, and `npm run lint` refuses them. Exported names are unique for the same reason.
- **Nothing new to install** in the app itself.

## Names on the page

Element ids, classes, `data-` attributes and colour tokens are full words too. An id begins with its sheet or screen, then says its part: `portionQuantity`, `trayMeal`, `setupSkip`. Classes say what something is (`row-action`), not how it looks.

The styles are in `css/`, one file for each part of the app, and `index.html` links them in order: `tokens.css` with the colours and distances first, then the parts, and last the rules for every control (`touch.css`, `small-screens.css`, `feedback.css`). A new file has to be linked there and listed in `ASSETS`.

## How the tests are laid out

| Path | What it is |
| --- | --- |
| `tests/*.test.js` | One file per subject. They open the whole app in a simulated page (`tests/app-driver.js`) and use it as a person would |
| `tests/fuzz/` | Random input. When one fails it prints the smallest input that does |
| `tests/e2e/` | A real browser: `smoke.js` walks through the app, `perf.js` times it, `soak.js` runs the clumsy user of `tests/monkey.js` |
| `tests/montecarlo.js` | Simulated people over months |
| `tests/modules.js` | Lets a test read what is inside the modules: `app.get('state.log.length')`. For more than one expression, `app.run((value) => { … }, value)` runs a function inside the page |

## When something is odd

- **My change doesn't show.** An older service worker is still there. Clear the site data, or use a private window.
- **"No Chrome found".** Set `CHROME=/path/to/chrome`.
- **`npm run perf` fails now and then.** Something else was running. Try it alone.
- **A gate failed.** Read its own last line, `GATE OPEN` or `GATE CLOSED`, and the output above it.

To publish a version, follow [docs/RELEASING.md](docs/RELEASING.md).
