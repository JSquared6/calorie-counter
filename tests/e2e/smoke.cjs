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
  // At 320 px, and at 195 px (a 390 px phone enlarged to 200%): no text outside its box, no bar button half off screen or covered.
  const narrow = async name => { for (const w of [320, 195]) { await p.setViewportSize({ width: w, height: w === 195 ? 422 : 640 }); await p.waitForTimeout(120); const bad = await p.evaluate(() => { const sheet = document.querySelector('#sheet'), root = sheet.open ? sheet : document.body, out = [], vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden', r = document.createRange();
      for (const e of root.querySelectorAll('button,.tabbar a,.mac,.btn,.tile,.sum,h1,h2,.f,.rows div')) { if (!vis(e) || e.closest('#toast,#moment')) continue; r.selectNodeContents(e); const a = e.getBoundingClientRect(); for (const t of r.getClientRects()) if (t.width && (t.left < a.left - 1.5 || t.right > a.right + 1.5)) { out.push('spill ' + (e.id || e.className || e.tagName) + ' ' + e.textContent.trim().slice(0, 14)); break; } }
      const texts = [...root.querySelectorAll('.mac span,.mac b')].map(e => { r.selectNodeContents(e); return r.getBoundingClientRect(); }); texts.forEach((a, i) => texts.slice(i + 1).forEach(b => { if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 3 && b.top < a.bottom - 3) out.push('macros overlap'); }));
      for (const e of root.querySelectorAll(sheet.open ? '.sheet-h button' : '.tabbar a,#addBtn')) { if (!vis(e)) continue; const a = e.getBoundingClientRect(), h = document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2); if (a.left < 0 || a.right > innerWidth + .5 || !e.contains(h)) out.push('out of reach ' + (e.id || e.textContent)); }
      if (document.documentElement.scrollWidth > innerWidth) out.push('page is wider'); const sb = document.querySelector('#sheetBody'); if (sheet.open && sb.scrollWidth > sb.clientWidth) out.push('sheet is wider'); return [...new Set(out)]; }); bad.forEach(x => tight.push(`${w} ${name}: ${x}`)); }
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(60); };
  const look = async name => { await p.waitForTimeout(260); const r = await p.evaluate(() => { const root = document.querySelector('#sheet').open ? document.querySelector('#sheet') : document.body, vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
      return { small: [...root.querySelectorAll('button,a.note,.tabbar a,select,summary,input:not([type=checkbox]):not([type=file]),label.btn')].filter(e => vis(e) && !e.matches('.linkbtn')).map(e => { const r = e.getBoundingClientRect(); return [e.id || e.className || e.tagName, Math.round(r.width), Math.round(r.height)]; }).filter(x => x[1] < 48 || x[2] < 48),
        wide: document.documentElement.scrollWidth > innerWidth || (root.id === 'sheet' && document.querySelector('#sheetBody').scrollWidth > document.querySelector('#sheetBody').clientWidth), zoom: [...root.querySelectorAll('input:not([type=checkbox]):not([type=file]),select')].filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).length }; });
    r.small.forEach(x => small.push(name + ':' + x)); if (r.wide) wide.push(name); if (r.zoom) zoom.push(name); await narrow(name); };

  await p.goto(base); await ready(p); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller); await look('welcome');
  await ctx.setOffline(true); const before = st.hits;
  // the whole first day, in airplane mode
  await p.click('#wForm .primary'); await p.waitForSelector('#yBorn'); await look('about'); await p.click('#ySex [data-v=M]'); await p.fill('#yBorn', '1988'); await p.fill('#yFt', '5'); await p.fill('#yIn', '10'); await p.fill('#yKg', '190'); await p.click('#wForm .primary');
  await p.waitForSelector('#gKg'); await look('goal'); await p.click('#wForm .primary'); await p.waitForSelector('#b_waist'); await look('sizes'); await p.fill('#b_waist', '36'); await p.click('#wForm .primary'); await p.waitForSelector('.tall'); await look('plan'); await p.click('#wForm .primary'); await p.waitForSelector('#hero');
  ok('a calm moment after setup, and it lets taps through', await p.evaluate(() => { const m = document.querySelector('#moment'); return !m.hidden && /all set/.test(m.textContent) && getComputedStyle(m).pointerEvents === 'none'; }));
  ok('offline: first setup gives a target', (await p.evaluate(() => S.targets[0].kcal)) > 1500);
  await look('today'); await p.click('#addBtn'); await look('add'); await p.fill('#aQ', 'oatmeal'); await look('search'); await p.click('[data-open="0"]'); await look('portion'); await p.click('#pSave'); await p.waitForSelector('#aQ'); await p.click('#aQuickN'); await look('quick'); await p.fill('#n_kcal', '250'); await p.click('#qForm .primary'); await p.waitForTimeout(200);
  ok('offline: food is found and logged', (await p.evaluate(() => S.log.length)) === 2);
  await p.click('.meal-n[data-meal]'); await look('meal'); await p.click('[data-close]'); await p.waitForTimeout(100); await p.click('#macs'); await look('detail'); await p.click('[data-close]'); await p.waitForTimeout(100);
  for (const h of ['#progress', '#you', '#nope', '#today']) { await p.evaluate(h => { location.hash = h; }, h); await look(h); }
  await p.evaluate(() => { location.hash = '#progress'; }); await p.waitForSelector('#weigh'); await p.click('#weigh'); await p.click('#bForm summary'); await look('weigh'); await p.click('[data-close]'); await p.evaluate(() => { location.hash = '#you'; }); await p.waitForSelector('#yTarget'); for (const s of ['#yAbout', '#yGoal', '#yTarget', '#yFoods']) { await p.click(s); await look(s); await p.click('[data-close]'); await p.waitForTimeout(100); }
  for (const r of ['#today', '#you', 'index.html', 'index.html?x=1#progress', 'some/deep/path']) { await p.goto(base + r); await p.reload(); await ready(p); }
  ok('offline: every address reloads from the device, data intact', (await p.evaluate(() => S.log.length)) === 2);
  ok('offline: 0 requests reached the server', st.hits === before, String(st.hits - before));

  // the barcode reader itself, offline: a photo, then an unknown product with no signal
  await p.evaluate(() => { location.hash = '#today'; }); await p.waitForSelector('#addBtn'); await p.evaluate(() => { navigator.mediaDevices._g = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('off')); }); await p.click('#addBtn'); await p.click('#aScan'); await look('scan');
  await p.setInputFiles('#camF', path.join(FIX, 'barcode.png')); await p.waitForSelector('#fForm', { timeout: 15000 }); await look('label'); ok('offline: a photo of a barcode is read, and the label form opens', /No signal|didn’t go through/.test(await p.textContent('#sheet')));
  await p.click('[data-close]'); await ctx.setOffline(false);
  // live camera, online
  await p.evaluate(() => { navigator.mediaDevices.getUserMedia = navigator.mediaDevices._g; }); await p.waitForTimeout(100); await p.click('#addBtn'); await p.click('#aScan'); await p.waitForSelector('#fForm', { timeout: 25000 }).catch(() => { });
  ok('live camera reads a barcode and looks it up', external.length === 1 && external[0].includes('/product/3017620422003?'), JSON.stringify(external) + await p.textContent('#sheet'));
  if (external.length) { await p.click('#fForm .primary'); await p.waitForSelector('#pSave'); await p.click('#pSave'); await p.click('#aScan'); await p.waitForSelector('#pSave', { timeout: 25000 }); ok('the second scan uses the saved product, no request', external.length === 1); await p.click('[data-close]'); }

  ok('every control is at least 48×48 px', !small.length, small.slice(0, 8).join(' | ')); ok('nothing is wider than the screen', !wide.length, wide.join()); ok('every text field is 16px+ (no iOS zoom)', !zoom.length, zoom.join()); ok('320 px, and 200% enlargement: nothing spills, overlaps or slides off', !tight.length, tight.length + ': ' + tight.slice(0, 30).join(' | '));

  { const rsp = await p.goto(base + 'typo/here'); await ready(p).catch(() => { }); ok('installed, wrong address: the app opens', !p.url().includes('typo') && rsp.status() !== 404); }
  // an update waits while a sheet is open, then applies on tap with data kept
  const n = await p.evaluate(() => S.log.length); await p.click('#addBtn'); st.swv = 'next'; await p.evaluate(() => swReg.update()); await p.waitForFunction(() => swReg && swReg.waiting, null, { timeout: 15000 }); await p.waitForTimeout(2300);
  const vis = () => p.evaluate(() => { const e = document.querySelector('#updBanner'); return !e.hidden && e.getClientRects().length > 0; }); ok('update waits while a sheet is open', !(await vis())); await p.click('[data-close]'); await p.waitForTimeout(2300); ok('then the banner shows', await vis());
  await Promise.all([p.waitForEvent('load', { timeout: 15000 }), p.click('#updGo')]); await ready(p); const keys = await p.evaluate(async () => (await caches.keys()).join()); ok('tapping it applies the update and keeps the data', /-next/.test(keys) && !/v0\.1\.0(,|$)/.test(keys) && (await p.evaluate(() => S.log.length)) === n, keys);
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
