// Typed numbers, search, portions and products from the barcode list, fed random and hostile input.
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
  // one product from the Open Food Facts export, and its answer to any number typed from a label
  const num = fc.oneof(fc.double(), fc.double({ min: 0, max: 1000, noNaN: true }), fc.constantFrom(null, 0, -1, NaN)), text = fc.oneof(fc.string({ maxLength: 40 }), fc.constantFrom('1 bar (40 g)', '2 scoops (36 g)', '0/0 cup (5 g)', '100 g', '1/4 cup', '9999999 kg', '(', '1 (2 (3 g))'));
  fc.assert(fc.property(fc.record({ code: fc.constant('96385074'), name: text, brand: text, serving: text, grams: num, kj: num, n: fc.array(num, { maxLength: 9 }) }), num, (p, k) => {
    const f = call('readProduct', p); if (f === null) return; w.__f = f; for (const r of [f, call('fromLabel', f, k)]) { if (!r) continue; w.__r = r; const kept = w.eval('hydrate({ schemaVersion: SCHEMA_VERSION, barcodes: [__r] }).barcodes[0]'); expect(JSON.stringify(kept)).toBe(JSON.stringify(Object.fromEntries(Object.keys(kept).map(x => [x, r[x]])))); }
  }), { numRuns: runs(20000) });
  app.close();
}, 600_000);
