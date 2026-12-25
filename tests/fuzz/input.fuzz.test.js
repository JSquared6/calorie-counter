// Typed numbers, search, portions and Open Food Facts answers, fed random and hostile input.
import { test, expect } from 'vitest';
import fc from 'fast-check';
import { boot } from '../harness.js';
const SCALE = Math.max(0.01, Number(process.env.FUZZ_SCALE) || 0.1), runs = n => Math.max(50, Math.round(n * SCALE));
test('readNum, search, portions and the product reader never throw or return a bad number', async () => {
  const app = await boot(), w = app.w, call = (f, ...a) => { w.__a = a; return w.eval(`${f}(...__a)`); };
  fc.assert(fc.property(fc.oneof(fc.string(), fc.constantFrom('1e5', '0x10', '1,2,3', '--5', '.', ',', '5.', '.5'), fc.double().map(String)), s => { const v = call('readNum', s); expect(v === null || Number.isNaN(v) || (Number.isFinite(v) && v >= 0)).toBe(true); }), { numRuns: runs(20000) });
  expect(call('readNum', '1,200')).toBe(1200); expect(call('readNum', '12,5')).toBe(12.5);
  fc.assert(fc.property(fc.oneof(fc.string({ maxLength: 40 }), fc.constantFrom('chick', '2%', '()', '\\', '[a-z]')), s => { for (const h of call('searchFoods', s)) expect(call('foodOf', h.key)).toBeTruthy(); }), { numRuns: runs(1500) });
  const keys = w.eval('foodsAll().map(f => f.key)');
  fc.assert(fc.property(fc.nat(keys.length - 1), fc.double({ min: 0.01, max: 10000, noNaN: true }), (i, q) => { w.__k = keys[i]; w.__q = q; expect(w.eval('foodOf(__k).units.every(u => foodOf(__k).per(__q, u).every(v => v === null || (isFinite(v) && v >= 0)))')).toBe(true); }), { numRuns: runs(3000) });
  const v = fc.oneof(fc.anything({ maxDepth: 2, withBigInt: false }), fc.double(), fc.constantFrom('12', '', '-1', null)), nut = fc.dictionary(fc.constantFrom('energy-kcal_100g', 'energy-kj_100g', 'proteins_100g', 'fat_100g', 'sodium_100g', '__proto__'), v);
  fc.assert(fc.property(fc.oneof(fc.anything(), fc.record({ product: fc.record({ product_name: v, brands: v, serving_size: v, serving_quantity: v, nutriments: fc.oneof(nut, v), nutrition: fc.oneof(v, fc.record({ aggregated_set: fc.record({ nutrients: fc.dictionary(fc.constantFrom('energy-kcal', 'proteins'), fc.oneof(v, fc.record({ value: v }))) }) })) }, { requiredKeys: [] }) })), j => {
    const f = call('readProduct', j); if (f === null) return; expect(f.name.length).toBeGreaterThan(0); expect(f.g).toBeGreaterThan(0); expect(f.n).toHaveLength(8); for (const x of f.n) expect(x === null || (Number.isFinite(x) && x >= 0)).toBe(true);
  }), { numRuns: runs(20000) });
  app.close();
}, 600_000);
