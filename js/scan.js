/* Barcode scanning. The reader (vendor/) ships with the app and works with no signal. Only the first lookup of a new
   product needs one: it asks Open Food Facts for the numbers, the user checks them, and the product is then saved on
   the phone. This lookup is the app's one request to another site. It sends the barcode and nothing about the user. */
'use strict';

const OFF_CREDIT = 'Product data from <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a>, under the Open Database License.';   // check:allow (a plain link)
const offUrl = code => `https://world.openfoodfacts.org/api/v2/product/${code}?fields=product_name,brands,serving_size,serving_quantity,nutriments,nutrition`;   // check:allow (user-started lookup)

// Digits only, with a valid check digit. 12-digit UPC-A and its 13-digit form with a leading 0 are one product.
function cleanCode(t) {
  t = String(t).replace(/\D/g, ''); if (![8, 12, 13, 14].includes(t.length)) return '';
  const d = t.split('').map(Number), chk = d.pop(), s = d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0);
  if ((10 - s % 10) % 10 !== chk) return ''; return t.length === 12 ? '0' + t : t.length === 14 && t[0] === '0' ? t.slice(1) : t;
}
let readerP = null;
function loadReader() {
  return readerP || (readerP = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'vendor/zxing-reader.js';
    s.onload = () => { try { ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => f.endsWith('.wasm') ? 'vendor/zxing_reader.wasm' : f } }); ok(ZXingWASM); } catch (e) { no(e); } };
    s.onerror = () => no(new Error('reader')); document.head.append(s);
  }).catch(e => { readerP = null; throw e; }));
}
async function readCode(img) {
  const z = await loadReader(), r = await z.readBarcodes(img, { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 });
  for (const x of r) { const c = cleanCode(x.text); if (c) return c; } return '';
}
function scanSheet() {
  let stream = null, live = true, timer = 0;
  const stop = () => { live = false; clearTimeout(timer); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
  const leave = () => { stop(); backToAdd(); };
  sheet('Scan a barcode', `<div class="cam" id="cam"><video id="camV" playsinline muted autoplay></video><i aria-hidden="true"></i></div><p class="muted center" id="camT" role="status">Opening the camera…</p>
    <label class="btn">Take a photo instead<input type="file" id="camF" accept="image/*" capture="environment" class="vh"></label>
    <form id="camN" class="find" autocomplete="off"><input id="camC" type="text" inputmode="numeric" maxlength="18" placeholder="Or type the number" aria-label="Barcode number"><button class="btn">Look up</button></form>`, { back: leave, onClose: () => { stop(); render(); } });
  const say = t => { const e = $('#camT'); if (e) e.textContent = t; }, found = c => { if (!live) return; stop(); Sfx.click(); Haptic.tap(); lookUp(c); };
  $('#camF').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; say('Reading the photo…');
    try { const c = await readCode(f); if (c) found(c); else say('No barcode found. Try again with it flat, sharp and filling the photo.'); } catch (x) { say('That photo couldn’t be read. Type the number instead.'); }
  });
  $('#camN').addEventListener('submit', e => { e.preventDefault(); const c = cleanCode($('#camC').value); if (c) found(c); else toast('That number doesn’t look right. Check it and try again.'); });
  (async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('none');
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (!live) return s.getTracks().forEach(t => t.stop());
      stream = s; const v = $('#camV'); v.srcObject = s; await v.play().catch(() => { }); say('Hold the barcode inside the frame');
      const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
      const tick = async () => {
        if (!live) return;
        try { if (v.videoWidth && !document.hidden) { cv.width = v.videoWidth; cv.height = v.videoHeight; cx.drawImage(v, 0, 0); const c = await readCode(cx.getImageData(0, 0, cv.width, cv.height)); if (c) return found(c); } } catch (e) { say('The scanner couldn’t start. Type the number instead.'); return; }
        timer = setTimeout(tick, 160);
      }; tick();
    } catch (e) { if (!live) return; const c = $('#cam'); if (c) c.hidden = true; say('No camera here, or it isn’t allowed. Take a photo or type the number.'); }
  })();
}
// Saved on this phone first. Then Open Food Facts. Then the label form, saved under this barcode.
async function lookUp(code) {
  const mine = S.foods.find(f => f.code === code); if (mine) return portionSheet('c:' + mine.id);
  const b = sheet('Looking it up…', '<p class="muted">Asking Open Food Facts about this product.</p>', { back: backToAdd, onClose: render });
  const r = await fetchProduct(code); if (!b.isConnected || !sheetEl().open) return;   // the user moved on
  if (r.food) foodSheet(null, { ...r.food, code, src: 'off' }); else foodSheet(null, { code, why: r.why });
}
async function fetchProduct(code) {
  const byHand = 'Copy the label once and it’s saved under this barcode.';
  if (navigator.onLine === false) return { why: `No signal, so this new product can’t be looked up. ${byHand}` };
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 9000);
  try {
    const res = await fetch(offUrl(code), { signal: ac.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }), j = res.ok || res.status === 404 ? await res.json() : null;
    if (!j) return { why: `Open Food Facts is busy. ${byHand}` };
    const f = readProduct(j); return f ? { food: f } : { why: `Open Food Facts doesn’t have this one, or not all of its numbers. ${byHand}` };
  } catch (e) { return { why: `The lookup didn’t go through. ${byHand}` }; } finally { clearTimeout(t); }
}
// Reads both shapes Open Food Facts uses: `nutriments` and the newer `nutrition.aggregated_set`. Anyone can edit that
// site, so every value is range-checked, and null comes back unless it has a name and calories.
function readProduct(j) {
  const p = j && typeof j === 'object' && j.product; if (!p || typeof p !== 'object') return null;
  const old = p.nutriments && typeof p.nutriments === 'object' ? p.nutriments : {}, agg = p.nutrition && p.nutrition.aggregated_set && p.nutrition.aggregated_set.nutrients || {};
  const get = k => { const a = own(agg, k) && agg[k] ? agg[k].value : null, v = own(old, k + '_100g') ? old[k + '_100g'] : a; return !['number', 'string'].includes(typeof v) || String(v).trim() === '' || !isFinite(+v) || +v < 0 ? null : +v; };
  let kc = get('energy-kcal'); if (kc == null) { const kj = get('energy-kj') ?? get('energy'); if (kj != null) kc = kj / 4.184; }
  const na = get('sodium'), n = [kc, get('proteins'), get('carbohydrates'), get('fat'), get('fiber'), get('sugars'), get('saturated-fat'), na == null || na > 10 ? null : na * 1000];   // over 10 g of sodium in 100 g is a milligram/gram mix-up, common there: better unknown than wrong
  if (kc == null || kc > 950 || n.slice(1, 7).some(v => v != null && v > 101)) return null;
  const title = typeof p.product_name === 'string' ? p.product_name.trim() : '', brand = typeof p.brands === 'string' ? p.brands.split(',')[0].trim() : ''; if (!title && !brand) return null;
  const name = (title && brand && !plain(title).includes(plain(brand)) ? `${title}, ${brand}` : title || brand).slice(0, 120);
  const sq = ['number', 'string'].includes(typeof p.serving_quantity) ? +p.serving_quantity : 0, g = sq > 0 && sq <= 2000 ? sq : 100, serving = g === sq && typeof p.serving_size === 'string' && p.serving_size.trim() ? p.serving_size.trim().slice(0, 60) : `${r2(g)} g`;
  return { name, serving, g, n: timesN(n, g / 100) };
}
