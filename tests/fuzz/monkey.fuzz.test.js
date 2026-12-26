// A clumsy user on every screen: random taps, rubbish in every field, half-filled forms. After each burst the record must be valid.
import { test, expect } from 'vitest';
import fs from 'node:fs'; import path from 'node:path';
import { boot, sleep } from '../harness.js';
const SCALE = Math.max(0.01, Number(process.env.FUZZ_SCALE) || 0.1), src = fs.readFileSync(path.resolve(import.meta.dirname, '../monkey.js'), 'utf8');
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
test('random use never crashes a screen or leaves data a reload would change', async () => {
  const sessions = Math.max(4, Math.round(80 * SCALE)), base = Number(process.env.FUZZ_SEED) || 1;
  for (let s = 0; s < sessions; s++) {
    const app = await boot(), w = app.w; w.eval(src); w.__r = rng(base + s); w.fetch = async () => { throw new Error('offline'); };
    if (s % 2) { w.eval("S.settings.welcomed = true; go('#today')"); await sleep(5); }
    for (let k = 0; k < 25; k++) { try { w.eval('monkey(__r, 20)'); } catch (e) { throw new Error(`seed ${base + s}: ${e.message}`); } await sleep(2); const f = w.eval('stateFaults()'); if (f) throw new Error(`seed ${base + s}: ${f}`); }
    await sleep(80);   // the last tap's saving finishes (Undo after Start over waits for it), so nothing runs in a closed window and late errors count too
    expect(app.errors.map(String), `seed ${base + s}`).toEqual([]); app.close();
  }
}, 900_000);
