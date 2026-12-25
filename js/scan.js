/* Barcode scanning. Our reader (vendor/) ships with the app and works with no signal. Only the first lookup of a new
   product needs one: it asks Open Food Facts for the numbers, the user checks them, and the product is then saved on
   the phone. This lookup is the app's one request to another site. It sends the barcode and nothing about the user. */
'use strict';

const OFF_CREDIT = 'Product data from <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a>, under the Open Database License.';   // check:allow (a plain link)
const offUrl = code => `https://world.openfoodfacts.org/api/v2/product/${code}?fields=product_name,brands,serving_size,serving_quantity,nutriments,nutrition`;   // check:allow (user-started lookup)

// Digits only, with a valid check digit. 12-digit UPC-A and its 13-digit form with a leading 0 are one product.
// UPC-E is the short code on cans: six digits that stand for a full UPC-A, so it is written out in full first.
const okCheck = t => { const d = t.split('').map(Number), chk = d.pop(), s = d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0); return (10 - s % 10) % 10 === chk; };
function fromUpcE(t) { if (!/^[01]\d{7}$/.test(t)) return ''; const [n, a, b, c, d, e, f, k] = t; return n + (f < '3' ? a + b + f + '0000' + c + d + e : f === '3' ? a + b + c + '00000' + d + e : f === '4' ? a + b + c + d + '00000' + e : a + b + c + d + e + '0000' + f) + k; }
function cleanCode(t, format = '') {
  t = String(t).replace(/\D/g, ''); const short = t.length === 8 && (/upc.?e/i.test(format) || !okCheck(t)) ? fromUpcE(t) : ''; if (short) t = short;
  if (![8, 12, 13, 14].includes(t.length) || !okCheck(t)) return ''; return t.length === 12 ? '0' + t : t.length === 14 && t[0] === '0' ? t.slice(1) : t;
}
let readerP = null;
function loadReader() {
  return readerP || (readerP = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'vendor/zxing-reader.js';
    s.onload = () => { try { ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => f.endsWith('.wasm') ? 'vendor/zxing_reader.wasm' : f } }); ok(ZXingWASM); } catch (e) { no(e); } };
    s.onerror = () => no(new Error('reader')); document.head.append(s);
  }).catch(e => { readerP = null; throw e; }));
}
// Android's own barcode reader copes with blur, glare and any angle far better, so it goes first where the browser has it.
let phoneP = null;
const phoneReader = () => phoneP || (phoneP = (async () => { try { const f = (await BarcodeDetector.getSupportedFormats()).filter(x => ['ean_13', 'ean_8', 'upc_a', 'upc_e'].includes(x)); return f.includes('ean_13') ? new BarcodeDetector({ formats: f }) : null; } catch (e) { return null; } })());
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
// Copies the middle of a picture, cut to the shape of the box on screen, at up to max pixels. Only what the user sees is read.
function middle(src, w, h, shape, max) {
  const cw = Math.min(w, h * shape), ch = cw / shape, k = Math.min(1, max / Math.max(cw, ch)), c = canvasOf(cw * k, ch * k);
  c.getContext('2d', { willReadFrequently: true }).drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, c.width, c.height); return c;
}
function turned(src) { const c = canvasOf(src.width, src.height), x = c.getContext('2d', { willReadFrequently: true }); x.translate(c.width / 2, c.height / 2); x.rotate(Math.PI / 4); x.drawImage(src, -c.width / 2, -c.height / 2); return c; }
// With several barcodes in view, the one nearest the middle is the one being pointed at.
function nearest(l, w, h) { return l.filter(x => x.code).sort((a, b) => Math.hypot(a.x - w / 2, a.y - h / 2) - Math.hypot(b.x - w / 2, b.y - h / 2)).map(x => x.code)[0] || ''; }
async function readOwn(c) {
  const z = await loadReader(), r = await z.readBarcodes(c.getContext('2d').getImageData(0, 0, c.width, c.height), { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 8 });
  return nearest(r.map(x => ({ code: cleanCode(x.text, x.format), x: (x.position.topLeft.x + x.position.bottomRight.x) / 2, y: (x.position.topLeft.y + x.position.bottomRight.y) / 2 })), c.width, c.height);
}
async function readPhone(c) {
  const p = await phoneReader(); if (!p) return '';
  try { return nearest((await within(p.detect(c), 3000)).map(x => ({ code: cleanCode(x.rawValue, x.format), x: x.boundingBox.x + x.boundingBox.width / 2, y: x.boundingBox.y + x.boundingBox.height / 2 })), c.width, c.height); } catch (e) { phoneP = Promise.resolve(null); return ''; }
}
// Everything there is, for a still picture: the phone's reader, ours, and ours again for a barcode lying at a slant.
const readAll = async c => await readPhone(c) || await readOwn(c) || await readOwn(turned(c));
async function readPhoto(blob, shape) {
  const b = await createImageBitmap(blob), s = shape || b.width / b.height;
  try { return await readAll(middle(b, b.width, b.height, s, 2600)) || (b.width * b.height > 1e6 ? await readAll(middle(b, b.width, b.height, s, 1200)) : ''); } finally { b.close(); }
}
/* The live camera. Three things decide whether a barcode can be read: enough pixels across it, focus, and which lens the
   browser picked. So it asks for full HD, continuous focus and a 2× zoom (the phone is then held far enough away to
   focus), and moves to the main back camera when the one it was given can't focus. */
async function openCamera() {
  const ask = more => navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, ...more }, audio: false });
  const caps = s => { try { return s.getVideoTracks()[0].getCapabilities() || {}; } catch (e) { return {}; } }, focuses = c => (c.focusMode || []).includes('continuous');
  let s = await ask({ facingMode: 'environment' });
  try {
    if (caps(s).focusMode && !focuses(caps(s))) {
      const now = s.getVideoTracks()[0].getSettings().deviceId, main = (await navigator.mediaDevices.enumerateDevices()).find(d => d.kind === 'videoinput' && d.deviceId !== now && /\b0, facing back/i.test(d.label));
      if (main) { s.getTracks().forEach(t => t.stop()); s = await ask({ deviceId: { exact: main.deviceId } }).catch(() => ask({ facingMode: 'environment' })); }
    }
  } catch (e) { }
  try {   // the camera works without any of this
    const t = s.getVideoTracks()[0], c = caps(s), set = x => within(t.applyConstraints({ advanced: [x] }), 1500).catch(() => { });
    if (focuses(c)) await set({ focusMode: 'continuous' });
    if (c.zoom && c.zoom.max > 1) await set({ zoom: Math.min(2, c.zoom.max) });
  } catch (e) { }
  return s;
}
let within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms))]);
function scanSheet() {
  let stream = null, live = true, timer = 0;
  const stop = () => { live = false; clearTimeout(timer); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
  const leave = () => { stop(); backToAdd(); };
  sheet('Scan a barcode', `<div class="scan"><div class="cam" id="cam"><video id="camV" playsinline muted autoplay></video><i aria-hidden="true"></i></div><div class="stack"><p class="muted center" id="camT" role="status">Opening the camera…</p>
    <label class="btn">Take a photo instead<input type="file" id="camF" accept="image/*" capture="environment" class="vh"></label>
    <form id="camN" class="find" autocomplete="off"><input id="camC" type="text" inputmode="numeric" maxlength="18" placeholder="Or type the number" aria-label="Barcode number"><button class="btn">Look up</button></form><small class="center" id="camD" hidden></small></div></div>`, { back: leave, onClose: () => { stop(); render(); } });
  const say = t => { const e = $('#camT'); if (e && e.textContent !== t) e.textContent = t; }, found = c => { if (!live) return; stop(); Sfx.click(); Haptic.tap(); lookUp(c); };
  $('#camF').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; say('Reading the photo…');
    try { const c = await readPhoto(f); if (c) found(c); else say('No barcode found. Try again with it flat, sharp and filling the photo.'); } catch (x) { say('That photo couldn’t be read. Type the number instead.'); }
  });
  $('#camN').addEventListener('submit', e => { e.preventDefault(); const c = cleanCode($('#camC').value); if (c) found(c); else toast('That number doesn’t look right. Check it and try again.'); });
  (async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('none');
      const s = await openCamera(); if (!live) return s.getTracks().forEach(t => t.stop());
      stream = s; const v = $('#camV'), track = s.getVideoTracks()[0]; v.srcObject = s; await v.play().catch(() => { }); say('Point at the barcode, any way up');
      // still: a full-size photo from the running camera every few seconds, the picture "Take a photo" would give without leaving the app
      const phone = await phoneReader(), t0 = performance.now(); let n = 0, short = '', still = typeof ImageCapture === 'function' ? new ImageCapture(track) : null, nextStill = t0 + 2500;
      // An 8-digit code has little to check itself with, so in moving video it has to be read twice.
      const sure = c => { if (!c || c.length > 8 || c === short) return c; short = c; return ''; };
      const tick = async () => {
        if (!live) return;
        try {
          if (v.videoWidth && !document.hidden) {
            const box = $('#cam'), shape = box.clientWidth / box.clientHeight || 1, c = middle(v, v.videoWidth, v.videoHeight, shape, 1600), now = performance.now(), k = n++ % 3;
            let code = await readPhone(c);
            // Ours takes turns: as it is, a little smaller (which steadies noise and unlucky pixel edges), then turned for a slant.
            if (!code) code = await readOwn(k === 0 ? c : k === 1 ? middle(c, c.width, c.height, shape, Math.max(c.width, c.height) * .72) : turned(c)).catch(async e => { if (!await phoneReader()) throw e; return ''; });   // the phone's reader can carry on without ours
            code = sure(code);
            if (!code && still && live && now > nextStill) { try { code = await readPhoto(await within(still.takePhoto(), 4000), shape); } catch (e) { still = null; } nextStill = performance.now() + 3500; }
            if (code) return found(code); if (!live) return;
            const wait = now - t0; if (wait > 6000) say(wait > 14000 ? 'Still looking. A photo can work better in poor light.' : 'Hold it about a hand away, and tilt it if it shines');
            // Says what the camera is really doing, so a screenshot of a scan that won't work explains itself.
            if (wait > 14000 && $('#camD').hidden) { const st = track.getSettings ? track.getSettings() : {}; $('#camD').textContent = `Camera ${v.videoWidth} × ${v.videoHeight}, zoom ${fmt(st.zoom || 1, 1)}×, focus ${st.focusMode || 'unknown'}, ${phone ? 'phone reader' : 'built-in reader'}${still ? ', stills' : ''}`; $('#camD').hidden = false; }
          }
        } catch (e) { say('The scanner couldn’t start. Type the number instead.'); return; }
        timer = setTimeout(tick, 120);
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
