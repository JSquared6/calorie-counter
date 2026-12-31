// Reading saved data: what is kept, what gets a safe default, and what is dropped. Every limit is tried on both sides.
import { beforeAll, describe, expect, test } from 'vitest';
import { ready } from './app-driver.js';

const DAY = '2026-01-05';
const NO_NUMBERS = Array(8).fill(null);

let app;
beforeAll(async () => {
  app = await ready();
});

/** What the app makes of a saved record of today's version. */
const read = (record) =>
  app.run((given) => hydrate({ schemaVersion: SCHEMA_VERSION, ...given }), record);
/** Reads one record of a list: `first('log', { q: 0 })`. */
const first = (list, record) => read({ [list]: [record] })[list][0];
/** A list of so many records, each made from its number. */
const many = (count, make) => Array.from({ length: count }, (_, index) => make(index));

describe('a damaged record', () => {
  test('regression (found by the fuzzing): a food key is a text; a value that can’t even become text is no crash', () => {
    const notText = { toString: null, valueOf: null };
    /** The key that is read for an entry. */
    const readKey = (key) => first('log', { id: 'a', date: DAY, key }).key;
    expect(readKey('u:01123')).toBe('u:01123');
    expect(readKey(['u:01123'])).toBe('');
    expect(readKey(notText)).toBe('');
  });

  test('no field crashes on a value that can’t become text', () => {
    const crashes = app.run((day) => {
      const notText = { toString: null, valueOf: null };
      /** Every list with one record in it, and every record, with all their fields filled in. */
      const full = JSON.parse(JSON.stringify(createBlankState()));
      const line = {
        text: 'x',
        said: 'x',
        key: 'u:01123',
        q: 1,
        unit: 'g',
        ug: 1,
        n: [1],
        ask: '',
      };
      const recipe = { makes: 1, lines: [line] };
      const entry = { id: 'a', date: day, at: '08:00', meal: 'b', key: 'u:01123', name: 'x' };
      full.log = [{ ...entry, q: 1, unit: 'g', ug: 1, n: [1], src: '' }];
      full.body = [{ id: 'a', date: day, kg: 80, fat: 20, waist: 80 }];
      full.targets = [{ date: day, kcal: 2000, p: 1, c: 1, f: 1, by: 'own' }];
      full.water = [{ date: day, ml: 100 }];
      const food = { id: 'a', kind: 'meal', name: 'x', serving: 'x', g: 1, n: [1], items: ['x'] };
      full.foods = [{ ...food, code: '', src: '', recipe }];
      const product = { code: '3017620422003', name: 'x', unitName: 'x', gramsPerUnit: 1 };
      full.barcodes = [{ ...product, defaultUnits: 1, per100g: [1], src: 'off', check: '' }];
      full.favs = ['u:01123'];
      full.draft = { name: 'x', text: 'x', fresh: true, ...recipe };
      const failed = [];
      /** Damages every field under a value, one at a time, and reads the whole record each time. */
      const damageEach = (value, path) => {
        for (const key of Object.keys(value)) {
          const before = value[key];
          value[key] = notText;
          try {
            hydrate(full);
          } catch {
            failed.push([...path, key].join('.'));
          }
          value[key] = before;
          if (before && typeof before === 'object') damageEach(before, [...path, key]);
        }
      };
      damageEach(full, []);
      return failed;
    }, DAY);
    expect(crashes).toEqual([]);
  });
});

describe('reading the log', () => {
  test('an amount or a weight that can’t be right becomes 1, or unknown', () => {
    /** The amount and the unit weight that are read. */
    const readAmount = (values) => {
      const { q, ug } = first('log', { id: 'a', date: DAY, ...values });
      return [q, ug];
    };
    expect(readAmount({ q: 2.5, ug: 50 })).toEqual([2.5, 50]);
    expect(readAmount({ q: 0, ug: 0 })).toEqual([1, null]);
    expect(readAmount({ q: 10000, ug: 5000 })).toEqual([10000, 5000]);
    expect(readAmount({ q: 10001, ug: 5001 })).toEqual([1, null]);
    expect(readAmount({ q: '2', ug: '50' })).toEqual([1, null]);
  });

  test('entries with the same id, or with none, each get one of their own', () => {
    const { log } = read({
      log: [{ id: 'a' }, { id: 'a' }, {}, { id: '' }, { id: 5 }].map((entry) => ({
        ...entry,
        date: DAY,
      })),
    });
    const ids = log.map(({ id }) => id);
    expect(ids[0]).toBe('a');
    expect(new Set(ids).size).toBe(5);
    expect(ids.every(Boolean)).toBe(true);
  });

  test('ids stay unique across the log, the weigh-ins and the foods', () => {
    const same = { id: 'same', date: DAY, kg: 70, name: 'x' };
    const { log, body, foods } = read({ log: [same], body: [same], foods: [same] });
    expect(new Set([log[0].id, body[0].id, foods[0].id]).size).toBe(3);
  });

  test('nutrients keep their place, and one that can’t be right is unknown, not zero', () => {
    const { n } = first('log', { date: DAY, n: [100, -1, 'x', 5, null, 5001, 6, 7, 8] });
    expect(n).toEqual([100, null, null, 5, null, null, 6, 7]);
    expect(first('log', { date: DAY, n: 'none' }).n).toEqual(NO_NUMBERS);
  });
});

describe('reading targets', () => {
  const target = { date: DAY, kcal: 2000, p: 150, c: 200, f: 60, by: 'plan' };

  test('a target is kept from 800 to 20,000 calories', () => {
    const kept = [799, 800, 20000, 20001, '2000'].map(
      (kcal) => read({ targets: [{ ...target, kcal }] }).targets.length,
    );
    expect(kept).toEqual([0, 1, 1, 0, 0]);
    expect(read({ targets: [{ ...target, date: 'soon' }] }).targets).toEqual([]);
  });

  test('a macro that can’t be read is 0, and a target of unknown origin is the person’s own', () => {
    expect(first('targets', target)).toEqual(target);
    expect(first('targets', { date: DAY, kcal: 2000, p: -1, c: 'x', by: 'magic' })).toEqual({
      date: DAY,
      kcal: 2000,
      p: 0,
      c: 0,
      f: 0,
      by: 'own',
    });
  });

  test('a day has one target, the last one read, and days are in order', () => {
    const { targets } = read({
      targets: [
        { ...target, date: '2026-01-07' },
        { ...target, kcal: 1900 },
        { ...target, kcal: 1800 },
      ],
    });
    expect(targets.map(({ date, kcal }) => [date, kcal])).toEqual([
      [DAY, 1800],
      ['2026-01-07', 2000],
    ]);
  });
});

describe('reading water', () => {
  test('a day without water, or water without a day, is left out', () => {
    const { water } = read({
      water: [
        { date: '2026-01-06', ml: 500 },
        { date: DAY, ml: 250 },
        { date: '2026-01-07', ml: 0 },
        { date: 'soon', ml: 250 },
        { date: '2026-01-08', ml: 20001 },
      ],
    });
    expect(water).toEqual([
      { date: DAY, ml: 250 },
      { date: '2026-01-06', ml: 500 },
    ]);
  });
});

describe('reading foods and products', () => {
  const product = { code: '0012345678905', name: 'Bar', gramsPerUnit: 40, defaultUnits: 2 };

  test('a recipe makes one serving unless it says a number that can be right', () => {
    /** The servings read for this value. */
    const makes = (value) =>
      first('foods', { id: 'a', kind: 'meal', name: 'Soup', recipe: { makes: value, lines: [] } })
        .recipe.makes;
    expect([4, 0, -2, 'x', undefined].map(makes)).toEqual([4, 1, 1, 1, 1]);
  });

  test('only a meal has a recipe, and only a list of lines is one', () => {
    const recipe = { makes: 2, lines: [] };
    expect(first('foods', { kind: 'food', name: 'x', recipe }).recipe).toBeUndefined();
    expect(first('foods', { kind: 'meal', recipe: { makes: 2 } }).recipe).toBeUndefined();
  });

  test('a food without a name or serving gets a plain one', () => {
    expect(first('foods', { name: '', serving: '' })).toMatchObject({
      kind: 'food',
      name: 'Food',
      serving: '1 serving',
      code: '',
    });
  });

  test('a barcode is digits only, for foods and for products', () => {
    const codes = ['0012345678905', '12-34', 12345678, ''];
    expect(codes.map((code) => first('foods', { name: 'x', code }).code)).toEqual([
      '0012345678905',
      '',
      '',
      '',
    ]);
    expect(codes.map((code) => read({ barcodes: [{ code }] }).barcodes.length)).toEqual([
      1, 0, 0, 0,
    ]);
  });

  test('each product is there once, as it was first, and an unknown weight counts as 100 g', () => {
    const { barcodes } = read({
      barcodes: [product, { ...product, name: 'Again' }, { code: '96385074', gramsPerUnit: 0 }],
    });
    expect(barcodes).toHaveLength(2);
    expect(barcodes[0]).toMatchObject(product);
    expect(barcodes[1]).toMatchObject({ name: 'Food', gramsPerUnit: 100, defaultUnits: 1 });
  });

  test('stars are food keys, each once', () => {
    const { favs } = read({ favs: ['u:01123', 'u:01123', 'nonsense', 5, null, 'u:01001'] });
    expect(favs).toEqual(['u:01123', 'u:01001']);
    expect(read({ favs: 'u:01123' }).favs).toEqual([]);
  });
});

describe('reading the profile and the settings', () => {
  test('a recipe that was being put in is kept when there is something in it', () => {
    /** The draft that is read. */
    const draftOf = (draft) => read({ draft }).draft;
    expect(draftOf({ text: '1 egg' })).toMatchObject({ text: '1 egg', lines: null, makes: 1 });
    expect(draftOf({ text: '', lines: [] })).toMatchObject({ text: '', lines: [] });
    expect(draftOf({ text: ' ' })).toBe(null);
    expect(draftOf({ text: 5, lines: [] })).toBe(null);
    expect(draftOf(null)).toBe(null);
  });

  test('a birth year is a whole one, from 1900 to this year', () => {
    const thisYear = new Date().getFullYear();
    /** The birth year read for this value. */
    const born = (value) => read({ profile: { born: value } }).profile.born;
    const years = [1899, 1900, 1980.5, '1980', thisYear, thisYear + 1];
    expect(years.map(born)).toEqual([null, 1900, null, null, thisYear, null]);
  });

  test('a learned burn is kept from 800 to 8,000 calories', () => {
    /** The burn read for this value. */
    const burn = (value) => read({ profile: { burn: value } }).profile.burn;
    expect([799, 800, 8000, 8001].map(burn)).toEqual([null, 800, 8000, null]);
  });

  test('the version last seen looks like a version', () => {
    /** The version read for this value. */
    const seen = (value) => read({ settings: { seen: value } }).settings.seen;
    const versions = ['0.7.1', '10.20.300', '0.7', '1.2.3.4', 'v1.2.3', 7];
    expect(versions.map(seen)).toEqual(['0.7.1', '10.20.300', '', '', '', '']);
  });

  test('the number of entries at the last backup is a count', () => {
    /** The count read for this value. */
    const count = (value) =>
      read({ settings: { entriesAtBackup: value } }).settings.entriesAtBackup;
    expect([0, 1, 12, -1, 1.5, '3'].map(count)).toEqual([0, 1, 12, 0, 0, 0]);
  });

  test('the moment of saving is kept when a clock can show it', () => {
    /** The moment read for this value. */
    const saved = (value) => read({ _saved: value })._saved;
    const [kept, latest, tooLate, before1970, text] = [1.7e12, 8.64e15, 8.65e15, -1, 'x'].map(
      saved,
    );
    expect([kept, latest]).toEqual([1.7e12, 8.64e15]);
    expect([tooLate, before1970, text]).toEqual([undefined, undefined, undefined]);
  });
});

describe('reading anything at all', () => {
  test('what isn’t a record reads as an empty one', () => {
    const blank = app.run(() => createBlankState());
    for (const nonsense of [null, undefined, 5, 'text', true, [], [{ log: [] }]]) {
      expect(app.run((value) => hydrate(value), nonsense)).toEqual(blank);
    }
  });

  test('a file with far more records than years of use make is cut, not read for minutes', () => {
    const record = read({
      body: many(20001, (index) => ({ id: `b${index}`, date: DAY, kg: 70 })),
      foods: many(5001, (index) => ({ id: `f${index}`, name: 'x' })),
      barcodes: many(20001, (index) => ({ code: String(10000000 + index) })),
      favs: many(5001, (index) => `u:${String(index).padStart(5, '0')}`),
    });
    const lines = many(200, () => ({ text: '1 egg' }));
    const [recipe] = read({ foods: [{ kind: 'meal', recipe: { makes: 1, lines } }] }).foods;
    expect(recipe.recipe.lines).toHaveLength(app.get('RECIPE_LINES_MAX'));
    expect([record.body, record.foods, record.barcodes, record.favs].map((l) => l.length)).toEqual([
      20000, 5000, 20000, 5000,
    ]);
  });
});

describe('meals of the first version', () => {
  test('an entry gets the time it was logged only when the meal is usual at that hour', () => {
    /** The time that an entry of this meal gets when it was logged at that hour. */
    const timeFor = (meal, hours, minutes) =>
      app.run(
        (given) => {
          const loggedAt = new Date();
          loggedAt.setHours(given.hours, given.minutes, 0, 0);
          const id = `${loggedAt.getTime().toString(36)}abcd`;
          const entry = { id, date: dateKeyOf(loggedAt), meal: given.meal, name: 'x' };
          return hydrate({ schemaVersion: 1, log: [entry] }).log[0].at;
        },
        { meal, hours, minutes },
      );
    const usual = [
      ['b', 10, 29],
      ['l', 10, 30],
      ['l', 14, 59],
      ['s', 15, 0],
      ['s', 16, 59],
      ['n', 17, 0],
      ['n', 21, 29],
      ['s', 21, 30],
    ];
    for (const [meal, hours, minutes] of usual) {
      expect(timeFor(meal, hours, minutes), `${meal} ${hours}:${minutes}`).not.toBe('');
      const other = meal === 'b' ? 's' : 'b';
      expect(timeFor(other, hours, minutes), `${other} ${hours}:${minutes}`).toBe('');
    }
  });

  test('damaged entries and a log that is no list don’t stop the update', () => {
    const log = [null, 5, 'x', ['x'], { id: 5, date: DAY }, { date: DAY }];
    expect(read({ schemaVersion: 1, log }).log.map(({ at }) => at)).toEqual(['', '']);
    expect(read({ schemaVersion: 1, log: { 0: { date: DAY } } }).log).toEqual([]);
  });
});
