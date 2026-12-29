/* Service worker: precaches every app file so the app runs with no signal after the first open.
   Bump VERSION with APP_VERSION (js/core.js) on every release, or installed devices keep the old files. */
const APP_ID = 'calorie-counter';                  // same as APP_ID in js/core.js
const VERSION = APP_ID + '-v0.7.0';
const LARGE = APP_ID + '-large-v1';            // optional big files (PDFs, media): cached on first use, not precached
// The barcode list (barcodes/, about 11 MB on the phone) changes rarely, so it has a cache of its own that app updates keep.
// Bump BARS when tools/build-barcodes.mjs makes a new list.
const BARS = APP_ID + '-barcodes-2026-12-28', BAR_PARTS = 64, isBars = url => /\/barcodes\/\d+\.txt$/.test(new URL(url).pathname);
// install is all-or-nothing (cache.addAll): a missing file here means the update never installs;
// a file missing from here works online and breaks offline. check.sh compares this list with the folder.
const ASSETS = [
  './', 'index.html', '404.html', 'styles.css', 'manifest.json',
  'js/core.js', 'js/foods-data.js', 'js/foods.js', 'js/barcodes.js', 'js/plan.js', 'js/sound.js', 'js/sheet.js', 'js/dials.js', 'js/backup.js', 'js/release.js',
  'js/water.js', 'js/today.js', 'js/scan.js', 'js/bars.js', 'js/add.js', 'js/ingredients.js', 'js/recipe.js', 'js/progress.js', 'js/you.js', 'js/guide.js', 'js/welcome.js', 'js/main.js',
  'vendor/zxing-reader.js', 'vendor/zxing_reader.wasm', 'vendor/zxing-LICENSE.txt',
  'icons/gauge-192.png', 'icons/gauge-512.png', 'icons/gauge-maskable-512.png', 'icons/gauge-apple-180.png', 'icons/welcome-code.png',
];

self.addEventListener('install', e => {
  // A new version downloads in the background and WAITS: the page shows "Update ready" and switches only when tapped.
  // cache: 'reload' skips the HTTP cache, so a new version never gets stuck with an old file.
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))));
});
// Fetches the parts of the barcode list this phone doesn't have yet, a few at a time. The app works without them, so a poor
// connection never blocks an install: the page asks again each time it opens, and what did arrive is kept.
let filling = null;
const fillBars = () => filling || (filling = (async () => {
  const c = await caches.open(BARS), have = new Set((await c.keys()).map(r => new URL(r.url).pathname)), want = Array.from({ length: BAR_PARTS }, (_, i) => new URL(`barcodes/${i}.txt`, self.registration.scope).href).filter(u => !have.has(new URL(u).pathname));
  await Promise.all(Array.from({ length: 4 }, async () => { for (let u; (u = want.pop());) await c.add(new Request(u, { cache: 'reload' })); }));
})().catch(() => { }).then(() => { filling = null; }));
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); if (e.data === 'FILL') e.waitUntil(fillBars()); });
self.addEventListener('activate', e => {
  // Only this app's old caches: other apps on the same origin (username.github.io) keep theirs.
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(APP_ID + '-') && k !== VERSION && k !== LARGE && k !== BARS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Look only in this app's own caches, never in another app's on the same origin.
const fromCache = req => caches.open(VERSION).then(c => c.match(req, { ignoreSearch: true })).then(hit => hit || caches.open(LARGE).then(c => c.match(req, { ignoreSearch: true })));
// A page request with no file behind it: offline, or the host answered 404 (an old link, a typo).
// The app's own address gets the cached shell. Any other address is redirected to the app's address, because
// index.html loads its files by relative paths and only works from its own folder.
function appShell(req) {
  const home = new URL(self.registration.scope), path = new URL(req.url).pathname;
  if (path !== home.pathname && path !== home.pathname + 'index.html') return Response.redirect(home.href, 302);
  return caches.open(VERSION).then(c => c.match('index.html')).then(r => r || Response.error());
}
const isLarge = url => /\.(pdf|epub|mp4|webm|zip)$/i.test(new URL(url).pathname);
// Cache first; network for anything not cached; page requests fall back to the app shell.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (isBars(req.url)) return e.respondWith(caches.open(BARS).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res.status === 200) c.put(req, res.clone()).catch(() => { }); return res; }).catch(() => Response.error()))));
  e.respondWith(
    fromCache(req).then(hit => hit || fetch(req).then(res => {
      if (res.status === 404 && req.mode === 'navigate') return appShell(req);
      // only whole files are kept (a 206 partial response can't be cached)
      if (res.status === 200 && isLarge(req.url)) { const copy = res.clone(); caches.open(LARGE).then(c => c.put(req, copy)).catch(() => { }); }
      return res;
    }).catch(() => req.mode === 'navigate' ? appShell(req) : Response.error()))
  );
});
// Hard reload (Ctrl+Shift+R) bypasses every service worker by browser design, so it can't work offline. Phones have no hard reload.
