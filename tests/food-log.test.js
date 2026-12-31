// Finding food and logging it.
import { describe, expect, test } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { sleep } from './harness.js';
import { add, addEntries, addOwnFoods, quick, ready, start } from './app-driver.js';

describe('logging food', () => {
  test('search finds everyday foods first', async () => {
    const app = await ready();
    /** The name of the first food found. */
    const first = (q) => app.get(`searchFoods(${JSON.stringify(q)}).hits[0].name`);
    expect(first('egg')).toBe('Egg, whole');
    expect(first('eggs')).toBe('Egg, whole');
    expect(first('rice')).toBe('White rice, cooked');
    expect(first('pasta')).toBe('Pasta, cooked');
    expect(first('banana')).toBe('Banana');
    expect(first('tomatoes')).toBe('Tomato');
    expect(first('blueberry')).toBe('Blueberries');
    expect(first('chicken breast')).toMatch(/cooked, no skin/);
    expect(first('milk')).toBe('Milk, whole');
    expect(app.get("searchFoods('zzzz').hits.length")).toBe(0);
    expect(app.get("searchFoods('***').hits.length")).toBe(0);
  });
  test('search in people’s own words: dishes, other names, typos, amounts, and near matches', async () => {
    const app = await ready();
    /** The names of the first few foods found. */
    const names = (q, n = 3) =>
      app.get(`searchFoods(${JSON.stringify(q)}).hits.slice(0, ${n}).map(h => h.name)`);
    /** Expects the first food found to be called this. */
    const first = (q, re) => expect(names(q)[0], q).toMatch(re);
    for (const [q, re] of [
      ['sushi', /^Sushi/],
      ['avocado toast', /^Avocado toast/],
      ['diet coke', /^Diet cola/],
      ['chiken', /^Chicken/],
      ['salad', /^Garden salad/],
      ['burger', /^Hamburger/],
      ['taco', /^Taco/],
      ['coffee with milk', /^Coffee with milk/],
      ['ham', /^Ham,/],
      ['peas', /^Peas/],
      ['jam', /^Jam$/],
      ['brownies', /^Brownie/],
      ['cookies', /cookie/i],
      ['fries', /^French fries/],
      ['omlette', /^Omelet/],
      ['brocolli', /^Broccoli/],
      ['yogourt', /yogurt/i],
      ['cheese burger', /^Cheeseburger/],
      ['2 eggs', /^Egg/],
      ['a cup of rice', /^White rice/],
      ['80/20 beef', /80\/20/],
      ['1% milk', /^Milk, 1%/],
      ['prawns', /shrimp/i],
      ['spag bol', /spaghetti/i],
      ['aubergine', /eggplant/i],
      ['mac and cheese', /^Mac/],
      ['nutella', /chocolate spread/i],
      ['pb&j', /peanut butter/i],
    ])
      first(q, re);
    expect(app.get("searchFoods('sushi').isNear")).toBe(false);
    expect(app.get("searchFoods('brocolli chedder soup').isNear")).toBe(true);
    expect(names('brocolli chedder soup', 12).join()).toMatch(/broccoli/i);
    await add(app, 'l');
    app.fill('#foodSearch', 'brocolli chedder soup');
    expect(app.$('#foodList').textContent).toMatch(/No exact match/);
    app.fill('#foodSearch', 'zzzz');
    expect(app.$('#foodList').textContent).toMatch(/Nothing called/);
  });
  test('regression (found by the second score): one usual portion of a meal has the calories its name promises', async () => {
    const app = await ready();
    /** The first food found, and the calories in one of its first unit. */
    const one = (q) =>
      app.get(
        `(() => { const h = searchFoods(${JSON.stringify(q)}).hits[0], f = findFood(h.key); return [h.name, Math.round(f.nutrientsFor(1, f.units[0])[0])]; })()`,
      );
    for (const [q, lo, hi] of [
      ['ramen', 320, 450],
      ['instant ramen', 320, 450],
      ['cup noodles', 240, 340],
      ['tonkotsu ramen', 450, 800],
      ['butter chicken', 300, 500],
      ['chicken tikka masala', 300, 500],
      ['vegetarian chili', 200, 350],
      ['falafel', 130, 220],
      ['gyoza', 120, 300],
      ['elote', 150, 300],
      ['taco', 180, 320],
      ['bibimbap', 300, 700],
      ['egg mcmuffin', 270, 330],
      ['clif bar', 220, 270],
      ['cheesecake', 300, 500],
      ['burrito bowl', 500, 800],
      ['steak', 200, 400],
      ['pizza', 200, 700],
      ['caesar salad with dressing', 200, 400],
      ['big mac', 500, 600],
    ]) {
      const [n, k] = one(q);
      expect(k, `${q} → ${n}`).toBeGreaterThanOrEqual(lo);
      expect(k, `${q} → ${n}`).toBeLessThanOrEqual(hi);
    }
    expect(
      app.get(
        'builtInFoods().filter(f => /ramen noodle.*dry/i.test(f.name)).every(f => findFood(f.key).nutrientsFor(1, findFood(f.key).units[0])[0] > 100)',
      ),
    ).toBe(true);
    expect(one('beyond burger')[0]).not.toMatch(/^Veggie burger patty/);
  });
  test('Undo: a deleted entry goes back to its place, and "Same as yesterday" comes off as one', async () => {
    const app = await ready();
    /** The rows of foods on screen. */
    const foods = () => app.w.document.querySelectorAll('.food');
    for (const [n, k] of [
      ['A', 1],
      ['B', 2],
      ['C', 3],
    ])
      await quick(app, n, k);
    const before = app.snapshot().log;
    foods()[1].click();
    await sleep(10);
    await app.tap('#quickDelete');
    expect(app.get("state.log.map(e => e.name).join('')")).toBe('AC');
    await app.tap('#undo');
    expect(app.snapshot().log).toEqual(before);
    expect(foods().length).toBe(3);
    expect(app.$('#undo')).toBe(null);
    app.get('state.log.forEach(e => { e.date = addDays(today(), -1); }); render()');
    await add(app, 'b');
    await app.tap('#openDayBefore');
    expect(app.get('state.log.length')).toBe(6);
    await app.tap('#undo');
    expect(app.get('state.log.length')).toBe(3);
    expect(app.get('entriesOn(today()).length')).toBe(0);
    await app.go('#today/' + app.get('addDays(today(), -1)'));
    await app.tap('[data-group="0"]');
    await app.tap('#mealCopy');
    expect(app.get('entriesOn(today()).length')).toBe(3);
    await app.tap('#undo');
    expect(app.get('entriesOn(today()).length')).toBe(0);
    app.get('saveBodyRecord(today(), { kg: 80 }); openBody(state.body[0].id)');
    await app.tap('#bodyDelete');
    await app.tap('#bodyDelete');
    expect(app.get('state.body.length')).toBe(0);
    await app.tap('#undo');
    expect(app.get('state.body[0].kg')).toBe(80);
  });
  test('a plain message has no Undo, and a new message replaces an old Undo', async () => {
    const app = await ready();
    app.get("showToast('x', () => { state.log = []; })");
    expect(app.$('#undo')).toBeTruthy();
    app.get("showToast('y')");
    expect(app.$('#undo')).toBe(null);
    expect(app.$('#toast').classList.contains('has-undo')).toBe(false);
  });
  test('the time is scrolled in, the meal is never guessed, and both survive a reload', async () => {
    const app = await ready();
    await add(app);
    expect(app.$('#addMeal [aria-pressed=true]')).toBe(null);
    expect(app.get("chosenTime('addMeal')")).toBe(app.get('clockTimeNow()'));
    /** Turns a wheel of the time picker to a row. */
    const spin = async (name, row) => {
      const wheel = app.$(`#addMealWheels [data-wheel="${name}"]`);
      wheel.scrollTop = row * app.get('WHEEL_ROW_HEIGHT');
      wheel.dispatchEvent(new app.w.Event('scroll'));
      await sleep(2);
    };
    await app.tap('#addMealTime');
    await spin('h', 8);
    await spin('m', 5);
    await spin('p', 1);
    expect(app.get("chosenTime('addMeal')")).toBe('20:05');
    expect(app.$('#addMeal [aria-pressed=true]')).toBe(null);
    expect(app.$('#addMealTime').textContent).toMatch(/8:05\sPM/);
    await spin('h', 0);
    expect(app.get("chosenTime('addMeal')")).toBe('12:05');
    await spin('p', 0);
    expect(app.get("chosenTime('addMeal')")).toBe('00:05');
    await spin('h', 7);
    await spin('m', 59);
    await app.tap('#openQuickCalories');
    app.fill('#nutrient_kcal', '100');
    await app.submit('#quickForm');
    expect(app.get('state.log[0]')).toMatchObject({ at: '07:59', meal: '' });
    expect(app.get('hydrate(state).log[0]')).toMatchObject({ at: '07:59', meal: '' });
    // the meal is given afterwards, from the heading; a second tap clears it
    await app.tap('[data-group="0"]');
    await app.tap('#mealMoment [data-choice="n"]');
    expect(app.get('state.log[0].meal')).toBe('n');
    await app.tap('#mealMoment [data-choice="n"]');
    expect(app.get('state.log[0].meal')).toBe('');
    expect(
      app.get("hydrate({ log: [{ date: today(), at: '25:00', meal: 'zz' }] }).log[0]"),
    ).toMatchObject({ at: '', meal: '' });
  });
  test('regression (found in review): opening the time wheels sets nothing, and a time can be left blank', async () => {
    const app = await ready();
    await quick(app, 'Toast', 200);
    app.get("state.log[0].at = ''; render()");
    await app.tap('[data-group="0"]');
    await app.tap('#mealMomentTime');
    expect(app.get('state.log[0].at')).toBe('');
    await app.tap('#mealMomentTime');
    expect(app.get('state.log[0].at')).toBe('');
    await app.tap('#mealMomentTime');
    await app.tap('#mealMomentWheels .use-time');
    expect(app.get('state.log[0].at')).toMatch(/^\d\d:\d\d$/);
    expect(app.$('#mealMomentWheels .use-time').textContent).toBe('Leave the time blank');
    await app.tap('#mealMomentWheels .use-time');
    expect(app.get('state.log[0].at')).toBe('');
    expect(app.$('#mealMomentWheels').hidden).toBe(true);
    expect(app.$('#mealMomentTime').textContent).toMatch(/Set a time/);
  });
  test('regression (found in review): food added to an earlier day does not get the time it is now', async () => {
    const app = await ready();
    await app.go('#today/' + app.get('addDays(today(), -1)'));
    await add(app);
    expect(app.get("chosenTime('addMeal')")).toBe('');
  });
  test('the search puts a food logged lately above one that fits as well', async () => {
    const app = await ready();
    /** The foods found for "chicken", in order. */
    const keys = () => app.get("searchFoods('chicken').hits.map((hit) => hit.key)");
    const before = keys();
    const lower = before[5];
    addEntries(app, { name: 'Chicken', key: lower });
    expect(keys().indexOf(lower)).toBeLessThan(5);
  });
  test('regression (found in review): with no meal picked, foods without a meal are not favoured', async () => {
    const app = await ready();
    const often = { name: 'Often', meal: 'b', n: [1] };
    addEntries(app, often, often, { name: 'Once', n: [2] });
    expect(app.get("usualFoods('').map(e => e.name)")).toEqual(['Often', 'Once']);
  });
  test('at breakfast, what is eaten at breakfast comes first', async () => {
    const app = await ready();
    const soup = { name: 'Soup', meal: 'l', n: [1] };
    addEntries(app, soup, soup, { name: 'Porridge', meal: 'b', n: [2] });
    /** The usual foods at a meal, in order. */
    const namesFor = (meal) => app.run((at) => usualFoods(at).map(({ name }) => name), meal);
    expect(namesFor('b')).toEqual(['Porridge', 'Soup']);
    expect(namesFor('l')).toEqual(['Soup', 'Porridge']);
  });
  test('regression (found in review): a phone reader that never answers is dropped, and the scan goes on', async () => {
    const app = await ready();
    app.run(() => {
      const HURRY = 100; // so that the test doesn't wait as long as a person would
      /** Fails after a while, on the test's fast clock. */
      const giveUpAfter = (ms) =>
        new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), ms / HURRY));
      within = (promise, ms) => Promise.race([promise, giveUpAfter(ms)]);
      phoneReaderPromise = Promise.resolve({ detect: () => new Promise(() => {}) });
    });
    expect(
      await Promise.race([
        app.get('readWithPhone({ width: 9, height: 9 })'),
        sleep(500).then(() => 'stuck'),
      ]),
    ).toBe('');
    expect(await app.get('phoneReader()')).toBe(null);
  });
  test('regression (found by the soak test): one tap never logs more than a reload keeps', async () => {
    const app = await ready();
    const bar = { name: 'Zzbar', serving: '1 bar', n: [100, 150, 0, 0, null, null, null, null] };
    addOwnFoods(app, { id: 'big1', ...bar });
    addEntries(app, { name: 'Zzbar', key: 'c:big1', q: 150, unit: '1 bar', n: [100, 1, 0, 0] });
    await add(app);
    app.fill('#foodSearch', 'zzbar');
    await app.tap('[data-quick="0"]');
    expect(app.get('state.log.length')).toBe(1);
    expect(app.toast()).toMatch(/Check the amount/);
    expect(app.$('#portionQuantity').value).toBe('150');
  });
  test('regression (found by the Monte Carlo test): ids made in the same millisecond never match', async () => {
    const app = await ready();
    expect(
      app.get(
        '(() => { const now = Date.now; Date.now = () => 1.8e12; const n = new Set(Array.from({ length: 20000 }, newId)).size; Date.now = now; return n; })()',
      ),
    ).toBe(20000);
  });
  test('You checks for an update, and offers one that is waiting', async () => {
    const app = await ready();
    await app.go('#you');
    expect(app.$('#updateRow').textContent).toMatch(/Check for updates/);
    app.get('registration = { update: async () => { }, waiting: null, installing: null }');
    await app.tap('#updateRow');
    await sleep(10);
    expect(app.toast()).toMatch(/latest version/);
    app.get("registration = { update: async () => { throw new Error('x'); } }");
    await app.tap('#updateRow');
    await sleep(10);
    expect(app.toast()).toMatch(/Couldn’t check/);
    app.get(
      "window._m = ''; registration = { waiting: { postMessage: m => { window._m = m; } } }; offerUpdate()",
    );
    expect(app.$('#updatePopup').open).toBe(true);
    expect(app.$('#updateRow').textContent).toMatch(/Update available/);
    await app.tap('#updateRow');
    expect(app.get('window._m')).toBe('SKIP_WAITING');
  });
  test('an update waits while a sheet is open, so nothing half-typed is lost', async () => {
    const app = await ready();
    app.run(() => {
      window.sent = [];
      registration = { waiting: { postMessage: (message) => window.sent.push(message) } };
      offerUpdate();
    });
    await add(app);
    app.get('applyUpdate()');
    expect(app.get('window.sent')).toEqual([]);
    app.get('closeSheet(); applyUpdate()');
    expect(app.get('window.sent')).toEqual(['SKIP_WAITING']);
  });
  test('news shows every release after the last one seen, also from 0.5.1 to 0.6.0', async () => {
    const app = await ready();
    app.get("state.settings.seen = '0.5.1'; showNewsOnce(true, () => {})");
    const news = app.$('#sheet').textContent;
    expect(news).toContain('Version 0.7.0');
    expect(news).toContain('Version 0.6.0');
    expect(news).not.toContain('Version 0.5.1');
  });
  test('after an update the app says what changed, once; You lists the version and its news', async () => {
    const idb = new IDBFactory();
    const a = await start({ idb });
    expect(a.get('NEWS[0].version')).toBe(a.get('APP_VERSION'));
    expect(a.$('#sheet').open).toBeFalsy();
    await a.tap('#setupSkip');
    await a.flush(); // new here: nothing to announce
    const b = await start({ idb, ls: a.lsDump() });
    expect(b.$('#sheet').open).toBeFalsy();
    b.get("state.settings.seen = ''");
    await b.flush(); // as 0.1.0 leaves it
    const c = await start({ idb, ls: b.lsDump() });
    expect(c.$('#sheet').textContent).toMatch(/What’s new.*Version 0\.2\.0.*live camera/s);
    expect(c.$('#sheet').textContent).not.toMatch(/Version 0\.1\.0/);
    await c.tap('#newsDone');
    await c.flush();
    const d = await start({ idb, ls: c.lsDump() });
    expect(d.$('#sheet').open).toBeFalsy();
    await d.go('#you');
    expect(d.$('#openNews').textContent).toMatch(/Version \d+\.\d+\.\d+/);
    await d.tap('#openNews');
    expect(d.$('#sheet').textContent).toMatch(/Version 0\.1\.0/);
    expect(d.errors).toEqual([]);
  });
  test('You links to the FMF Fitness App, in its own window', async () => {
    const app = await ready();
    await app.go('#you');
    const a = app.$('#fitnessAppLink');
    expect(a.href).toBe('https://jsquared6.github.io/fmf-program/');
    expect(a.target).toBe('_blank');
    expect(a.rel).toBe('noopener');
  });
  test('regression (found by the soak test): a wheel still rolling when the sheet changes does nothing', async () => {
    const app = await ready();
    await add(app);
    await app.tap('#addMealTime');
    const w = app.$('#addMealWheels [data-wheel="m"]');
    app.get('closeSheet()');
    await sleep(5);
    const was = w.getAttribute('aria-valuenow');
    w.scrollTop = 48 * ((+was + 7) % 60);
    w.dispatchEvent(new app.w.Event('scroll'));
    expect(w.getAttribute('aria-valuenow')).toBe(was);
    expect(app.errors).toEqual([]);
  });
  test('turning the wheel keeps the ticks on what was just added', async () => {
    const app = await ready();
    await quick(app, 'Toast', 200);
    await add(app, 'b');
    await app.tap('[data-quick="0"]');
    await app.tap('#addMealTime');
    await app.tap('#addMealWheels [data-wheel="m"] [data-row="17"]');
    await app.tap('[data-quick="0"]');
    expect(app.get('state.log.length')).toBe(1);
  });
  test('the day runs by time: one meal within half an hour is one group, and old entries without a time keep their place', async () => {
    const app = await ready();
    addEntries(
      app,
      { at: '18:30', meal: 'n', name: 'F' },
      { at: '08:20', meal: 'b', name: 'B' },
      { at: '08:00', meal: 'b', name: 'A' },
      { at: '09:10', meal: 'b', name: 'C' },
      { at: '08:10', meal: 's', name: 'S' },
      { at: '', meal: 'l', name: 'L' },
      { at: '', meal: '', name: 'Z' },
    );
    app.get('render()');
    expect(
      app.get("mealGroupsOn(today()).map(g => g.entries.map(e => e.name).join('')).join()"),
    ).toBe('AB,S,C,L,F,Z');
    expect(app.$('.meals').textContent).toMatch(/8:00\sAMBreakfast/);
  });
  test('entries from v0.1.0 keep everything, and get the time they were logged only when it fits', async () => {
    const app = await ready();
    const log = app.run(() => {
      const loggedAt = new Date();
      loggedAt.setHours(8, 7, 0, 0);
      const id = loggedAt.getTime().toString(36) + 'abcd';
      const food = { name: 'Egg', key: 'u:01123', q: 2, unit: 'large', ug: 50 };
      const entry = { id, date: today(), meal: 'b', ...food, n: [143, 1, 2, 3, 4, 5, 6, 7] };
      const atOddHour = { ...entry, id: id + '1', meal: 'n' };
      const onOtherDay = { ...entry, id: id + '2', date: addDays(today(), -1) };
      const withoutTime = { ...entry, id: 'x' };
      return hydrate({ schemaVersion: 1, log: [entry, atOddHour, onOtherDay, withoutTime, null] })
        .log;
    });
    expect(log.map((entry) => entry.at)).toEqual(['08:07', '', '', '']);
    expect(log[0]).toMatchObject({
      meal: 'b',
      name: 'Egg',
      q: 2,
      unit: 'large',
      n: [143, 1, 2, 3, 4, 5, 6, 7],
    });
    expect(log[1].meal).toBe('n');
  });
  test('favorites: made from a meal already eaten, in their own list, added with one tap', async () => {
    const app = await ready();
    await quick(app, 'Oats', 300);
    await quick(app, 'Coffee', 50);
    await app.tap('#logButton');
    await app.tap('#trayFavorites');
    expect(app.$('#foodList').textContent).toMatch(/again and again/);
    await app.tap('#newFavorite');
    await app.tap('#sheet [data-meal="0"]');
    app.fill('#favoriteName', 'Morning');
    await app.submit('#favoriteForm');
    expect(app.get('favoriteKeys().map(k => [findFood(k).name, findFood(k).own.n[0]])')).toEqual([
      ['Morning', 350],
    ]);
    await add(app, 's');
    expect(app.$('#foodList').textContent).toMatch(/Morning/);
    await app.tap('[data-quick="0"]');
    expect(app.get('state.log.at(-1)')).toMatchObject({ name: 'Morning', meal: 's' });
  });
  test('portion maths: 2 large eggs, then the same food in grams', async () => {
    const app = await ready();
    expect(
      app.get(
        "(() => { const f = findFood('u:01123'); return f.nutrientsFor(2, f.units[0]); })()",
      )[0],
    ).toBeCloseTo(143, 0);
    expect(
      app.get(
        "(() => { const f = findFood('u:01123'); return f.nutrientsFor(100, f.units.find(u => u.label === 'g')); })()",
      )[0],
    ).toBeCloseTo(143, 0);
  });
  test('every built-in food has a usable first portion, finite numbers and a unique key', async () => {
    const app = await ready();
    expect(
      app.run(() => {
        /** True for a food whose numbers and units can all be logged. Runs in the page. */
        const isUsable = ({ key }) => {
          const food = findFood(key);
          const n = food?.nutrientsFor(1, food.units[0]);
          return (
            n?.[0] >= 0 &&
            n.every((value) => value == null || isFinite(value)) &&
            food.units.every((unit) => unit.ug > 0) &&
            new Set(food.units.map((unit) => unit.label)).size === food.units.length
          );
        };
        return builtInFoods()
          .filter((food) => !isUsable(food))
          .map((food) => food.name);
      }),
    ).toEqual([]);
    expect(app.get('new Set(builtInFoods().map(f => f.key)).size === builtInFoods().length')).toBe(
      true,
    );
  });
  test('add from search, change the amount, edit it, delete it', async () => {
    const app = await ready();
    await add(app, 'l');
    app.fill('#foodSearch', 'banana');
    await app.tap('[data-open="0"]');
    app
      .$('#portionRuler')
      .dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await app.tap('#portionSave');
    app.get('closeSheet()');
    await sleep(5);
    expect(app.get('state.log.length')).toBe(1);
    expect(app.get('state.log[0]')).toMatchObject({ meal: 'l', q: 1.25, name: 'Banana' });
    await app.tap('.food');
    app.fill('#portionQuantity', '2');
    await app.tap('#portionSave');
    await sleep(5);
    expect(app.get('state.log[0].q')).toBe(2);
    expect(app.get('state.log[0].n[0]')).toBeCloseTo(210, 0);
    await app.tap('.food');
    await app.tap('#portionDelete');
    expect(app.get('state.log.length')).toBe(0);
    expect(app.toast()).toMatch(/Deleted/);
  });
  test('regression (found by fuzzing): an amount too big to keep is refused, not saved and then lost on reload', async () => {
    const app = await ready();
    await add(app, 'l');
    app.fill('#foodSearch', 'banana');
    await app.tap('[data-open="0"]');
    app.fill('#portionQuantity', '9000');
    await app.tap('#portionSave');
    expect(app.toast()).toMatch(/a lot of food/);
    expect(app.get('state.log.length')).toBe(0);
  });
  test('one tap adds a usual food, a second tap takes it back, and a double tap leaves nothing behind', async () => {
    const app = await ready();
    await quick(app, 'Toast', 200);
    await add(app, 'b');
    await app.tap('[data-quick="0"]');
    expect(app.get('state.log.length')).toBe(2);
    await app.tap('[data-quick="0"]');
    expect(app.get('state.log.length')).toBe(1);
  });
  test('quick calories: grams alone are added up; nonsense is refused', async () => {
    const app = await ready();
    await add(app, 's');
    await app.tap('#openQuickCalories');
    await app.submit('#quickForm');
    expect(app.toast()).toMatch(/Enter the calories/);
    app.fill('#nutrient_kcal', 'lots');
    await app.submit('#quickForm');
    expect(app.toast()).toMatch(/Check calories/);
    app.fill('#nutrient_kcal', '');
    app.fill('#nutrient_p', '10');
    app.fill('#nutrient_f', '10');
    await app.submit('#quickForm');
    expect(app.get('state.log[0].n[0]')).toBe(130);
  });
  test('save a meal, add it, copy yesterday', async () => {
    const app = await ready();
    await quick(app, 'Oats', 300);
    await quick(app, 'Coffee', 50);
    await app.tap('[data-group="0"]');
    await app.tap('#mealFavorite');
    app.fill('#favoriteName', 'Usual breakfast');
    await app.submit('#favoriteForm');
    expect(app.get('state.foods[0]')).toMatchObject({ kind: 'meal', name: 'Usual breakfast' });
    expect(app.get('state.foods[0].n[0]')).toBe(350);
    app.get('state.log.forEach(e => { e.date = addDays(today(), -1); }); render()');
    await add(app, 'b');
    await app.tap('#openDayBefore');
    expect(app.get('totalsOn(today())[0]')).toBe(350);
  });
  test('saved text is escaped everywhere it renders', async () => {
    const app = await ready();
    const evil = '<img src=x onerror=alert(1)>"\'&';
    await quick(app, evil, 100);
    expect(app.$('#view img')).toBe(null);
    expect(app.$('.food b').textContent).toBe(evil);
    await app.tap('#logButton');
    expect(app.$('#trayList b').textContent).toBe(evil);
    expect(app.$('#sheet img')).toBe(null);
    await app.tap('[data-open="0"]');
    expect(app.$('#sheet img')).toBe(null);
    app.get('closeSheet()');
    await app.tap('[data-group="0"]');
    expect(app.$('#sheet img')).toBe(null);
    app.get('closeSheet()');
    app.run((name) => {
      state.profile.name = name;
    }, evil);
    addOwnFoods(app, { id: 'a', name: evil, serving: evil, g: 10, n: Array(8).fill(1) });
    await app.go('#you');
    expect(app.$('#view img')).toBe(null);
    await app.tap('#openMyFoods');
    expect(app.$('#sheet img')).toBe(null);
    await app.tap('[data-food="a"]');
    expect(app.$('#sheet img')).toBe(null);
    app.get("adding.place = { date: today(), meal: 'b', at: '' }; openPortion('c:a')");
    expect(app.$('#sheet img')).toBe(null);
  });
});
