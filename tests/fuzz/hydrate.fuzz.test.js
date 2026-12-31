// Saved data and import, fed random and hostile input. CAPPED config (vitest.fuzz.config.js): never remove the caps.
import { expect, test } from 'vitest';
import * as fc from 'fast-check';
import { boot } from '../harness.js';
import { runs, TIMEOUT } from './scale.js';

const MS_PER_DAY = 864e5;
const BROKEN_TEXT = /NaN|Infinity|undefined/;

/* ---------- random records ---------- */

const nasty = fc.oneof(
  fc.anything({ maxDepth: 3, withNullPrototype: true, withBigInt: false }),
  fc.constantFrom('__proto__', 'constructor', 'NaN', 'Infinity', '-0', '1e309', '<script>'),
  fc.constantFrom('\u0000', '9'.repeat(400), '2026-02-30'),
  fc.double(),
  fc.integer(),
);
/** Mostly what belongs there, and one time in five rubbish. */
const mostly = (arbitrary) => fc.oneof({ weight: 4, arbitrary }, { weight: 1, arbitrary: nasty });
/** Mostly numbers in a range, and now and then something nasty. */
const number = (min, max) => mostly(fc.double({ min, max, noNaN: true }));
/** One of these values, or something nasty. */
const oneOf = (...values) => fc.oneof(fc.constantFrom(...values), nasty);
/** A record in which any field may be missing. */
const recordOf = (fields) => fc.record(fields, { requiredKeys: [] });
/** A list of up to so many items. */
const listOf = (item, maxLength) => fc.array(item, { maxLength });

const date = mostly(
  fc
    .integer({ min: 0, max: 400 })
    .map((days) => new Date(Date.now() - days * MS_PER_DAY).toISOString().slice(0, 10)),
);
const nutrients = fc.oneof(listOf(number(0, 3000), 9), nasty);

const product = recordOf({
  code: oneOf('96385074', '3017620422003', 'x', 5),
  name: nasty,
  unitName: nasty,
  gramsPerUnit: number(0, 6000),
  defaultUnits: number(0, 50),
  per100g: nutrients,
  src: nasty,
  check: nasty,
});
const logEntry = recordOf({
  id: nasty,
  date,
  at: oneOf('08:15', '23:59', '24:00', '', '٣:00'),
  meal: oneOf('b', 'l', 'n', 's', ''),
  name: nasty,
  key: oneOf('u:01123', 'u:99999', 'c:a', ''),
  q: number(0, 50),
  unit: oneOf('g', 'large', ''),
  ug: number(0, 500),
  n: nutrients,
});
const weighIn = recordOf({
  id: nasty,
  date,
  kg: number(20, 400),
  fat: number(2, 70),
  waist: number(10, 300),
  neck: nasty,
});
const target = recordOf({
  date,
  kcal: number(800, 6000),
  p: number(0, 300),
  c: nasty,
  f: nasty,
  by: oneOf('plan', 'own'),
});
const recipeLine = recordOf({
  text: nasty,
  said: nasty,
  key: oneOf('u:01123', 'c:a', ''),
  q: number(0, 50),
  unit: oneOf('cup', ''),
  ug: number(0, 500),
  n: nutrients,
  ask: oneOf('', 'food', 'amount'),
  mine: nasty,
});
const recipeLines = fc.oneof(listOf(recipeLine, 4), nasty);
const ownFood = recordOf({
  id: oneOf('a', 'b'),
  kind: oneOf('food', 'meal'),
  name: nasty,
  serving: nasty,
  g: number(0, 500),
  n: nutrients,
  items: nasty,
  code: oneOf('3017620422003'),
  src: oneOf('off'),
  recipe: recordOf({ makes: number(0, 300), lines: recipeLines }),
});
const draft = recordOf({
  name: nasty,
  makes: number(0, 300),
  text: nasty,
  lines: recipeLines,
  fresh: nasty,
});
const profile = recordOf({
  name: nasty,
  sex: oneOf('M', 'F', ''),
  born: oneOf(1980, 2010, 1901),
  cm: number(90, 250),
  activity: oneOf('sit', 'very'),
  goal: oneOf('lose', 'keep', 'gain'),
  pace: oneOf(0.25, 0.5, 0.75),
  goalKg: number(20, 400),
  burn: number(800, 8000),
});
const settingNames = fc.constantFrom(
  ...['units', 'theme', 'sound', 'show', 'welcomed', 'checkin', 'lastBackup', 'installDismissed'],
  ...['entriesAtBackup', 'water', 'waterGoal', 'glass', '__proto__', 'x'],
);
const settings = fc.dictionary(settingNames, oneOf('us', 'metric', 'dark', true, false, 250, 3000));
const appRecord = recordOf({
  schemaVersion: oneOf(1, 2, 3, 4, 5),
  barcodes: listOf(product, 6),
  favs: listOf(oneOf('u:01123', 'b:96385074', 'nope', 5), 5),
  log: listOf(logEntry, 12),
  body: listOf(weighIn, 12),
  targets: listOf(target, 5),
  foods: listOf(ownFood, 6),
  draft,
  water: listOf(recordOf({ date, ml: number(0, 21000) }), 8),
  profile,
  settings,
  _saved: nasty,
});

/* ---------- what must hold ---------- */

/** What a clean record never has: numbers that aren't finite, missing values, and objects of another kind. */
function badValuesIn(page, root) {
  const plainPrototypes = [page.eval('Object.prototype'), page.eval('Array.prototype')];
  const found = [];
  /** Looks at a value and everything inside it. */
  const visit = (value, path, depth) => {
    if (found.length > 10 || depth > 40) return;
    if (value === undefined || (typeof value === 'number' && !Number.isFinite(value))) {
      found.push(`${path}=${value}`);
    }
    if (!value || typeof value !== 'object') return;
    if (!plainPrototypes.includes(Object.getPrototypeOf(value))) {
      found.push(`${path} has a foreign prototype`);
    }
    for (const key of Object.keys(value)) visit(value[key], `${path}.${key}`, depth + 1);
  };
  visit(root, 'state', 0);
  return found;
}

/** Draws every screen from the damaged record. None may crash or show a broken number. */
function expectScreensToRender(page, recordText) {
  const view = page.document.querySelector('#view');
  for (const screen of ['today', 'progress', 'you', 'welcome']) {
    const html = page.eval(
      `route = { name: '${screen}', args: ['4'] }; screens.get('${screen}').html()`,
    );
    expect(html).not.toMatch(/<script|onerror=(?!.*&lt;)/);
    view.innerHTML = html;
    // a food may really be called "NaN"
    if (!BROKEN_TEXT.test(recordText)) expect(view.textContent).not.toMatch(BROKEN_TEXT);
  }
}

test(
  'hydrate never throws, returns a clean stable record, and every screen renders it',
  async () => {
    const app = await boot();
    const page = app.w;
    const input = fc.oneof({ weight: 5, arbitrary: appRecord }, { weight: 1, arbitrary: nasty });
    const property = fc.property(input, (saved) => {
      page.__saved = saved;
      page.eval('state = hydrate(__saved)');
      expect(badValuesIn(page, page.eval('state'))).toEqual([]);
      expect(page.eval('({}).polluted')).toBeUndefined();

      const recordText = page.eval('JSON.stringify(state)');
      const again = page.eval('JSON.stringify(hydrate(JSON.parse(JSON.stringify(state))))');
      expect(again).toBe(recordText);
      expectScreensToRender(page, recordText);

      const plan = page.eval('planFor(state.profile, trendKg())');
      if (!plan) return;
      expect(plan.kcal).toBeGreaterThanOrEqual(1200);
      for (const macro of ['p', 'c', 'f']) expect(plan[macro]).toBeGreaterThanOrEqual(0);
    });
    fc.assert(property, { numRuns: runs(2000) });
    app.close();
  },
  TIMEOUT,
);

test(
  'importing a mutated backup never throws and never half-applies',
  async () => {
    const app = await boot();
    const page = app.w;
    /** The food log as text, to compare. */
    const logText = () => JSON.stringify(page.eval('state.log'));
    /** A backup file as the app writes it, one from a newer version, or only the record. */
    const backupOf = (data, kind) => {
      if (kind === 'raw') return JSON.stringify(data);
      const schemaVersion = kind === 'newer' ? 99 : 1;
      const wrapper = { app: page.eval('APP_ID'), appVersion: '0', schemaVersion, exported: '' };
      return JSON.stringify({ ...wrapper, data });
    };
    const kinds = fc.constantFrom('wrapped', 'raw', 'newer');
    const property = fc.asyncProperty(appRecord, kinds, async (data, kind) => {
      const before = logText();
      const message = await app.importText(backupOf(data, kind));
      if (message !== 'Backup restored') expect(logText()).toBe(before);
      expect(badValuesIn(page, page.eval('state'))).toEqual([]);
    });
    await fc.assert(property, { numRuns: runs(300) });
    expect(app.errors).toEqual([]);
    app.close();
  },
  TIMEOUT,
);
