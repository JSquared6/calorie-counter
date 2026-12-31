// Dates, numbers and limits: the small rules that everything else is built on.
import { beforeAll, describe, expect, test } from 'vitest';
import { ready } from './app-driver.js';

let app;
beforeAll(async () => {
  app = await ready();
});

/** What a function of the app gives for each of these values. */
const results = (name, values) =>
  app.run((given, list) => list.map((value) => window.eval(given)(value)), name, values);

describe('dates', () => {
  test('a date key is a real day, written as year, month and day', () => {
    expect(results('isDateKey', ['2026-01-05', '2024-02-29'])).toEqual([true, true]);
    const wrong = ['2026-13-01', '2026-00-10', '2026-1-5', 'today', '', null, 20260105];
    expect(results('isDateKey', wrong)).toEqual(wrong.map(() => false));
  });

  test('days are counted across the end of a month, a leap day and a year', () => {
    /** The days from one date to another, and the date that many days after the first. */
    const count = (from, to) =>
      app.run((a, b) => [daysBetween(a, b), addDays(a, daysBetween(a, b))], from, to);
    expect(count('2026-01-31', '2026-02-01')).toEqual([1, '2026-02-01']);
    expect(count('2026-02-28', '2026-03-01')).toEqual([1, '2026-03-01']);
    expect(count('2024-02-28', '2024-03-01')).toEqual([2, '2024-03-01']);
    expect(count('2025-12-31', '2026-01-01')).toEqual([1, '2026-01-01']);
    expect(count('2026-03-01', '2026-11-30')).toEqual([274, '2026-11-30']); // the clocks change in between
    expect(count('2026-03-01', '2026-02-28')).toEqual([-1, '2026-02-28']);
  });

  test('records are put in order of their day, and those of one day stay as they were', () => {
    const records = [
      { date: '2026-02-01', id: 1 },
      { date: '2026-01-31', id: 2 },
      { date: '2026-02-01', id: 3 },
      { date: '2025-12-31', id: 4 },
    ];
    const order = app.run((list) => list.sort(byDate).map(({ id }) => id), records);
    expect(order).toEqual([4, 2, 1, 3]);
    expect(
      app.run((a, b) => [byDate(a, b), byDate(b, a), byDate(a, a)], records[0], records[1]),
    ).toEqual([1, -1, 0]);
  });
});

describe('numbers', () => {
  test('a comma is read as thousands or as decimals, whichever it was', () => {
    const typed = {
      '1,200': 1200,
      '1,234,567': 1234567,
      '12,5': 12.5,
      '1,20': 1.2,
      12.5: 12.5,
      ' 7 ': 7,
    };
    expect(results('parseNumber', Object.keys(typed))).toEqual(Object.values(typed));
    expect(results('parseNumber', ['', ' ', null])).toEqual([null, null, null]);
    expect(results('parseNumber', ['ten', '1,2,3', '1 200', '--5'])).toEqual([NaN, NaN, NaN, NaN]);
  });

  test('rounding keeps as many decimals as it says, and unknown stays unknown', () => {
    expect(results('roundTo2', [1.005001, 1.234, null])).toEqual([1.01, 1.23, null]);
    expect(results('roundTo4', [0.00014, 0.00016, 1.23456, null])).toEqual([
      0.0001,
      0.0002,
      1.2346,
      null,
    ]);
    expect(results('roundToTen', [1234, 1235, 0])).toEqual([1230, 1240, 0]);
  });

  test('what isn’t a number shows as a dash, never as NaN', () => {
    const shown = results('(value) => formatNumber(value, 1)', [
      1234.56,
      -0.01,
      NaN,
      Infinity,
      null,
    ]);
    expect(shown).toEqual(['1,234.6', '0', '—', '—', '—']);
  });
});

describe('limits', () => {
  // Written out once more here on purpose: a limit that changes by accident would lose what people saved.
  test.each([
    ['kg', 20, 400],
    ['cm', 90, 250],
    ['size', 10, 300],
    ['fat', 2, 70],
    ['kcal', 0, 20000],
    ['g', 0, 5000],
    ['na', 0, 100000],
    ['q', 0.01, 10000],
    ['ml', 0, 20000],
    ['waterGoal', 200, 5000],
    ['glass', 10, 2000],
  ])('%s goes from %d to %d, both included', (limit, lowest, highest) => {
    const tried = [lowest - 0.001, lowest, highest, highest + 0.001];
    const isKept = app.run(
      (values, name) => values.map((value) => isWithinLimit(value, name)),
      tried,
      limit,
    );
    expect(isKept).toEqual([false, true, true, false]);
  });

  test('a recipe makes from half a serving to 200', () => {
    expect(results('isRecipeServings', [0.4, 0.5, 200, 201])).toEqual([false, true, true, false]);
  });
});
