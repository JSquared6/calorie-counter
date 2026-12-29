// Saved data and import, fed random and hostile input. CAPPED config (vitest.fuzz.config.js): never remove the caps.
import { test, expect } from 'vitest';
import fc from 'fast-check';
import { boot } from '../harness.js';
const SCALE = Math.max(0.01, Number(process.env.FUZZ_SCALE) || 0.1), runs = n => Math.max(20, Math.round(n * SCALE));
export function badValues(w, root) {
  const out = [], OP = w.eval('Object.prototype'), AP = w.eval('Array.prototype');
  const walk = (v, p, d) => { if (out.length > 10 || d > 40) return; if (typeof v === 'number') { if (!Number.isFinite(v)) out.push(`${p}=${v}`); return; } if (v === undefined) { out.push(`${p}=undefined`); return; } if (!v || typeof v !== 'object') return;
    const proto = Object.getPrototypeOf(v); if (proto !== OP && proto !== AP) out.push(`${p} has a foreign prototype`); for (const k of Object.keys(v)) walk(v[k], `${p}.${k}`, d + 1); };
  walk(root, 'S', 0); return out;
}
const nasty = fc.oneof(fc.anything({ maxDepth: 3, withNullPrototype: true, withBigInt: false }), fc.constantFrom('__proto__', 'constructor', 'NaN', 'Infinity', '-0', '1e309', '<script>', '\u0000', '9'.repeat(400), '2026-02-30'), fc.double(), fc.integer());
const day = fc.oneof({ weight: 4, arbitrary: fc.integer({ min: 0, max: 400 }).map(i => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10)) }, { weight: 1, arbitrary: nasty });
const num = (min, max) => fc.oneof({ weight: 4, arbitrary: fc.double({ min, max, noNaN: true }) }, { weight: 1, arbitrary: nasty });
const some = r => fc.record(r, { requiredKeys: [] }), n8 = fc.oneof(fc.array(num(0, 3000), { minLength: 0, maxLength: 9 }), nasty), of = (...v) => fc.oneof(fc.constantFrom(...v), nasty);
const rline = some({ text: nasty, said: nasty, key: of('u:01123', 'c:a', ''), q: num(0, 50), unit: of('cup', ''), ug: num(0, 500), n: n8, ask: of('', 'food', 'amount'), mine: nasty });
const state = some({
  schemaVersion: of(1, 2, 3, 4, 5), barcodes: fc.array(some({ code: of('96385074', '3017620422003', 'x', 5), name: nasty, unitName: nasty, gramsPerUnit: num(0, 6000), defaultUnits: num(0, 50), per100g: n8, src: nasty, check: nasty }), { maxLength: 6 }), favs: fc.array(of('u:01123', 'b:96385074', 'nope', 5), { maxLength: 5 }), log: fc.array(some({ id: nasty, date: day, at: of('08:15', '23:59', '24:00', '', '٣:00'), meal: of('b', 'l', 'n', 's', ''), name: nasty, key: of('u:01123', 'u:99999', 'c:a', ''), q: num(0, 50), unit: of('g', 'large', ''), ug: num(0, 500), n: n8 }), { maxLength: 12 }),
  body: fc.array(some({ id: nasty, date: day, kg: num(20, 400), fat: num(2, 70), waist: num(10, 300), neck: nasty }), { maxLength: 12 }), targets: fc.array(some({ date: day, kcal: num(800, 6000), p: num(0, 300), c: nasty, f: nasty, by: of('plan', 'own') }), { maxLength: 5 }),
  foods: fc.array(some({ id: of('a', 'b'), kind: of('food', 'meal'), name: nasty, serving: nasty, g: num(0, 500), n: n8, items: nasty, code: of('3017620422003'), src: of('off'), recipe: some({ makes: num(0, 300), lines: fc.oneof(fc.array(rline, { maxLength: 4 }), nasty) }) }), { maxLength: 6 }), draft: some({ name: nasty, makes: num(0, 300), text: nasty, lines: fc.oneof(fc.array(rline, { maxLength: 4 }), nasty), fresh: nasty }),
  water: fc.array(some({ date: day, ml: num(0, 21000) }), { maxLength: 8 }),
  profile: some({ name: nasty, sex: of('M', 'F', ''), born: of(1980, 2010, 1901), cm: num(90, 250), activity: of('sit', 'very'), goal: of('lose', 'keep', 'gain'), pace: of(0.25, 0.5, 0.75), goalKg: num(20, 400), burn: num(800, 8000) }),
  settings: fc.dictionary(fc.constantFrom('units', 'theme', 'sound', 'show', 'welcomed', 'checkin', 'lastBackup', 'installDismissed', 'entriesAtBackup', 'water', 'waterGoal', 'glass', '__proto__', 'x'), of('us', 'metric', 'dark', true, false, 250, 3000)), _saved: nasty,
});
test('hydrate never throws, returns a clean stable record, and every screen renders it', async () => {
  const app = await boot(), w = app.w;
  fc.assert(fc.property(fc.oneof({ weight: 5, arbitrary: state }, { weight: 1, arbitrary: nasty }), input => {
    w.__in = input; expect(badValues(w, w.eval('hydrate(__in)'))).toEqual([]); expect(w.eval('({}).polluted')).toBeUndefined();
    w.eval('S = hydrate(__in)'); const a = w.eval('JSON.stringify(S)'); expect(w.eval('JSON.stringify(hydrate(JSON.parse(JSON.stringify(S))))')).toBe(a);
    for (const s of ['today', 'progress', 'you', 'welcome']) { const html = w.eval(`route = { name: '${s}', args: ['4'] }; SCREENS.${s}()`); expect(html).not.toMatch(/<script|onerror=(?!.*&lt;)/); w.document.querySelector('#view').innerHTML = html; const t = w.document.querySelector('#view').textContent; if (!/NaN|Infinity|undefined/.test(a)) expect(t).not.toMatch(/NaN|Infinity|undefined/); }
    const t = w.eval('planFor(S.profile, trendKg())'); if (t) { expect(t.kcal).toBeGreaterThanOrEqual(1200); for (const k of ['p', 'c', 'f']) expect(t[k]).toBeGreaterThanOrEqual(0); }
  }), { numRuns: runs(2000) }); app.close();
}, 600_000);
test('importing a mutated backup never throws and never half-applies', async () => {
  const app = await boot(), w = app.w;
  await fc.assert(fc.asyncProperty(state, fc.constantFrom('wrap', 'raw', 'newer'), async (data, how) => {
    const before = JSON.stringify(w.eval('S.log')), t = await app.importText(how === 'raw' ? JSON.stringify(data) : JSON.stringify({ app: w.eval('APP_ID'), appVersion: '0', schemaVersion: how === 'newer' ? 99 : 1, exported: '', data }));
    if (t !== 'Backup restored') expect(JSON.stringify(w.eval('S.log'))).toBe(before); expect(badValues(w, w.eval('S'))).toEqual([]);
  }), { numRuns: runs(300) }); expect(app.errors).toEqual([]); app.close();
}, 600_000);
