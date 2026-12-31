// Which days count, which foods are offered first, and the amount a food starts with.
import { describe, expect, test } from 'vitest';
import { addEntries, ready } from './app-driver.js';

/** Logs entries given as `{ daysAgo, … }`. */
const logDaysAgo = (app, ...entries) =>
  addEntries(
    app,
    ...entries.map(({ daysAgo, ...entry }) => ({
      date: app.run((days) => addDays(today(), -days), daysAgo),
      ...entry,
    })),
  );
/** The names of the foods offered at a meal, best first. */
const offered = (app, meal = '') => app.run((at) => usualFoods(at).map(({ name }) => name), meal);
/** Eight nutrients with only the calories known. */
const calories = (kcal) => [kcal, null, null, null, null, null, null, null];

describe('days of eating', () => {
  test('are those within the range with calories in them, oldest first', async () => {
    const app = await ready();
    logDaysAgo(
      app,
      { daysAgo: 1, n: calories(500) },
      { daysAgo: 4, n: calories(300) },
      { daysAgo: 3, n: calories(200) },
      { daysAgo: 3, n: calories(150) },
      { daysAgo: 2, n: calories(0) },
      { daysAgo: 5, n: calories(900) },
      { daysAgo: 0, n: calories(900) },
    );
    const days = app.run(() => eatenDays(addDays(today(), -4), addDays(today(), -1)));
    expect(days.map(({ kcal }) => kcal)).toEqual([300, 350, 500]);
  });

  test('under half of the usual one are left out as unfinished', async () => {
    const app = await ready();
    /** The days kept of these, by their calories. */
    const kept = (...amounts) =>
      app.run(
        (given) => fullDays(given.map((kcal) => ({ date: '', kcal }))).map(({ kcal }) => kcal),
        amounts,
      );
    expect(kept(2000, 999, 2100, 1000, 1900, 2050, 2000)).toEqual([
      2000, 2100, 1000, 1900, 2050, 2000,
    ]);
    expect(kept()).toEqual([]);
  });

  test('within half an hour of the first bite is the same meal', async () => {
    const app = await ready();
    logDaysAgo(app, ...['08:00', '08:30', '08:31'].map((at) => ({ daysAgo: 0, meal: 'b', at })));
    expect(app.get('mealGroupsOn(today()).map(({ entries }) => entries.length)')).toEqual([2, 1]);
  });

  test('a group with neither a time nor a meal says so', async () => {
    const app = await ready();
    /** The heading of a group. */
    const name = (group) => app.run((given) => mealGroupName(given), group);
    expect(name({ at: '', meal: '' })).toBe('No time set');
    expect(name({ at: '08:15', meal: 'b' })).toBe('8:15 AM, Breakfast');
    expect(name({ at: '', meal: 'b' })).toBe('Breakfast');
  });
});

describe('usual foods', () => {
  test('go back 90 days', async () => {
    const app = await ready();
    logDaysAgo(app, { daysAgo: 90, name: 'in' }, { daysAgo: 91, name: 'out' });
    expect(offered(app)).toEqual(['in']);
  });

  test('are 25 at most', async () => {
    const app = await ready();
    const names = Array.from({ length: 30 }, (_, index) => `food ${index}`);
    logDaysAgo(app, ...names.map((name) => ({ daysAgo: 1, name })));
    expect(offered(app)).toHaveLength(25);
  });

  test('fade by two thirds in three weeks, and count three times at their own meal', async () => {
    const app = await ready();
    // twice as many as 14 days ago makes up for the fading, and not for that of 15
    logDaysAgo(
      app,
      { daysAgo: 0, name: 'today' },
      { daysAgo: 14, name: 'two weeks ago' },
      { daysAgo: 14, name: 'two weeks ago' },
      { daysAgo: 15, name: 'before that' },
      { daysAgo: 15, name: 'before that' },
    );
    expect(offered(app)).toEqual(['two weeks ago', 'today', 'before that']);

    const other = await ready();
    logDaysAgo(
      other,
      { daysAgo: 0, name: 'lunch', meal: 'l' },
      { daysAgo: 23, name: 'breakfast', meal: 'b' },
      { daysAgo: 24, name: 'old breakfast', meal: 'b' },
    );
    expect(offered(other, 'b')).toEqual(['breakfast', 'lunch', 'old breakfast']);
    expect(offered(other)).toEqual(['lunch', 'breakfast', 'old breakfast']);
  });

  test('are offered as they were last logged, whatever the order in the log', async () => {
    const app = await ready();
    logDaysAgo(
      app,
      { daysAgo: 5, name: 'Egg', key: 'u:01123', q: 1 },
      { daysAgo: 1, name: 'Egg', key: 'u:01123', q: 3 },
      { daysAgo: 9, name: 'Egg', key: 'u:01123', q: 7 },
    );
    expect(app.get("usualFoods('').map(({ q }) => q)")).toEqual([3]);
  });

  test('an entry planned for tomorrow counts like one of today, not more', async () => {
    const app = await ready();
    logDaysAgo(
      app,
      { daysAgo: 0, name: 'today' },
      { daysAgo: 0, name: 'today' },
      { daysAgo: -40, name: 'planned' },
    );
    expect(offered(app)).toEqual(['today', 'planned']);
  });
});

describe('an amount of something logged before', () => {
  const food = { nutrientsFor: () => 'from the food' };
  const entry = { unit: 'large', ug: 50, q: 2, n: [140, 12, 1, 10, null, 0, 1, 142] };
  /** The calories of so many of a unit, worked out from the entry. */
  const caloriesOf = (app, from, quantity, unit) => {
    app.w.__food = food;
    return app.run(
      (given) => {
        const n = nutrientsFromEntry(given.from, window.__food)(given.quantity, given.unit);
        return typeof n === 'string' ? n : n[0];
      },
      { from, quantity, unit },
    );
  };

  test('is worked out from the entry, by the same unit or by weight', async () => {
    const app = await ready();
    expect(caloriesOf(app, entry, 3, { label: 'large', ug: 50 })).toBe(210);
    expect(caloriesOf(app, entry, 50, { label: 'g', ug: 1 })).toBe(70);
    expect(caloriesOf(app, entry, 1, { label: 'large', ug: 100 })).toBe(140);
    const unweighed = { ...entry, ug: null };
    expect(caloriesOf(app, unweighed, 1, { label: 'large', ug: null })).toBe(70);
  });

  test('comes from the food when the entry can’t tell', async () => {
    const app = await ready();
    expect(caloriesOf(app, entry, 1, { label: 'cup', ug: null })).toBe('from the food');
    const unweighed = { ...entry, ug: null };
    expect(caloriesOf(app, unweighed, 1, { label: 'cup', ug: 200 })).toBe('from the food');
  });
});

describe('what Add food offers before a search', () => {
  /** Opens Add food for a meal of today. */
  const openFor = (app, meal) =>
    app.run((at) => openAddFood({ date: today(), meal: at, at: '' }), meal);
  /** The words of the list. */
  const listText = (app) => app.$('#foodList').textContent;

  test('three favorites, and a way to all of them when there are more', async () => {
    const app = await ready();
    /** Stars the first so many foods, and counts what Add food then shows. */
    const starred = (count) => {
      app.run((many) => {
        state.favs = builtInFoods()
          .slice(0, many)
          .map(({ key }) => key);
      }, count);
      openFor(app, '');
      return [
        app.$('#foodList').querySelectorAll('.pick-row').length,
        app.$('#showMoreFoods')?.textContent,
      ];
    };
    expect(starred(3)).toEqual([3, undefined]);
    expect(starred(4)).toEqual([3, 'All 4']);
    await app.tap('#showMoreFoods');
    expect(app.$('#foodList').querySelectorAll('.pick-row')).toHaveLength(4);
  });

  test('the same meal of the day before, while this one is empty', async () => {
    const app = await ready();
    logDaysAgo(
      app,
      { daysAgo: 1, meal: 'b', name: 'porridge', n: calories(300) },
      { daysAgo: 1, meal: 'l', name: 'soup', n: calories(200) },
      { daysAgo: 0, meal: 'l', name: 'bread', n: calories(100) },
    );
    openFor(app, 'b');
    expect(app.$('#openDayBefore').textContent).toMatch(/Same as yesterday.*porridge · 300 cal/);
    openFor(app, 'l');
    expect(app.$('#openDayBefore')).toBe(null); // lunch has something already
    openFor(app, '');
    expect(app.$('#openDayBefore')).toBe(null);
    openFor(app, 'b');
    await app.tap('#openDayBefore');
    expect(app.get('entriesOn(today()).map(({ name, meal }) => name + meal)')).toEqual([
      'breadl',
      'porridgeb',
    ]);
    expect(app.toast()).toMatch(/Breakfast added/);
  });

  test('the day before has its own words, and a long list of foods is cut', async () => {
    const app = await ready();
    expect(app.get('sameAsTitle(today())')).toBe('Same as yesterday');
    expect(app.get('sameAsTitle(addDays(today(), -1))')).toBe('Same as the day before');
    const words = app.run((n) => entriesInWords([{ name: 'a'.repeat(200), n }]), calories(1200));
    expect(words).toBe(`${'a'.repeat(90)} · 1,200 cal`);
  });

  test('without favorites or a log it says what will be here', async () => {
    const app = await ready();
    openFor(app, '');
    expect(listText(app)).toMatch(/The foods you eat often will wait here/);
  });
});
