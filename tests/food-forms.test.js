// The forms for a food of one's own and for quick calories, the star, and what a tap on a food's row does.
import { describe, expect, test } from 'vitest';
import { add, addEntries, addOwnFoods, ready } from './app-driver.js';

const BAR = { id: 'bar', name: 'Oat bar', serving: '1 bar', g: 45.678, n: [200, 5, 20, 8] };
const LUNCH = { id: 'pub', name: 'Pub lunch', meal: 'l', n: [800, 40, 60, 30, 10] };

/** The title of the open sheet, and the words on its big button. */
const sheet = (app) => [
  app.$('#sheetBody h2').textContent,
  app.$('#sheetBody .btn.primary').textContent,
];

describe('a food of one’s own', () => {
  test('a new one starts with the name that was searched, and is added after saving', async () => {
    const app = await ready();
    app.get(
      "window.created = ''; openOwnFood({ name: 'Rye bun', onCreated: (key) => { created = key; } })",
    );
    expect(sheet(app)).toEqual(['New food', 'Save and add']);
    expect(app.$('#foodName').value).toBe('Rye bun');
    expect(app.$('#foodDelete')).toBe(null);
    app.fill('#nutrient_kcal', '150');
    await app.submit('#foodForm');
    expect(app.get('state.foods')).toMatchObject([
      { name: 'Rye bun', serving: '1 serving', g: null, kind: 'food' },
    ]);
    expect(app.get('created')).toBe(`c:${app.get('state.foods[0].id')}`);
  });

  test('one that exists is changed in place, and shows its grams with two decimals', async () => {
    const app = await ready();
    addOwnFoods(app, BAR);
    app.get("openOwnFood({ id: 'bar' })");
    expect(sheet(app)).toEqual(['Edit food', 'Save']);
    expect(app.$('#foodName').value).toBe('Oat bar');
    expect(app.$('#foodGrams').value).toBe('45.68');
    app.fill('#foodName', 'Nut bar');
    await app.submit('#foodForm');
    expect(app.get('state.foods')).toMatchObject([{ id: 'bar', name: 'Nut bar', g: 45.68 }]);
    expect(app.toast()).toMatch(/^Saved/);
  });

  test('what the form doesn’t show stays: what it is made of, its barcode and where it came from', async () => {
    const app = await ready();
    const hidden = { kind: 'meal', items: ['Egg', 'Toast'], code: '4006381333931', src: 'off' };
    addOwnFoods(app, { ...BAR, ...hidden });
    app.get("openOwnFood({ id: 'bar' })");
    expect(sheet(app)).toEqual(['Edit favorite', 'Save']);
    await app.submit('#foodForm');
    expect(app.get('state.foods')).toMatchObject([{ id: 'bar', ...hidden }]);
  });

  test('without a name, with wrong numbers or with a weight that can’t be right nothing is saved', async () => {
    const app = await ready();
    app.get('openOwnFood({ onCreated() {} })');
    /** Fills in the form, sends it, and gives the message. */
    const save = async (name, kcal, grams) => {
      app.fill('#foodName', name);
      app.fill('#nutrient_kcal', kcal);
      app.fill('#foodGrams', grams);
      await app.submit('#foodForm');
      return app.toast();
    };
    expect(await save(' ', '100', '')).toBe('Give the food a name');
    expect(await save('Bun', 'lots', '')).toMatch(/^Check calories/);
    for (const grams of ['0', '-5', '1000000']) {
      expect(await save('Bun', '100', grams)).toBe('Check the grams in a serving');
    }
    expect(app.get('state.foods')).toEqual([]);
    await save('Bun', '100', '60');
    expect(app.get('state.foods')).toMatchObject([{ name: 'Bun', g: 60 }]);
  });
});

describe('quick calories', () => {
  test('a new entry starts empty, with no multiples and nothing to delete', async () => {
    const app = await ready();
    app.get('openQuickCalories()');
    expect(sheet(app)).toEqual(['Quick calories', 'Add']);
    expect(app.$('#quickName').value).toBe('');
    expect(app.$('#quickMultiples')).toBe(null);
    expect(app.$('#quickDelete')).toBe(null);
  });

  test('changing only the name leaves every number alone, also those the form doesn’t show', async () => {
    const app = await ready();
    addEntries(app, LUNCH);
    app.get('openQuickCalories({ entry: state.log[0] })');
    const pressed = app.$$('#quickMultiples [aria-pressed="true"]');
    expect(pressed.map((chip) => chip.dataset.times)).toEqual(['1']);
    app.fill('#quickName', 'Fish and chips');
    await app.submit('#quickForm');
    expect(app.get('state.log')).toMatchObject([
      { name: 'Fish and chips', n: [800, 40, 60, 30, 10, null, null, null] },
    ]);
  });

  test('changing one keeps its id, and what the form doesn’t show grows along', async () => {
    const app = await ready();
    addEntries(app, LUNCH);
    app.get('openQuickCalories({ entry: state.log[0] })');
    expect(sheet(app)).toEqual(['Edit', 'Save']);
    expect(app.$('#quickName').value).toBe('Pub lunch');
    await app.tap('#quickMultiples [data-times="2"]');
    await app.submit('#quickForm');
    expect(app.get('state.log')).toMatchObject([
      { id: 'pub', name: 'Pub lunch', n: [1600, 80, 120, 60, 20, null, null, null] },
    ]);
    expect(app.toast()).toMatch(/^Saved/);
  });

  test('a copy is a new entry, and the first one stays as it was', async () => {
    const app = await ready();
    addEntries(app, LUNCH);
    await add(app, 's');
    app.get('openQuickCalories({ entry: state.log[0], isCopy: true })');
    expect(sheet(app)).toEqual(['Quick calories', 'Add']);
    app.fill('#nutrient_kcal', '500');
    await app.submit('#quickForm');
    expect(app.get('state.log.map(({ meal, n }) => [meal, n[0]])')).toEqual([
      ['l', 800],
      ['s', 500],
    ]);
    expect(app.get('state.log[1].id')).not.toBe('pub');
  });
});

describe('the star beside a food', () => {
  test('one tap makes it a favorite and another takes it out', async () => {
    const app = await ready();
    app.get("openPortion('u:01123')");
    /** The star, whether it reads as pressed, and the favorites. */
    const star = () => {
      const button = app.$('#portionStar');
      return [button.textContent, button.getAttribute('aria-pressed'), app.get('state.favs')];
    };
    expect(star()).toEqual(['☆', 'false', []]);
    await app.tap('#portionStar');
    expect(star()).toEqual(['★', 'true', ['u:01123']]);
    expect(app.toast()).toMatch(/^In your favorites/);
    await app.tap('#portionStar');
    expect(star()).toEqual(['☆', 'false', []]);
    expect(app.toast()).toMatch(/^Taken out of favorites/);
  });

  test('a saved meal has none, because it is a favorite already', async () => {
    const app = await ready();
    addOwnFoods(app, { ...BAR, id: 'meal', kind: 'meal' }, BAR);
    app.get("openPortion('c:meal')");
    expect(app.$('#portionStar')).toBe(null);
    app.get("openPortion('c:bar')");
    expect(app.$('#portionStar')).not.toBe(null);
  });
});

describe('a row with a food', () => {
  test('its + turns into a tick, and back', async () => {
    const app = await ready();
    addEntries(app, { name: 'Toast', meal: 'b', n: [200] });
    await add(app, 'b');
    /** What the button of the first row shows and says. */
    const button = () => {
      const plus = app.$('[data-quick="0"]');
      const { classList, textContent } = plus;
      return [
        textContent,
        classList.contains('on'),
        plus.getAttribute('aria-pressed'),
        plus.getAttribute('aria-label'),
      ];
    };
    const untouched = ['+', false, 'false', 'Add Toast'];
    expect(button()).toEqual(untouched);
    await app.tap('[data-quick="0"]');
    expect(button()).toEqual(['✓', true, 'true', 'Added Toast']);
    expect(app.toast()).toMatch(/^Added at \d/);
    await app.tap('[data-quick="0"]');
    expect(button()).toEqual(untouched);
    expect(app.toast()).toMatch(/^Taken back/);
  });

  test('says the amount, but only calories for an entry that has no amount', async () => {
    const app = await ready();
    /** The small words of a row for an entry. */
    const detail = (unit) =>
      app.run(
        (label) => rowOfEntry({ name: 'x', key: '', q: 2, unit: label, n: [90] }).detail,
        unit,
      );
    expect(detail('')).toBe('90 cal');
    expect(detail('slice')).toMatch(/^2 .*slice.* · 90 cal$/);
  });

  test('its name opens the food, or a copy of the numbers when the food is gone', async () => {
    const app = await ready();
    addEntries(
      app,
      { name: 'Egg', key: 'u:01123', unit: 'large', ug: 50, n: [72] },
      { name: 'Gone bar', key: 'c:gone', unit: 'bar', n: [210] },
    );
    await add(app);
    /** Taps the name of a row. */
    const open = (name) =>
      app.tap(app.$$('[data-open]').find((row) => row.querySelector('b').textContent === name));
    await open('Egg');
    expect(app.$('#portionQuantity')).not.toBe(null);
    app.get('adding.goBack()');
    await open('Gone bar');
    expect(app.$('#quickName').value).toBe('Gone bar');
    expect(app.$('#nutrient_kcal').value).toBe('210');
  });
});

describe('a favorite made from a meal', () => {
  test('has the calories of one serving, and needs a name and a number of servings', async () => {
    const app = await ready();
    addEntries(
      app,
      { name: 'Chili', meal: 'n', n: [1500, 80] },
      { name: 'Rice', meal: 'n', n: [500, 10] },
    );
    app.get('render()');
    await app.tap('#logButton');
    await app.tap('#trayFavorites');
    await app.tap('#newFavorite');
    await app.tap('#sheet [data-meal="0"]');
    /** Fills in the form, sends it, and gives the message. */
    const save = async (name, servings) => {
      app.fill('#favoriteName', name);
      app.fill('#favoriteServings', servings);
      await app.submit('#favoriteForm');
      return app.toast();
    };
    expect(await save('', '4')).toBe('Give it a name');
    expect(await save('Supper', '0')).toBe('Servings must be a number like 1 or 4');
    expect(app.get('state.foods')).toEqual([]);
    await save('Supper', '4');
    const [favorite] = app.get('state.foods');
    expect(favorite).toMatchObject({ kind: 'meal', name: 'Supper', items: ['Chili', 'Rice'] });
    expect(favorite.n.slice(0, 2)).toEqual([500, 22.5]);
  });
});

test('a scan finds a product that an older version kept among the foods', async () => {
  const app = await ready();
  addOwnFoods(app, { ...BAR, code: '4006381333931' });
  await app.get("lookUpProduct('4006381333931')");
  expect(app.$('#sheetBody h2').textContent).toBe('Oat bar');
  expect(app.$('#portionQuantity')).not.toBe(null);
});
