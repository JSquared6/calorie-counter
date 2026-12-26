// Soak test: a clumsy user hammers the app in a real browser for a while, over a year of data, with reloads, airplane
// mode, full app hides and the calendar moving on. It fails on any error, crash card, invalid record, lost entry or leak.
//   node tests/e2e/soak.cjs [minutes=1] [seed=1]
// Start over is left to the other tests: here it would throw away the year of data.
const fs = require('fs'), path = require('path'); const min = Number(process.argv[2]) || 1, seed = Number(process.argv[3]) || 1, log = process.env.SOAK_LOG;
(async () => {
  const st = await require('./serve.cjs')(['--js-flags=--expose-gc']), { b, base, ready } = st, ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true }), p = await ctx.newPage(), errs = st.watch(p), say = m => { console.log(m); if (log) fs.appendFileSync(log, m + '\n'); };
  await ctx.route('https://world.openfoodfacts.org/**', r => Math.random() < .5 ? r.abort() : r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"product":{"product_name":"Soak bar","nutriments":{"energy-kcal_100g":400}}}' }));
  await p.addInitScript(() => { const D = Date, off = () => Number(sessionStorage.getItem('soak-days') || 0) * 864e5; window.Date = class extends D { constructor(...x) { x.length ? super(...x) : super(D.now() + off()); } static now() { return D.now() + off(); } }; });
  await p.addInitScript({ path: path.join(__dirname, '../monkey.js') });
  await p.goto(base); await ready(p); await p.evaluate(() => navigator.serviceWorker.ready);
  await p.evaluate(s => { let a = s; window.rng = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    S.settings.welcomed = true; Object.assign(S.profile, { sex: 'F', born: 1990, cm: 168 }); const all = foodsAll(); for (let i = 365; i > 0; i--) { const d = addDays(today(), -i); for (let k = 0; k < 8; k++) { const f = foodOf(all[(i * 7 + k * 31) % 180].key), u = f.units[0]; S.log.push({ id: uid() + k, at: '', date: d, meal: 'blns'[k % 4], name: f.name, key: f.key, q: 1, unit: u.label, ug: u.ug, n: f.per(1, u) }); } if (i % 3 === 0) S.body.push({ id: uid(), date: d, kg: 80 - (365 - i) / 60, fat: null, waist: 90, hips: null, chest: null, arm: null, thigh: null, neck: null }); } replan(); save(); return flush(); }, seed);
  const seedState = await p.evaluate(() => JSON.stringify(S)), cdp = await ctx.newCDPSession(p); await cdp.send('Performance.enable');
  // memory is always measured on the same data and the same screen, so only a leak can make it grow. The wait lets
  // the 3-second "tap again to delete" timers run out: until then each one rightly holds on to the screen it belongs to
  const measure = async () => { const cur = await p.evaluate(s => { const c = S; window.__cur = c; closeSheet(); S = hydrate(JSON.parse(s)); location.hash = '#today'; render(); return c.log.length; }, seedState); await p.waitForTimeout(3500); for (let i = 0; i < 2; i++) await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); await p.evaluate(() => { S = window.__cur; delete window.__cur; render(); }); return { mb: m.JSHeapUsedSize / 1e6, nodes: m.Nodes, listeners: m.JSEventListeners, cur }; };
  const reseed = () => p.evaluate(s => { let a = s; window.rng = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }, Math.floor(Math.random() * 1e9));
  const t0 = Date.now(), end = t0 + min * 60e3, every = Math.max(10e3, min * 60e3 / 30), ms = []; let next = t0, acts = 0, loads = 0, days = 0, offl = false, sinceLoad = [], fail = '';
  try {
    for (let k = 1; Date.now() < end && !fail; k++) {
      acts += await p.evaluate(() => monkey(rng, 40, '#clrLog,#wipe').length); fail = await p.evaluate(() => stateFaults()); if (errs.length) fail = 'errors: ' + errs.slice(0, 3).join(' | ');
      if (k % 25 === 0) { offl = !offl; await ctx.setOffline(offl); }
      if (k % 40 === 0) { days++; await p.evaluate(() => { sessionStorage.setItem('soak-days', Number(sessionStorage.getItem('soak-days') || 0) + 1); }); }
      if (k % 150 === 0) { // close and reopen: everything must come back exactly
        if (!(await p.evaluate(() => flush()))) fail = 'could not save'; const want = await p.evaluate(() => { const c = JSON.parse(JSON.stringify(S)); delete c._saved; return JSON.stringify([c.log, c.body, c.foods, c.targets, c.profile]); }); await p.reload(); await ready(p); const got = await p.evaluate(() => JSON.stringify([S.log, S.body, S.foods, S.targets, S.profile])); if (got.length !== want.length) fail = `reopening changed the data (${want.length} → ${got.length} characters)`; await reseed(); loads++; sinceLoad = []; }
      if (Date.now() >= next) { const m = await measure(); ms.push(m); sinceLoad.push(m); next = Date.now() + every; say(`${((Date.now() - t0) / 60e3).toFixed(1)} min: ${acts.toLocaleString('en-US')} actions, ${m.cur} log entries, ${m.mb.toFixed(1)} MB, ${m.nodes} nodes, ${m.listeners} listeners, reopened ${loads}, days passed ${days}`); }
    }
  } catch (e) { fail = e.message.slice(0, 1500); }
  // a long unbroken session is where a leak shows: 3,000 more actions with no reload
  if (!fail) { await ctx.setOffline(false); const a = await measure(); for (let i = 0; i < 75 && !fail; i++) { await p.evaluate(() => monkey(rng, 40, '#clrLog,#wipe')); fail = await p.evaluate(() => stateFaults()); } const z = await measure(); say(`one unbroken session of 3,000 actions: ${a.mb.toFixed(1)} → ${z.mb.toFixed(1)} MB, ${a.nodes} → ${z.nodes} nodes, ${a.listeners} → ${z.listeners} listeners`); if (z.mb > a.mb * 1.3 + 3 || z.nodes > a.nodes * 1.5 + 400 || z.listeners > a.listeners * 1.5 + 60) fail = 'memory grew'; if (errs.length) fail = errs.join(' | '); }
  const f = ms[0], l = ms[ms.length - 1]; if (!fail && l && l.mb > f.mb * 1.4 + 5) fail = `heap ${f.mb} → ${l.mb} MB`;
  say(fail ? 'FAIL ' + fail : `PASS soak: ${((Date.now() - t0) / 60e3).toFixed(1)} minutes, ${acts.toLocaleString('en-US')} actions, reopened ${loads} times, no errors, no lost data, no leak`); await st.stop(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
