# FMF Calories

A quiet calorie counter. No account, no ads: what you log stays on your phone.

It is a static website with no build step and no server. Once GitHub Pages is on, it lives at **https://jsquared6.github.io/calorie-counter/**. Open it on a phone and add it to the home screen.

## Turn on GitHub Pages
Settings → Pages → Deploy from a branch → `main`, `/ (root)`. On a free GitHub plan the repository has to be public first.

## What leaves the phone
Nothing. The app asks no other website for anything. Barcodes are looked up in a list that comes with it (`barcodes/`): about 144,000 products sold in the United States, from [Open Food Facts](https://world.openfoodfacts.org). A product that isn't in the list is copied from its label once and saved on the phone.

To refresh the list, see the top of `tools/build-barcodes.js`.

## Working on it
```sh
npm install      # tools for checking; the app itself has no dependencies
npm start        # the app on your computer
npm run gate     # every check, in a few minutes
npm run docs     # a page for every module and function, in docs/reference/
```

| Read | For |
| --- | --- |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Your first change: setup, where things are, the checks, how the code is written |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How it is built, and why |
| [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md) | The main paths through the code, and the places that need care |
| [docs/RELEASING.md](docs/RELEASING.md) | Putting a version live, and taking one back |
| [CHANGELOG.md](CHANGELOG.md) | What changed when |

## Credits
Food values: USDA National Nutrient Database, Release 28, and FNDDS 2017-2018 (public domain). Product data in `barcodes/`: made from the Open Food Facts database, and available under the same [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Barcode reader: [zxing-wasm](https://github.com/Sec-ant/zxing-wasm), MIT.

Targets are estimates for healthy adults, not medical advice.
