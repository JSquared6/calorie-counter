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
  await app.tap('#addBtn');
  await app.tap('#tFind');
  if (meal) await app.tap(`#aMeal [data-v="${meal}"]`);
}

/** Logs calories without a food, at breakfast. */
export async function quick(app, name, kcal) {
  await add(app, 'b');
  await app.tap('#aQuickN');
  app.fill('#qName', name);
  app.fill('#n_kcal', String(kcal));
  await app.submit('#qForm');
}
