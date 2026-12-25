# FMF Calories

A quiet calorie counter that works with no signal. No account, no ads: what you log stays on your phone.

It is a static website with no build step and no server. Once GitHub Pages is on, it lives at **https://jsquared6.github.io/calorie-counter/**. Open it on a phone and add it to the home screen.

## Turn on GitHub Pages
Settings → Pages → Deploy from a branch → `main`, `/ (root)`. On a free GitHub plan the repository has to be public first.

## What leaves the phone
Only one thing: scanning a **new** barcode sends that number to [Open Food Facts](https://world.openfoodfacts.org). The product is then saved on the phone, so the next scan needs no signal.

## Checks
```sh
npm install                  # test tools only; the app has no dependencies
npm run gate                 # the release gate: everything below, about a minute
npm run gate -- --full       # the deep version, about ten minutes

npm run check                # guardrails: offline files, security policy, versions, storage names
npm test                     # unit and screen tests
npm run fuzz                 # random and hostile input, memory-capped
npm run e2e                  # smoke test in real Chrome, offline
npm run perf                 # speed on a slow phone with five years of data
npm run soak -- 60           # a clumsy user for 60 minutes: leaks, lost data, crashes
npm run montecarlo -- 2000   # simulated people over six months: are the targets safe and sensible?
```

## Credits
Food values: USDA National Nutrient Database, Release 28, and FNDDS 2017-2018 (public domain). Product data: Open Food Facts, [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Barcode reader: [zxing-wasm](https://github.com/Sec-ant/zxing-wasm), MIT.

Targets are estimates for healthy adults, not medical advice.
