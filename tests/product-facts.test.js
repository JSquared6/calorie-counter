// How a product's numbers are read from a list or a label: what is believed, what is asked, and what is put right.
import { beforeAll, describe, expect, test } from 'vitest';
import { ready } from './app-driver.js';

let app;
beforeAll(async () => {
  app = await ready();
});

/** The record made of a product in a 50 g piece with 100 calories in 100 g, with some of its details changed. */
const read = (details) =>
  app.run((source) => parseProduct(source), {
    code: '3017620422003',
    name: 'Bread',
    serving: '1 piece (50 g)',
    n: [100],
    ...details,
  });
/** What is still open about a product with these numbers per 100 g: `size`, `numbers` or nothing. */
const open = (n, details) => read({ n, ...details }).check;

describe('what a product can hold', () => {
  test('is at most 950 calories, and 101 g of anything, in 100 g', () => {
    expect(read({ n: [950] })).not.toBe(null);
    expect(read({ n: [951] })).toBe(null);
    expect(read({ n: [420, 0, 101] })).not.toBe(null);
    expect(read({ n: [420, 0, 102] })).toBe(null);
  });

  test('sodium of more than 10 g was meant as milligrams, so it is left unknown', () => {
    expect(read({ n: [100, 0, 25, 0, null, null, null, 10000] }).per100g[7]).toBe(10000);
    expect(read({ n: [100, 0, 25, 0, null, null, null, 10001] }).per100g[7]).toBe(null);
  });

  test('protein, carbs and fat of more than 105 g together can’t be right', () => {
    expect(open([420, 50, 55, 0])).toBe('');
    expect(open([424, 50, 56, 0])).toBe('numbers');
    expect(open([500, 50, 56, null])).toBe('numbers');
  });

  test('calories may be 30 away from what the grams add up to, or 30%', () => {
    expect(open([10, 10, 0, 0])).toBe('');
    expect(open([9, 10, 0, 0])).toBe('numbers');
    expect(open([281, 0, 100, 0])).toBe('');
    expect(open([279, 0, 100, 0])).toBe('numbers');
    expect(open([500, null, 10, 0])).toBe(''); // the protein could make up for it
    expect(open([500, 10, null, 0])).toBe('');
    expect(open([500, 0, 10, null])).toBe('');
  });

  test('a label may leave out the energy of fibre', () => {
    expect(open([220, 0, 100, 0, 90])).toBe('');
    expect(open([219, 0, 100, 0, 90])).toBe('numbers');
  });

  test('a serving of more than 1,500 calories can’t be right', () => {
    expect(open([500], { serving: '300 g' })).toBe('');
    expect(open([500], { serving: '301 g' })).toBe('numbers');
  });

  test('without a size it asks for one, except for drinks with next to no calories', () => {
    expect(open([3], { serving: '' })).toBe('size');
    expect(open([2.9], { serving: '' })).toBe('');
    const drink = read({ n: [2.9], serving: '' });
    expect(drink).toMatchObject({ unitName: 'serving', gramsPerUnit: 100, defaultUnits: 1 });
  });
});

describe('numbers of a serving, given as if they were of 100 g', () => {
  const KJ = 4.184;
  /** The calories per 100 g, after a source gave these calories, and kilojoules that stand for others. */
  const calories = (kcal, kcalInKilojoules, grams) =>
    read({ n: [kcal], kj: kcalInKilojoules * KJ, serving: `${grams} g` }).per100g[0];

  test('are found when the kilojoules disagree by just the size of the serving', () => {
    expect(calories(150, 500, 30)).toBe(500);
    expect(calories(150, 500 * 1.3, 30)).toBe(500); // 30% off is close enough
    expect(calories(150, 500 * 1.4, 30)).toBe(150);
    expect(calories(150, 500 / 1.3, 30)).toBe(500);
    expect(calories(150, 500 / 1.4, 30)).toBe(150);
    expect(calories(150, 150, 30)).toBe(150);
    expect(read({ n: [150], kj: null, serving: '30 g' }).per100g[0]).toBe(150);
  });

  test('can’t be told from 100 g when the serving is about that heavy', () => {
    expect(calories(100, 100 / 0.67, 67)).toBeCloseTo(149.25, 2);
    expect(calories(100, 100 / 0.68, 68)).toBe(100);
    expect(calories(150, 100, 150)).toBe(100);
    expect(calories(149, 100, 149)).toBe(149);
  });

  test('are not suspected when the calories were typed as kilojoules', () => {
    expect(read({ n: [100], kj: 102, serving: '400 g' }).per100g[0]).toBe(100);
    expect(read({ n: [100], kj: 104, serving: '400 g' }).per100g[0]).toBe(25);
  });

  test('the grams change with the calories when they belong to them, and sodium stays', () => {
    const source = { kj: 500 * KJ, serving: '30 g' };
    expect(read({ ...source, n: [150, 7.5, 30, 0, 3, null, null, 90] }).per100g).toEqual([
      500,
      25,
      100,
      0,
      10,
      null,
      null,
      90,
    ]);
    expect(read({ ...source, n: [150, 25, 100, 0, 10] }).per100g.slice(0, 5)).toEqual([
      500, 25, 100, 0, 10,
    ]);
  });
});

describe('the name of a product', () => {
  test('has its first brand behind it, once, without shouting', () => {
    /** The name made of a title and a brand. */
    const name = (title, brand) => read({ name: title, brand }).name;
    expect(name('ICE-CREAM (MINT/CHIP)', 'ACME, Other')).toBe('Ice-Cream (Mint/Chip), Acme');
    expect(name('Acme  bread', 'ACME')).toBe('Acme bread');
    expect(name('', 'Acme')).toBe('Acme');
    expect(name('Bread', '')).toBe('Bread');
    expect(name('x'.repeat(200), '')).toHaveLength(120);
  });
});

describe('the calories on a label settle', () => {
  /** A product after its label gave these calories for one unit. */
  const settle = (product, kcal, unitName) =>
    app.run((...values) => correctFromLabel(...values), product, kcal, unitName);
  /** A 50 g piece with these numbers per 100 g. */
  const piece = (...per100g) => ({
    unitName: 'piece',
    gramsPerUnit: 50,
    defaultUnits: 2,
    per100g,
    check: 'numbers',
  });

  test('a missing size, between half a gram and 5 kg', () => {
    const noSize = { ...piece(100), check: 'size' };
    expect(settle(noSize, 140, 'bottle')).toMatchObject({
      unitName: 'bottle',
      gramsPerUnit: 140,
      defaultUnits: 1,
      check: '',
    });
    expect(settle(noSize, 33.33).gramsPerUnit).toBe(33.3);
    expect(settle(noSize, 0.5).gramsPerUnit).toBe(0.5);
    expect(settle(noSize, 0.4)).toBe(null);
    expect(settle(noSize, 5000).gramsPerUnit).toBe(5000);
    expect(settle(noSize, 5001)).toBe(null);
  });

  test('nothing without calories on both sides', () => {
    expect(settle(piece(100), 0)).toBe(null);
    expect(settle(piece(100), null)).toBe(null);
    expect(settle(piece(0), 100)).toBe(null);
  });

  test('numbers typed for one unit: within 4% of the label they all change', () => {
    // 52 g of protein has the calories of the label too, so only the first check tells the two apart
    expect(settle(piece(100, 52), 103).per100g).toEqual([206, 107.12]);
    expect(settle(piece(100, 52), 105).per100g).toEqual([210, 52]);
  });

  test('the calories alone, when the grams add up to the label within 15%', () => {
    expect(settle(piece(300, 25), 58).per100g).toEqual([116, 25]);
    const changedRecipe = settle(piece(300, 25), 60).per100g;
    expect(changedRecipe).toEqual([120, 10]);
  });

  test('sodium is never changed, and what is unknown stays unknown', () => {
    const { per100g } = settle(piece(100, null, 25, 0, null, null, null, 400), 100);
    expect(per100g).toEqual([200, null, 50, 0, null, null, null, 400]);
  });
});

describe('serving sizes', () => {
  /** The serving size read from a text, as `[grams, units, name]`. */
  const size = (text, grams) => {
    const read = app.run((...values) => parseServingSize(...values), text, grams);
    return read && [read.gramsPerUnit, read.defaultUnits, read.unitName];
  };
  /** The grams in a text. */
  const weight = (text) => app.run((written) => parseWeight(written), text);

  test('weights are read in every unit labels use', () => {
    const grams = {
      '1 lb': 453.6,
      '2 lbs': 907.2,
      '1.5 kg': 1500,
      '2 liters': 2000,
      '33 cl': 330,
      '5 ml': 5,
      '1 fl. oz': 29.6,
      '1 fluid ounce': 29.6,
      '1 ounce': 28.3,
      '3 pieces 40 grams': 40,
    };
    for (const [text, expected] of Object.entries(grams)) expect(weight(text)).toBe(expected);
    expect(weight('32')).toBe(null);
    expect(weight('0 g')).toBe(null);
    expect(weight(null)).toBe(null);
  });

  test('parts of a cup are written as people do, others with two decimals', () => {
    const names = {
      0.25: '1/4 cup',
      0.33: '1/3 cup',
      0.5: '1/2 cup',
      0.67: '2/3 cup',
      0.75: '3/4 cup',
      0.13: '1/8 cup',
      0.24: '1/4 cup',
      0.27: '0.27 cup',
      1.5: '1.5 cup',
      '2/3': '2/3 cup',
    };
    for (const [count, name] of Object.entries(names)) {
      expect(size(`${count} cup (45 g)`)).toEqual([45, 1, name]);
    }
  });

  test('a serving has at most 100 units, of at least 0.05 g each', () => {
    expect(size('100 chips (50 g)')).toEqual([0.5, 100, 'chip']);
    expect(size('101 chips (50 g)')).toEqual([50, 1, 'serving']);
    expect(size('0 chips (50 g)')).toEqual([50, 1, 'serving']);
    expect(size('100 chips (5 g)')).toEqual([0.05, 100, 'chip']);
    expect(size('100 chips (4 g)')).toEqual([4, 1, 'serving']);
  });

  test('100 g alone is what a form fills in; with a thing beside it, it is a size', () => {
    expect(size('100.0 g')).toBe(null);
    expect(size('', 100)).toBe(null);
    expect(size('', 100.02)).toEqual([100.02, 1, 'serving']);
    expect(size('1 bar (100 g)')).toEqual([100, 1, 'bar']);
  });

  test('other spellings of a unit are the same unit', () => {
    const units = { Tablespoon: 'tbsp', pcs: 'piece', patties: 'patty', cookies: 'cookie' };
    for (const [written, unit] of Object.entries(units)) {
      expect(size(`2 ${written} (30 g)`)).toEqual([15, 2, unit]);
    }
    expect(size('2 constructor (30 g)')).toEqual([30, 1, 'serving']);
  });

  test('a unit is never called a weight, because those are offered beside it', () => {
    const cleaned = app.run(() => [' scoop ', '', ' ', 'g', 'Ounces', 'ml'].map(cleanUnitName));
    expect(cleaned).toEqual(['scoop', ...Array(5).fill('serving')]);
  });
});

describe('barcodes', () => {
  /** A code as the app stores it. */
  const stored = (code, format) =>
    app.run((...values) => normalizeBarcode(...values), code, format);

  test('the short code on cans stands for a long one, by its last digit but one', () => {
    const codes = {
      '01234505': '0012000003455',
      '01234514': '0012100003454',
      '01234523': '0012200003453',
      '01234531': '0012300000451',
      '01234543': '0012340000053',
      '01234558': '0012345000058',
      '01234596': '0012345000096',
    };
    for (const [short, long] of Object.entries(codes)) expect(stored(short, 'UPC-E')).toBe(long);
  });

  test('the 14 digits on a case are the product when they start with 0', () => {
    expect(stored('03017620422003')).toBe('3017620422003');
    expect(stored('13017620422000')).toBe('13017620422000');
    expect(stored('3017-6204 22003')).toBe('3017620422003');
    expect(stored('301762042')).toBe('');
  });

  test('a check digit can be 0, and only codes that begin with 0 or 1 are short for a long one', () => {
    expect(stored('40000000000190')).toBe('40000000000190');
    expect(stored('')).toBe('');
  });

  test('a line of the list may leave out the size, and a list that can’t be read is not an answer', async () => {
    const code = '3017620422003';
    /** What is found when the list is answered so. */
    const find = (response) => {
      app.w.fetch = async () => response;
      return app.get(`findShippedProduct('${code}')`);
    };
    /** The file with one line in it. */
    const text = async () => `${code}\tHazel spread\t\t\t\ts\t539\n`;
    expect(await find({ ok: true, text })).toMatchObject({
      unitName: 'serving',
      gramsPerUnit: 100,
      defaultUnits: 1,
      check: 'size',
    });
    expect(await find({ ok: true, text: async () => 'other\tline\n' })).toBe(null);
    expect(await find({ ok: false, text })).toBe(undefined);
  });

  test('the list is in 64 parts', () => {
    expect(app.run(() => ['0000000000064', '3017620422003'].map(productListPart))).toEqual([
      0,
      Number(3017620422003n % 64n),
    ]);
  });
});
