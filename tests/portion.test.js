// The amount on the portion sheet: its units, what the ruler shows, and what 0.5× to 2× mean.
import { beforeAll, describe, expect, test } from 'vitest';
import { addOwnFoods, ready } from './app-driver.js';

const GRAMS = { label: 'g', ug: 1 };
const OUNCES = { label: 'oz', ug: 28.35 };
const SLICE = { label: 'slice', ug: 30, usualQuantity: 2 };
const CUP = { label: 'cup', ug: 240 };
const SERVING = { label: 'serving', ug: null };

let app;
beforeAll(async () => {
  app = await ready();
});

/**
 * The amount of a food with these units, after some steps such as `['chooseUnit', 1]`.
 * @returns its quantity, its unit and the unit to go back to, and the results of the steps
 */
const amountOf = (units, start = null, ...steps) =>
  app.run(
    (list, begin, calls) => {
      const amount = new PortionAmount({ units: list }, begin);
      const results = calls.map(([name, ...values]) => amount[name](...values));
      const { quantity, unit, homeUnit, rulerScale, canSwitchToGrams } = amount;
      return {
        quantity,
        unit: unit.label,
        home: homeUnit.label,
        rulerScale,
        canSwitchToGrams,
        results,
      };
    },
    units,
    start,
    steps,
  );

describe('a food of one’s own', () => {
  test('is offered in grams only when its weight is known', async () => {
    const own = await ready();
    addOwnFoods(
      own,
      { id: 'bowl', name: 'Bowl', serving: '1 bowl', g: null, n: [300] },
      { id: 'bar', name: 'Bar', serving: '1 bar', g: 50, n: [200] },
    );
    /** The units of a food, and the calories in two of its servings and in 100 g. */
    const facts = (id) =>
      own.run((foodId) => {
        const food = findFood('c:' + foodId);
        const grams = food.units.find(({ label }) => label === 'g');
        return {
          units: food.units.map(({ label }) => label),
          two: food.nutrientsFor(2, food.units[0])[0],
          hundredGrams: grams ? food.nutrientsFor(100, grams)[0] : null,
        };
      }, id);
    expect(facts('bowl')).toEqual({ units: ['1 bowl'], two: 600, hundredGrams: null });
    expect(facts('bar')).toEqual({ units: ['1 bar', 'g', 'oz'], two: 400, hundredGrams: 400 });
  });
});

describe('the amount to begin with', () => {
  test('is what was logged, found by the name of its unit, else by its weight', () => {
    const units = [CUP, SLICE, GRAMS];
    expect(amountOf(units, { quantity: 3, unit: 'slice', ug: 30 })).toMatchObject({
      quantity: 3,
      unit: 'slice',
    });
    expect(amountOf(units, { quantity: 3, unit: 'piece', ug: 30 })).toMatchObject({
      quantity: 3,
      unit: 'slice',
    });
    // one gram weighs 1 as well, but it isn't a thing
    expect(amountOf(units, { quantity: 3, unit: 'crumb', ug: 1 })).toMatchObject({
      quantity: 3,
      unit: 'crumb',
      home: 'crumb',
    });
    expect(amountOf(units, { quantity: 3, unit: 'heap', ug: 77 })).toMatchObject({
      quantity: 3,
      unit: 'heap',
    });
    // nothing says what it was, so it starts at the usual amount
    expect(amountOf([SLICE, CUP], { quantity: 7, unit: 'heap' })).toMatchObject({
      quantity: 2,
      unit: 'slice',
    });
  });

  test('has two decimals, as the field shows it', () => {
    expect(amountOf([CUP], { quantity: 1.23456, unit: 'cup' }).quantity).toBe(1.23);
  });

  test('in grams, the unit to go back to is the first thing that isn’t a weight', () => {
    const inGrams = { quantity: 50, unit: 'g' };
    expect(amountOf([GRAMS, OUNCES, CUP], inGrams)).toMatchObject({
      home: 'cup',
      canSwitchToGrams: true,
    });
    expect(amountOf([GRAMS, OUNCES], inGrams)).toMatchObject({
      home: 'g',
      canSwitchToGrams: false,
    });
    expect(amountOf([CUP]).canSwitchToGrams).toBe(false);
  });
});

describe('another unit', () => {
  test('to a weight it stays the same food, with one decimal; to a thing it starts at the usual amount', () => {
    const units = [CUP, SLICE, GRAMS, OUNCES];
    const oneCup = { quantity: 1, unit: 'cup' };
    expect(amountOf(units, oneCup, ['chooseUnit', 2])).toMatchObject({
      quantity: 240,
      unit: 'g',
      home: 'cup',
    });
    expect(amountOf(units, oneCup, ['chooseUnit', 3])).toMatchObject({ quantity: 8.5, unit: 'oz' });
    expect(amountOf(units, oneCup, ['chooseUnit', 1])).toMatchObject({
      quantity: 2,
      unit: 'slice',
      home: 'slice',
    });
  });

  test('converted to a thing it has two decimals', () => {
    const fifty = { quantity: 50, unit: 'g' };
    expect(amountOf([CUP, GRAMS], fifty, ['convertTo', 0])).toMatchObject({
      quantity: 0.21,
      home: 'cup',
    });
  });

  test('without a weight on both sides it can only start again', () => {
    const three = { quantity: 3, unit: 'serving' };
    expect(amountOf([SERVING, GRAMS], three, ['convertTo', 1]).quantity).toBe(100);
    expect(amountOf([SERVING, CUP], { quantity: 3, unit: 'cup' }, ['convertTo', 0]).quantity).toBe(
      1,
    );
  });
});

describe('0.5× to 2×', () => {
  test('count the usual amount of the food’s own unit, also when that is shown in grams', () => {
    /** Half and one and a half times the usual amount, after some steps. */
    const times = (units, start, ...before) =>
      amountOf(units, start, ...before, ['timesUsual', 0.5], ['timesUsual', 1.5]).results.slice(-2);
    expect(times([SLICE, GRAMS])).toEqual([1, 3]);
    expect(times([SLICE, GRAMS], null, ['chooseUnit', 1])).toEqual([30, 90]);
    expect(times([SERVING, GRAMS], { quantity: 40, unit: 'g' })).toEqual([50, 150]);
    expect(times([GRAMS])).toEqual([50, 150]);
  });
});

describe('the ruler', () => {
  test('goes by 5 g up to a kilo, and by quarters up to 32 ounces or 12 of anything else', () => {
    /** Where the ruler of a unit begins and ends, its step, and how often it has a number. */
    const scaleOf = (unit) => {
      const { from, to, step, stepsPerLabel } = amountOf([unit]).rulerScale;
      return [from, to, step, stepsPerLabel];
    };
    expect(scaleOf(GRAMS)).toEqual([5, 1000, 5, 10]);
    expect(scaleOf(OUNCES)).toEqual([0.25, 32, 0.25, 4]);
    expect(scaleOf(CUP)).toEqual([0.25, 12, 0.25, 4]);
    expect(scaleOf({ ...SLICE, usualQuantity: 4 })).toEqual([0.25, 12, 0.25, 4]);
    expect(scaleOf({ ...SLICE, usualQuantity: 10 })).toEqual([0.25, 30, 0.25, 4]); // three times what is usual
  });
});
