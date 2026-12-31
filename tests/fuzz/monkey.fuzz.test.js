// A clumsy user on every screen: random taps, rubbish in every field, half-filled forms. After each burst the record must
// be valid.
import { expect, test } from 'vitest';
import fs from 'node:fs';
import { boot, sleep } from '../harness.js';
import { seededRandom } from '../random.js';

const SCALE = Math.max(0.01, Number(process.env.FUZZ_SCALE) || 0.1);
const SESSIONS = Math.max(4, Math.round(80 * SCALE));
const FIRST_SEED = Number(process.env.FUZZ_SEED) || 1;
const BURSTS = 25;
const STEPS_IN_BURST = 20;
const monkeyCode = fs.readFileSync(new URL('../monkey.js', import.meta.url), 'utf8');

/** One person's visit: the monkey plays, and the record is checked on the way. */
async function playSession(seed, startsOnToday) {
  const app = await boot();
  const page = app.w;
  page.eval(monkeyCode);
  page.__random = seededRandom(seed);
  page.fetch = async () => {
    throw new Error('offline');
  };
  if (startsOnToday) {
    page.eval("state.settings.welcomed = true; go('#today')");
    await sleep(5);
  }
  for (let burst = 0; burst < BURSTS; burst++) {
    page.eval(`monkey(__random, ${STEPS_IN_BURST})`);
    await sleep(2);
    expect(page.eval('stateFaults()')).toBe('');
  }
  // The last tap's saving finishes (Undo after Start over waits for it), so nothing runs in a closed window and late
  // errors count too.
  await sleep(80);
  expect(app.errors.map(String)).toEqual([]);
  app.close();
}

test('random use never crashes a screen or leaves data a reload would change', async () => {
  for (let session = 0; session < SESSIONS; session++) {
    const seed = FIRST_SEED + session;
    try {
      await playSession(seed, session % 2 === 1);
    } catch (error) {
      throw new Error(`seed ${seed}: ${error.message}`, { cause: error });
    }
  }
}, 900_000);
