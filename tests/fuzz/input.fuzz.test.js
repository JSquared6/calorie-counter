// Typed numbers, search, portions and products from the barcode list, fed random and hostile input.
import { afterAll, beforeAll, expect, test } from 'vitest';
import * as fc from 'fast-check';
import { boot } from '../harness.js';
import { runs, TIMEOUT } from './scale.js';

let app;
beforeAll(async () => {
  app = await boot();
});
afterAll(() => app.close());

/** Calls one of the app's functions. */
const call = (name, ...args) => {
  app.w.__args = args;
  return app.w.eval(`${name}(...__args)`);
};

test(
  'parseNumber gives null, NaN or a number that is not negative',
  () => {
    const typed = fc.oneof(
      fc.string(),
      fc.constantFrom('1e5', '0x10', '1,2,3', '--5', '.', ',', '5.', '.5'),
      fc.double().map(String),
    );
    const property = fc.property(typed, (text) => {
      const value = call('parseNumber', text);
      expect(value === null || Number.isNaN(value) || (Number.isFinite(value) && value >= 0)).toBe(
        true,
      );
    });
    fc.assert(property, { numRuns: runs(20000) });
    expect(call('parseNumber', '1,200')).toBe(1200);
    expect(call('parseNumber', '12,5')).toBe(12.5);
  },
  TIMEOUT,
);

test(
  'search finds only foods that exist',
  () => {
    const query = fc.oneof(
      fc.string({ maxLength: 40 }),
      fc.constantFrom('chick', '2%', '()', '\\', '[a-z]'),
    );
    const property = fc.property(query, (text) => {
      for (const hit of call('searchFoods', text).hits) {
        expect(call('findFood', hit.key)).toBeTruthy();
      }
    });
    fc.assert(property, { numRuns: runs(1500) });
  },
  TIMEOUT,
);

test(
  'any amount of any food has nutrients that are numbers',
  () => {
    const keys = app.w.eval('builtInFoods().map((food) => food.key)');
    const amount = fc.double({ min: 0.01, max: 10000, noNaN: true });
    const property = fc.property(fc.nat(keys.length - 1), amount, (index, quantity) => {
      const food = call('findFood', keys[index]);
      for (const unit of food.units) {
        for (const value of food.nutrientsFor(quantity, unit)) {
          expect(value === null || (Number.isFinite(value) && value >= 0)).toBe(true);
        }
      }
    });
    fc.assert(property, { numRuns: runs(3000) });
  },
  TIMEOUT,
);

test(
  'a product from the Open Food Facts export survives a reload, also after a number from its label',
  () => {
    const number = fc.oneof(
      fc.double(),
      fc.double({ min: 0, max: 1000, noNaN: true }),
      fc.constantFrom(null, 0, -1, NaN),
    );
    const text = fc.oneof(
      fc.string({ maxLength: 40 }),
      fc.constantFrom('1 bar (40 g)', '2 scoops (36 g)', '0/0 cup (5 g)', '100 g', '1/4 cup'),
      fc.constantFrom('9999999 kg', '(', '1 (2 (3 g))'),
    );
    const exported = fc.record({
      code: fc.constant('96385074'),
      name: text,
      brand: text,
      serving: text,
      grams: number,
      kj: number,
      n: fc.array(number, { maxLength: 9 }),
    });
    /** Expects a product to come back unchanged from a save and a reload. */
    const expectToSurvive = (product) => {
      app.w.__product = product;
      const kept = app.w.eval(
        'hydrate({ schemaVersion: SCHEMA_VERSION, barcodes: [__product] }).barcodes[0]',
      );
      const sameFields = Object.keys(kept).map((field) => [field, product[field]]);
      expect(JSON.stringify(kept)).toBe(JSON.stringify(Object.fromEntries(sameFields)));
    };
    const property = fc.property(exported, number, (row, labelCalories) => {
      const product = call('parseProduct', row);
      if (!product) return;
      expectToSurvive(product);
      const corrected = call('correctFromLabel', product, labelCalories);
      if (corrected) expectToSurvive(corrected);
    });
    fc.assert(property, { numRuns: runs(20000) });
  },
  TIMEOUT,
);
