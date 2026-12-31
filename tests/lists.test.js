// The lists and tiles of what was saved: tape measurements, the history of weigh-ins, and the person's own foods.
import { describe, expect, test } from 'vitest';
import { addEntries, addOwnFoods, addProduct, ready } from './app-driver.js';

/** An app in metric units with these weigh-ins and measurements, given as `{ daysAgo, … }`, on Progress. */
async function withBody(...records) {
  const app = await ready();
  app.run((list) => {
    state.settings.units = 'metric';
    for (const { daysAgo, ...values } of list) {
      saveBodyRecord(addDays(today(), -daysAgo), values);
    }
  }, records);
  await app.go('#progress');
  return app;
}

describe('tape measurements', () => {
  test('a tile has the last value and the change since the first', async () => {
    const app = await withBody(
      { daysAgo: 20, waist: 90, hips: 100, chest: 95, arm: 30, neck: 38 },
      { daysAgo: 10, waist: 95 },
      { daysAgo: 0, waist: 88.4, hips: 101, chest: 95.04, arm: 30.07 },
    );
    /** The words on the tile of a measurement. */
    const tile = (size) => app.$(`[data-size="${size}"]`)?.querySelector('small').textContent;
    expect(tile('waist')).toBe('Down 1.6 cm');
    expect(tile('hips')).toBe('Up 1 cm');
    expect(tile('chest')).toBe('No change');
    expect(tile('arm')).toBe('Up 0.1 cm');
    expect(tile('neck')).toBe('First one saved');
    expect(tile('thigh')).toBe(undefined);
    expect(app.$('[data-size="waist"] b').textContent).toMatch(/^88\.4/);
  });

  test('a tap opens its history, newest first, with a line once there are two days', async () => {
    const app = await withBody({ daysAgo: 20, waist: 90, hips: 100 }, { daysAgo: 0, waist: 88 });
    await app.tap('[data-size="waist"]');
    const values = app.$$('#sheet .rows dd').map((value) => value.textContent);
    expect(values.map((value) => parseFloat(value))).toEqual([88, 90]);
    expect(app.$('#sheet svg')).not.toBe(null);
    app.get("openSize('hips')");
    expect(app.$('#sheet .rows dd').textContent).toMatch(/^100/);
    expect(app.$('#sheet svg')).toBe(null);
  });

  test('the history has the last 60', async () => {
    const records = Array.from({ length: 62 }, (_, daysAgo) => ({ daysAgo, waist: 80 + daysAgo }));
    const app = await withBody(...records);
    app.get("openSize('waist')");
    const values = app.$$('#sheet .rows dd').map((value) => parseFloat(value.textContent));
    expect([values.length, values[0], values.at(-1)]).toEqual([60, 80, 139]);
  });
});

describe('weigh-ins', () => {
  test('the history lists them newest first, with how much was measured, and opens one to change it', async () => {
    const app = await withBody(
      { daysAgo: 3, kg: 81 },
      { daysAgo: 0, waist: 88 },
      { daysAgo: 1, kg: 80, waist: 89, hips: 100 },
    );
    await app.tap('#openHistory');
    /** The words in each row of the list. */
    const column = (selector) =>
      app
        .$$('#sheet [data-record]')
        .map((row) => row.querySelector(selector)?.textContent.trim() ?? '');
    expect(column('b').slice(0, 2)).toEqual(['Today', 'Yesterday']);
    expect(column('small')).toEqual(['1 measurement', '2 measurements', '']);
    expect(column('.row-number').map(parseFloat)).toEqual([NaN, 80, 81]);
    await app.tap('#sheet [data-record]:last-child');
    expect(app.$('#bodyWeight').value).toBe('81');
  });

  test('one makes no chart yet; two do, and the goal is named', async () => {
    const app = await withBody({ daysAgo: 1, kg: 80 });
    /** The first card on the screen with a weight in it. */
    const card = () => app.$('#weigh').closest('section');
    expect(card().querySelector('svg')).toBe(null);
    expect(card().textContent).toMatch(/Weigh in for two weeks to see your pace/);
    expect(card().textContent).not.toMatch(/goal/);
    app.get('saveBodyRecord(today(), { kg: 79 }); state.profile.goalKg = 75; render()');
    expect(card().querySelector('svg')).not.toBe(null);
    expect(card().textContent).toMatch(/goal 75 kg/);
  });

  test('a chart leaves out what was before the time shown', async () => {
    const app = await withBody({ daysAgo: 28, kg: 82 }, { daysAgo: 27, kg: 81 });
    /** True when the weight card has a chart. */
    const hasChart = () => Boolean(app.$('#weigh').closest('section').querySelector('svg'));
    expect(hasChart()).toBe(false); // only one of the two is within four weeks
    app.get('saveBodyRecord(today(), { kg: 80 }); render()');
    expect(hasChart()).toBe(true);
  });
});

describe('my foods and favorites', () => {
  test('foods and products are in one list by name, each with what it is', async () => {
    const app = await ready();
    addOwnFoods(
      app,
      { name: 'Zucchini soup', serving: '1 bowl', n: [120] },
      { name: 'My lunch', kind: 'meal', n: [600] },
      { name: 'Chili', kind: 'meal', n: [400], recipe: { makes: 4, lines: [] } },
    );
    addProduct(app, {
      code: '3017620422003',
      name: 'Hazel spread',
      unitName: 'scoop',
      gramsPerUnit: 15,
      per100g: [540, 6, 57, 31, null, null, null, null],
    });
    app.get('openMyFoods()');
    const rows = app.$$('#sheet [data-food]').map((row) => {
      return ['b', 'small', '.row-number'].map((part) => row.querySelector(part).textContent);
    });
    expect(rows).toEqual([
      ['Chili', 'Recipe', '400'],
      ['Hazel spread', '1 scoop, 15 g', '81'],
      ['My lunch', 'Favorite', '600'],
      ['Zucchini soup', '1 bowl', '120'],
    ]);
    await app.tap('#sheet [data-food="b:3017620422003"]');
    expect(app.$('#sheet').textContent).toMatch(/^‹Unit and nutrition/);
    app.get('openMyFoods()');
    await app.tap('#sheet [data-food]:nth-of-type(4)');
    expect(app.$$('#sheet input').map((input) => input.value)).toContain('Zucchini soup');
  });
});

describe('one tap on the log', () => {
  test('a gone entry is left alone, and a long name is cut in the message', async () => {
    const app = await ready();
    app.get("showToast(''); deleteEntry('gone'); duplicateEntry('gone'); openEntry('gone')");
    expect(app.toast()).toBe('');
    expect(app.get('isSheetOpen()')).toBe(false);
    addEntries(app, { id: 'one', name: 'n'.repeat(50), n: [100] });
    app.get("duplicateEntry('one')");
    expect(app.toast()).toMatch(/^n{40} added again/);
  });

  test('what was added is said with its time, else its meal', async () => {
    const app = await ready();
    /** The message for a time and a meal. */
    const message = (at, meal) => app.run((place) => addedMessage(place), { at, meal });
    expect(message('08:15', 'l')).toBe('Added at 8:15 AM');
    expect(message('', 'l')).toBe('Added to lunch');
    expect(message('', '')).toBe('Added');
  });
});
