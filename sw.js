/**
 * The service worker: it keeps every file of the app on the phone, so the app opens without a connection.
 *
 * Raise VERSION together with APP_VERSION (js/config.js) on every release, or installed phones keep the old files.
 */

const worker = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

const APP_ID = 'calorie-counter'; // the same as APP_ID in js/config.js
const VERSION = APP_ID + '-v0.7.3';

/** Big optional files, such as PDFs and videos. They are kept once opened, and not downloaded ahead. */
const LARGE_FILES = APP_ID + '-large-v1';

/**
 * The barcode list (barcodes/, about 11 MB on the phone) changes rarely, so it has a cache of its own that app updates
 * keep. Change this name when tools/build-barcodes.js makes a new list.
 */
const BARCODES = APP_ID + '-barcodes-2026-12-28';
const BARCODE_PARTS = 64;
const DOWNLOADS_AT_ONCE = 4;

const CURRENT_CACHES = [VERSION, LARGE_FILES, BARCODES];

/**
 * Every file of the app. An install is all or nothing: a file named here that doesn't exist stops the update, and a file
 * missing here works online and breaks offline. `npm run check` compares this list with the folders.
 */
const ASSETS = [
  './',
  'index.html',
  '404.html',
  'start-guard.js',
  'css/tokens.css',
  'css/base.css',
  'css/layout.css',
  'css/today.css',
  'css/food-rows.css',
  'css/times.css',
  'css/notes.css',
  'css/buttons.css',
  'css/ruler.css',
  'css/fields.css',
  'css/logging.css',
  'css/sheets.css',
  'css/scanner.css',
  'css/tray.css',
  'css/charts.css',
  'css/setup.css',
  'css/bars.css',
  'css/moment.css',
  'css/touch.css',
  'css/small-screens.css',
  'css/feedback.css',
  'manifest.json',
  'js/app/backup.js',
  'js/app/install.js',
  'js/app/news.js',
  'js/app/replace-record.js',
  'js/app/text-room.js',
  'js/app/theme.js',
  'js/app/updates.js',
  'js/config.js',
  'js/core/barcode.js',
  'js/core/dates.js',
  'js/core/dom.js',
  'js/core/limits.js',
  'js/core/numbers.js',
  'js/core/nutrients.js',
  'js/core/objects.js',
  'js/core/product-facts.js',
  'js/core/promises.js',
  'js/core/serving-size.js',
  'js/core/text.js',
  'js/data/foods-data.js',
  'js/data/grocery-data.js',
  'js/data/news.js',
  'js/data/synonyms.js',
  'js/domain/body.js',
  'js/domain/checkin.js',
  'js/domain/food-log.js',
  'js/domain/food-search.js',
  'js/domain/foods.js',
  'js/domain/goals.js',
  'js/domain/habits.js',
  'js/domain/ingredient-amount.js',
  'js/domain/ingredient-food.js',
  'js/domain/ingredient-weight.js',
  'js/domain/measures.js',
  'js/domain/recipe-line.js',
  'js/domain/recipe-text.js',
  'js/domain/records.js',
  'js/domain/shipped-products.js',
  'js/domain/targets.js',
  'js/domain/typos.js',
  'js/domain/units.js',
  'js/domain/water.js',
  'js/main.js',
  'js/scanner/camera.js',
  'js/scanner/live-scan.js',
  'js/scanner/photo.js',
  'js/scanner/pictures.js',
  'js/scanner/readers.js',
  'js/screens/forms/about-form.js',
  'js/screens/forms/goal-form.js',
  'js/screens/forms/size-fields.js',
  'js/screens/forms/unit-choices.js',
  'js/screens/log/add-food.js',
  'js/screens/log/adding.js',
  'js/screens/log/credit.js',
  'js/screens/log/day-before.js',
  'js/screens/log/entry-actions.js',
  'js/screens/log/entry.js',
  'js/screens/log/food-rows.js',
  'js/screens/log/label-fields.js',
  'js/screens/log/meal.js',
  'js/screens/log/multiples.js',
  'js/screens/log/new-favorite.js',
  'js/screens/log/new-recipe.js',
  'js/screens/log/nutrient-rows.js',
  'js/screens/log/own-food.js',
  'js/screens/log/portion-amount.js',
  'js/screens/log/portion-html.js',
  'js/screens/log/portion.js',
  'js/screens/log/product-label.js',
  'js/screens/log/product-lookup.js',
  'js/screens/log/quick-calories.js',
  'js/screens/log/scan.js',
  'js/screens/log/tray.js',
  'js/screens/progress/body-sheet.js',
  'js/screens/progress/burn-card.js',
  'js/screens/progress/checkin-sheet.js',
  'js/screens/progress/eating-card.js',
  'js/screens/progress/history-sheet.js',
  'js/screens/progress/progress.js',
  'js/screens/progress/sizes.js',
  'js/screens/progress/time-range.js',
  'js/screens/progress/water-chart-card.js',
  'js/screens/progress/weight-card.js',
  'js/screens/recipe/draft.js',
  'js/screens/recipe/ingredient-sheet.js',
  'js/screens/recipe/recipe.js',
  'js/screens/recipe/review-sheet.js',
  'js/screens/recipe/text-sheet.js',
  'js/screens/setup/install-banner.js',
  'js/screens/setup/install-sheet.js',
  'js/screens/setup/progress-dots.js',
  'js/screens/setup/walkthrough.js',
  'js/screens/setup/welcome.js',
  'js/screens/today/animations.js',
  'js/screens/today/day.js',
  'js/screens/today/meals.js',
  'js/screens/today/today.js',
  'js/screens/water/add-water.js',
  'js/screens/water/water-card.js',
  'js/screens/water/water-sheet.js',
  'js/screens/you/my-foods.js',
  'js/screens/you/profile-sheets.js',
  'js/screens/you/share-sheet.js',
  'js/screens/you/target-sheet.js',
  'js/screens/you/you.js',
  'js/state/database.js',
  'js/state/hydrate.js',
  'js/state/migrations.js',
  'js/state/model.js',
  'js/state/store.js',
  'js/ui/banners.js',
  'js/ui/charts.js',
  'js/ui/controls.js',
  'js/ui/dials.js',
  'js/ui/route.js',
  'js/ui/router.js',
  'js/ui/ruler.js',
  'js/ui/sheet.js',
  'js/ui/sound.js',
  'js/ui/time-picker.js',
  'js/ui/toast.js',
  'js/ui/undo.js',
  'js/workers/bent-barcode.js',
  'vendor/zxing-reader.js',
  'vendor/zxing_reader.wasm',
  'vendor/zxing-LICENSE.txt',
  'icons/gauge-192.png',
  'icons/gauge-512.png',
  'icons/gauge-maskable-512.png',
  'icons/gauge-apple-180.png',
  'icons/welcome-code.png',
];

/** What a server says about a request. */
const HTTP = { ok: 200, found: 302, notFound: 404 };

/**
 * A request that skips the browser's own cache, which may still hold the old version.
 * Asks the server itself, so a new version never gets an old file from the browser's cache.
 * @param {string} url
 */
const freshRequest = (url) => new Request(url, { cache: 'reload' });

/* ---------- installing and updating ---------- */

/** Puts every file of this version in its cache. If one fails, the old version stays. */
async function downloadApp() {
  const cache = await caches.open(VERSION);
  await cache.addAll(ASSETS.map(freshRequest));
}

/** Only this app's old caches: other apps on the same origin (username.github.io) keep theirs. */
async function deleteOldCaches() {
  const names = await caches.keys();
  /**
   * True for a cache of this app that no present version uses.
   * @param {string} name
   */
  const isOld = (name) => name.startsWith(APP_ID + '-') && !CURRENT_CACHES.includes(name);
  await Promise.all(names.filter(isOld).map((name) => caches.delete(name)));
}

// A new version downloads in the background and then waits. The page shows the "Update available" popup and sends
// SKIP_WAITING when the person taps "Update now".
worker.addEventListener('install', (event) => event.waitUntil(downloadApp()));

worker.addEventListener('activate', (event) =>
  event.waitUntil(deleteOldCaches().then(() => worker.clients.claim())),
);

worker.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') worker.skipWaiting();
  if (event.data === 'FILL') event.waitUntil(downloadBarcodes());
});

/* ---------- the barcode list ---------- */

/**
 * True for a part of the product list.
 * @param {string} url
 */
const isBarcodeFile = (url) => /\/barcodes\/\d+\.txt$/.test(new URL(url).pathname);

/**
 * The download that is running, if any.
 * @type {Promise<void> | null}
 */
let barcodeDownload = null;

/**
 * Downloads the parts of the list this phone doesn't have yet. The app works without them, so a poor connection never
 * blocks an install: the page asks again each time it opens, and what did arrive is kept.
 */
function downloadBarcodes() {
  barcodeDownload ??= downloadMissingParts()
    .catch(() => {})
    .then(() => {
      barcodeDownload = null;
    });
  return barcodeDownload;
}

/** Fetches the parts of the product list that aren't kept yet, a few at a time. */
async function downloadMissingParts() {
  const cache = await caches.open(BARCODES);
  const kept = new Set((await cache.keys()).map((request) => request.url));
  const all = Array.from(
    { length: BARCODE_PARTS },
    (_, part) => new URL(`barcodes/${part}.txt`, worker.registration.scope).href,
  );
  const missing = all.filter((url) => !kept.has(url));
  /** Fetches one part after another until none is left. Several of these run side by side. */
  const downloadInTurn = async () => {
    while (missing.length) await cache.add(freshRequest(missing.pop()));
  };
  await Promise.all(Array.from({ length: DOWNLOADS_AT_ONCE }, downloadInTurn));
}

/**
 * Answers with a kept part of the product list, or fetches it and keeps it.
 * @param {Request} request
 */
async function answerBarcodeFile(request) {
  const cache = await caches.open(BARCODES);
  const kept = await cache.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.status === HTTP.ok) keep(BARCODES, request, response);
  return response;
}

/* ---------- answering requests ---------- */

/**
 * True for a file that is kept only once somebody opens it.
 * @param {string} url
 */
const isLargeFile = (url) => /\.(pdf|epub|mp4|webm|zip)$/i.test(new URL(url).pathname);

/**
 * Keeps a copy. A full disk doesn't matter: the file is then fetched again next time.
 * @param {string} cacheName
 * @param {Request} request
 * @param {Response} response
 */
function keep(cacheName, request, response) {
  const copy = response.clone();
  caches
    .open(cacheName)
    .then((cache) => cache.put(request, copy))
    .catch(() => {});
}

/**
 * Looks only in this app's own caches, never in those of another app on the same origin.
 * @param {Request} request
 */
async function findInCaches(request) {
  for (const name of [VERSION, LARGE_FILES]) {
    const cache = await caches.open(name);
    const kept = await cache.match(request, { ignoreSearch: true });
    if (kept) return kept;
  }
  return undefined;
}

/**
 * Answers a request for a page that has no file behind it: offline, or the server said 404 (an old link, a typo). The app's
 * own address gets the app. Any other is sent on to that address, because index.html finds its files by relative paths and
 * only works from its own folder.
 * @param {Request} request
 */
async function answerWithApp(request) {
  const home = new URL(worker.registration.scope);
  const { pathname } = new URL(request.url);
  const isHome = pathname === home.pathname || pathname === home.pathname + 'index.html';
  if (!isHome) return Response.redirect(home.href, HTTP.found);
  const cache = await caches.open(VERSION);
  return (await cache.match('index.html')) || Response.error();
}

/**
 * From the phone first. Only what isn't there comes from the network.
 * @param {Request} request
 */
async function answer(request) {
  const kept = await findInCaches(request);
  if (kept) return kept;
  const isPage = request.mode === 'navigate';
  try {
    const response = await fetch(request);
    if (response.status === HTTP.notFound && isPage) return answerWithApp(request);
    // Only whole files are kept: a part of one (status 206) can't be.
    if (response.status === HTTP.ok && isLargeFile(request.url))
      keep(LARGE_FILES, request, response);
    return response;
  } catch {
    return isPage ? answerWithApp(request) : Response.error();
  }
}

// A hard reload (Ctrl+Shift+R) goes past every service worker, by design of the browsers, so it can't work offline.
worker.addEventListener('fetch', (event) => {
  const { request } = event;
  const isOwnFile = new URL(request.url).origin === location.origin;
  if (request.method !== 'GET' || !isOwnFile) return;
  event.respondWith(
    isBarcodeFile(request.url)
      ? answerBarcodeFile(request).catch(() => Response.error())
      : answer(request),
  );
});
