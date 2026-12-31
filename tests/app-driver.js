// What a person does in the app, for the tests. Every app a test opens is closed again after it.
import { afterEach } from 'vitest';
import { boot, sleep } from './harness.js';

let openApps = [];
afterEach(() => {
  for (const app of openApps) app.close();
  openApps = [];
});

/** Opens the app as it is on a new phone. Takes the options of `boot`. */
export async function start(options) {
  const app = await boot(options);
  openApps.push(app);
  return app;
}

/** Opens the app with setup behind it, on Today. */
export async function ready(options) {
  const app = await start(options);
  app.get("state.settings.welcomed = true; go('#today'); render()");
  await sleep(10);
  return app;
}

/** Code that fills in a profile of someone who wants to lose half a kilo a week. */
export const profile = `Object.assign(state.profile, {
  sex: 'F', born: new Date().getFullYear() - 36, cm: 167.6, activity: 'light', goal: 'lose', pace: 0.5,
});`;

/** + Log, Search, and a meal when one is given (`b`, `l`, `n` or `s`). */
export async function add(app, meal) {
  await app.tap('#logButton');
  await app.tap('#trayFind');
  if (meal) await app.tap(`#addMeal [data-choice="${meal}"]`);
}

/** Logs calories without a food, at breakfast. */
export async function quick(app, name, kcal) {
  await add(app, 'b');
  await app.tap('#openQuickCalories');
  app.fill('#quickName', name);
  app.fill('#nutrient_kcal', String(kcal));
  await app.submit('#quickForm');
}

/* ---------- filling the record without the screens ---------- */

/** Adds entries to the log. What isn't given is empty, and the day is today. `n` may leave out its last nutrients. */
export const addEntries = (app, ...entries) =>
  app.run((list) => {
    const empty = { at: '', meal: '', name: 'x', key: '', q: 1, unit: '', ug: null, n: [] };
    for (const entry of list) {
      const full = { id: newId(), date: today(), ...empty, ...entry };
      full.n = Array.from({ length: 8 }, (_, index) => full.n[index] ?? null);
      state.log.push(full);
    }
  }, entries);

/** Adds foods of the person's own. */
export const addOwnFoods = (app, ...foods) =>
  app.run((list) => {
    const empty = { kind: 'food', serving: '', g: null, items: [], code: '', src: '' };
    for (const food of list) state.foods.push({ id: newId(), ...empty, ...food });
  }, foods);

/** Adds a scanned product, as if its label had been read before. */
export const addProduct = (app, product) =>
  app.run((given) => {
    state.barcodes.push({ defaultUnits: 1, src: '', check: '', ...given });
  }, product);

/**
 * Four weeks of someone at 80 kg with a target of 1,600 calories, up to yesterday.
 * @param {object} app
 * @param {object} habits
 * @param {number} habits.kcal eaten a day
 * @param {number} habits.kgPerWeek how their weight moves
 */
export function logMonth(app, { kcal, kgPerWeek }) {
  app.get(profile);
  app.run(
    (eaten, change) => {
      const DAYS = 28;
      setTarget({ kcal: 1600, p: 130, c: 150, f: 50 }, 'plan');
      state.targets[0].date = addDays(today(), -40);
      const noSizes = Object.fromEntries(Object.keys(BODY_SIZES).map((size) => [size, null]));
      for (let daysAgo = DAYS; daysAgo >= 0; daysAgo--) {
        const date = addDays(today(), -daysAgo);
        if (daysAgo > 0) {
          const n = [eaten, 0, 0, 0, 0, 0, 0, 0];
          const entry = { meal: 'b', name: 'x', key: '', q: 1, unit: '', ug: null, n };
          state.log.push({ id: newId(), date, ...entry });
        }
        const kg = 80 + (change / 7) * (DAYS - daysAgo);
        state.body.push({ id: newId(), date, kg, fat: null, ...noSizes });
      }
    },
    kcal,
    kgPerWeek,
  );
}
