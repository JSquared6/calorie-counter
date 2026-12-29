// Unit and screen tests. Each regression test names the bug it guards. Add one per bug fixed.
import { describe, test, expect, afterEach } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { boot, sleep, screen } from './harness.js';

let apps = [];
afterEach(() => { apps.forEach(a => a.close()); apps = []; });
const start = async o => { const a = await boot(o); apps.push(a); return a; };
const ready = async o => { const a = await start(o); a.get("S.settings.welcomed = true; go('#today'); render()"); await sleep(10); return a; };
const profile = "Object.assign(S.profile, { sex: 'F', born: new Date().getFullYear() - 36, cm: 167.6, activity: 'light', goal: 'lose', pace: 0.5 });";
// + Log, Search, then a meal, the way a person does
const add = async (app, meal) => { await app.tap('#addBtn'); await app.tap('#tFind'); if (meal) await app.tap(`#aMeal [data-v="${meal}"]`); };
const quick = async (app, name, kcal) => { await add(app, 'b'); await app.tap('#aQuickN'); app.fill('#qName', name); app.fill('#n_kcal', String(kcal)); await app.submit('#qForm'); };

describe('first run', () => {
  test('welcome steps build a profile, a first weigh-in, measurements and a target', async () => {
    const app = await start();
    expect(app.w.location.hash).toBe('#welcome');
    await app.submit('#wForm'); await sleep(20); expect(app.$('#gGoal [aria-pressed=true]')).toBe(null); await app.submit('#wForm'); expect(app.toast()).toMatch(/Choose one/); await app.tap('#gGoal [data-v="lose"]'); await app.submit('#wForm'); await sleep(20);
    app.fill('#yName', 'Sam'); await app.tap('#ySex [data-v="F"]'); app.fill('#yBorn', String(new Date().getFullYear() - 36)); app.fill('#yFt', '5'); app.fill('#yIn', '6'); app.fill('#yKg', '168');
    await app.submit('#wForm'); await sleep(20);
    app.fill('#gKg', '150'); expect(app.$('#gHint').textContent).toMatch(/calories a day, down around 0\.8 lb a week\. That’s 150 lb in about 2\d weeks/); await app.submit('#wForm'); await sleep(20);
    app.fill('#b_waist', '34'); await app.submit('#wForm'); await sleep(20);
    await app.submit('#wForm'); await sleep(20); expect(app.w.location.hash).toBe('#howto/1'); for (let i = 0; i < 3; i++) { await app.tap('#gNext'); await sleep(20); }
    expect(app.w.location.hash).toBe('#today');
    const s = app.snapshot();
    expect(s.profile).toMatchObject({ name: 'Sam', sex: 'F', goal: 'lose' });
    expect(s.body).toHaveLength(1); expect(s.body[0].kg).toBeCloseTo(76.2, 1); expect(s.body[0].waist).toBeCloseTo(86.36, 2);
    expect(s.targets).toHaveLength(1); expect(s.targets[0].kcal).toBeGreaterThan(1400); expect(s.targets[0].kcal).toBeLessThan(1800);
    expect(app.errors).toEqual([]);
  });
  test('it can be skipped, and does not come back', async () => {
    const idb = new IDBFactory(), a = await start({ idb }); await a.tap('#wSkip'); await sleep(20); await a.tap('#gSkip'); await sleep(20); await a.flush(); expect(a.w.location.hash).toBe('#today');
    const b = await start({ idb, ls: a.lsDump() }); expect(b.w.location.hash).toBe('#today');
  });
  const phone = ua => ({ before: w => Object.defineProperty(w.navigator, 'userAgent', { configurable: true, value: ua }) });
  test('on a phone the home screen steps come before setup, for the right phone, and can be passed', async () => {
    for (const [ua, re, not] of [['Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', /Safari.*Share.*Add to Home Screen.*Open as Web App.*separate from Safari/, /Samsung/], ['Mozilla/5.0 (Linux; Android 16) Chrome/140', /Chrome.*Add to Home screen.*Install.*Samsung Internet/, /Safari/]]) {
      const app = await start(phone(ua)); await app.submit('#wForm'); expect(app.w.location.hash).toBe('#welcome'); const t = () => app.$('#hSteps').textContent; expect(t()).toMatch(re); expect(t()).not.toMatch(not);
      await app.tap('#hOs [aria-pressed=false]'); expect(t()).toMatch(not); await app.tap('#hGo'); await sleep(20); expect(app.w.location.hash).toBe('#welcome/1'); expect(app.errors).toEqual([]);
    }
  });
  test('opened from the home screen, setup starts at once; the steps and the walkthrough can be read again under You', async () => {
    const app = await start({ before: w => { phone('iPhone').before(w); w.navigator.standalone = true; } }); await app.submit('#wForm'); await sleep(20); expect(app.w.location.hash).toBe('#welcome/1');
    const b = await ready(phone('Android')); await b.go('#you'); await b.tap('#yHome'); expect(b.$('#hSteps').textContent).toMatch(/Install/); expect(b.$('#hGo')).toBe(null); b.get('closeSheet()'); await b.tap('#yHow'); await sleep(20); expect(b.w.location.hash).toBe('#howto/1'); await b.tap('#gSkip'); await sleep(20); expect(b.w.location.hash).toBe('#you'); expect(b.$('#moment').hidden).toBe(true);
  });
  test('missing or impossible answers get a plain message and save nothing', async () => {
    const app = await start({ hash: '#welcome/2' });
    await app.submit('#wForm'); expect(app.toast()).toMatch(/birth year, height and weight/);
    app.fill('#yBorn', String(new Date().getFullYear() - 5)); await app.submit('#wForm'); expect(app.toast()).toMatch(/13 and up/);
    app.fill('#yBorn', '1990'); app.fill('#yFt', '50'); app.fill('#yKg', '168'); await app.submit('#wForm'); expect(app.toast()).toMatch(/height/);
    expect(app.get('S.body.length')).toBe(0); expect(app.get('S.profile.born')).toBe(null);
  });
});

describe('lose, maintain or gain', () => {
  const upTo = async (app, goal) => { await app.submit('#wForm'); await sleep(20); await app.tap(`#gGoal [data-v="${goal}"]`); await app.submit('#wForm'); await sleep(20); app.fill('#yBorn', String(new Date().getFullYear() - 36)); app.fill('#yFt', '5'); app.fill('#yIn', '6'); app.fill('#yKg', '168'); await app.submit('#wForm'); await sleep(20); };
  const last = async app => { await app.submit('#wForm'); await sleep(20); await app.submit('#wForm'); await sleep(20); };
  test('maintaining has no pace step, and the target is what they burn', async () => {
    const app = await start(); await upTo(app, 'keep'); expect(app.w.location.hash).toBe('#welcome/4'); expect(app.$('.dots').getAttribute('aria-label')).toBe('Step 3 of 4'); await last(app);
    expect(app.get('S.profile')).toMatchObject({ goal: 'keep', goalSet: true, goalKg: null }); expect(app.get('S.targets[0].kcal')).toBe(app.get('planFor(S.profile, trendKg()).burn')); expect(app.errors).toEqual([]);
  });
  test('gaining starts gentle, offers no faster pace, and the target is above what they burn', async () => {
    const app = await start(); await upTo(app, 'gain'); expect(app.w.location.hash).toBe('#welcome/3'); expect(app.$('#gPace [data-v="0.75"]')).toBe(null); expect(app.$('#gPace [aria-pressed=true]').dataset.v).toBe('0.25'); expect(app.$('#gHint').textContent).toMatch(/up around 0\.4 lb a week/);
    app.fill('#gKg', '150'); await app.submit('#wForm'); expect(app.toast()).toMatch(/above your weight/); app.fill('#gKg', ''); await app.submit('#wForm'); await sleep(20); await last(app); expect(app.get('S.targets[0].kcal')).toBeGreaterThan(app.get('planFor(S.profile, trendKg()).burn'));
  });
  test('changing direction under You moves the target and drops the old goal weight; a typed target stays, and says so', async () => {
    const app = await ready(); app.get(`${profile} S.profile.goalSet = true; S.profile.goalKg = 70; putBody(today(), { kg: 76 }); replan()`); await app.go('#you'); await app.tap('#yGoal'); expect(app.$('#gPace').style.getPropertyValue('--n')).toBe('3'); await app.tap('#gGoal [data-v="keep"]'); expect(app.$('#gPace')).toBe(null); expect(app.$('#gHint').textContent).toMatch(/the same as you burn/);
    await app.submit('#ySheet'); await sleep(10); expect(app.toast()).toMatch(/target is now/); expect(app.get('S.profile')).toMatchObject({ goal: 'keep', goalKg: null }); expect(app.$('#yGoal').textContent).toMatch(/Maintain weight/);
    app.get("setTarget({ kcal: 1900, p: 100, c: 200, f: 60 }, 'own')"); await app.tap('#yGoal'); await app.tap('#gGoal [data-v="gain"]'); await app.submit('#ySheet'); expect(app.toast()).toMatch(/own target of 1,900 stays/);
  });
  test('someone who skipped setup is asked once About you is filled in, and is never put on a deficit unasked', async () => {
    const app = await ready(); await app.go('#you'); expect(app.$('#yGoal').textContent).toMatch(/Not set/); app.get('putBody(today(), { kg: 76 })'); await app.tap('#yAbout'); app.fill('#yBorn', '1990'); app.fill('#yFt', '5'); app.fill('#yIn', '6'); await app.submit('#ySheet'); await sleep(10);
    expect(app.$('#sheet').textContent).toMatch(/What would you like to do/); const p = app.get('planFor(S.profile, trendKg())'); expect(p.kcal).toBe(p.burn); await app.tap('#gGoal [data-v="lose"]'); await app.submit('#ySheet'); expect(app.get('targetOn(today()).kcal')).toBeLessThan(p.burn);
  });
  test('regression (found in review): an old record that never chose starts at maintaining; one that chose keeps it', async () => {
    const app = await ready(), h = (p, t = []) => app.get(`hydrate(${JSON.stringify({ schemaVersion: 2, profile: p, targets: t })}).profile`);
    expect(h({ goal: 'lose', pace: 0.5 })).toMatchObject({ goal: 'keep', goalSet: false }); expect(h({ goal: 'gain' })).toMatchObject({ goal: 'gain', goalSet: true }); expect(h({ goal: 'lose', goalKg: 70 })).toMatchObject({ goal: 'lose', goalKg: 70, goalSet: true });
    expect(h({ goal: 'lose' }, [{ date: '2026-12-01', kcal: 1600, by: 'plan' }])).toMatchObject({ goal: 'lose', goalSet: false }); expect(app.get("hydrate({ schemaVersion: 2, profile: 'x' }).profile.goal")).toBe('keep');
  });
  test('regression (found in review): losing never promises a loss when the lowest target is what they burn', async () => {
    const app = await ready(); app.get("Object.assign(S.profile, { sex: 'M', born: new Date().getFullYear() - 75, cm: 160, activity: 'sit' }); putBody(today(), { kg: 52 })"); expect(app.get('planFor({ ...S.profile, goal: "lose" }, 52).kcal >= burnOf(S.profile, 52)')).toBe(true); expect(app.get("goalWords('lose', 0.5, 50)")).toMatch(/may not go down/);
  });
  test('regression (found in review): going back into setup moves the target with the answer', async () => {
    const app = await ready(); app.get(`${profile} S.profile.goalSet = true; putBody(today(), { kg: 76 }); replan()`); await app.go('#welcome/1'); await app.tap('#gGoal [data-v="keep"]'); await app.submit('#wForm'); expect(app.get('targetOn(today()).kcal')).toBe(app.get('planFor(S.profile, trendKg()).burn'));
  });
  test('regression (found by the soak test): a sheet that has closed but is not yet emptied answers nothing, so it can’t read the next screen’s fields', async () => {
    const app = await ready(); app.get("Object.assign(S.profile, { goal: 'lose', goalSet: true }); goalSheet()"); await app.tap('#sheet [data-v="keep"]'); const before = app.snapshot();
    app.$('#sheet').removeAttribute('open'); app.get("location.hash = '#welcome/1'"); await sleep(20); app.get('render()');   // a real browser says "closed" a moment after closing
    app.get("$('#sheet form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))"); expect(app.errors).toEqual([]); expect(app.snapshot()).toEqual(before);
  });
  test('people set up on an earlier version are asked once, after what’s new; closing it keeps their plan', async () => {
    const idb = new IDBFactory(), a = await ready({ idb }); a.get(`${profile} putBody(today(), { kg: 76 }); replan(); delete S.profile.goalSet; S.schemaVersion = 2; S.settings.seen = '0.2.0'`); const was = a.get('targetOn(today()).kcal'); await a.flush();
    const b = await start({ idb, ls: a.lsDump() }); expect(b.$('#sheet').textContent).toMatch(/What’s new/); await b.tap('#newsOk'); await sleep(10); expect(b.$('#sheet').textContent).toMatch(/What would you like to do/); expect(b.$('#gGoal [aria-pressed=true]').dataset.v).toBe('lose');
    await b.tap('[data-close]'); await b.flush(); expect(b.get('targetOn(today()).kcal')).toBe(was); expect(b.get('S.profile.goal')).toBe('lose');
    const c = await start({ idb, ls: b.lsDump() }); expect(c.$('#sheet').open).toBeFalsy(); expect(c.errors).toEqual([]);
  });
});

describe('logging food', () => {
  test('search finds everyday foods first', async () => {
    const app = await ready(); const first = q => app.get(`searchFoods(${JSON.stringify(q)})[0].name`);
    expect(first('egg')).toBe('Egg, whole'); expect(first('eggs')).toBe('Egg, whole'); expect(first('rice')).toBe('White rice, cooked'); expect(first('pasta')).toBe('Pasta, cooked');
    expect(first('banana')).toBe('Banana'); expect(first('tomatoes')).toBe('Tomato'); expect(first('blueberry')).toBe('Blueberries'); expect(first('chicken breast')).toMatch(/cooked, no skin/); expect(first('milk')).toBe('Milk, whole');
    expect(app.get("searchFoods('zzzz').length")).toBe(0); expect(app.get("searchFoods('***').length")).toBe(0);
  });
  test('search in people’s own words: dishes, other names, typos, amounts, and near matches', async () => {
    const app = await ready(), names = (q, n = 3) => app.get(`searchFoods(${JSON.stringify(q)}).slice(0, ${n}).map(h => h.name)`), first = (q, re) => expect(names(q)[0], q).toMatch(re);
    for (const [q, re] of [['sushi', /^Sushi/], ['avocado toast', /^Avocado toast/], ['diet coke', /^Diet cola/], ['chiken', /^Chicken/], ['salad', /^Garden salad/], ['burger', /^Hamburger/], ['taco', /^Taco/], ['coffee with milk', /^Coffee with milk/], ['ham', /^Ham,/], ['peas', /^Peas/], ['jam', /^Jam$/], ['brownies', /^Brownie/], ['cookies', /cookie/i], ['fries', /^French fries/],
      ['omlette', /^Omelet/], ['brocolli', /^Broccoli/], ['yogourt', /yogurt/i], ['cheese burger', /^Cheeseburger/], ['2 eggs', /^Egg/], ['a cup of rice', /^White rice/], ['80/20 beef', /80\/20/], ['1% milk', /^Milk, 1%/], ['prawns', /shrimp/i], ['spag bol', /spaghetti/i], ['aubergine', /eggplant/i], ['mac and cheese', /^Mac/], ['nutella', /chocolate spread/i], ['pb&j', /peanut butter/i]]) first(q, re);
    expect(app.get("!!searchFoods('sushi').near")).toBe(false); expect(app.get("searchFoods('brocolli chedder soup').near")).toBe(true); expect(names('brocolli chedder soup', 12).join()).toMatch(/broccoli/i);
    await add(app, 'l'); app.fill('#aQ', 'brocolli chedder soup'); expect(app.$('#aList').textContent).toMatch(/No exact match/);
    app.fill('#aQ', 'zzzz'); expect(app.$('#aList').textContent).toMatch(/Nothing called/);
  });
  test('regression (found by the second score): one usual portion of a meal has the calories its name promises', async () => {
    const app = await ready(), one = q => app.get(`(() => { const h = searchFoods(${JSON.stringify(q)})[0], f = foodOf(h.key); return [h.name, Math.round(f.per(1, f.units[0])[0])]; })()`);
    for (const [q, lo, hi] of [['ramen', 320, 450], ['instant ramen', 320, 450], ['cup noodles', 240, 340], ['tonkotsu ramen', 450, 800], ['butter chicken', 300, 500], ['chicken tikka masala', 300, 500], ['vegetarian chili', 200, 350], ['falafel', 130, 220], ['gyoza', 120, 300], ['elote', 150, 300], ['taco', 180, 320], ['bibimbap', 300, 700], ['egg mcmuffin', 270, 330], ['clif bar', 220, 270], ['cheesecake', 300, 500], ['burrito bowl', 500, 800], ['steak', 200, 400], ['pizza', 200, 700], ['caesar salad with dressing', 200, 400], ['big mac', 500, 600]]) { const [n, k] = one(q); expect(k, `${q} → ${n}`).toBeGreaterThanOrEqual(lo); expect(k, `${q} → ${n}`).toBeLessThanOrEqual(hi); }
    expect(app.get("foodsAll().filter(f => /ramen noodle.*dry/i.test(f.name)).every(f => foodOf(f.key).per(1, foodOf(f.key).units[0])[0] > 100)")).toBe(true);
    expect(one('beyond burger')[0]).not.toMatch(/^Veggie burger patty/);
  });
  test('Undo: a deleted entry goes back to its place, and "Same as yesterday" comes off as one', async () => {
    const app = await ready(), foods = () => app.w.document.querySelectorAll('.food'); for (const [n, k] of [['A', 1], ['B', 2], ['C', 3]]) await quick(app, n, k); const before = app.snapshot().log;
    foods()[1].click(); await sleep(10); await app.tap('#qDel'); expect(app.get("S.log.map(e => e.name).join('')")).toBe('AC'); await app.tap('#undo'); expect(app.snapshot().log).toEqual(before); expect(foods().length).toBe(3); expect(app.$('#undo')).toBe(null);
    app.get('S.log.forEach(e => { e.date = addDays(today(), -1); }); render()'); await add(app, 'b'); await app.tap('#aSame'); expect(app.get('S.log.length')).toBe(6); await app.tap('#undo'); expect(app.get('S.log.length')).toBe(3); expect(app.get('dayLog(today()).length')).toBe(0);
    await app.go('#today/' + app.get('addDays(today(), -1)')); await app.tap('[data-group="0"]'); await app.tap('#mCopy'); expect(app.get('dayLog(today()).length')).toBe(3); await app.tap('#undo'); expect(app.get('dayLog(today()).length')).toBe(0);
    app.get('putBody(today(), { kg: 80 }); bodySheet(S.body[0].id)'); await app.tap('#bDel'); await app.tap('#bDel'); expect(app.get('S.body.length')).toBe(0); await app.tap('#undo'); expect(app.get('S.body[0].kg')).toBe(80);
  });
  test('a plain message has no Undo, and a new message replaces an old Undo', async () => {
    const app = await ready(); app.get("toast('x', () => { S.log = []; })"); expect(app.$('#undo')).toBeTruthy(); app.get("toast('y')"); expect(app.$('#undo')).toBe(null); expect(app.$('#toast').classList.contains('act')).toBe(false);
  });
  test('the time is scrolled in, the meal is never guessed, and both survive a reload', async () => {
    const app = await ready(); await add(app); expect(app.$('#aMeal [aria-pressed=true]')).toBe(null); expect(app.get("whenVal('aMeal')")).toBe(app.get('atNow()'));
    const spin = async (w, i) => { const e = app.$(`#aMealD [data-w="${w}"]`); e.scrollTop = i * 48; e.dispatchEvent(new app.w.Event('scroll')); await sleep(2); };
    await app.tap('#aMealT'); await spin('h', 8); await spin('m', 5); await spin('p', 1); expect(app.get("whenVal('aMeal')")).toBe('20:05'); expect(app.$('#aMeal [aria-pressed=true]')).toBe(null); expect(app.$('#aMealT').textContent).toMatch(/8:05\sPM/);
    await spin('h', 0); expect(app.get("whenVal('aMeal')")).toBe('12:05'); await spin('p', 0); expect(app.get("whenVal('aMeal')")).toBe('00:05'); await spin('h', 7); await spin('m', 59);
    await app.tap('#aQuickN'); app.fill('#n_kcal', '100'); await app.submit('#qForm'); expect(app.get('S.log[0]')).toMatchObject({ at: '07:59', meal: '' }); expect(app.get('hydrate(S).log[0]')).toMatchObject({ at: '07:59', meal: '' });
    // the meal is given afterwards, from the heading; a second tap clears it
    await app.tap('[data-group="0"]'); await app.tap('#mWhen [data-v="n"]'); expect(app.get('S.log[0].meal')).toBe('n'); await app.tap('#mWhen [data-v="n"]'); expect(app.get('S.log[0].meal')).toBe('');
    expect(app.get("hydrate({ log: [{ date: today(), at: '25:00', meal: 'zz' }] }).log[0]")).toMatchObject({ at: '', meal: '' });
  });
  test('regression (found in review): opening the time wheels sets nothing, and a time can be left blank', async () => {
    const app = await ready(); await quick(app, 'Toast', 200); app.get("S.log[0].at = ''; render()"); await app.tap('[data-group="0"]'); await app.tap('#mWhenT'); expect(app.get('S.log[0].at')).toBe(''); await app.tap('#mWhenT'); expect(app.get('S.log[0].at')).toBe('');
    await app.tap('#mWhenT'); await app.tap('#mWhenD .use'); expect(app.get('S.log[0].at')).toMatch(/^\d\d:\d\d$/); expect(app.$('#mWhenD .use').textContent).toBe('Leave the time blank');
    await app.tap('#mWhenD .use'); expect(app.get('S.log[0].at')).toBe(''); expect(app.$('#mWhenD').hidden).toBe(true); expect(app.$('#mWhenT').textContent).toMatch(/Set a time/);
  });
  test('regression (found in review): food added to an earlier day does not get the time it is now', async () => {
    const app = await ready(); await app.go('#today/' + app.get('addDays(today(), -1)')); await add(app); expect(app.get("whenVal('aMeal')")).toBe('');
  });
  test('regression (found in review): with no meal picked, foods without a meal are not favoured', async () => {
    const app = await ready(); app.get("for (const [name, meal] of [['Often', 'b'], ['Often', 'b'], ['Once', '']]) S.log.push({ id: uid(), date: today(), at: '', meal, name, key: '', q: 1, unit: '', ug: null, n: [name === 'Often' ? 1 : 2, null, null, null, null, null, null, null] })"); expect(app.get("usualFoods('').map(e => e.name)")).toEqual(['Often', 'Once']);
  });
  test('regression (found in review): a phone reader that never answers is dropped, and the scan goes on', async () => {
    const app = await ready(); app.get("within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms / 100))]); phoneP = Promise.resolve({ detect: () => new Promise(() => { }) })");
    expect(await Promise.race([app.get('readPhone({ width: 9, height: 9 })'), sleep(500).then(() => 'stuck')])).toBe(''); expect(await app.get('phoneReader()')).toBe(null);
  });
  test('regression (found by the soak test): one tap never logs more than a reload keeps', async () => {
    const app = await ready(); app.get("S.foods.push({ id: 'big1', kind: 'food', name: 'Zzbar', serving: '1 bar', g: null, n: [100, 150, 0, 0, null, null, null, null], items: [], code: '', src: '' }); S.log.push({ id: uid(), date: today(), at: '', meal: '', name: 'Zzbar', key: 'c:big1', q: 150, unit: '1 bar', ug: null, n: [100, 1, 0, 0, null, null, null, null] })");
    await add(app); app.fill('#aQ', 'zzbar'); await app.tap('[data-quick="0"]'); expect(app.get('S.log.length')).toBe(1); expect(app.toast()).toMatch(/Check the amount/); expect(app.$('#pQ').value).toBe('150');
  });
  test('regression (found by the Monte Carlo test): ids made in the same millisecond never match', async () => {
    const app = await ready(); expect(app.get("(() => { const now = Date.now; Date.now = () => 1.8e12; const n = new Set(Array.from({ length: 20000 }, uid)).size; Date.now = now; return n; })()")).toBe(20000);
  });
  test('You checks for an update, and offers one that is waiting', async () => {
    const app = await ready(); await app.go('#you'); expect(app.$('#yUpd').textContent).toMatch(/Check for updates/); app.get('swReg = { update: async () => { }, waiting: null, installing: null }'); await app.tap('#yUpd'); await sleep(10); expect(app.toast()).toMatch(/latest version/);
    app.get("swReg = { update: async () => { throw new Error('x'); } }"); await app.tap('#yUpd'); await sleep(10); expect(app.toast()).toMatch(/Couldn’t check/);
    app.get("window._m = ''; swReg = { waiting: { postMessage: m => { window._m = m; } } }; showUpdate()"); expect(app.$('#updBanner').hidden).toBe(false); expect(app.$('#yUpd').textContent).toMatch(/Update available/); await app.tap('#yUpd'); expect(app.get('window._m')).toBe('SKIP_WAITING');
  });
  test('after an update the app says what changed, once; You lists the version and its news', async () => {
    const idb = new IDBFactory(), a = await start({ idb }); expect(a.get('NEWS[0].v')).toBe(a.get('APP_VERSION')); expect(a.$('#sheet').open).toBeFalsy(); await a.tap('#wSkip'); await a.flush();   // new here: nothing to announce
    const b = await start({ idb, ls: a.lsDump() }); expect(b.$('#sheet').open).toBeFalsy(); b.get("S.settings.seen = ''"); b.get('save()'); await b.flush();   // as 0.1.0 leaves it
    const c = await start({ idb, ls: b.lsDump() }); expect(c.$('#sheet').textContent).toMatch(/What’s new.*Version 0\.2\.0.*live camera/s); expect(c.$('#sheet').textContent).not.toMatch(/Version 0\.1\.0/); await c.tap('#newsOk'); await c.flush();
    const d = await start({ idb, ls: c.lsDump() }); expect(d.$('#sheet').open).toBeFalsy(); await d.go('#you'); expect(d.$('#yNews').textContent).toMatch(/Version \d+\.\d+\.\d+/); await d.tap('#yNews'); expect(d.$('#sheet').textContent).toMatch(/Version 0\.1\.0/); expect(d.errors).toEqual([]);
  });
  test('You links to the FMF Fitness App, in its own window', async () => {
    const app = await ready(); await app.go('#you'); const a = app.$('#fmf'); expect(a.href).toBe('https://jsquared6.github.io/fmf-program/'); expect(a.target).toBe('_blank'); expect(a.rel).toBe('noopener');
  });
  test('regression (found by the soak test): a wheel still rolling when the sheet changes does nothing', async () => {
    const app = await ready(); await add(app); await app.tap('#aMealT'); const w = app.$('#aMealD [data-w="m"]'); app.get('closeSheet()'); await sleep(5); const was = w.getAttribute('aria-valuenow'); w.scrollTop = 48 * ((+was + 7) % 60); w.dispatchEvent(new app.w.Event('scroll')); expect(w.getAttribute('aria-valuenow')).toBe(was); expect(app.errors).toEqual([]);
  });
  test('turning the wheel keeps the ticks on what was just added', async () => {
    const app = await ready(); await quick(app, 'Toast', 200); await add(app, 'b'); await app.tap('[data-quick="0"]'); await app.tap('#aMealT'); await app.tap('#aMealD [data-w="m"] [data-i="17"]'); await app.tap('[data-quick="0"]'); expect(app.get('S.log.length')).toBe(1);
  });
  test('the day runs by time: one meal within half an hour is one group, and old entries without a time keep their place', async () => {
    const app = await ready(); app.get("for (const [at, meal, name] of [['18:30', 'n', 'F'], ['08:20', 'b', 'B'], ['08:00', 'b', 'A'], ['09:10', 'b', 'C'], ['08:10', 's', 'S'], ['', 'l', 'L'], ['', '', 'Z']]) S.log.push({ id: uid(), date: today(), at, meal, name, key: '', q: 1, unit: '', ug: null, n: [1, null, null, null, null, null, null, null] }); render()");
    expect(app.get("dayGroups(today()).map(g => g.list.map(e => e.name).join('')).join()")).toBe('AB,S,C,L,F,Z'); expect(app.$('.meals').textContent).toMatch(/8:00\sAMBreakfast/);
  });
  test('entries from v0.1.0 keep everything, and get the time they were logged only when it fits', async () => {
    const app = await ready(), r = app.get(`(() => { const t = new Date(); t.setHours(8, 7, 0, 0); const id = t.getTime().toString(36) + 'abcd', e = { id, date: today(), meal: 'b', name: 'Egg', key: 'u:01123', q: 2, unit: 'large', ug: 50, n: [143, 1, 2, 3, 4, 5, 6, 7] };
      return hydrate({ schemaVersion: 1, log: [e, { ...e, id: id + '1', meal: 'n' }, { ...e, id: id + '2', date: addDays(today(), -1) }, { ...e, id: 'x' }, null] }).log; })()`);
    expect(r.map(e => e.at)).toEqual(['08:07', '', '', '']); expect(r[0]).toMatchObject({ meal: 'b', name: 'Egg', q: 2, unit: 'large', n: [143, 1, 2, 3, 4, 5, 6, 7] }); expect(r[1].meal).toBe('n');
  });
  test('favorites: made from a meal already eaten, in their own list, added with one tap', async () => {
    const app = await ready(); await quick(app, 'Oats', 300); await quick(app, 'Coffee', 50); await app.tap('#addBtn'); await app.tap('#tFav'); expect(app.$('#aList').textContent).toMatch(/again and again/);
    await app.tap('#aFav'); await app.tap('#sheet [data-i="0"]'); app.fill('#mName', 'Morning'); await app.submit('#mSave'); expect(app.get('favorites().map(k => [foodOf(k).name, foodOf(k).own.n[0]])')).toEqual([['Morning', 350]]);
    await add(app, 's'); expect(app.$('#aList').textContent).toMatch(/Morning/); await app.tap('[data-quick="0"]'); expect(app.get('S.log.at(-1)')).toMatchObject({ name: 'Morning', meal: 's' });
  });
  test('portion maths: 2 large eggs, then the same food in grams', async () => {
    const app = await ready();
    expect(app.get("(() => { const f = foodOf('u:01123'); return f.per(2, f.units[0]); })()")[0]).toBeCloseTo(143, 0);
    expect(app.get("(() => { const f = foodOf('u:01123'); return f.per(100, f.units.find(u => u.label === 'g')); })()")[0]).toBeCloseTo(143, 0);
  });
  test('every built-in food has a usable first portion, finite numbers and a unique key', async () => {
    const app = await ready();
    expect(app.get("foodsAll().filter(x => { const f = foodOf(x.key), n = f && f.per(1, f.units[0]); return !f || !n || !(n[0] >= 0) || n.some(v => v != null && !isFinite(v)) || !f.units.every(u => u.ug > 0) || new Set(f.units.map(u => u.label)).size !== f.units.length; }).map(x => x.name)")).toEqual([]);
    expect(app.get('new Set(foodsAll().map(f => f.key)).size === foodsAll().length')).toBe(true);
  });
  test('add from search, change the amount, edit it, delete it', async () => {
    const app = await ready();
    await add(app, 'l'); app.fill('#aQ', 'banana'); await app.tap('[data-open="0"]'); app.$('#pR').dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await app.tap('#pSave'); app.get('closeSheet()'); await sleep(5);
    expect(app.get('S.log.length')).toBe(1); expect(app.get('S.log[0]')).toMatchObject({ meal: 'l', q: 1.25, name: 'Banana' });
    await app.tap('.food'); app.fill('#pQ', '2'); await app.tap('#pSave'); await sleep(5);
    expect(app.get('S.log[0].q')).toBe(2); expect(app.get('S.log[0].n[0]')).toBeCloseTo(210, 0);
    await app.tap('.food'); await app.tap('#pDel'); expect(app.get('S.log.length')).toBe(0); expect(app.toast()).toMatch(/Deleted/);
  });
  test('regression (found by fuzzing): an amount too big to keep is refused, not saved and then lost on reload', async () => {
    const app = await ready(); await add(app, 'l'); app.fill('#aQ', 'banana'); await app.tap('[data-open="0"]'); app.fill('#pQ', '9000'); await app.tap('#pSave'); expect(app.toast()).toMatch(/a lot of food/); expect(app.get('S.log.length')).toBe(0);
  });
  test('one tap adds a usual food, a second tap takes it back, and a double tap leaves nothing behind', async () => {
    const app = await ready(); await quick(app, 'Toast', 200);
    await add(app, 'b'); await app.tap('[data-quick="0"]'); expect(app.get('S.log.length')).toBe(2);
    await app.tap('[data-quick="0"]'); expect(app.get('S.log.length')).toBe(1);
  });
  test('quick calories: grams alone are added up; nonsense is refused', async () => {
    const app = await ready(); await add(app, 's'); await app.tap('#aQuickN');
    await app.submit('#qForm'); expect(app.toast()).toMatch(/Enter the calories/);
    app.fill('#n_kcal', 'lots'); await app.submit('#qForm'); expect(app.toast()).toMatch(/Check calories/);
    app.fill('#n_kcal', ''); app.fill('#n_p', '10'); app.fill('#n_f', '10'); await app.submit('#qForm'); expect(app.get('S.log[0].n[0]')).toBe(130);
  });
  test('save a meal, add it, copy yesterday', async () => {
    const app = await ready(); await quick(app, 'Oats', 300); await quick(app, 'Coffee', 50);
    await app.tap('[data-group="0"]'); await app.tap('#mFav'); app.fill('#mName', 'Usual breakfast'); await app.submit('#mSave');
    expect(app.get('S.foods[0]')).toMatchObject({ kind: 'meal', name: 'Usual breakfast' }); expect(app.get('S.foods[0].n[0]')).toBe(350);
    app.get('S.log.forEach(e => { e.date = addDays(today(), -1); }); render()');
    await add(app, 'b'); await app.tap('#aSame'); expect(app.get('dayTotal(today())[0]')).toBe(350);
  });
  test('saved text is escaped everywhere it renders', async () => {
    const app = await ready(); const evil = '<img src=x onerror=alert(1)>"\'&';
    await quick(app, evil, 100); expect(app.$('#view img')).toBe(null); expect(app.$('.food b').textContent).toBe(evil); await app.tap('#addBtn'); expect(app.$('#tList b').textContent).toBe(evil); expect(app.$('#sheet img')).toBe(null); await app.tap('[data-open="0"]'); expect(app.$('#sheet img')).toBe(null); app.get('closeSheet()'); await app.tap('[data-group="0"]'); expect(app.$('#sheet img')).toBe(null); app.get('closeSheet()');
    app.get(`S.profile.name = ${JSON.stringify(evil)}; S.foods.push({ id: 'a', kind: 'food', name: ${JSON.stringify(evil)}, serving: ${JSON.stringify(evil)}, g: 10, n: [1,1,1,1,1,1,1,1], items: [], code: '', src: '' })`);
    await app.go('#you'); expect(app.$('#view img')).toBe(null); await app.tap('#yFoods'); expect(app.$('#sheet img')).toBe(null); await app.tap('[data-f="a"]'); expect(app.$('#sheet img')).toBe(null);
    app.get("addTo = { date: today(), meal: 'b' }; portionSheet('c:a')"); expect(app.$('#sheet img')).toBe(null);
  });
});

describe('the tray, the ruler and the swipe', () => {
  const drag = async (app, id, i) => { const e = app.$(id); e.scrollLeft = i * 12; e.dispatchEvent(new app.w.Event('scroll')); await sleep(2); };
  const entry = (name, x = {}) => `S.log.push({ id: ${JSON.stringify(name)}, date: today(), at: '08:00', meal: 'b', name: ${JSON.stringify(name)}, key: '', q: 1, unit: '', ug: null, n: [100, 5, null, null, null, null, null, null], ...${JSON.stringify(x)} });`;
  test('a wheel still turning, or a late tap, does nothing once its sheet is closed (found by the soak test)', async () => {
    const app = await ready(); await app.tap('#addBtn'); await app.tap('#tMealT'); const w = app.$('.wheel'), b = app.$('#tMeal button');
    expect(app.get("(() => { closeSheet(); return S.log.length; })()")).toBe(0); await sleep(20); w.scrollTop = 300; w.dispatchEvent(new app.w.Event('scroll')); expect(b.isConnected).toBe(false); expect(app.$('#sheetBody').querySelector('form,[id]')).toBe(null);
  });
  test('with motion on, the big number counts to its new value and only the new row lights up; another day just shows its own', async () => {
    const app = await ready(); app.get("matchMedia = () => ({ matches: true, addEventListener() { } }); CSS = undefined");
    const add = "logFood(today(), '', foodOf('u:01123'), 2, foodOf('u:01123').units[0], '08:00'); render()"; app.get("S.settings.show = 'eaten'; render(); " + add);
    expect(app.$('.hero b').textContent).toBe('0'); expect(app.$('#hero').getAttribute('aria-label')).toMatch(/^143 /); expect(app.$('#view').querySelectorAll('.sw.new').length).toBe(1); await sleep(700); expect(app.$('.hero b').textContent).toBe('143');
    app.get(add); expect(app.$('#view').querySelectorAll('.sw.new').length).toBe(1); app.get("go('#today/' + addDays(today(), -1))"); await sleep(30); expect(app.$('.hero b').textContent).toBe('0'); expect(app.$('#view').querySelectorAll('.sw.new').length).toBe(0);
  });
  test('no food starts with a "typical serving": a first portion can be pictured, and oat milk is oat milk', async () => {
    const app = await ready(); expect(app.get("foodsAll().some(f => /typical/.test(f.ports))")).toBe(false);
    expect(app.get("['pizza', 'sushi', 'soup', 'oat milk'].map(q => { const f = foodOf(searchFoods(q)[0].key), u = f.units[0]; return [f.name, amountText(startQty(u), u.label), Math.round(f.per(startQty(u), u)[0])]; })")).toEqual([['Cheese pizza, from a restaurant', '1 slice', 317], ['Sushi', '6 pieces', 167], ['Soup', '1.25 cups', 72], ['Oat milk', '1 cup', 118]]);
    app.get("addSheet(today(), '', '')"); app.fill('#aQ', 'sushi'); await app.tap('[data-quick="0"]'); expect(app.get('[S.log[0].q, S.log[0].unit]')).toEqual([6, 'piece']);
  });
  test('an entry logged as a "typical serving" by an older version still opens and keeps its numbers', async () => {
    const app = await ready(); app.get("(() => { const f = foodOf('u:1101972'); logFood(today(), 'n', f, 1, { label: 'typical serving', ug: 238 }, '18:00'); entrySheet(S.log[0].id); })()");
    expect(app.$('#pU').selectedOptions[0].textContent).toMatch(/typical serving/); await app.tap('#pSave'); expect(app.get('Math.round(S.log[0].n[0])')).toBe(633);
  });
  test('"Same as yesterday" is in the tray: one meal or the whole day, at the times it was eaten, and each comes off again', async () => {
    const app = await ready(); app.get("(() => { const f = foodOf('u:01123'), y = addDays(today(), -1); logFood(y, 'b', f, 2, f.units[0], '07:30'); logFood(y, 'n', f, 1, f.units[0], '18:45'); logFood(y, 'n', f, 1, f.units[0], '18:50'); render(); })()");
    const got = () => app.get("dayLog(today()).map(e => [e.at, e.meal, e.q])"); await app.tap('#addBtn'); expect(app.$('#tWhich').textContent).toBe('Which meal?'); await app.tap('#tSame'); expect(app.$('#sheet').querySelectorAll('[data-g]').length).toBe(2);
    await app.tap('[data-g="0"]'); expect(got()).toEqual([['07:30', 'b', 2]]); await app.tap('[data-g="0"]'); expect(got()).toEqual([]);
    await app.tap('[data-g="1"]'); expect(got().length).toBe(2); await app.tap('#undo'); expect(got()).toEqual([]); expect(app.$('[data-g="1"]').getAttribute('aria-pressed')).toBe('false'); await app.tap('[data-g="0"]');
    await app.tap('#sAll'); expect(got()).toEqual([['07:30', 'b', 2], ['18:45', 'n', 1], ['18:50', 'n', 1]]); await app.tap('#undo'); expect(got()).toEqual([['07:30', 'b', 2]]);
    await app.tap('#addBtn'); await app.tap('#tSame'); await app.tap('[data-g="1"]'); app.get('closeSheet()'); await sleep(20); await app.tap('#undo'); expect(got()).toEqual([['07:30', 'b', 2]]);   // Undo still works once the sheet is closed
  });
  test('a bar on Progress tells its day by tap or arrow key, and opens it', async () => {
    const app = await ready(); app.get("(() => { const f = foodOf('u:01123'); for (let i = 1; i < 5; i++) logFood(addDays(today(), -i), '', f, 2, f.units[0], '08:00'); go('#progress'); })()"); await sleep(30);
    const key = k => app.$('#bars').dispatchEvent(new app.w.KeyboardEvent('keydown', { key: k, bubbles: true })); key('ArrowLeft'); expect(app.$('#barSay').textContent).toBe('Today: nothing logged'); key('ArrowLeft'); expect(app.$('#barSay').textContent).toBe('Yesterday: 143 cal');
    await app.tap('#barGo'); await sleep(30); expect(app.w.location.hash).toBe('#today/' + app.get('addDays(today(), -1)'));
  });
  test('the sentence about habits is said only when the log bears it out', async () => {
    const app = await ready(), fill = f => app.get(`(() => { S.log = []; for (let i = 1; i <= 42; i++) { const d = addDays(today(), -i), w = [0, 6].includes(asDate(d).getDay()); S.log.push({ id: uid(), date: d, at: '', meal: '', name: 'Dinner out', key: '', q: 1, unit: '', ug: null, n: [${f}, null, null, null, null, null, null, null] }); } return habitWords(); })()`);
    expect(app.get('habitWords()')).toBe(''); expect(fill('w ? 2300 : 1900 + i % 3 * 40')).toMatch(/about \d+ calories more a day on weekends|Your days are steady/); expect(fill('1500 + (i * 577) % 1400')).toBe('');
    expect(fill('w ? 2600 : 1600 + i % 3 * 40')).toMatch(/more a day on weekends than on weekdays/);
    app.get("S.log = S.log.flatMap((e, j) => [{ ...e, meal: 'n', n: [900, ...e.n.slice(1)] }, { ...e, id: uid(), meal: 'b', n: [200 + ((j + 1) * 7 % 10) * 80, ...e.n.slice(1)] }])"); expect(app.get('habitWords()')).toMatch(/^Dinner is your biggest meal, with about 6\d%/);
    expect(fill('i % 4 ? 2000 + i % 3 * 20 : 500')).toBe('');   // someone who fasts often isn't told their days are steady
  });
  test('+ Log opens the tray with nothing chosen for the user', async () => {
    const app = await ready(); await app.tap('#addBtn'); expect(app.$('#sheet').classList.contains('tray')).toBe(true); expect(app.$('#tMeal [aria-pressed=true]')).toBe(null); expect(app.get("whenVal('tMeal')")).toBe(app.get('atNow()'));
    await app.tap('#tMeal [data-v="l"]'); await app.tap('#tFind'); expect(app.get("segVal('aMeal')")).toBe('l'); expect(app.w.document.activeElement.id).toBe('aQ'); expect(app.$('#sheet').classList.contains('tray')).toBe(false);
    await app.tap('#aMeal [data-v="l"]'); expect(app.$('#aMeal [aria-pressed=true]')).toBe(null);   // a second tap clears it
  });
  test('the chips grow one entry, Undo takes back the last tap only, and a new meal starts a new entry', async () => {
    const app = await ready(), tap = i => app.tap(`#tBump [data-b="${i}"]`); await app.tap('#addBtn'); await tap(0); await tap(1); await tap(2);
    expect(app.get('S.log.length')).toBe(1); expect(app.get('S.log[0]')).toMatchObject({ name: 'Quick calories', meal: '', key: '', q: 1 }); expect(app.get('S.log[0].n.slice(0, 2)')).toEqual([390, 10]);
    await app.tap('#undo'); expect(app.get('S.log[0].n.slice(0, 2)')).toEqual([350, null]); await app.tap('#tMeal [data-v="s"]'); await tap(0); expect(app.get('S.log.map(e => [e.meal, e.n[0]])')).toEqual([['', 350], ['s', 100]]);
    await app.tap('#undo'); expect(app.get('S.log.length')).toBe(1); expect(app.get('hydrate(S).log[0].n')).toEqual(app.get('S.log[0].n'));
  });
  test('regression (found in review): an amount chosen from the tray leads back to the tray', async () => {
    const app = await ready(); app.get("logFood(today(), '', foodOf('u:01123'), 1, foodOf('u:01123').units[0], '08:00')"); await app.tap('#addBtn'); await app.tap('#tList [data-open="0"]'); await app.tap('#pMeal [data-v="l"]'); await app.tap('#pSave'); expect(app.get('S.log.length')).toBe(2); expect(app.$('#sheet').classList.contains('tray')).toBe(true); expect(app.get("segVal('tMeal')")).toBe('l');
  });
  test('regression (found in review): the ruler reaches every target the form accepts', async () => {
    const app = await ready(); app.get("setTarget({ kcal: 8000, p: 1, c: 1, f: 1 }, 'own'); targetSheet()"); app.$('#tR').dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); expect(app.$('#tK').value).toBe('7975');
  });
  test('regression (found in review): installing during setup carries on; a reload in the walkthrough still ends on Today; a computer gets no phone steps', async () => {
    const app = await ready(); let on = 0; app.w.__on = () => on++; app.get("deferredInstall = { prompt() { }, userChoice: Promise.resolve() }; installSheet(__on)"); await app.tap('#hInst'); await sleep(10); expect(on).toBe(1);
    await app.go('#howto/3'); await app.tap('#gNext'); await sleep(20); expect(app.w.location.hash).toBe('#today'); await app.go('#you'); expect(app.$('#yHome')).toBe(null);
  });
  test('a bare number is not offered as a usual food; a named one is', async () => {
    const app = await ready(); app.get(entry('Quick calories') + entry('Dinner out')); expect(app.get("usualFoods('').map(e => e.name)")).toEqual(['Dinner out']);
  });
  test('the ruler sets the amount, a typed one is kept exactly, and the button says the total', async () => {
    const app = await ready(); await add(app); app.get("portionSheet('u:01123')"); expect(app.$('#pQ').value).toBe('1'); await drag(app, '#pR', 7); expect(app.$('#pQ').value).toBe('2'); expect(app.$('#pSave').textContent).toBe('Add · 143 cal');
    app.fill('#pQ', '0.33'); await sleep(5); app.$('#pR').dispatchEvent(new app.w.Event('scroll')); expect(app.$('#pQ').value).toBe('0.33'); expect(app.$('#pSave').textContent).toMatch(/· 24 cal/);
    const u = app.$('#pU'); u.value = [...u.options].find(o => o.textContent === 'g').value; u.dispatchEvent(new app.w.Event('change', { bubbles: true })); app.fill('#pQ', '100'); expect(app.$('#pQ').value).toBe('100'); await drag(app, '#pR', 20); expect(app.$('#pQ').value).toBe('105');
    app.$('#pR').dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); expect(app.$('#pQ').value).toBe('100'); expect(app.$('#pR').getAttribute('aria-valuetext')).toBe('100 g'); await app.tap('#pSave'); expect(app.get('S.log[0]')).toMatchObject({ q: 100, unit: 'g' });
  });
  test('behind a row: Duplicate adds the same again, Delete takes it out, and each can be undone', async () => {
    const app = await ready(); app.get(entry('A') + entry('B', { meal: '' }) + 'render()'); const before = app.snapshot().log;
    await app.tap('[data-dup="B"]'); expect(app.get('S.log.map(e => [e.name, e.date === today(), e.meal])').filter(x => x[0] === 'B')).toEqual([['B', true, ''], ['B', true, '']]); { const [a, b] = app.snapshot().log.filter(e => e.name === 'B'); expect(b).toEqual({ ...a, id: b.id }); expect(b.id).not.toBe(a.id); } await app.tap('#undo'); expect(app.snapshot().log).toEqual(before);
    await app.tap('[data-del="A"]'); expect(app.get('S.log.map(e => e.name)')).toEqual(['B']); await app.tap('#undo'); expect(app.snapshot().log).toEqual(before);
    // the same two are in the edit sheet, for anyone who never swipes
    await app.tap('[data-e="A"]'); await app.tap('#eDup'); expect(app.get('S.log.length')).toBe(3);
  });
  test('scrolling a row open never deletes; a tap on an open row closes it instead of editing', async () => {
    const app = await ready(); app.get(entry('A') + 'render()'); const w = app.$('.sw'); w.scrollLeft = 900; w.dispatchEvent(new app.w.Event('scroll')); await sleep(5); expect(app.get('S.log.length')).toBe(1); await app.tap('[data-e="A"]'); expect(w.scrollLeft).toBe(0); expect(app.$('#sheet').open).toBe(false); await app.tap('[data-e="A"]'); expect(app.$('#sheet').open).toBe(true);
  });
  test('"Add food here" keeps the card’s day, time and meal', async () => {
    const app = await ready(); app.get(entry('A') + 'render()'); await app.tap('[data-group="0"]'); await app.tap('#mAdd'); expect(app.get('({ ...addTo })')).toEqual({ date: app.get('today()'), meal: 'b', at: '08:00' });
  });
  test('weight: nothing is saved from an untouched ruler; "Same as last time" and a drag both count', async () => {
    const app = await ready(); app.get("putBody(addDays(today(), -1), { kg: 80 }); bodySheet()"); expect(app.$('#bSave').disabled).toBe(true); await app.submit('#bForm'); expect(app.get('S.body.length')).toBe(1);
    await app.tap('#bSame'); expect(app.$('#bSave').disabled).toBe(false); await app.submit('#bForm'); expect(app.get('S.body.map(b => b.kg)')).toEqual([80, 80]);
    app.get("S.settings.units = 'metric'; S.body.pop(); bodySheet()"); app.$('#bR').dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); expect(app.$('#bKg').value).toBe('79.9'); await app.submit('#bForm'); expect(app.get('S.body.at(-1).kg')).toBe(79.9);
  });
  test('the calorie target turns in steps of 25, and the arc stops full when the day goes over', async () => {
    const app = await ready(); app.get(`${profile} putBody(today(), { kg: 76 }); setTarget({ kcal: 2000, p: 100, c: 200, f: 60 }, 'own'); targetSheet()`); app.$('#tR').dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); expect(app.$('#tK').value).toBe('2025');
    app.get("closeSheet(); " + entry('Feast', { n: [5000, 900, 1, 1, null, null, null, null] }) + 'render()'); expect(app.$('#hero .arc .v').style.strokeDasharray).toMatch(/^100 /); for (const e of app.w.document.querySelectorAll('#view .v')) expect(parseFloat(e.style.strokeDasharray)).toBeLessThanOrEqual(100); expect(app.$('#hero').textContent).toMatch(/over target/);
  });
});

describe('barcodes', () => {
  test('check digits: typos are caught, UPC-A and its 13-digit form are one product', async () => {
    const app = await ready(); const c = t => app.get(`cleanCode(${JSON.stringify(t)})`);
    expect(c('3017620422003')).toBe('3017620422003'); expect(c('3017620422004')).toBe(''); expect(c('036000291452')).toBe('0036000291452'); expect(c('0036000291452')).toBe('0036000291452'); expect(c('96385074')).toBe('96385074'); expect(c('abc')).toBe('');
  });
  // what tools/build-barcodes.mjs hands over for one product: numbers per 100 g
  const p = o => `readProduct(${JSON.stringify({ code: '3017620422003', name: 'Hazel spread', brand: 'Brand, Other', serving: '15 g', grams: 15, kj: null, n: [539, 6.3, 57.5, 30.9, null, 56.3, 10.6, 42.8], ...o })})`;
  test('serving sizes are read the way people write them, and a missing one is never taken for 100 g', async () => {
    const app = await ready(), s = (t, g) => app.get(`servingOf(${JSON.stringify(t)}, ${g})`), is = (unitName, gramsPerUnit, defaultUnits = 1) => ({ unitName, gramsPerUnit, defaultUnits });
    expect(s('2 SCOOPS (36 g)')).toEqual(is('scoop', 18, 2)); expect(s('1 bottle (500 ml)', 500)).toEqual(is('bottle', 500)); expect(s('0.25 cup (45 g)')).toEqual(is('1/4 cup', 45)); expect(s('95 g (1 PIECE)')).toEqual(is('piece', 95)); expect(s('12 OZA (355 ml)', 355)).toEqual(is('serving', 355)); expect(s('30.0g')).toEqual(is('serving', 30));
    for (const t of ['', '100 g', '100ml', '1 can', 'nonsense', '0 g']) expect(s(t)).toBe(null); expect(s('', 40)).toEqual(is('serving', 40));
    const w = t => app.get(`readWeight(${JSON.stringify(t)}, true)`); expect(w('16.9 fl oz')).toBeCloseTo(499.8, 0); expect(w('32')).toBe(32); expect(w('1,5 l')).toBe(1500); expect(w('1.1 oz')).toBeCloseTo(31.2, 1); expect(w('two')).toBe(null);
  });
  test('products from the list are checked, and junk is refused', async () => {
    const app = await ready(), r = o => app.get(p(o));
    expect(r()).toMatchObject({ name: 'Hazel spread, Brand', unitName: 'serving', gramsPerUnit: 15, check: '', src: 'off' }); expect(r({ name: 'SWEET TEA', brand: 'PURE LEAF' }).name).toBe('Sweet Tea, Pure Leaf'); expect(r({ name: 'Cheerios', brand: 'Cheerios' }).name).toBe('Cheerios');
    expect(r({ n: [null, 1, 2, 3], kj: 418.4 }).per100g[0]).toBe(100); expect(r({ n: [39, null, null, null, null, null, null, 12676] }).per100g[7]).toBe(null);
    for (const o of [{ n: [] }, { name: '', brand: '' }, { n: [5000] }, { n: [-1] }, { n: ['5'] }, { n: [50, 200] }]) expect(r(o)).toBe(null);
    expect(r({ serving: '', grams: null }).check).toBe('size'); expect(r({ n: [40, 6.3, 57.5, 30.9] }).check).toBe('numbers'); expect(r({ n: [100, 60, 60, 0] }).check).toBe('numbers');
    expect(r({ n: [0, 0, 0, 0], serving: '', grams: null }).check).toBe('');   // water and diet drinks: the size changes nothing worth asking about
  });
  test('regression (reported by the owner): label numbers entered as "per 100 g" are not multiplied by the serving', async () => {
    const app = await ready(), one = o => { app.w.__r = app.get(p(o)); return app.get('foodFrom(__r).per(__r.defaultUnits, foodFrom(__r).units[0])'); };
    const f = one({ serving: '1 can (355 ml)', grams: 355, kj: 14.37, n: [10, 0, 3, 0, null, 0, null, 50.7] }); expect(f.slice(0, 4)).toEqual([10, 0, 3, 0]); expect(f[7]).toBeCloseTo(180, 0);
    expect(one({ grams: 355, kj: 176, n: [42, 0, 10.6, 0] })[0]).toBeCloseTo(149.1, 1); expect(one({ grams: 355, kj: 42, n: [42, 0, 10.6, 0] })[0]).toBeCloseTo(149.1, 1); expect(one({ kj: 2255 })[0]).toBeCloseTo(80.85, 1);
    const m = one({ grams: 355, kj: 176, n: [150, null, 10.6, null] }); expect(m[0]).toBeCloseTo(150, 0); expect(m[2]).toBeCloseTo(37.63, 1);
  });
  // the real record behind the owner's photo: 28 calories in 100 g, and nothing about the size
  const TEA = '0012000173196', tea = `${TEA}\tSweet Tea, Pure Leaf\t\t100\t\ts\t28\t0\t7.6\t0\t0\t7.6\t0\t0`, SPREAD = '3017620422003', spread = `${SPREAD}\tHazel spread, Brand\tscoop\t15\t2\t\t539\t6.3\t57.5\t30.9\t\t56.3\t10.6\t42.8`;
  const list = app => { const asked = []; app.w.fetch = async u => { asked.push(u); return { ok: true, text: async () => [tea, spread].join('\n') + '\n' }; }; return asked; };
  const scan = async (app, code) => { app.get(`lookUp('${code}')`); await sleep(30); };
  test('regression (reported by the owner): a bottle with no size in the list asks for the label’s calories, and gets everything else from them', async () => {
    const app = await ready(), asked = list(app); await add(app, 'b'); await scan(app, TEA); expect(asked).toEqual([app.get(`listFile('${TEA}')`)]); expect(asked[0]).toMatch(/^barcodes\/\d+\.txt$/);
    expect(app.$('.ask').textContent).toMatch(/doesn’t say how big/); expect(app.$('#pQ').value).toBe('100'); expect(app.$('#pSum').textContent).toMatch(/^100 g/);   // never "1 serving" for a guess
    expect(app.$('#pAskU [aria-pressed=true]').textContent).toBe('bottle'); app.fill('#pAsk', '140'); expect(app.$('#pQ').value).toBe('1'); expect(app.$('#pSum').textContent).toMatch(/1 bottle · 500 g0 g protein · 38 g carbs.*Sugar 38 g/); expect(app.$('#pSave').textContent).toBe('Add · 140 cal');
    await app.tap('#pSave'); expect(app.get('S.log[0]')).toMatchObject({ key: 'b:' + TEA, unit: 'bottle', q: 1, ug: 500 }); expect(app.get('S.log[0].n[0]')).toBe(140); expect(app.get('S.barcodes[0]')).toMatchObject({ unitName: 'bottle', gramsPerUnit: 500, check: '' });
    await scan(app, TEA); expect(asked).toHaveLength(1); expect(app.$('.ask')).toBe(null); expect(app.$('.tag').textContent).toBe('Saved'); expect(app.$('#pSave').textContent).toBe('Add · 140 cal'); expect(app.errors).toEqual([]);
  });
  test('numbers that don’t add up are settled by the label too: typed for a serving, wrong calories alone, or a changed recipe', async () => {
    const app = await ready(), l = (o, k) => { app.w.__r = app.get(p(o)); const r = app.get(`fromLabel(__r, ${k})`); return r && r.per100g.map(v => v == null ? null : +(v * r.gramsPerUnit / 100).toFixed(1)); };
    expect(l({ serving: '1 bar (50 g)', grams: 50, n: [200, 10, 60, 45] }, 200)).toEqual([200, 10, 60, 45, null, null, null, null]);   // the label's own numbers, listed as if for 100 g
    expect(l({ serving: '1 bar (50 g)', grams: 50, n: [40, 10, 60, 20] }, 230).slice(0, 4)).toEqual([230, 5, 30, 10]); expect(l({ n: [null, 1, 1, 1], kj: 60 }, 0)).toBe(null); expect(l({ serving: '', grams: null }, 1e6)).toBe(null);
  });
  test('a label’s 3 g reads 3 again, not the 3.01 that going through 100 g makes of it', async () => {
    const app = await ready(); expect(app.get('[3.008, .992, 1.984, .25, 0, null].map(v => asLabel(v, 2))')).toEqual([3, 1, 2, .25, 0, null]); expect(app.get('[asLabel(119.97, 0), asLabel(4.4, 0)]')).toEqual([120, 4.4]);
  });
  test('a saved product comes first, starts at its usual amount, and an edit is saved when it is logged, not before', async () => {
    const app = await ready(), asked = list(app); await add(app, 'b'); await scan(app, SPREAD); expect(app.$('#pQ').value).toBe('2'); expect(app.$('.tag')).toBe(null); expect(app.$('#sheet').textContent).toMatch(/New to you.*Open Database License/s);
    await app.tap('#pEdit'); expect(app.$('#n_kcal').value).toBe('81'); await app.tap('#fUnits [data-u="slice"]'); app.fill('#n_na', '12'); app.fill('#fG', '20'); expect(app.$('#n_kcal').value).toBe('108'); expect(app.$('#n_na').value).toBe('12'); app.fill('#fDef', '3');   // numbers nobody touched follow the weight
    await app.submit('#fForm'); expect(app.get('S.barcodes')).toEqual([]); expect(app.$('#pQ').value).toBe('3'); await app.tap('#pSave');
    const r = app.get('S.barcodes[0]'); expect(r).toMatchObject({ code: SPREAD, unitName: 'slice', gramsPerUnit: 20, defaultUnits: 3, check: '' }); expect(r.per100g[0]).toBe(539); expect(r.per100g[7]).toBe(60);
    app.get(`relog(S.log[0], today(), 'l')`); app.get('S.log.at(-1).q = 1'); await scan(app, SPREAD); expect(asked).toHaveLength(1); expect(app.$('.tag').textContent).toBe('Saved'); expect(app.$('#pQ').value).toBe('3'); expect(app.$('#pU').selectedOptions[0].textContent).toBe('slice (20 g)');
  });
  test('custom_barcodes: its own store, one row for each barcode, and it survives a reload, a backup and an erase', async () => {
    const idb = new IDBFactory(), app = await ready({ idb }); list(app); await add(app, 'b'); await scan(app, SPREAD); await app.tap('#pSave'); await app.flush();
    const rows = a => a.get("new Promise(ok => { const t = DB.db.transaction(['kv', 'custom_barcodes']), r = t.objectStore('custom_barcodes').getAll(), k = t.objectStore('custom_barcodes').getAllKeys(), s = t.objectStore('kv').get('state'); t.oncomplete = () => ok({ r: r.result, k: k.result, inState: 'barcodes' in s.result }); })");
    expect(await rows(app)).toMatchObject({ k: [SPREAD], r: [{ name: 'Hazel spread, Brand', unitName: 'scoop', gramsPerUnit: 15, defaultUnits: 2 }], inState: false });
    const b = await start({ idb }); expect(b.snapshot().barcodes).toEqual(app.snapshot().barcodes); expect(b.snapshot().log).toEqual(app.snapshot().log);
    const text = b.get('backupText()'), c = await ready(); expect(await c.importText(text)).toBe('Backup restored'); expect(c.snapshot().barcodes).toEqual(b.snapshot().barcodes); expect((await rows(c)).k).toEqual([SPREAD]); await c.get('undoImport()'); await sleep(80); expect((await rows(c)).k).toEqual([]);
    await b.get("replaceAll(BLANK, 'Everything erased', '#welcome')"); await sleep(80); expect((await rows(b)).k).toEqual([]); expect([...app.errors, ...b.errors, ...c.errors]).toEqual([]);
  });
  test('updating from 0.5.1: scanned products move to the new store, the log keeps its numbers, and what has no weight stays', async () => {
    const idb = new IDBFactory(); await new Promise(ok => { const q = idb.open('calorie-counter', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => { const food = (id, o) => ({ id, kind: 'food', name: id, serving: '1 serving', g: null, n: [100, 1, 2, 3, null, null, null, null], items: [], code: '', src: '', ...o }), e = (id, key, unit, ug) => ({ id, date: '2026-12-28', at: '', meal: 'b', name: id, key, q: 1, unit, ug, n: [81, 1, 2, 3, null, null, null, null] });
      const t = q.result.transaction('kv', 'readwrite'); t.objectStore('kv').put({ schemaVersion: 3, _saved: 5, settings: { welcomed: true, seen: '0.5.1' }, profile: { goalSet: true }, foods: [food('bar', { code: SPREAD, src: 'off', serving: '1 bar (40 g)', g: 40 }), food('tea', { code: TEA, src: 'off', serving: '100 g', g: 100 }), food('soup', { code: '96385074' }), food('own')], log: [e('l1', 'c:bar', '1 bar (40 g)', 40), e('l2', 'c:own', '1 serving', null)] }, 'state'); t.oncomplete = () => { q.result.close(); ok(); }; }; });
    const app = await start({ idb }); expect(app.get('S.barcodes.map(b => [b.name, b.unitName, b.gramsPerUnit, b.per100g[0], b.check])')).toEqual([['bar', 'bar', 40, 250, ''], ['tea', 'serving', 100, 100, 'size']]); expect(app.get('S.foods.map(f => f.id)')).toEqual(['soup', 'own']);
    expect(app.get('S.log.map(e => [e.key, e.n[0]])')).toEqual([['b:' + SPREAD, 81], ['c:own', 81]]); app.get('closeSheet()'); app.get("entrySheet('l1')"); expect(app.$('#pU').selectedOptions[0].textContent).toBe('bar (40 g)'); expect(app.$('#pSave').textContent).toBe('Save · 81 cal'); expect(app.errors).toEqual([]);
  });
  test('0.5×, 1×, 1.5× and 2×, by the scoop or in grams, for a new food and for one already logged', async () => {
    const app = await ready(); app.get("S.barcodes.push({ code: '96385074', name: 'Whey', unitName: 'scoop', gramsPerUnit: 32, defaultUnits: 1, per100g: [375, 75, 10, 5, null, 5, null, 400], src: '', check: '' }); addTo = { date: today(), meal: '', at: '' }; portionSheet('b:96385074')");
    const x = async k => { await app.tap(`#pX [data-x="${k}"]`); return [app.$('#pQ').value, app.$('#pSum').textContent, app.$('#pSave').textContent]; };
    expect(await x(1.5)).toEqual(['1.5', '1.5 scoops · 48 g36 g protein · 5 g carbs · 2 g fatSugar 2.4 g · Sodium 192 mg', 'Add · 180 cal']); await app.tap('#pMode [data-v=g]'); expect(app.$('#pQ').value).toBe('48'); expect(app.$('#pSum').textContent).toMatch(/^48 g · 1.5 scoops/); expect(app.$('#pX [aria-pressed=true]').dataset.x).toBe('1.5');
    expect((await x(2))[0]).toBe('64'); await app.tap('#pMode [data-v=u]'); expect(app.$('#pQ').value).toBe('2'); await app.tap('#pSave'); expect(app.get('S.log[0]')).toMatchObject({ q: 2, unit: 'scoop', ug: 32 });
    app.get('closeSheet(); render()'); expect(app.$('.food small').textContent).toBe('2 scoops · 64 g'); app.get('entrySheet(S.log[0].id)'); expect((await x(0.5))[2]).toBe('Save · 60 cal'); await app.tap('#pMode [data-v=g]'); await app.tap('#pSave'); expect(app.get('S.log[0]')).toMatchObject({ q: 16, unit: 'g', ug: 1 }); expect(app.get('S.log[0].n[0]')).toBe(60);
    // a food deleted since, and a quick entry, scale too
    app.get("S.barcodes = []; entrySheet(S.log[0].id)"); app.fill('#pQ', '32'); await app.tap('#pSave'); expect(app.get('S.log[0].n[0]')).toBe(120); app.get("S.log.push({ id: 'qq', date: today(), at: '', meal: '', name: 'Dinner out', key: '', q: 1, unit: '', ug: null, n: [500, 20, null, null, 4, null, null, null] }); entrySheet('qq')"); await app.tap('#qX [data-x="1.5"]'); expect(app.$('#n_kcal').value).toBe('750'); await app.submit('#qForm'); expect(app.get("S.log.find(e => e.id === 'qq').n")).toEqual([750, 30, null, null, 6, null, null, null]); expect(app.errors).toEqual([]);
  });
  test('the star: one tap makes any food a favorite, which is then one tap to add, and it survives a reload', async () => {
    const idb = new IDBFactory(), app = await ready({ idb }); list(app); await add(app, 'b'); app.get("portionSheet('u:01123')"); await app.tap('#pFav'); expect(app.get('S.favs')).toEqual(['u:01123']); expect(app.$('#pFav').getAttribute('aria-pressed')).toBe('true'); await scan(app, SPREAD); await app.tap('#pFav'); await app.flush();
    const b = await start({ idb }); await b.tap('#addBtn'); await b.tap('#tFav'); expect([...b.w.document.querySelectorAll('#aList .pick-t b')].map(e => e.textContent)).toEqual(['Hazel spread, Brand', b.get("foodOf('u:01123').name")]); await b.tap('[data-quick="0"]'); expect(b.get('S.log[0]')).toMatchObject({ key: 'b:' + SPREAD, q: 2, unit: 'scoop' });
    b.get("portionSheet('u:01123')"); await b.tap('#pFav'); expect(b.get('S.favs')).toEqual(['b:' + SPREAD]);
  });
  test('Today has search and scan one tap away, and a scan from there comes back to Today', async () => {
    const app = await ready(); list(app); await app.tap('#qFind'); expect(app.$('#aQ')).toBeTruthy(); app.get('closeSheet()'); await sleep(10); await app.tap('#qScan'); expect(app.$('#camN')).toBeTruthy(); await scan(app, SPREAD); await app.tap('#pSave'); await sleep(10); expect(app.$('#sheet').hasAttribute('open')).toBe(false); expect(app.$('#view').textContent).toMatch(/Hazel spread, Brand2 scoops · 30 g/);
  });
  test('regression (found by the long soak): a closed sheet leaves no form behind to be read or sent later', async () => {
    const app = await ready(); await app.go('#you'); app.$('#yAbout').click(); await sleep(20); expect(app.$('#ySheet')).toBeTruthy(); app.get('closeSheet()'); await sleep(20); expect(app.$('#ySheet')).toBe(null); expect(app.$('#yFt')).toBe(null);
    app.$('#yAbout').click(); await sleep(20); app.get("S.settings.units = 'metric'"); expect(app.get('saveAbout(false)')).toBe('');
  });
  test('regression (found by the soak): a measurement tapped just after its last entry was deleted, or cleared in another tab, redraws Progress', async () => {
    const app = await ready(); app.get("S.body.push({ id: uid(), date: today(), kg: null, fat: null, waist: 90, hips: null, chest: null, arm: null, thigh: null, neck: null })"); await app.go('#progress');
    app.get('S.body = []'); await app.tap('[data-size=waist]'); expect(app.errors).toEqual([]); expect(app.$('[data-size]')).toBe(null); expect(app.$('#sheet').open).toBeFalsy();
  });
  test('regression (found by the deep fuzzing): grams that add up past the calorie limit are refused, not lost later', async () => {
    const app = await ready(); app.get('quickSheet()'); app.$('#n_p').value = '1900'; app.$('#n_c').value = '1990'; app.$('#n_f').value = '1990'; expect(typeof app.get('readNut(4)')).toBe('string');
  });
  test('not in the list, or the list not here yet: the label is typed in once, and saved under the barcode', async () => {
    const app = await ready();
    for (const [f, said] of [[async () => { throw new Error('offline'); }, /isn’t on this phone yet/], [async () => ({ ok: false, status: 404 }), /isn’t on this phone yet/], [async () => ({ ok: true, text: async () => '' }), /^$/]]) {
      app.$('#toast').textContent = ''; app.w.fetch = f; app.get("addSheet(today(), 'b'); lookUp('96385074')"); await sleep(30); expect(app.$('#fForm')).toBeTruthy(); expect(app.$('#sheetBody').textContent).toMatch(/saved under this barcode/); expect(app.toast()).toMatch(said);
    }
    app.fill('#fName', 'Crackers'); app.fill('#n_kcal', '70'); await app.submit('#fForm'); expect(app.toast()).toMatch(/grams or mL/); app.fill('#fG', '0.5 oz'); await app.submit('#fForm'); expect(app.$('#pSave').textContent).toBe('Add · 70 cal'); expect(app.get('S.barcodes')).toEqual([]); await app.tap('#pSave'); expect(app.get('S.barcodes[0]')).toMatchObject({ code: '96385074', gramsPerUnit: 14.2, unitName: 'serving' }); expect(app.errors).toEqual([]);
  });
  test('short codes on cans (UPC-E) become the full number, and an EAN-8 stays what it is', async () => {
    const app = await ready(); const c = (t, f) => app.get(`cleanCode(${JSON.stringify(t)}, ${JSON.stringify(f || '')})`);
    expect(c('04252614')).toBe('0042100005264'); expect(c('01234565', 'UPC-E')).toBe('0012345000065'); expect(c('01234565', 'upc_e')).toBe('0012345000065'); expect(c('96385074')).toBe('96385074'); expect(c('04252615')).toBe('');
  });
  test('regression (found on the first phone): the camera is asked for full HD, focus and zoom, on the lens that can focus', async () => {
    const app = await ready(), asked = [], set = []; let stopped = 0;
    const cam = (id, focusMode) => ({ getTracks: () => [{ stop() { stopped++; } }], getVideoTracks: () => [{ getCapabilities: () => ({ focusMode, zoom: { min: 1, max: 8 } }), getSettings: () => ({ deviceId: id }), applyConstraints: async x => { set.push(id + JSON.stringify(x.advanced[0])); } }] });
    Object.defineProperty(app.w.navigator, 'mediaDevices', { configurable: true, value: { enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'wide', label: 'camera2 2, facing back' }, { kind: 'videoinput', deviceId: 'main', label: 'camera2 0, facing back' }], getUserMedia: async c => { asked.push(c.video); return c.video.deviceId ? cam('main', ['continuous', 'manual']) : cam('wide', ['manual']); } } });
    await app.get('openCamera()'); expect(asked[0]).toMatchObject({ facingMode: 'environment', width: { ideal: 1920 } }); expect(asked[1].deviceId.exact).toBe('main'); expect(stopped).toBe(1); expect(set).toEqual(['main{"focusMode":"continuous"}', 'main{"zoom":2}']);
  });
  test('leaving before the camera answers still turns it off', async () => {
    const app = await ready(); let stopped = 0, give; Object.defineProperty(app.w.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: () => new Promise(r => { give = r; }) } });
    await add(app, 'b'); await app.tap('#aScan'); app.get('closeSheet()'); give({ getTracks: () => [{ stop() { stopped++; } }] }); await sleep(20); expect(stopped).toBe(1);
  });
});

describe('the plan', () => {
  const plan = (app, p, kg) => app.get(`planFor(Object.assign({}, S.profile, ${JSON.stringify({ born: new Date().getFullYear() - 36, cm: 170, activity: 'light', goal: 'lose', pace: 0.5, ...p })}), ${kg})`);
  test('regression (found by the Monte Carlo): someone at a low healthy weight, or under 18, is never held below what they burn, whatever the goal', async () => {
    const app = await ready(); const at = (p, kg, near) => app.get(`planFor(Object.assign({}, S.profile, ${JSON.stringify({ born: new Date().getFullYear() - 36, cm: 170, activity: 'light', pace: 0.5, burn: 2050, ...p })}), ${kg}, 2050, ${near})`).kcal;
    for (const goal of ['keep', 'gain', 'lose']) { expect(at({ goal }, 52, 1500)).toBeGreaterThanOrEqual(2050); expect(at({ goal, born: new Date().getFullYear() - 16 }, 70, 1500)).toBeGreaterThanOrEqual(2050); }
    expect(app.get("planFor(Object.assign({}, S.profile, { cm: 170, born: 1990, goal: 'gain', burn: 2050 }), 52, 2050, 1500).safety")).toBe(true);
    expect(at({ goal: 'keep' }, 70, 1500)).toBe(1750);   // everyone else still moves in steps
  });
  test('Mifflin-St Jeor by hand: 80 kg, 170 cm, 36, male, light = 2,320', async () => {
    const app = await ready(); expect(plan(app, { sex: 'M', goal: 'keep' }, 80).kcal).toBe(2320);   // (800 + 1062.5 − 180 + 5) × 1.375 = 2320.3
  });
  test('never below the floor, never a deficit under 18 or at a low weight, never more than 750 off', async () => {
    const app = await ready();
    expect(plan(app, { sex: 'F', cm: 150, pace: 0.75, activity: 'sit' }, 48).kcal).toBeGreaterThanOrEqual(1200);
    const teen = plan(app, { sex: 'M', born: new Date().getFullYear() - 15 }, 80); expect(teen.goal).toBe('keep'); expect(teen.kcal).toBe(teen.burn);
    expect(plan(app, { sex: 'F' }, 52).goal).toBe('keep');
    const big = plan(app, { sex: 'M', pace: 0.75 }, 200); expect(big.burn - big.kcal).toBeLessThanOrEqual(760);
  });
  test('a goal weight below the healthy range is refused', async () => {
    const app = await ready(); app.get(`${profile} putBody(today(), { kg: 70 }); go('#you')`); await sleep(20); await app.tap('#yGoal'); await app.tap('#gGoal [data-v="lose"]'); app.fill('#gKg', '100'); await app.submit('#ySheet'); expect(app.toast()).toMatch(/below the healthy range/); expect(app.get('S.profile.goalKg')).toBe(null);
  });
  test('your own target stays when the profile changes; a suggested one moves', async () => {
    const app = await ready(); app.get(`${profile} putBody(today(), { kg: 76 }); replan()`); const a = app.get('targetOn(today()).kcal'); app.get("S.profile.activity = 'very'; replan()"); expect(app.get('targetOn(today()).kcal')).toBeGreaterThan(a);
    app.get("setTarget({ kcal: 1900, p: 100, c: 200, f: 60 }, 'own'); S.profile.activity = 'sit'; replan()"); expect(app.get('targetOn(today()).kcal')).toBe(1900); expect(app.get('checkinOffer()')).toBe(null);
  });
  const month = (eat, perWeek) => `${profile} setTarget({ kcal: 1600, p: 130, c: 150, f: 50 }, 'plan'); S.targets[0].date = addDays(today(), -40); for (let i = 28; i >= 0; i--) { const d = addDays(today(), -i); if (i) S.log.push({ id: uid(), date: d, meal: 'b', name: 'x', key: '', q: 1, unit: '', ug: null, n: [${eat}, 0, 0, 0, 0, 0, 0, 0] }); S.body.push({ ...Object.fromEntries(['fat', ...Object.keys(SIZES)].map(k => [k, null])), id: uid(), date: d, kg: 80 + ${perWeek} / 7 * (28 - i) }); }`;
  test('burn from the log: eating 2,000 and losing 0.5 kg a week means about 2,550', async () => {
    const app = await ready(); app.get(month(2000, -0.5)); expect(app.get('learnBurn()')).toMatchObject({ ready: true }); expect(Math.abs(app.get('learnBurn().est') - 2550)).toBeLessThanOrEqual(10);
  });
  test('check-in: offered, declined, quiet for a week; accepted, it changes the target', async () => {
    const app = await ready(); app.get(month(2000, -0.5) + 'render()'); expect(app.$('#ciGo')).toBeTruthy(); await app.tap('#ciGo'); await app.tap('#ciNo'); expect(app.get('targetOn(today()).kcal')).toBe(1600); expect(app.get('checkinOffer()')).toBe(null);
    app.get("S.settings.checkin = addDays(today(), -7); checkinSheet()"); await app.tap('#ciYes'); expect(app.$('#moment').hidden).toBe(false); expect(app.$('#moment').textContent).toMatch(/New target/); expect(app.get('targetOn(today())')).toMatchObject({ by: 'checkin' }); expect(app.get('S.profile.burn')).toBeLessThan(2550); expect(app.get("targetOn(today()).kcal - 1600")).toBeLessThanOrEqual(300); expect(app.get("targetOn(addDays(today(), -1)).kcal")).toBe(1600);
  });
  test('regression (found by the Monte Carlo): reaching the goal weight settles on keeping it, in steps', async () => {
    const app = await ready(); app.get(month(1500, -0.5) + 'S.profile.goalKg = 79;'); const o = app.get('checkinOffer()'); expect(o.next).toMatchObject({ reached: true, goal: 'keep' }); expect(o.next.kcal - o.cur.kcal).toBeLessThanOrEqual(250);
    app.get('takeCheckin(checkinOffer())'); expect(app.get('S.profile')).toMatchObject({ goal: 'keep', goalKg: null });
  });
  test('the check-in says why the target sits below what they burn', async () => {
    const app = await ready(); app.get(month(2000, -0.5) + 'checkinSheet()'); const t = app.$('#sheet').textContent; expect(t).toMatch(/below that on purpose/); expect(t).toMatch(/brings your weight down/);
    const w = (burn, kcal, goal) => app.get(`gapWords(${burn}, { kcal: ${kcal}, goal: '${goal}' })`); expect(w(2500, 2000, 'lose')).toMatch(/500 below.* 1 lb a week/); expect(w(2500, 2800, 'gain')).toMatch(/300 above/); expect(w(2000, 2000, 'keep')).toMatch(/matches/); expect(w(1500, 1500, 'lose')).toMatch(/as low as/);
  });
  test('regression (found by the first score): no check-in from old numbers after days without logging', async () => {
    const app = await ready();
    app.get(month(2000, -0.5)); expect(app.get('!!checkinOffer()')).toBe(true); app.get('S.log = S.log.filter(e => e.date < addDays(today(), -9))'); expect(app.get('learnBurn().ready')).toBe(true); expect(app.get('checkinOffer()')).toBe(null); await app.go('#progress'); expect(app.$('#view').textContent).toMatch(/few more days of logging/);
    app.get('S.log = []; S.body = []; S.targets = [];' + month(2000, -0.5)); app.get('S.body = S.body.filter(b => b.date < addDays(today(), -12))'); expect(app.get('checkinOffer()')).toBe(null);
  });
  test('half-logged days are left out of the average', async () => {
    const app = await ready(); app.get(month(2000, 0) + "S.log.find(e => e.date === addDays(today(), -3)).n[0] = 300;"); expect(app.get('learnBurn().eaten')).toBe(2000);
  });
});

describe('weigh-ins and progress', () => {
  test('two weigh-ins on one day stay one record, and a tape measurement keeps the weight', async () => {
    const app = await ready(); await app.go('#progress'); await app.tap('#weigh'); app.fill('#bKg', '170'); await app.submit('#bForm'); app.get('bodySheet()'); app.fill('#b_waist', '34'); await app.submit('#bForm');
    expect(app.get('S.body.length')).toBe(1); expect(app.get('S.body[0].kg')).toBeCloseTo(77.11, 2); expect(app.get('S.body[0].waist')).toBeCloseTo(86.36, 2);
    app.get('bodySheet(S.body[0].id)'); app.fill('#bKg', ''); await app.submit('#bForm'); expect(app.get('S.body[0].kg')).toBe(null);
  });
  test('switching units changes what shows, never what is stored', async () => {
    const app = await ready(); app.get('putBody(today(), { kg: 80 })'); await app.go('#progress'); expect(app.$('.huge').textContent).toMatch(/176\.4 lb/);
    app.get("S.settings.units = 'metric'; render()"); expect(app.$('.huge').textContent).toMatch(/80 kg/); expect(app.get('S.body[0].kg')).toBe(80);
  });
  test('every screen renders empty and full, in every range, with no NaN', async () => {
    const app = await ready(); const look = async () => { for (const r of [28, 84, 365]) { app.get(`range = ${r}`); for (const h of ['#today', '#progress', '#you', '#welcome/0', '#welcome/1', '#welcome/2', '#welcome/3', '#welcome/4', '#howto/1', '#howto/2', '#howto/3']) { await app.go(h); app.get('render()'); expect(app.$('#crashReload')).toBe(null); expect(app.$('#view').innerHTML).not.toMatch(/NaN|Infinity|undefined|\[object/); } } };
    await look(); app.get(`${profile} for (let i = 400; i >= 0; i -= 2) { putBody(addDays(today(), -i), { kg: 80 + Math.sin(i), waist: 90 }); S.log.push({ id: uid(), date: addDays(today(), -i), meal: 'l', name: 'x', key: '', q: 1, unit: '', ug: null, n: [1800, 90, null, 50, null, null, null, null] }); } replan()`); await look(); expect(app.errors).toEqual([]);
  });
});

describe('saved data', () => {
  test('everything survives a reload', async () => {
    const idb = new IDBFactory(), a = await ready({ idb }); await quick(a, 'first', 125);
    a.get(`${profile} putBody(today(), { kg: 76, waist: 80 }); replan(); Object.assign(S.settings, { sound: false, theme: 'light', show: 'eaten', units: 'metric', checkin: today(), water: false, waterGoal: 2500, glass: 300 }); S.water.push({ date: today(), ml: 750 }); S.foods.push({ id: 'z', kind: 'food', name: 'Bar', serving: '1 bar', g: 40, n: [1,2,3,4,5,6,7,8], items: [], code: '3017620422003', src: 'off' }); save()`);
    await a.flush(); const before = a.snapshot(), ls = a.lsDump(); a.close(); apps = apps.filter(x => x !== a);
    const b = await start({ idb, ls }); expect(b.snapshot()).toEqual(before);   // a field missing from hydrate() would vanish here
  });
  test('regression: hiding the app while it is still opening must not write the empty record over the real one', async () => {
    const app = await ready(); await quick(app, 'precious', 125); await app.flush(); const key = 'calorie-counter-state', saved = app.lsDump()[key];
    const p = boot({ ls: { [key]: saved }, before: w => { const real = w.IDBKeyRange; void real; setTimeout(() => { }, 0); w.__early = () => { w.dispatchEvent(new w.Event('pagehide')); }; Object.defineProperty(w, 'indexedDB', { configurable: true, get() { w.__early(); return undefined; }, set() { } }); } });
    const b = await p; apps.push(b); expect(b.get('S.log.map(e => e.name)')).toEqual(['precious']); expect(JSON.parse(b.lsDump()[key]).log).toHaveLength(1);
  });
  test('backgrounding saves at once', async () => {
    const app = await ready(), scr = screen(app); await quick(app, 'typed then locked', 100); scr.lock(); expect(JSON.parse(app.lsDump()['calorie-counter-state']).log[0].name).toBe('typed then locked');
  });
  test('storage full: plain-words warning, backup still works, clears when saving recovers', async () => {
    const app = await ready(), real = app.w.Storage.prototype.setItem; app.w.Storage.prototype.setItem = () => { throw new app.w.DOMException('full', 'QuotaExceededError'); };
    app.get("DB._db = DB.db; DB.db = { transaction() { throw new DOMException('full', 'QuotaExceededError'); } }"); await quick(app, 'x', 1); await sleep(250); expect(app.$('#saveWarnT').textContent).toMatch(/out of space/);
    await app.tap('#saveWarnGo'); await sleep(50); expect(app.urls.clicks.at(-1).download).toMatch(/calorie-counter-backup-.*\.json$/); app.w.Storage.prototype.setItem = real; app.get('DB.db = DB._db'); await app.flush(); expect(app.$('#saveWarn').hidden).toBe(true);
  });
  test('years of data leave the small shared store to the other apps on this address, and still reload', async () => {
    const idb = new IDBFactory(), a = await ready({ idb }); await quick(a, 'small', 1); await a.flush(); expect(a.lsDump()['calorie-counter-state']).toBeTruthy();
    a.get("for (let i = 0; i < 14000; i++) S.log.push({ id: 'k' + i, date: addDays(today(), -(i % 900)), meal: 'l', name: 'Something with a longer name', key: '', q: 1, unit: 'serving', ug: null, n: [100, 1, 2, 3, 4, 5, 6, 7] })"); await a.flush(); await sleep(200); expect(a.lsDump()['calorie-counter-state']).toBeUndefined(); expect(a.$('#saveWarn').hidden).toBe(true);
    const b = await start({ idb, ls: a.lsDump() }); expect(b.get('S.log.length')).toBe(14001);
  });
  test('backup → restore on a fresh device is exact, and can be undone', async () => {
    const a = await ready(); await quick(a, 'one', 1); a.get("S.foods.push({ id: 'z', kind: 'meal', name: 'M', serving: '1 serving', g: null, n: [1,2,3,4,5,6,7,8], items: ['a'], code: '', src: '' })"); await a.flush(); const before = a.snapshot(); a.get('exportData()'); await sleep(30); const text = await a.exported();
    const b = await ready(); await quick(b, 'mine', 2); expect(await b.importText(text)).toBe('Backup restored'); expect(b.snapshot().log).toEqual(before.log); expect(b.snapshot().foods).toEqual(before.foods); await b.get('undoImport()'); await sleep(100); expect(b.get('S.log.map(e => e.name)')).toEqual(['mine']);
  });
  test('regression (found by the deep fuzzing): a file whose version is not a number is read, not a crash', async () => {
    const app = await ready(); await quick(app, 'keep me', 5); await app.flush(); app.get('exportData()'); await sleep(30); const j = JSON.parse(await app.exported()); j.schemaVersion = { toString: 0 }; j.data.schemaVersion = { toString: 0 };
    expect(app.get('hydrate({ schemaVersion: { toString: 0 } }).log')).toEqual([]); expect(await app.importText(JSON.stringify(j))).toBe('Backup restored'); expect(app.errors).toEqual([]);
  });
  test('broken, foreign and newer files are refused, and nothing changes', async () => {
    const app = await ready(); await quick(app, 'keep me', 5); await app.flush(); app.get('exportData()'); await sleep(30); const good = await app.exported(), j = JSON.parse(good), before = app.snapshot().log;
    for (const c of [good.slice(0, good.length / 2), '', '\u0000garbage', '[]', JSON.stringify({ ...j, app: 'fmf-program' }), JSON.stringify({ ...j, data: 'nope' }), JSON.stringify({ ...j, schemaVersion: 999 }), JSON.stringify({ ...j, data: { ...j.data, schemaVersion: 999 } })]) { expect(await app.importText(c)).not.toBe('Backup restored'); expect(app.snapshot().log).toEqual(before); }
  });
});

describe('calm moments', () => {
  test('setup and a saved meal each get one, with the name escaped', async () => {
    const app = await ready(), m = () => app.$('#moment').hidden ? '' : app.$('#moment').textContent;
    expect(m()).toBe(''); app.get(`${profile} putBody(today(), { kg: 76 }); S.settings.welcomed = false`); await app.go('#welcome/5'); await app.submit('#wForm'); await sleep(20); expect(m()).toBe(''); await app.tap('#gSkip'); expect(m()).toMatch(/all set.*calories a day/);
    await quick(app, 'Oats', 300); await app.tap('[data-group="0"]'); await app.tap('#mFav'); app.fill('#mName', '<b>Usual</b>'); await app.submit('#mSave'); expect(m()).toMatch(/<b>Usual<\/b> saved/);
  });
});

describe('the shell', () => {
  test('unknown routes go to today; the theme choice sets the page and the status bar', async () => {
    const app = await ready(); await app.go('#nope/at/all'); expect(app.w.location.hash).toBe('#today'); await app.go('#you'); await app.tap('#pTheme [data-v="dark"]'); expect(app.w.document.documentElement.dataset.theme).toBe('dark'); expect([...app.w.document.querySelectorAll('meta[name=theme-color]')].map(m => m.content)).toEqual(['#0E1110', '#0E1110']);
  });
  test('storage names never touch the FMF Program, which shares the origin', async () => {
    const app = await ready(); await quick(app, 'x', 1); await app.flush(); expect(Object.keys(app.lsDump()).every(k => k.startsWith('calorie-counter-'))).toBe(true); expect(app.get('APP_ID').startsWith('fmf-')).toBe(false);
  });
  test('sound and vibration are safe no-ops when the device has none', async () => {
    const app = await ready(); app.w.dispatchEvent(new app.w.Event('pointerdown')); app.w.AudioContext = class { constructor() { throw new Error('no'); } }; app.get('Sfx.ctx = null'); app.w.dispatchEvent(new app.w.Event('pointerdown')); expect(() => app.get('Sfx.click(); Sfx.triad(); Haptic.tap(); Haptic.win()')).not.toThrow();
  });
});

describe('start over', () => {
  test('clears everything on this device but other apps, opens setup, and can be undone at once', async () => {
    const app = await ready(); app.w.localStorage.setItem('other-app-state', 'theirs'); app.get(profile); app.get("S.settings.theme = 'dark'; applyTheme()"); await quick(app, 'mine', 200); await app.flush();
    await app.importText(app.get('backupText()')); expect(app.get('undoDate()')).toBeTruthy(); const before = app.snapshot();
    await app.go('#you'); await app.tap('#wipe'); expect(app.get('S.log.length')).toBe(1);   // one tap isn't enough
    await app.tap('#wipe'); await sleep(80); expect(app.w.location.hash).toBe('#welcome'); expect(app.get('S.log.length + S.foods.length + S.targets.length')).toBe(0); expect(app.w.document.documentElement.dataset.theme).toBe(undefined);
    expect(JSON.stringify(app.lsDump())).not.toMatch(/mine/); expect(await app.get("DB.get('preimport')")).toBe(null); expect((await app.get("DB.get('state')")).log).toEqual([]); expect(app.w.localStorage.getItem('other-app-state')).toBe('theirs');
    const again = await start({ idb: app.idb, ls: app.lsDump() }); expect(again.w.location.hash).toBe('#welcome'); const fresh = again.snapshot(); fresh.settings.seen = ''; expect(fresh).toEqual(app.snapshot());
    await app.tap('#undo'); await sleep(80); expect(app.snapshot()).toEqual(before); expect(app.w.location.hash).toBe('#today'); expect(app.errors).toEqual([]);
  });
  test('regression (found in review): a third tap keeps the Undo, a slow save or a late restore can’t bring the data back, and other tabs let go of theirs', async () => {
    const app = await ready(); await quick(app, 'mine', 200); await app.flush(); const text = app.get('backupText()'); app.w.__set = app.get('DB.set'); app.w.__log = [];
    app.get("DB.set = async (k, v) => { const n = v.log.length; await new Promise(r => setTimeout(r, n ? 60 : 5)); __log.push(n); return __set.call(DB, k, v); }");
    const slow = app.importText(text); app.get("replaceAll(BLANK, 'x', '#welcome'); replaceAll(BLANK, 'x', '#welcome')"); await slow; await sleep(150); expect(app.w.__log.at(-1)).toBe(0); expect(app.get('S.log.length')).toBe(0); expect(app.w.location.hash).toBe('#welcome');
    app.$('#undo').click(); await sleep(150); expect(app.get('S.log.length')).toBe(1);
    const tab = await ready(); await quick(tab, 'old', 5); if (tab.get('!!DB.bc')) { tab.get("DB.bc.onmessage({ data: 'cleared' })"); expect(tab.get('S.log.length')).toBe(0); expect(await tab.get('flush()')).toBe(false); await tab.get('reloadFromDB()'); expect(tab.get('loaded')).toBe(true); }
  });
  test('Clear food log empties the days and keeps everything else, and can be undone', async () => {
    const app = await ready(); app.get(profile); app.get("S.body.push({ id: uid(), date: today(), kg: 70, fat: null, waist: null, hips: null, chest: null, arm: null, thigh: null, neck: null }); S.foods.push({ id: uid(), kind: 'food', name: 'Bar', serving: '1 bar', g: null, n: [200, null, null, null, null, null, null, null], items: [], code: '', src: '' }); setTarget({ kcal: 2000, p: 100, c: 200, f: 60 }, 'plan')");
    await quick(app, 'mine', 200); await app.flush(); const before = app.snapshot(); await app.go('#you'); await app.tap('#clrLog'); expect(app.get('S.log.length')).toBe(1); await app.tap('#clrLog'); await sleep(80);
    const now = app.snapshot(); expect(now.log).toEqual([]); for (const k of ['body', 'foods', 'targets', 'profile']) expect(now[k]).toEqual(before[k]); expect(app.w.location.hash).toBe('#you'); expect(JSON.stringify(app.lsDump())).not.toMatch(/mine/);
    await app.tap('#undo'); await sleep(80); expect(app.snapshot()).toEqual(before);
    app.get('S.log = []; S.water = []; render()'); await app.go('#you'); await app.tap('#clrLog'); await app.tap('#clrLog'); expect(app.toast()).toMatch(/already empty/); expect(app.errors).toEqual([]);
  });
  test('when the device can’t save, nothing is cleared', async () => {
    const app = await ready(); await quick(app, 'mine', 200); await app.flush(); app.get('DB.set = async () => false'); await app.get("replaceAll(BLANK, 'x', '#welcome')"); expect(app.get('S.log.length')).toBe(1); expect(app.toast()).toMatch(/Nothing was changed/);
  });
});

describe('sharing the app', () => {
  const LINK = 'https://jsquared6.github.io/calorie-counter/welcome/';
  const open = async before => { const app = await ready({ before }); await app.go('#you'); await app.tap('#yShare'); return app; };
  test('Send the link hands the phone the welcome page and nothing about the person', async () => {
    const sent = [], app = await open(w => { w.navigator.share = async x => { sent.push(x); }; });
    expect(app.$('.code').getAttribute('src')).toBe('icons/welcome-code.png'); expect(app.$('#shUrl').textContent).toBe(LINK); await app.tap('#shSend');
    expect(sent).toHaveLength(1); expect(sent[0].url).toBe(LINK); expect(Object.keys(sent[0]).sort()).toEqual(['text', 'title', 'url']); expect(app.errors).toEqual([]);
  });
  test('changing your mind says nothing; a phone that refuses gets the link copied instead', async () => {
    let why = 'AbortError'; const copied = [], app = await open(w => { w.navigator.share = async () => { throw new w.DOMException('no', why); }; Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async x => { copied.push(x); } } }); });
    await app.tap('#shSend'); await sleep(10); expect(copied).toEqual([]); expect(app.$('#toast').classList.contains('on')).toBe(false);
    why = 'NotAllowedError'; await app.tap('#shSend'); await sleep(10); expect(copied).toEqual([LINK]); expect(app.toast()).toMatch(/Link copied/); expect(app.errors).toEqual([]);
  });
  test('without a share menu there is only Copy; when copying fails too, the link is selected and the app says so', async () => {
    const app = await open(); expect(app.$('#shSend')).toBe(null); app.w.document.execCommand = () => false;
    await app.tap('#shCopy'); await sleep(10); expect(app.toast()).toMatch(/Press and hold/); expect(String(app.w.getSelection())).toBe(LINK); expect(app.errors).toEqual([]);
  });
});
