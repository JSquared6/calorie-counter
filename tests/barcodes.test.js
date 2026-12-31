// Scanned products: the list that ships with the app, the person's own, and the scanner sheet.
import { describe, expect, test } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { sleep } from './harness.js';
import { add, addProduct, ready, start } from './app-driver.js';

describe('barcodes', () => {
  test('check digits: typos are caught, UPC-A and its 13-digit form are one product', async () => {
    const app = await ready();
    /** The barcode the app makes of a text, or `''`. */
    const c = (t) => app.get(`normalizeBarcode(${JSON.stringify(t)})`);
    expect(c('3017620422003')).toBe('3017620422003');
    expect(c('3017620422004')).toBe('');
    expect(c('036000291452')).toBe('0036000291452');
    expect(c('0036000291452')).toBe('0036000291452');
    expect(c('96385074')).toBe('96385074');
    expect(c('abc')).toBe('');
  });
  // what tools/build-barcodes.js hands over for one product: numbers per 100 g
  const HAZEL_SPREAD = {
    code: '3017620422003',
    name: 'Hazel spread',
    brand: 'Brand, Other',
    serving: '15 g',
    grams: 15,
    kj: null,
    n: [539, 6.3, 57.5, 30.9, null, 56.3, 10.6, 42.8],
  };
  /** Code that reads the sample product, with some of its details changed. */
  const p = (details) => `parseProduct(${JSON.stringify({ ...HAZEL_SPREAD, ...details })})`;
  test('serving sizes are read the way people write them, and a missing one is never taken for 100 g', async () => {
    const app = await ready();
    /** The serving size the app reads from a label's text and weight. */
    const s = (t, g) => app.get(`parseServingSize(${JSON.stringify(t)}, ${g})`);
    /** The serving size that should come out. */
    const is = (unitName, gramsPerUnit, defaultUnits = 1) => ({
      unitName,
      gramsPerUnit,
      defaultUnits,
    });
    expect(s('2 SCOOPS (36 g)')).toEqual(is('scoop', 18, 2));
    expect(s('1 bottle (500 ml)', 500)).toEqual(is('bottle', 500));
    expect(s('0.25 cup (45 g)')).toEqual(is('1/4 cup', 45));
    expect(s('95 g (1 PIECE)')).toEqual(is('piece', 95));
    expect(s('12 OZA (355 ml)', 355)).toEqual(is('serving', 355));
    expect(s('30.0g')).toEqual(is('serving', 30));
    for (const t of ['', '100 g', '100ml', '1 can', 'nonsense', '0 g']) expect(s(t)).toBe(null);
    expect(s('', 40)).toEqual(is('serving', 40));
    /** The grams the app reads from a text, where a number alone counts too. */
    const w = (t) => app.get(`parseWeight(${JSON.stringify(t)}, true)`);
    expect(w('16.9 fl oz')).toBeCloseTo(499.8, 0);
    expect(w('32')).toBe(32);
    expect(w('1,5 l')).toBe(1500);
    expect(w('1.1 oz')).toBeCloseTo(31.2, 1);
    expect(w('two')).toBe(null);
  });
  test('products from the list are checked, and junk is refused', async () => {
    const app = await ready();
    /** The sample product as the app reads it, with some of its details changed. */
    const r = (o) => app.get(p(o));
    expect(r()).toMatchObject({
      name: 'Hazel spread, Brand',
      unitName: 'serving',
      gramsPerUnit: 15,
      check: '',
      src: 'off',
    });
    expect(r({ name: 'SWEET TEA', brand: 'PURE LEAF' }).name).toBe('Sweet Tea, Pure Leaf');
    expect(r({ name: 'Cheerios', brand: 'Cheerios' }).name).toBe('Cheerios');
    expect(r({ n: [null, 1, 2, 3], kj: 418.4 }).per100g[0]).toBe(100);
    expect(r({ n: [39, null, null, null, null, null, null, 12676] }).per100g[7]).toBe(null);
    for (const o of [
      { n: [] },
      { name: '', brand: '' },
      { n: [5000] },
      { n: [-1] },
      { n: ['5'] },
      { n: [50, 200] },
    ])
      expect(r(o)).toBe(null);
    expect(r({ serving: '', grams: null }).check).toBe('size');
    expect(r({ n: [40, 6.3, 57.5, 30.9] }).check).toBe('numbers');
    expect(r({ n: [100, 60, 60, 0] }).check).toBe('numbers');
    expect(r({ n: [0, 0, 0, 0], serving: '', grams: null }).check).toBe(''); // water and diet drinks: the size changes nothing worth asking about
  });
  test('regression (reported by the owner): label numbers entered as "per 100 g" are not multiplied by the serving', async () => {
    const app = await ready();
    /** The nutrients of what the app logs at first for a scan of the changed sample product. */
    const one = (o) => {
      app.w.__r = app.get(p(o));
      return app.get(
        'productAsFood(__r).nutrientsFor(__r.defaultUnits, productAsFood(__r).units[0])',
      );
    };
    const f = one({
      serving: '1 can (355 ml)',
      grams: 355,
      kj: 14.37,
      n: [10, 0, 3, 0, null, 0, null, 50.7],
    });
    expect(f.slice(0, 4)).toEqual([10, 0, 3, 0]);
    expect(f[7]).toBeCloseTo(180, 0);
    expect(one({ grams: 355, kj: 176, n: [42, 0, 10.6, 0] })[0]).toBeCloseTo(149.1, 1);
    expect(one({ grams: 355, kj: 42, n: [42, 0, 10.6, 0] })[0]).toBeCloseTo(149.1, 1);
    expect(one({ kj: 2255 })[0]).toBeCloseTo(80.85, 1);
    const m = one({ grams: 355, kj: 176, n: [150, null, 10.6, null] });
    expect(m[0]).toBeCloseTo(150, 0);
    expect(m[2]).toBeCloseTo(37.63, 1);
  });
  // the real record behind the owner's photo: 28 calories in 100 g, and nothing about the size
  const TEA = '0012000173196';
  const tea = `${TEA}\tSweet Tea, Pure Leaf\t\t100\t\ts\t28\t0\t7.6\t0\t0\t7.6\t0\t0`;
  const SPREAD = '3017620422003';
  const spread = `${SPREAD}\tHazel spread, Brand\tscoop\t15\t2\t\t539\t6.3\t57.5\t30.9\t\t56.3\t10.6\t42.8`;
  /** Answers every request with a short product list, and returns the addresses that were asked for. */
  const list = (app) => {
    const asked = [];
    app.w.fetch = async (u) => {
      asked.push(u);
      return { ok: true, text: async () => [tea, spread].join('\n') + '\n' };
    };
    return asked;
  };
  /** Looks a barcode up as the camera would, and waits for the sheet. */
  const scan = async (app, code) => {
    app.get(`lookUpProduct('${code}')`);
    await sleep(30);
  };
  test('regression (reported by the owner): a bottle with no size in the list asks for the label’s calories, and gets everything else from them', async () => {
    const app = await ready();
    const asked = list(app);
    await add(app, 'b');
    await scan(app, TEA);
    expect(asked).toEqual([app.get(`productListFile('${TEA}')`)]);
    expect(asked[0]).toMatch(/^barcodes\/\d+\.txt$/);
    expect(app.$('.question').textContent).toMatch(/doesn’t say how big/);
    expect(app.$('#portionQuantity').value).toBe('100');
    expect(app.$('#portionSum').textContent).toMatch(/^100 g/); // never "1 serving" for a guess
    expect(app.$('#labelUnits [aria-pressed=true]').textContent).toBe('bottle');
    app.fill('#labelCalories', '140');
    expect(app.$('#portionQuantity').value).toBe('1');
    expect(app.$('#portionSum').textContent).toMatch(
      /1 bottle · 500 g0 g protein · 38 g carbs.*Sugar 38 g/,
    );
    expect(app.$('#portionSave').textContent).toBe('Add · 140 cal');
    await app.tap('#portionSave');
    expect(app.get('state.log[0]')).toMatchObject({
      key: 'b:' + TEA,
      unit: 'bottle',
      q: 1,
      ug: 500,
    });
    expect(app.get('state.log[0].n[0]')).toBe(140);
    expect(app.get('state.barcodes[0]')).toMatchObject({
      unitName: 'bottle',
      gramsPerUnit: 500,
      check: '',
    });
    await scan(app, TEA);
    expect(asked).toHaveLength(1);
    expect(app.$('.question')).toBe(null);
    expect(app.$('.tag').textContent).toBe('Saved');
    expect(app.$('#portionSave').textContent).toBe('Add · 140 cal');
    expect(app.errors).toEqual([]);
  });
  test('regression (found by the 0.7.0 score): a product with no size isn’t added as a guessed 100 g; the label’s calories or grams the person sets let it in', async () => {
    const app = await ready();
    list(app);
    await add(app, 'b');
    await scan(app, TEA);
    /** Picks the unit whose name starts this way. */
    const chooseUnit = (name) => {
      const index = [...app.$('#portionUnit').options].findIndex((option) =>
        option.text.startsWith(name),
      );
      app.fill('#portionUnit', String(index));
    };
    expect(app.$('#portionSave').textContent).toBe('Add'); // no calories promised for a guess
    await app.tap('#portionSave');
    expect(app.get('state.log')).toHaveLength(0);
    expect(app.get('state.barcodes')).toHaveLength(0);
    expect(app.toast()).toMatch(/calories from the label/);
    expect(app.w.document.activeElement.id).toBe('labelCalories');
    chooseUnit('serving'); // the weight of a serving is a guess too
    app.fill('#portionQuantity', '2');
    await app.tap('#portionSave');
    expect(app.get('state.log')).toHaveLength(0);
    // a kitchen scale knows better than the list
    chooseUnit('g');
    app.fill('#portionQuantity', '250');
    expect(app.$('#portionSave').textContent).toBe('Add · 70 cal');
    app.fill('#labelCalories', '140');
    app.fill('#labelCalories', '');
    expect(app.$('#portionSave').textContent).toBe('Add'); // back to the guess
    app.fill('#portionQuantity', '250');
    await app.tap('#portionSave');
    expect(app.get('state.log[0]')).toMatchObject({ q: 250, unit: 'g' });
    expect(app.get('state.log[0].n[0]')).toBeCloseTo(70, 0);
    expect(app.errors).toEqual([]);
  });
  test('regression (found by the 0.7.0 score): numbers that don’t add up aren’t added until the label settles them, not from a favorite’s + either', async () => {
    const BAR = '0012345678905';
    const bar = `${BAR}\tOdd bar\tbar\t50\t1\tn\t40\t10\t60\t20\t\t\t\t\n`;
    const app = await ready();
    app.w.fetch = async () => ({ ok: true, text: async () => bar });
    await add(app, 'b');
    await scan(app, BAR);
    expect(app.$('.question').textContent).toMatch(/don’t add up/);
    app.fill('#portionQuantity', '2');
    await app.tap('#portionSave');
    expect(app.get('state.log')).toHaveLength(0);
    await app.tap('#portionStar');
    app.get('closeSheet()');
    await sleep(10);
    await app.tap('#logButton');
    await app.tap('#trayFavorites');
    await app.tap('[data-quick="0"]');
    expect(app.get('state.log')).toHaveLength(0);
    expect(app.$('.question')).toBeTruthy();
    app.fill('#labelCalories', '230');
    expect(app.$('#portionSave').textContent).toBe('Add · 230 cal');
    await app.tap('#portionSave');
    expect(app.get('state.log[0].n[0]')).toBe(230);
    expect(app.errors).toEqual([]);
  });
  test('numbers that don’t add up are settled by the label too: typed for a serving, wrong calories alone, or a changed recipe', async () => {
    const app = await ready();
    /** The serving's nutrients after the label's calories are typed in, or null when they can't be right. */
    const l = (o, k) => {
      app.w.__r = app.get(p(o));
      const r = app.get(`correctFromLabel(__r, ${k})`);
      return (
        r && r.per100g.map((v) => (v == null ? null : +((v * r.gramsPerUnit) / 100).toFixed(1)))
      );
    };
    expect(l({ serving: '1 bar (50 g)', grams: 50, n: [200, 10, 60, 45] }, 200)).toEqual([
      200,
      10,
      60,
      45,
      null,
      null,
      null,
      null,
    ]); // the label's own numbers, listed as if for 100 g
    expect(l({ serving: '1 bar (50 g)', grams: 50, n: [40, 10, 60, 20] }, 230).slice(0, 4)).toEqual(
      [230, 5, 30, 10],
    );
    expect(l({ n: [null, 1, 1, 1], kj: 60 }, 0)).toBe(null);
    expect(l({ serving: '', grams: null }, 1e6)).toBe(null);
  });
  test('a label’s 3 g reads 3 again, not the 3.01 that going through 100 g makes of it', async () => {
    const app = await ready();
    expect(app.get('[3.008, .992, 1.984, .25, 0, null].map(v => asOnLabel(v, 2))')).toEqual([
      3,
      1,
      2,
      0.25,
      0,
      null,
    ]);
    expect(app.get('[asOnLabel(119.97, 0), asOnLabel(4.4, 0)]')).toEqual([120, 4.4]);
  });
  test('a saved product comes first, starts at its usual amount, and an edit is saved when it is logged, not before', async () => {
    const app = await ready();
    const asked = list(app);
    await add(app, 'b');
    await scan(app, SPREAD);
    expect(app.$('#portionQuantity').value).toBe('2');
    expect(app.$('.tag')).toBe(null);
    expect(app.$('#sheet').textContent).toMatch(/New to you.*Open Database License/s);
    await app.tap('#portionEdit');
    expect(app.$('#nutrient_kcal').value).toBe('81');
    await app.tap('#unitChips [data-unit="slice"]');
    app.fill('#nutrient_na', '12');
    app.fill('#foodGrams', '20');
    expect(app.$('#nutrient_kcal').value).toBe('108');
    expect(app.$('#nutrient_na').value).toBe('12');
    app.fill('#fDef', '3'); // numbers nobody touched follow the weight
    await app.submit('#foodForm');
    expect(app.get('state.barcodes')).toEqual([]);
    expect(app.$('#portionQuantity').value).toBe('3');
    await app.tap('#portionSave');
    const r = app.get('state.barcodes[0]');
    expect(r).toMatchObject({
      code: SPREAD,
      unitName: 'slice',
      gramsPerUnit: 20,
      defaultUnits: 3,
      check: '',
    });
    expect(r.per100g[0]).toBe(539);
    expect(r.per100g[7]).toBe(60);
    app.get(`logAgain(state.log[0], today(), 'l')`);
    app.get('state.log.at(-1).q = 1');
    await scan(app, SPREAD);
    expect(asked).toHaveLength(1);
    expect(app.$('.tag').textContent).toBe('Saved');
    expect(app.$('#portionQuantity').value).toBe('3');
    expect(app.$('#portionUnit').selectedOptions[0].textContent).toBe('slice (20 g)');
  });
  test('custom_barcodes: its own store, one row for each barcode, and it survives a reload, a backup and an erase', async () => {
    const idb = new IDBFactory();
    const app = await ready({ idb });
    list(app);
    await add(app, 'b');
    await scan(app, SPREAD);
    await app.tap('#portionSave');
    await app.flush();
    /** The scanned products in the phone's database, and whether the record holds them as well. */
    const rows = (a) =>
      a.run(
        () =>
          new Promise((resolve) => {
            const transaction = database.connection.transaction(['kv', 'custom_barcodes']);
            const products = transaction.objectStore('custom_barcodes');
            const all = products.getAll();
            const keys = products.getAllKeys();
            const record = transaction.objectStore('kv').get('state');
            transaction.oncomplete = () =>
              resolve({ r: all.result, k: keys.result, inState: 'barcodes' in record.result });
          }),
      );
    expect(await rows(app)).toMatchObject({
      k: [SPREAD],
      r: [{ name: 'Hazel spread, Brand', unitName: 'scoop', gramsPerUnit: 15, defaultUnits: 2 }],
      inState: false,
    });
    const b = await start({ idb });
    expect(b.snapshot().barcodes).toEqual(app.snapshot().barcodes);
    expect(b.snapshot().log).toEqual(app.snapshot().log);
    const text = b.get('backupText()');
    const c = await ready();
    expect(await c.importText(text)).toBe('Backup restored');
    expect(c.snapshot().barcodes).toEqual(b.snapshot().barcodes);
    expect((await rows(c)).k).toEqual([SPREAD]);
    await c.get('undoImport()');
    await sleep(80);
    expect((await rows(c)).k).toEqual([]);
    await b.get("startOver(createBlankState, 'Everything erased', '#welcome')");
    await sleep(80);
    expect((await rows(b)).k).toEqual([]);
    expect([...app.errors, ...b.errors, ...c.errors]).toEqual([]);
  });
  test('updating from 0.5.1: scanned products move to the new store, the log keeps its numbers, and what has no weight stays', async () => {
    const idb = new IDBFactory();
    await new Promise((ok) => {
      const q = idb.open('calorie-counter', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('kv');
      q.onsuccess = () => {
        /** A saved food as version 3 of the data had it. */
        const food = (id, o) => ({
          id,
          kind: 'food',
          name: id,
          serving: '1 serving',
          g: null,
          n: [100, 1, 2, 3, null, null, null, null],
          items: [],
          code: '',
          src: '',
          ...o,
        });
        /** A log entry as version 3 of the data had it. */
        const e = (id, key, unit, ug) => ({
          id,
          date: '2026-12-28',
          at: '',
          meal: 'b',
          name: id,
          key,
          q: 1,
          unit,
          ug,
          n: [81, 1, 2, 3, null, null, null, null],
        });
        const t = q.result.transaction('kv', 'readwrite');
        t.objectStore('kv').put(
          {
            schemaVersion: 3,
            _saved: 5,
            settings: { welcomed: true, seen: '0.5.1' },
            profile: { goalSet: true },
            foods: [
              food('bar', { code: SPREAD, src: 'off', serving: '1 bar (40 g)', g: 40 }),
              food('tea', { code: TEA, src: 'off', serving: '100 g', g: 100 }),
              food('soup', { code: '96385074' }),
              food('own'),
            ],
            log: [e('l1', 'c:bar', '1 bar (40 g)', 40), e('l2', 'c:own', '1 serving', null)],
          },
          'state',
        );
        t.oncomplete = () => {
          q.result.close();
          ok();
        };
      };
    });
    const app = await start({ idb });
    expect(
      app.get(
        'state.barcodes.map(b => [b.name, b.unitName, b.gramsPerUnit, b.per100g[0], b.check])',
      ),
    ).toEqual([
      ['bar', 'bar', 40, 250, ''],
      ['tea', 'serving', 100, 100, 'size'],
    ]);
    expect(app.get('state.foods.map(f => f.id)')).toEqual(['soup', 'own']);
    expect(app.get('state.log.map(e => [e.key, e.n[0]])')).toEqual([
      ['b:' + SPREAD, 81],
      ['c:own', 81],
    ]);
    app.get('closeSheet()');
    app.get("openEntry('l1')");
    expect(app.$('#portionUnit').selectedOptions[0].textContent).toBe('bar (40 g)');
    expect(app.$('#portionSave').textContent).toBe('Save · 81 cal');
    expect(app.errors).toEqual([]);
  });
  test('0.5×, 1×, 1.5× and 2×, by the scoop or in grams, for a new food and for one already logged', async () => {
    const app = await ready();
    addProduct(app, {
      code: '96385074',
      name: 'Whey',
      unitName: 'scoop',
      gramsPerUnit: 32,
      per100g: [375, 75, 10, 5, null, 5, null, 400],
    });
    app.run(() => {
      adding.place = { date: today(), meal: '', at: '' };
      openPortion('b:96385074');
    });
    /** Taps one of the "times" buttons and returns the amount, the sum and the button as they then are. */
    const x = async (k) => {
      await app.tap(`#portionMultiples [data-times="${k}"]`);
      return [
        app.$('#portionQuantity').value,
        app.$('#portionSum').textContent,
        app.$('#portionSave').textContent,
      ];
    };
    expect(await x(1.5)).toEqual([
      '1.5',
      '1.5 scoops · 48 g36 g protein · 5 g carbs · 2 g fatSugar 2.4 g · Sodium 192 mg',
      'Add · 180 cal',
    ]);
    await app.tap('#portionMode [data-choice=g]');
    expect(app.$('#portionQuantity').value).toBe('48');
    expect(app.$('#portionSum').textContent).toMatch(/^48 g · 1.5 scoops/);
    expect(app.$('#portionMultiples [aria-pressed=true]').dataset.times).toBe('1.5');
    expect((await x(2))[0]).toBe('64');
    await app.tap('#portionMode [data-choice=u]');
    expect(app.$('#portionQuantity').value).toBe('2');
    await app.tap('#portionSave');
    expect(app.get('state.log[0]')).toMatchObject({ q: 2, unit: 'scoop', ug: 32 });
    app.get('closeSheet(); render()');
    expect(app.$('.food small').textContent).toBe('2 scoops · 64 g');
    app.get('openEntry(state.log[0].id)');
    expect((await x(0.5))[2]).toBe('Save · 60 cal');
    await app.tap('#portionMode [data-choice=g]');
    await app.tap('#portionSave');
    expect(app.get('state.log[0]')).toMatchObject({ q: 16, unit: 'g', ug: 1 });
    expect(app.get('state.log[0].n[0]')).toBe(60);
    // a food deleted since, and a quick entry, scale too
    app.get('state.barcodes = []; openEntry(state.log[0].id)');
    app.fill('#portionQuantity', '32');
    await app.tap('#portionSave');
    expect(app.get('state.log[0].n[0]')).toBe(120);
    app.get(
      "state.log.push({ id: 'qq', date: today(), at: '', meal: '', name: 'Dinner out', key: '', q: 1, unit: '', ug: null, n: [500, 20, null, null, 4, null, null, null] }); openEntry('qq')",
    );
    await app.tap('#quickMultiples [data-times="1.5"]');
    expect(app.$('#nutrient_kcal').value).toBe('750');
    await app.submit('#quickForm');
    expect(app.get("state.log.find(e => e.id === 'qq').n")).toEqual([
      750,
      30,
      null,
      null,
      6,
      null,
      null,
      null,
    ]);
    expect(app.errors).toEqual([]);
  });
  test('the star: one tap makes any food a favorite, which is then one tap to add, and it survives a reload', async () => {
    const idb = new IDBFactory();
    const app = await ready({ idb });
    list(app);
    await add(app, 'b');
    app.get("openPortion('u:01123')");
    await app.tap('#portionStar');
    expect(app.get('state.favs')).toEqual(['u:01123']);
    expect(app.$('#portionStar').getAttribute('aria-pressed')).toBe('true');
    await scan(app, SPREAD);
    await app.tap('#portionStar');
    await app.flush();
    const b = await start({ idb });
    await b.tap('#logButton');
    await b.tap('#trayFavorites');
    expect(
      [...b.w.document.querySelectorAll('#foodList .pick-text b')].map((e) => e.textContent),
    ).toEqual(['Hazel spread, Brand', b.get("findFood('u:01123').name")]);
    await b.tap('[data-quick="0"]');
    expect(b.get('state.log[0]')).toMatchObject({ key: 'b:' + SPREAD, q: 2, unit: 'scoop' });
    b.get("openPortion('u:01123')");
    await b.tap('#portionStar');
    expect(b.get('state.favs')).toEqual(['b:' + SPREAD]);
  });
  test('Today has search and scan one tap away, and a scan from there comes back to Today', async () => {
    const app = await ready();
    list(app);
    await app.tap('#findFood');
    expect(app.$('#foodSearch')).toBeTruthy();
    app.get('closeSheet()');
    await sleep(10);
    await app.tap('#scanFood');
    expect(app.$('#codeForm')).toBeTruthy();
    await scan(app, SPREAD);
    await app.tap('#portionSave');
    await sleep(10);
    expect(app.$('#sheet').hasAttribute('open')).toBe(false);
    expect(app.$('#view').textContent).toMatch(/Hazel spread, Brand2 scoops · 30 g/);
  });
  test('regression (found by the long soak): a closed sheet leaves no form behind to be read or sent later', async () => {
    const app = await ready();
    await app.go('#you');
    app.$('#openAbout').click();
    await sleep(20);
    expect(app.$('#profileForm')).toBeTruthy();
    app.get('closeSheet()');
    await sleep(20);
    expect(app.$('#profileForm')).toBe(null);
    expect(app.$('#heightFeet')).toBe(null);
    app.$('#openAbout').click();
    await sleep(20);
    app.get("state.settings.units = 'metric'");
    expect(app.get('saveAboutForm(false)')).toBe('');
  });
  test('regression (found by the soak): a measurement tapped just after its last entry was deleted, or cleared in another tab, redraws Progress', async () => {
    const app = await ready();
    app.get(
      'state.body.push({ id: newId(), date: today(), kg: null, fat: null, waist: 90, hips: null, chest: null, arm: null, thigh: null, neck: null })',
    );
    await app.go('#progress');
    app.get('state.body = []');
    await app.tap('[data-size=waist]');
    expect(app.errors).toEqual([]);
    expect(app.$('[data-size]')).toBe(null);
    expect(app.$('#sheet').open).toBeFalsy();
  });
  test('regression (found by the deep fuzzing): grams that add up past the calorie limit are refused, not lost later', async () => {
    const app = await ready();
    app.get('openQuickCalories()');
    app.$('#nutrient_p').value = '1900';
    app.$('#nutrient_c').value = '1990';
    app.$('#nutrient_f').value = '1990';
    expect(app.get('readNutrientFields(4).problem')).toMatch(/add up to too much/);
  });
  test('not in the list, or the list not here yet: the label is typed in once, and saved under the barcode', async () => {
    const app = await ready();
    for (const [f, said] of [
      [
        async () => {
          throw new Error('offline');
        },
        /isn’t on this phone yet/,
      ],
      [async () => ({ ok: false, status: 404 }), /isn’t on this phone yet/],
      [async () => ({ ok: true, text: async () => '' }), /^$/],
    ]) {
      app.$('#toast').textContent = '';
      app.w.fetch = f;
      app.get("openAddFood({ date: today(), meal: 'b', at: '' }); lookUpProduct('96385074')");
      await sleep(30);
      expect(app.$('#foodForm')).toBeTruthy();
      expect(app.$('#sheetBody').textContent).toMatch(/saved under this barcode/);
      expect(app.toast()).toMatch(said);
    }
    app.fill('#foodName', 'Crackers');
    app.fill('#nutrient_kcal', '70');
    await app.submit('#foodForm');
    expect(app.toast()).toMatch(/grams or mL/);
    app.fill('#foodGrams', '0.5 oz');
    await app.submit('#foodForm');
    expect(app.$('#portionSave').textContent).toBe('Add · 70 cal');
    expect(app.get('state.barcodes')).toEqual([]);
    await app.tap('#portionSave');
    expect(app.get('state.barcodes[0]')).toMatchObject({
      code: '96385074',
      gramsPerUnit: 14.2,
      unitName: 'serving',
    });
    expect(app.errors).toEqual([]);
  });
  test('short codes on cans (UPC-E) become the full number, and an EAN-8 stays what it is', async () => {
    const app = await ready();
    /** The barcode the app makes of what a reader found, in the format the reader gives it. */
    const c = (t, f) =>
      app.get(`normalizeBarcode(${JSON.stringify(t)}, ${JSON.stringify(f || '')})`);
    expect(c('04252614')).toBe('0042100005264');
    expect(c('01234565', 'UPC-E')).toBe('0012345000065');
    expect(c('01234565', 'upc_e')).toBe('0012345000065');
    expect(c('96385074')).toBe('96385074');
    expect(c('04252615')).toBe('');
  });
  test('regression (found on the first phone): the camera is asked for full HD, focus and zoom, on the lens that can focus', async () => {
    const app = await ready();
    const asked = [];
    const set = [];
    let stopped = 0;
    /** A pretend camera that can or can't focus by itself, and counts how often it is stopped. */
    const cam = (id, focusMode) => ({
      getTracks: () => [
        {
          /** Counts, so the test sees that the camera was let go. */
          stop() {
            stopped++;
          },
        },
      ],
      getVideoTracks: () => [
        {
          getCapabilities: () => ({ focusMode, zoom: { min: 1, max: 8 } }),
          getSettings: () => ({ deviceId: id }),
          applyConstraints: async (x) => {
            set.push(id + JSON.stringify(x.advanced[0]));
          },
        },
      ],
    });
    Object.defineProperty(app.w.navigator, 'mediaDevices', {
      configurable: true,
      value: {
        enumerateDevices: async () => [
          { kind: 'videoinput', deviceId: 'wide', label: 'camera2 2, facing back' },
          { kind: 'videoinput', deviceId: 'main', label: 'camera2 0, facing back' },
        ],
        getUserMedia: async (c) => {
          asked.push(c.video);
          return c.video.deviceId ? cam('main', ['continuous', 'manual']) : cam('wide', ['manual']);
        },
      },
    });
    await app.get('openCamera()');
    expect(asked[0]).toMatchObject({ facingMode: 'environment', width: { ideal: 1920 } });
    expect(asked[1].deviceId.exact).toBe('main');
    expect(stopped).toBe(1);
    expect(set).toEqual(['main{"focusMode":"continuous"}', 'main{"zoom":2}']);
  });
  test('leaving before the camera answers still turns it off', async () => {
    const app = await ready();
    let stopped = 0;
    let give;
    Object.defineProperty(app.w.navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: () =>
          new Promise((r) => {
            give = r;
          }),
      },
    });
    await add(app, 'b');
    await app.tap('#openScanner');
    app.get('closeSheet()');
    give({
      getTracks: () => [
        {
          /** Counts, so the test sees that the camera was let go. */
          stop() {
            stopped++;
          },
        },
      ],
    });
    await sleep(20);
    expect(stopped).toBe(1);
  });
});

describe('reading from the live camera', () => {
  /** How many pictures it takes until a scan believes the code that is in every one of them. */
  const picturesNeededFor = async (code) => {
    const app = await ready();
    app.run((shown) => {
      window.pictures = 0;
      cropMiddle = () => ({ width: 9, height: 9 });
      readWithPhone = async () => {
        window.pictures++;
        return shown;
      };
      /** For a scan whose result doesn't matter. */
      const ignore = () => {};
      window.scan = new LiveScan({
        video: { videoWidth: 9, videoHeight: 9 },
        box: { clientWidth: 9, clientHeight: 9 },
        track: {},
        onFound: (found) => {
          window.found = found;
        },
        onHint: ignore,
        onDetails: ignore,
        onFailed: ignore,
      });
      window.scan.readNext();
    }, code);
    await sleep(400); // a picture is read every 120 ms
    app.get('window.scan.stop()');
    expect(app.get('window.found')).toBe(code);
    return app.get('window.pictures');
  };
  test('a short code has to be read twice, a long one only once', async () => {
    expect(await picturesNeededFor('3017620422003')).toBe(1);
    expect(await picturesNeededFor('96385074')).toBe(2);
  });
});
