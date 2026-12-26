// Smoke test in a real browser against the real service worker. Every line should print PASS.   npm run e2e
const path = require('path'), fs = require('fs'); const FIX = path.join(__dirname, 'fixtures');
(async () => {
  const st = await require('./serve.cjs')(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(FIX, 'barcode.mjpeg')}`]), { b, base, watch, ready } = st;
  let failed = 0; const ok = (n, v, x = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n + (v ? '' : ' ' + x)); if (!v) failed = 1; };
  { const c = await b.newContext(), p = await c.newPage(), e = watch(p); await p.goto(base + 'old/link'); await p.waitForURL(u => String(u).startsWith(base) && !String(u).includes('old'), { timeout: 10000 }).catch(() => { }); await ready(p).catch(() => { });
    ok('first visit to a wrong address opens the app', p.url().startsWith(base + '#') && !e.length, p.url() + e); await c.close(); }

  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, permissions: ['camera'] }), p = await ctx.newPage(), errs = watch(p), external = [];
  const off = { product: { product_name: 'Test spread', brands: 'Brand', serving_size: '15 g', serving_quantity: 15, nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } } };
  await ctx.route('https://world.openfoodfacts.org/**', r => { external.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(off) }); });
  p.on('request', r => { if (!r.url().startsWith(new URL(base).origin) && !/^(data|blob):|openfoodfacts/.test(r.url())) external.push('OTHER ' + r.url()); });

  // sizes and overflow on every screen and sheet the walk passes through
  const small = [], wide = [], zoom = [], tight = [];
  // At 320 px, at 195 px (a 390 px phone enlarged to 200%), and with the phone on its side: no text outside its box, no bar button half off screen or covered.
  const narrow = async name => { for (const [w, h] of [[320, 640], [195, 422], [844, 390], [740, 360]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(120); const bad = await p.evaluate(() => { const sheet = document.querySelector('#sheet'), root = sheet.open ? sheet : document.body, out = [], vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden', r = document.createRange();
      for (const e of root.querySelectorAll('button:not(.wheel),.tabbar a,.mac,.btn,.tile,.sum,h1,h2,.f,.rows div')) { if (!vis(e) || e.closest('#toast,#moment')) continue; r.selectNodeContents(e); const a = e.getBoundingClientRect(); for (const t of r.getClientRects()) if (t.width && (t.left < a.left - 1.5 || t.right > a.right + 1.5)) { out.push('spill ' + (e.id || e.className || e.tagName) + ' ' + e.textContent.trim().slice(0, 14)); break; } }
      const texts = [...root.querySelectorAll('.mac span,.mac b')].map(e => { r.selectNodeContents(e); return r.getBoundingClientRect(); }); texts.forEach((a, i) => texts.slice(i + 1).forEach(b => { if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 3 && b.top < a.bottom - 3) out.push('macros overlap'); }));
      for (const e of root.querySelectorAll(sheet.open ? '.sheet-h button' : '.tabbar a,#addBtn')) { if (!vis(e)) continue; const a = e.getBoundingClientRect(), h = document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2); if (a.left < 0 || a.right > innerWidth + .5 || !e.contains(h)) out.push('out of reach ' + (e.id || e.textContent)); }
      const cam = root.querySelector('.cam:not([hidden])'); if (cam) { const a = cam.getBoundingClientRect(); if (a.width < 120 || (innerWidth > innerHeight && a.bottom > innerHeight)) out.push('camera cut off'); for (const e of root.querySelectorAll('#camT,.scan .btn,#camC')) { const x = e.getBoundingClientRect(); if (x.left < a.right - 1 && a.left < x.right - 1 && x.top < a.bottom - 1 && a.top < x.bottom - 1) out.push('camera covers ' + (e.id || e.className)); } }
      if (document.documentElement.scrollWidth > innerWidth) out.push('page is wider'); const sb = document.querySelector('#sheetBody'); if (sheet.open && sb.scrollWidth > sb.clientWidth) out.push('sheet is wider'); return [...new Set(out)]; }); bad.forEach(x => tight.push(`${w} ${name}: ${x}`)); }
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(60); };
  const look = async name => { await p.waitForTimeout(260); const r = await p.evaluate(() => { const root = document.querySelector('#sheet').open ? document.querySelector('#sheet') : document.body, vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
      return { small: [...root.querySelectorAll('button,a.note,.tabbar a,select,summary,input:not([type=checkbox]):not([type=file]),label.btn')].filter(e => vis(e) && !e.matches('.linkbtn')).map(e => { const r = e.getBoundingClientRect(); return [e.id || e.className || e.tagName, Math.round(r.width), Math.round(r.height)]; }).filter(x => x[1] < 48 || x[2] < 48),
        wide: document.documentElement.scrollWidth > innerWidth || (root.id === 'sheet' && document.querySelector('#sheetBody').scrollWidth > document.querySelector('#sheetBody').clientWidth), zoom: [...root.querySelectorAll('input:not([type=checkbox]):not([type=file]),select')].filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).length }; });
    r.small.forEach(x => small.push(name + ':' + x)); if (r.wide) wide.push(name); if (r.zoom) zoom.push(name); await narrow(name); };

  await p.goto(base); await ready(p); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller); await look('welcome');
  await ctx.setOffline(true); const before = st.hits;
  // the whole first day, in airplane mode
  await p.click('#wForm .primary'); await p.waitForSelector('#gGoal'); await look('goal'); await p.click('#gGoal [data-v=lose]'); await p.click('#wForm .primary'); await p.waitForSelector('#yBorn'); await look('about'); await p.click('#ySex [data-v=M]'); await p.fill('#yBorn', '1988'); await p.fill('#yFt', '5'); await p.fill('#yIn', '10'); await p.fill('#yKg', '190'); await p.click('#wForm .primary');
  await p.waitForSelector('#gKg'); await p.fill('#gKg', '170'); await look('pace'); await p.click('#wForm .primary'); await p.waitForSelector('#b_waist'); await look('sizes'); await p.fill('#b_waist', '36'); await p.click('#wForm .primary'); await p.waitForSelector('.tall'); await look('plan'); await p.click('#wForm .primary'); for (const i of [1, 2, 3]) { await p.waitForFunction(i => location.hash === '#howto/' + i && document.querySelector('#gNext'), i); await look('howto ' + i); await p.click('#gNext'); } await p.waitForSelector('#hero');
  ok('a calm moment after setup, and it lets taps through', await p.evaluate(() => { const m = document.querySelector('#moment'); return !m.hidden && /all set/.test(m.textContent) && getComputedStyle(m).pointerEvents === 'none'; }));
  ok('offline: first setup gives a target', (await p.evaluate(() => S.targets[0].kcal)) > 1500);
  await look('today'); await p.click('#addBtn'); await look('tray'); await p.click('#tFav'); await look('favorites'); await p.click('[data-close]'); await p.click('#addBtn'); await p.click('#tFind'); await look('add'); await p.click('#aMealT'); await look('wheel'); await p.click('#aMealT'); await p.fill('#aQ', 'oatmeal'); await look('search'); await p.click('[data-open="0"]'); await look('portion'); await p.click('#pSave'); await p.waitForSelector('#aQ'); await p.click('#aQuickN'); await look('quick'); await p.fill('#n_kcal', '250'); await p.click('#qForm .primary'); await p.waitForTimeout(200);
  ok('offline: food is found and logged', (await p.evaluate(() => S.log.length)) === 2);
  
  // a sheet that opens another: the first one's late close event must not eat the second one's
  await p.evaluate(() => { window._k = JSON.stringify(S); S.targets = []; S.profile.goalSet = false; S.profile.goal = 'keep'; location.hash = '#you'; }); await p.waitForSelector('#yAbout'); await p.evaluate(() => render()); await p.click('#yAbout'); await p.click('#ySheet .primary'); await p.waitForSelector('#gGoal'); await look('goal sheet'); await p.click('#gGoal [data-v=gain]'); await p.click('#ySheet .primary'); await p.waitForTimeout(200);
  ok('About you leads to the goal question, and You shows the answer', /Gain weight/.test(await p.textContent('#yGoal'))); await p.evaluate(() => { S = hydrate(JSON.parse(window._k)); save(); location.hash = '#today'; }); await p.waitForSelector('#hero');
  // the swipe and the ruler, moved the way a finger moves them: by scrolling
  await p.evaluate(() => { document.querySelector('.sw').scrollLeft = 400; }); await p.waitForTimeout(400); await look('swiped');
  ok('a swiped row shows Duplicate and Delete, and deletes nothing by itself', await p.evaluate(() => { const w = document.querySelector('.sw'), a = w.querySelector('.del').getBoundingClientRect(), h = document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2); return w.scrollLeft > 90 && h.closest('.del') && S.log.length === 2; }));
  await p.click('.sw .del'); await p.waitForTimeout(100); const gone = await p.evaluate(() => S.log.length); await p.click('#undo'); ok('Delete behind the row works, and Undo puts it back', gone === 1 && (await p.evaluate(() => S.log.length)) === 2);
  await p.evaluate(() => portionSheet('u:01123')); await p.waitForTimeout(300); const from = await p.evaluate(() => { const v = +document.querySelector('#pQ').value; document.querySelector('#pR').scrollLeft += 12 * 3 + 4; return v; }); await p.waitForTimeout(500);
  ok('the ruler stops on a tick and sets the amount', await p.evaluate(v => +document.querySelector('#pQ').value === v + .75 && document.querySelector('#pR').scrollLeft % 12 < 1, from), await p.inputValue('#pQ'));
  await p.evaluate(() => closeSheet()); await p.waitForTimeout(100);
  await p.click('.meal-n[data-group]'); await p.click('#mFav'); await look('meal'); await p.click('[data-close]'); await p.waitForTimeout(100); await p.click('#macs'); await look('detail'); await p.click('[data-close]'); await p.waitForTimeout(100);
  for (const h of ['#progress', '#you', '#nope', '#today']) { await p.evaluate(h => { location.hash = h; }, h); await look(h); }
  await p.evaluate(() => { location.hash = '#progress'; }); await p.waitForSelector('#weigh'); await p.click('#weigh'); await p.click('#bForm summary'); await look('weigh'); await p.click('[data-close]'); await p.evaluate(() => { location.hash = '#you'; }); await p.waitForSelector('#yTarget'); await p.evaluate(() => installSheet()); await look('home screen'); await p.click('[data-close]'); await p.waitForTimeout(100); for (const s of ['#yAbout', '#yGoal', '#yTarget', '#yFoods']) { await p.click(s); await look(s); await p.click('[data-close]'); await p.waitForTimeout(100); }
  for (const r of ['#today', '#you', 'index.html', 'index.html?x=1#progress', 'some/deep/path']) { await p.goto(base + r); await p.reload(); await ready(p); }
  ok('offline: every address reloads from the device, data intact', (await p.evaluate(() => S.log.length)) === 2);
  ok('offline: 0 requests reached the server', st.hits === before, String(st.hits - before));

  // the barcode reader itself, offline: a photo, then an unknown product with no signal
  await p.evaluate(() => { location.hash = '#today'; }); await p.waitForSelector('#addBtn'); await p.evaluate(() => { navigator.mediaDevices._g = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('off')); }); await p.click('#addBtn'); await p.click('#tScan'); await look('scan');
  await p.setInputFiles('#camF', path.join(FIX, 'barcode.png')); await p.waitForSelector('#fForm', { timeout: 15000 }); await look('label'); ok('offline: a photo of a barcode is read, and the label form opens', /No signal|didn’t go through/.test(await p.textContent('#sheet')));
  await p.click('[data-close]'); await ctx.setOffline(false);
  // live camera, online
  await p.evaluate(() => { navigator.mediaDevices.getUserMedia = navigator.mediaDevices._g; }); await p.waitForTimeout(100); await p.click('#addBtn'); await p.click('#tScan'); await p.waitForSelector('#fForm', { timeout: 25000 }).catch(() => { });
  ok('live camera reads a barcode and looks it up', external.length === 1 && external[0].includes('/product/3017620422003?'), JSON.stringify(external) + await p.textContent('#sheet'));
  if (external.length) { await p.click('#fForm .primary'); await p.waitForSelector('#pSave'); await p.click('#pSave'); await p.click('#tScan'); await p.waitForSelector('#pSave', { timeout: 25000 }); ok('the second scan uses the saved product, no request', external.length === 1); await p.click('[data-back]'); await p.click('[data-close]'); }

  // hard barcodes in the live camera: a drawn scene stands in for the camera and, like one, gives the size it is asked for
  await p.evaluate(() => {
    const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'], R = s => [...s].map(x => x === '1' ? '0' : '1').join(''), G = s => [...R(s)].reverse().join('');
    const ean = c => '101' + [...c.slice(1, 7)].map((d, i) => P[c[0]][i] === 'L' ? L[d] : G(L[d])).join('') + '01010' + [...c.slice(7)].map(d => R(L[d])).join('') + '101';
    const upce = c => '101' + [...c.slice(1, 7)].map((d, i) => ['EEEOOO', 'EEOEOO', 'EEOOEO', 'EEOOOE', 'EOEEOO', 'EOOEEO', 'EOOOEE', 'EOEOEO', 'EOEOOE', 'EOOEOE'][c[7]][i] === 'E' ? G(L[d]) : L[d]).join('') + '010101';
    // codes: [text, x, y (parts of the picture), bar width (part of the picture's width), degrees], each held 3° off straight, as a hand would
    window.scene = codes => { navigator.mediaDevices.getUserMedia = async ({ video }) => {
      const W = Math.min(1920, video.width.ideal), H = Math.round(W * 9 / 16), c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'), draw = () => {
        g.fillStyle = '#b9b2a6'; g.fillRect(0, 0, W, H); for (const [t, x, y, m, deg] of codes) { const b = t.length === 8 ? upce(t) : ean(t), u = m * W, w = b.length * u; g.save(); g.translate(x * W, y * H); g.rotate((deg + 3) * Math.PI / 180); g.fillStyle = '#eee'; g.fillRect(-w / 2 - 10 * u, -w / 3 - 5, w + 20 * u, w * .66 + 10); g.fillStyle = '#222'; [...b].forEach((z, i) => z === '1' && g.fillRect(-w / 2 + i * u, -w / 3, u, w * .66)); g.restore(); } };
      draw(); clearInterval(window._sc); window._sc = setInterval(draw, 50); return c.captureStream(20); }; };
  });
  const A = '3017620422003', far = 1.45 / 1920;
  for (const [name, code, want] of [['sideways', [[A, .5, .5, .002, 90]], A], ['at a slant', [[A, .5, .5, .002, 45]], A], ['small, as in the first report from a phone', [[A, .5, .5, far, 90]], A], ['two in view: the middle one wins', [['4006381333931', .27, .5, .0012, 0], [A, .5, .5, .0012, 90]], A], ['a short code on a can (UPC-E)', [['04252614', .5, .5, .002, 0]], '0042100005264']]) {
    await p.evaluate(c => { closeSheet(); scene(c); addSheet(today(), '', ''); window._got = ''; window._look = window._look || lookUp; lookUp = c => { window._got = c; closeSheet(); }; }, code); await p.click('#aScan'); await p.waitForFunction(() => window._got, null, { timeout: 8000 }).catch(() => { }); const got = await p.evaluate(() => window._got); ok(`live camera, ${name}`, got === want, 'read: ' + (got || 'nothing')); }
  // a can: the second reader (js/bars.js, a Worker) has to manage alone, as the first can't follow a code bent round one
  await p.evaluate(c => { closeSheet(); window._own = readOwn; readOwn = async () => ''; scene([[c, .5, .5, .002, 90]]); addSheet(today(), '', ''); window._got = ''; }, A); await p.click('#aScan'); await p.waitForFunction(() => window._got, null, { timeout: 8000 }).catch(() => { });
  ok('live camera: the second reader works beside the page', (await p.evaluate(() => { readOwn = window._own; return window._got; })) === A);
  // the two things only a real phone has, stood in for: a camera that takes stills, and Android's own reader
  await p.evaluate(photo => { closeSheet(); scene([]);   // a camera that says nothing about focus still takes stills
    window._ic = window.ImageCapture; window.ImageCapture = class { async takePhoto() { return new Blob([Uint8Array.from(atob(photo), c => c.charCodeAt(0))], { type: 'image/png' }); } }; window._got = ''; addSheet(today(), '', ''); }, fs.readFileSync(path.join(FIX, 'barcode.png')).toString('base64'));
  await p.click('#aScan'); await p.waitForFunction(() => window._got, null, { timeout: 9000 }).catch(() => { }); ok('live camera: when video isn’t enough it takes a still by itself', (await p.evaluate(() => window._got)) === A);
  await p.evaluate(() => { window.ImageCapture = window._ic; closeSheet(); scene([]); window.BarcodeDetector = class { static async getSupportedFormats() { return ['ean_13', 'upc_a', 'qr_code']; } async detect(c) { return [{ rawValue: '036000291452', format: 'upc_a', boundingBox: { x: c.width / 2, y: c.height / 2, width: 9, height: 9 } }, { rawValue: '4006381333931', format: 'ean_13', boundingBox: { x: 0, y: 0, width: 9, height: 9 } }]; } }; phoneP = null; window._got = ''; addSheet(today(), '', ''); });
  await p.click('#aScan'); await p.waitForFunction(() => window._got, null, { timeout: 5000 }).catch(() => { }); ok('live camera: the phone’s own reader is used where there is one', (await p.evaluate(() => window._got)) === '0036000291452'); await p.evaluate(() => { delete window.BarcodeDetector; phoneP = null; });
  await p.evaluate(() => { closeSheet(); lookUp = window._look; clearInterval(window._sc); });

  ok('every control is at least 48×48 px', !small.length, small.slice(0, 8).join(' | ')); ok('nothing is wider than the screen', !wide.length, wide.join()); ok('every text field is 16px+ (no iOS zoom)', !zoom.length, zoom.join()); ok('320 px, 200% enlargement, and sideways: nothing spills, overlaps or slides off', !tight.length, tight.length + ': ' + tight.slice(0, 30).join(' | '));

  { const rsp = await p.goto(base + 'typo/here'); await ready(p).catch(() => { }); ok('installed, wrong address: the app opens', !p.url().includes('typo') && rsp.status() !== 404); }
  // start over: two taps, setup opens, and Undo brings it all back
  { const had = await p.evaluate(() => { go('#you'); return S.log.length; }); await p.waitForSelector('#wipe'); await p.click('#wipe'); const one = await p.evaluate(() => S.log.length); await p.click('#wipe'); await p.waitForSelector('#wForm');
    ok('Erase everything clears the data and opens setup, on the second tap', had > 0 && one === had && await p.evaluate(() => S.log.length + S.foods.length + S.targets.length) === 0); await p.click('#undo'); await p.waitForSelector('#addBtn', { state: 'visible' }); ok('and Undo brings it back', await p.evaluate(() => S.log.length) === had && p.url().endsWith('#today')); }
  // an update waits while a sheet is open, then applies on tap with data kept
  const n = await p.evaluate(() => S.log.length); await p.click('#addBtn'); st.swv = 'next'; await p.evaluate(() => swReg.update()); await p.waitForFunction(() => swReg && swReg.waiting, null, { timeout: 15000 }); await p.waitForTimeout(2300);
  const vis = () => p.evaluate(() => { const e = document.querySelector('#updBanner'); return !e.hidden && e.getClientRects().length > 0; }); ok('update waits while a sheet is open', !(await vis())); await p.click('[data-close]'); await p.waitForTimeout(2300); ok('then the banner shows', await vis());
  ok('the banner says so in plain words', /Update available/.test(await p.textContent('#updGo'))); await p.click('#updX'); await p.evaluate(() => go('#you')); await p.waitForSelector('#yUpd'); ok('put off, the update still waits on You', !(await vis()) && /Update available/.test(await p.textContent('#yUpd')));
  await Promise.all([p.waitForEvent('load', { timeout: 15000 }), p.click('#yUpd')]); await ready(p); const keys = await p.evaluate(async () => (await caches.keys()).join()); ok('tapping it applies the update and keeps the data', /-next/.test(keys) && !/v0\.3\.0(,|$)/.test(keys) && (await p.evaluate(() => S.log.length)) === n, keys);
  ok('no requests to any other site', !external.some(x => x.startsWith('OTHER')), external.join()); ok('no console or page errors', !errs.length, errs.slice(0, 4).join(' | '));

  // less motion: the moment still shows, without moving
  await p.emulateMedia({ reducedMotion: 'reduce' }); ok('reduced motion: the moment shows and stays still', await p.evaluate(() => { moment('x', 'y'); const m = document.querySelector('#moment'), c = getComputedStyle(m), t = getComputedStyle(m.querySelector('path')); return c.animationName === 'none' && +c.opacity === 1 && t.animationName === 'none' && m.getClientRects().length > 0; })); await p.emulateMedia({ reducedMotion: 'no-preference' });

  // contrast: every visible text against what is really behind it, both themes, WCAG AA
  for (const theme of ['light', 'dark']) { const low = []; for (const h of ['#today', '#progress', '#you']) { await p.evaluate(([t, h]) => { S.settings.theme = t; applyTheme(); location.hash = h; render(); }, [theme, h]); await p.waitForTimeout(350);
      low.push(...await p.evaluate(() => { const rgb = c => (c.match(/[\d.]+/g) || []).map(Number), lum = ([r, g, b]) => [r, g, b].map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
        const bg = e => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] > .7) return c; } return [255, 255, 255]; };
        return [...document.querySelectorAll('body *')].filter(e => e.getClientRects().length && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && !e.disabled && !e.closest('svg,#toast,option')).map(e => { const a = lum(rgb(getComputedStyle(e).color)), b = lum(bg(e)), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); return r < 4.5 ? `${e.textContent.trim().slice(0, 20)} ${r.toFixed(2)}` : 0; }).filter(Boolean); })); }
    ok(`${theme}: all text meets AA contrast (4.5:1)`, !low.length, low.slice(0, 5).join(' | ')); }
  await st.stop(); process.exit(failed);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
