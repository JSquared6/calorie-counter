#!/usr/bin/env bash
# Offline PWA guardrail check. Read-only. Run from the app folder (the one with sw.js and index.html), or pass it:
#   bash tools/check.sh [app-folder]
# Exits non-zero when something needs fixing. Warnings (⚠) don't fail the check.
# Lines containing "check:allow" are skipped by the URL and inline-code scans (for a deliberate plain link).
set -u
cd "${1:-.}" || exit 1
[ -f sw.js ] && [ -f index.html ] || { echo "No sw.js and index.html here: run it from the app folder, or pass the folder."; exit 1; }
command -v node >/dev/null || { echo "Needs Node.js (node) on the PATH."; exit 1; }

node - <<'NODE'
const fs = require('fs'), path = require('path');
let failed = 0;
const head = t => console.log('\n' + t);
const ok = t => console.log('   ✓ ' + t);
const bad = t => { console.log('   ✗ ' + t); failed = 1; };
const warn = t => console.log('   ⚠ ' + t);
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } };
const walk = d => !fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true }).filter(e => !e.name.startsWith('.'))
  .flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name).split(path.sep).join('/')]);
const html = fs.readdirSync('.').filter(f => f.endsWith('.html'));
const rootCode = fs.readdirSync('.').filter(f => /\.(css|js|mjs)$/.test(f) && f !== 'sw.js' && !/config\.(js|mjs)$/.test(f));
const manifests = fs.readdirSync('.').filter(f => /^manifest\.(json|webmanifest)$/.test(f));
const DIRS = ['js', 'css', 'vendor', 'icons', 'img', 'images', 'fonts', 'audio', 'assets'];
const appFiles = [...html, ...rootCode, ...manifests, ...DIRS.flatMap(walk)];
const sw = read('sw.js');
// welcome/ is a separate page to share, not part of the app: it must pass sections 2 to 4 but is not precached.
const page = walk('welcome').filter(f => /\.(html|css|js)$/.test(f)); html.push(...page.filter(f => f.endsWith('.html')));
const code = [...html, ...page.filter(f => !f.endsWith('.html')), ...rootCode, 'sw.js', ...manifests, ...DIRS.filter(d => d !== 'icons' && d !== 'img' && d !== 'images' && d !== 'fonts' && d !== 'audio').flatMap(walk).filter(f => /\.(js|mjs|css|html)$/.test(f))];

head('1. Service worker precache matches the files on disk');
const m = sw.match(/const ASSETS\s*=\s*(\[[\s\S]*?\]);/);
if (!m) bad('no `const ASSETS = [...]` in sw.js');
else {
  let list = []; try { list = new Function('return ' + m[1])(); } catch (e) { bad('ASSETS is not a plain list of strings'); }
  const norm = u => u.replace(/^\.\//, '');
  const listed = list.map(norm).filter(u => u !== '' && u !== '/');
  const miss = appFiles.filter(f => !listed.includes(f)), gone = listed.filter(f => !fs.existsSync(f));
  miss.length ? bad('on disk but not in ASSETS (missing offline): ' + miss.join(', ')) : ok('every app file is precached');
  gone.length ? bad('in ASSETS but not on disk (the install will fail): ' + gone.join(', ')) : ok('every ASSETS entry exists');
  const parts = +(read('js/barcodes.js').match(/LIST_PARTS = (\d+)/) || [])[1], swParts = +(sw.match(/BAR_PARTS = (\d+)/) || [])[1], have = walk('barcodes').filter(f => /\/\d+\.txt$/.test(f)).length;
  parts === swParts && have === parts ? ok(`the barcode list is whole: ${have} files`) : bad(`the barcode list has ${have} files, js/barcodes.js expects ${parts} and sw.js ${swParts}`);
  if (!list.includes('./')) warn("ASSETS has no './' (the app's own address)");
  const refs = [...read('index.html').matchAll(/(?:src|href)="([^"#]+)"/g)].map(x => x[1]).filter(u => !/^(data:|blob:|https?:|mailto:|tel:)/.test(u)).map(norm).filter(u => !listed.includes(u));
  refs.length ? bad('index.html loads files that are not precached: ' + refs.join(', ')) : ok('everything index.html loads is precached');
}

head('2. Zero external requests');
// comment lines are skipped; third-party code in vendor/ only warns (libraries carry dead code paths and doc links)
const isComment = l => /^\s*(\/\/|\/\*|\*|<!--)/.test(l);
const vendorHits = [];
// A URL the app LOADS (src=, fetch(, url(, @import, <link>, a worker or socket...) fails. A URL in text or a plain
// link the user taps only warns: it requests nothing until tapped.
const LOADS = /(\bsrc\s*=|srcset\s*=|poster\s*=|\bdata\s*=|action\s*=|<link[^>]*href\s*=|fetch\(|import\s*\(?|url\(|@import|XMLHttpRequest|\.open\(|Worker\(|EventSource\(|WebSocket\(|sendBeacon\(|importScripts\(|register\()\s*['"`(]?\s*$/i;
const urlHits = [], textUrls = [];
for (const f of code) read(f).split('\n').forEach((l, i) => {
  if (/check:allow/.test(l) || isComment(l)) return;
  for (const x of l.matchAll(/https?:\/\/[^\s'"`)<>\\]+/g)) {
    if (/^https?:\/\/www\.w3\.org\//.test(x[0])) continue;
    const hit = `${f}:${i + 1} ${x[0]}`;
    if (f.startsWith('vendor/')) vendorHits.push(hit);
    else (LOADS.test(l.slice(Math.max(0, x.index - 80), x.index)) ? urlHits : textUrls).push(hit);
  }
});
urlHits.length ? bad('the app LOADS something from another site (CDN, font, script, fetch). Copy it into the app instead:\n      ' + urlHits.slice(0, 20).join('\n      ')) : ok('nothing loads from another site');
if (textUrls.length) warn(`${textUrls.length} URL(s) in text or plain links (fine if nothing loads them; mark the line check:allow to silence):\n      ` + [...new Set(textUrls)].slice(0, 6).join('\n      '));
const cssAll = code.filter(f => f.endsWith('.css')).map(read).join('\n');
/@import\s+url\(\s*['"]?https?:|url\(\s*['"]?https?:/.test(cssAll) ? bad('a stylesheet loads a remote file (font, image or @import)') : ok('no remote fonts or images in CSS');

if (page.length) {
  const has = f => fs.existsSync(f), lost = [], here = f => path.join(path.dirname(f), '.');
  for (const f of page) for (const x of read(f).matchAll(/(?:src|href)="([^"#]+)"|url\(([^)]+)\)/g)) { const u = x[1] || x[2]; if (!/^(data:|https?:)/.test(u) && !has(path.join(here(f), u))) lost.push(`${f}: ${u}`); }
  lost.length ? bad('the welcome page points at files that are not there: ' + lost.join(', ')) : ok('every file the welcome page uses exists');
}

head('3. CSP: strict, in every page, nothing inline');
for (const f of html) {
  const csp = (read(f).match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i) || [])[1];
  if (!csp) { bad(`${f}: no Content-Security-Policy meta tag`); continue; }
  const probs = [];
  if (!/default-src 'self'/.test(csp)) probs.push("default-src isn't 'self'");
  if (/'unsafe-inline'|'unsafe-eval'/.test(csp)) probs.push("allows 'unsafe-inline' or 'unsafe-eval'");
  if (/https?:|\s\*[\s;]|\*\./.test(csp)) probs.push('allows another site');
  if (!/object-src 'none'/.test(csp)) probs.push("no object-src 'none'");
  probs.length ? bad(`${f}: ${probs.join('; ')}`) : ok(`${f}: strict`);
}
const inline = [];
for (const f of code.filter(f => /\.(html|js|mjs)$/.test(f))) read(f).split('\n').forEach((l, i) => {
  if (/check:allow/.test(l) || isComment(l)) return;
  if (/\sstyle="|<style[\s>]|\son[a-z]+="|<script>|<script(?![^>]*\ssrc=)[^>]*>\s*\S|\beval\(|new Function\(/.test(l)) (f.startsWith('vendor/') ? vendorHits : inline).push(`${f}:${i + 1} ${l.trim().slice(0, 110)}`);
});
inline.length ? bad('inline styles, scripts, handlers or eval (the CSP blocks them):\n      ' + inline.slice(0, 20).join('\n      ')) : ok('no inline styles, scripts, handlers or eval');
if (vendorHits.length) warn(`vendor/ has ${vendorHits.length} URL or inline-code line(s). Fine if that code path never runs (the CSP blocks it anyway); check:\n      ` + vendorHits.slice(0, 6).join('\n      '));

head('4. Relative paths (works at username.github.io/any-repo/)');
const abs = [];
for (const f of html.filter(f => f !== '404.html')) for (const x of read(f).matchAll(/(?:src|href)="(\/[^"]*)"/g)) abs.push(`${f}: ${x[1]}`);
for (const f of manifests) { try { const j = JSON.parse(read(f)); for (const k of ['start_url', 'scope', 'id']) if (typeof j[k] === 'string' && j[k].startsWith('/')) abs.push(`${f}: ${k} ${j[k]}`); for (const ic of j.icons || []) if (/^\//.test(ic.src)) abs.push(`${f}: icon ${ic.src}`); } catch (e) { bad(`${f} is not valid JSON`); } }
for (const f of code.filter(f => /\.(js|mjs)$/.test(f))) for (const x of read(f).matchAll(/serviceWorker\.register\(\s*['"`]([^'"`]+)/g)) if (x[1].startsWith('/')) abs.push(`${f}: register('${x[1]}')`);
abs.length ? bad('root-absolute paths break on a subpath: ' + abs.join(', ')) : ok('index.html, the manifest and the service worker registration use relative paths');
if (!fs.existsSync('404.html')) warn('no 404.html: on GitHub Pages a wrong address shows GitHub\'s error page');
else {
  const p = (read('404.html').match(/url=(\/[^"';]*)/) || [])[1];
  let repo = ''; try { repo = path.basename(require('child_process').execSync('git rev-parse --show-toplevel', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()); } catch (e) { }
  if (!p) warn('404.html has no refresh to the app');
  else if (repo && p !== `/${repo}/` && !/\.github\.io$/.test(repo)) warn(`404.html sends visitors to ${p}, but this repository is "${repo}" (run setup.sh, or fix the three paths)`);
  else ok(`404.html sends wrong addresses to ${p}`);
}

head('5. Versions and saved-data schema');
const js = code.filter(f => /\.(js|mjs)$/.test(f)).map(read).join('\n');
const av = (js.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/) || [])[1];
const svm = sw.match(/VERSION\s*=\s*(APP_ID\s*\+\s*)?['"]([^'"]+)['"]/), swIdV = (sw.match(/APP_ID\s*=\s*['"]([^'"]+)['"]/) || [])[1] || '';
const sv = svm && [svm[0], (svm[1] ? swIdV : '') + svm[2]];
if (!av) warn('no APP_VERSION found in the scripts');
else if (!sv) warn('no VERSION in sw.js');
else (sv[1].endsWith(av) ? ok(`APP_VERSION ${av} matches sw.js VERSION ${sv[1]}`) : bad(`APP_VERSION ${av} but sw.js VERSION ${sv[1]}: bump them together, or devices keep old files`));
const sch = +(js.match(/SCHEMA_VERSION\s*=\s*(\d+)/) || [])[1];
const mig = js.match(/const MIGRATIONS\s*=\s*\{([\s\S]*?)\n\};/);
if (sch && mig) { const steps = [...mig[1].split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n').matchAll(/^\s*(\d+)\s*:/gm)].length; steps === sch - 1 ? ok(`SCHEMA_VERSION ${sch} with ${steps} migration step(s)`) : bad(`SCHEMA_VERSION ${sch} needs ${sch - 1} MIGRATIONS step(s), found ${steps}`); }

head('6. Storage names are unique to this app (one origin is shared by every repo on username.github.io)');
const id = (js.match(/APP_ID\s*=\s*['"]([^'"]+)['"]/) || [])[1];
if (!id) warn('no APP_ID constant: make sure every storage key, database and cache name has an app-specific prefix');
else {
  const swId = (sw.match(/APP_ID\s*=\s*['"]([^'"]+)['"]/) || [])[1];
  if (swId && swId !== id) bad(`APP_ID is "${id}" in the app but "${swId}" in sw.js`);
  const loose = [...js.matchAll(/localStorage\.(?:get|set|remove)Item\(\s*['"]([^'"]+)['"]/g)].map(x => x[1]).filter(k => !k.startsWith(id + '-'));
  loose.length ? bad(`localStorage keys without the "${id}-" prefix: ${[...new Set(loose)].join(', ')}`) : ok(`storage keys use the "${id}-" prefix`);
  if (/caches\.keys\(\)/.test(js + sw) && !/startsWith\(\s*APP_ID/.test(js + sw) && !new RegExp(`startsWith\\(\\s*['"]${id}`).test(js + sw)) warn('a caches.keys() clean-up may delete other apps\' caches: filter by your prefix');
}

head('7. Install readiness');
const ix = read('index.html');
const want = [[/name="viewport"[^>]*viewport-fit=cover/, 'viewport with viewport-fit=cover'], [/rel="manifest"/, 'manifest link'], [/rel="apple-touch-icon"/, 'apple-touch-icon'], [/name="apple-mobile-web-app-capable"/, 'apple-mobile-web-app-capable'], [/name="theme-color"/, 'theme-color']];
const lack = want.filter(([r]) => !r.test(ix)).map(([, n]) => n);
lack.length ? warn('index.html is missing: ' + lack.join(', ')) : ok('viewport, manifest, theme colour and iPhone home-screen tags present');
for (const f of manifests) { try { const j = JSON.parse(read(f)); const sizes = (j.icons || []).map(i => i.sizes); if (!sizes.includes('192x192') || !sizes.includes('512x512')) warn(`${f}: needs 192x192 and 512x512 icons`); if (!(j.icons || []).some(i => /maskable/.test(i.purpose || ''))) warn(`${f}: no maskable icon (Android crops the plain one)`); } catch (e) { } }

console.log(failed ? '\nSome checks failed.' : '\nAll guardrail checks passed.');
process.exit(failed);
NODE
