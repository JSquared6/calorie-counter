/**
 * The only door into the app's state.
 *
 * {@link hydrate} builds a fresh blank record and copies in each known field after checking it, so a damaged,
 * hand-edited or hostile backup can't crash a screen. A field that isn't read here is dropped: every new saved field
 * goes in `createBlankState()` and here. The test "everything survives a reload" (tests/saved-data.test.js) catches a forgotten one.
 * @module state/hydrate
 */
import { byDate, isClockTime, isDateKey } from '../core/dates.js';
import {
  isRecipeServings,
  isWithinLimit,
  MEAL_ITEMS_MAX,
  RECIPE_LINES_MAX,
  TEXT_MAX,
  UNIT_GRAMS,
} from '../core/limits.js';
import { isNumberBetween } from '../core/numbers.js';
import { limitOfNutrient, NUTRIENTS } from '../core/nutrients.js';
import { newId } from '../core/objects.js';
import { cleanUnitName } from '../core/serving-size.js';
import { migrate } from './migrations.js';
import {
  BARCODE_DIGITS,
  BODY_FIELDS,
  BODY_SIZE_FIELDS,
  CHOICES,
  createBlankState,
  FOOD_KEY,
  MEAL_LETTERS,
} from './model.js';

/** @typedef {import('./model.js').AppState} AppState */
/** @typedef {import('./model.js').OwnFood} OwnFood */
/** @typedef {import('./model.js').SavedRecord} SavedRecord */
/** @typedef {import('./model.js').BodySize} BodySize a tape measurement */
/** @typedef {import('../core/limits.js').Range} Range */

/** The most records read of each kind, far above what years of use make. */
const MOST = {
  log: 300000,
  body: 20000,
  targets: 5000,
  water: 20000,
  foods: 5000,
  products: 20000,
  favorites: 5000,
};

/** @type {Range} */
const TARGET_KCAL = [800, 20000];
/** @type {Range} */
const BURN_KCAL = [800, 8000];
const EARLIEST_BIRTH_YEAR = 1900;
const LATEST_TIMESTAMP = 8.64e15; // the last moment a Date can hold
const VERSION_NUMBER = /^\d{1,3}(\.\d{1,3}){2}$/;

/* ---------- checking one value: the value if it is fine, else a safe default ---------- */

/**
 * A text cut to its longest length, or the fallback.
 * @param {unknown} value
 * @param {number} maxLength
 * @param {string} [fallback]
 */
const textOr = (value, maxLength, fallback = '') =>
  typeof value === 'string' ? value.slice(0, maxLength) : fallback;
/**
 * A true or false, or the fallback.
 * @param {unknown} value
 * @param {boolean} fallback
 */
const booleanOr = (value, fallback) => (typeof value === 'boolean' ? value : fallback);
/**
 * One of the choices, or the fallback.
 * @template {string | number} const T
 * @param {any} value
 * @param {readonly T[]} choices
 * @param {T} fallback
 * @returns {T}
 */
const choiceOr = (value, choices, fallback) => (choices.includes(value) ? value : fallback);
/**
 * A number within the limits of its field, or null for unknown.
 * @param {unknown} value
 * @param {keyof typeof import('../core/limits.js').LIMITS} limit
 * @returns {number | null}
 */
const numberOrNull = (value, limit) => (isWithinLimit(value, limit) ? value : null);
/**
 * The weight of one unit, or null for unknown.
 * @param {unknown} value
 * @returns {number | null}
 */
const gramsOrNull = (value) => (isNumberBetween(value, ...UNIT_GRAMS) ? value : null);
/**
 * How many units. 1 when it can't be read, so the entry still counts.
 * @param {unknown} value
 */
const quantityOf = (value) => numberOrNull(value, 'q') ?? 1;
/**
 * A record to read fields from, empty when there is none.
 * @param {unknown} value
 * @returns {SavedRecord}
 */
const recordOf = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};
/**
 * The records in a list. Anything else in it is dropped.
 * @param {unknown} value
 * @returns {SavedRecord[]}
 */
const recordsOf = (value) =>
  (Array.isArray(value) ? value : []).filter(
    (item) => item && typeof item === 'object' && !Array.isArray(item),
  );
/**
 * A food key, or `''` for an entry that no food belongs to.
 * @param {unknown} value
 */
const foodKeyOf = (value) => (typeof value === 'string' && FOOD_KEY.test(value) ? value : '');
/**
 * Where the numbers came from. Anything but Open Food Facts is the person's own.
 * @param {unknown} value
 */
const sourceOf = (value) => /** @type {'' | 'off'} */ (value === 'off' ? 'off' : '');
/**
 * The eight nutrients, each within its limit or null.
 * @param {unknown} value
 */
const nutrientsOf = (value) =>
  NUTRIENTS.map((_, index) =>
    numberOrNull(Array.isArray(value) ? value[index] : null, limitOfNutrient(index)),
  );

/** Gives every record an id of its own, because edits and deletes act by id. */
function makeIdChecker() {
  const taken = new Set();
  /** @param {unknown} value */
  return (value) => {
    let id = textOr(value, TEXT_MAX.id);
    if (!id || taken.has(id)) id = newId();
    taken.add(id);
    return id;
  };
}

/**
 * One record a day, the last one read, oldest first.
 * @template {{ date: string }} T
 * @param {T[]} records
 */
const onePerDay = (records) =>
  [...new Map(records.map((record) => [record.date, record])).values()].sort(byDate);

/* ---------- one branch at a time ---------- */

/**
 * The food log. An entry without a day is dropped, because no screen could show it.
 * @param {unknown} data
 * @param {(value: unknown) => string} uniqueId
 */
const readLog = (data, uniqueId) =>
  recordsOf(data)
    .filter((entry) => isDateKey(entry.date))
    .slice(0, MOST.log)
    .map((entry) => ({
      id: uniqueId(entry.id),
      date: entry.date,
      at: isClockTime(entry.at) ? entry.at : '',
      meal: choiceOr(entry.meal, MEAL_LETTERS, ''),
      name: textOr(entry.name, TEXT_MAX.foodName),
      key: foodKeyOf(entry.key),
      q: quantityOf(entry.q),
      unit: textOr(entry.unit, TEXT_MAX.unit),
      ug: gramsOrNull(entry.ug),
      n: nutrientsOf(entry.n),
    }));

/**
 * The tape measurements of one record.
 * @param {SavedRecord} record
 * @returns {Record<BodySize, number | null>}
 */
const readSizes = (record) =>
  /** @type {any} */ (
    Object.fromEntries(BODY_SIZE_FIELDS.map((size) => [size, numberOrNull(record[size], 'size')]))
  );

/**
 * Weigh-ins and measurements. A record with nothing measured is dropped.
 * @param {unknown} data
 * @param {(value: unknown) => string} uniqueId
 */
const readBody = (data, uniqueId) =>
  recordsOf(data)
    .filter((record) => isDateKey(record.date))
    .slice(0, MOST.body)
    .map((record) => ({
      id: uniqueId(record.id),
      date: record.date,
      kg: numberOrNull(record.kg, 'kg'),
      fat: numberOrNull(record.fat, 'fat'),
      ...readSizes(record),
    }))
    .filter((record) => BODY_FIELDS.some((field) => record[field] != null));

/**
 * The daily targets, one for each day they changed.
 * @param {unknown} data
 */
const readTargets = (data) =>
  onePerDay(
    recordsOf(data)
      .filter((target) => isDateKey(target.date) && isNumberBetween(target.kcal, ...TARGET_KCAL))
      .slice(0, MOST.targets)
      .map((target) => ({
        date: target.date,
        kcal: target.kcal,
        p: numberOrNull(target.p, 'g') ?? 0,
        c: numberOrNull(target.c, 'g') ?? 0,
        f: numberOrNull(target.f, 'g') ?? 0,
        by: choiceOr(target.by, ['plan', 'checkin', 'own'], 'own'),
      })),
  );

/**
 * The water drunk, one total a day.
 * @param {unknown} data
 */
const readWater = (data) =>
  onePerDay(
    recordsOf(data)
      .filter((day) => isDateKey(day.date) && numberOrNull(day.ml, 'ml'))
      .slice(0, MOST.water)
      .map(({ date, ml }) => ({ date, ml })),
  );

/**
 * The ingredient lines of a recipe.
 * @param {unknown} data
 */
const readRecipeLines = (data) =>
  recordsOf(data)
    .slice(0, RECIPE_LINES_MAX)
    .map((line) => ({
      text: textOr(line.text, TEXT_MAX.recipeLine),
      said: textOr(line.said, TEXT_MAX.unit),
      key: foodKeyOf(line.key),
      q: quantityOf(line.q),
      unit: textOr(line.unit, TEXT_MAX.unit),
      ug: gramsOrNull(line.ug),
      n: nutrientsOf(line.n),
      ask: choiceOr(line.ask, ['', 'food', 'amount'], ''),
      mine: booleanOr(line.mine, false),
    }));

/**
 * How many servings a recipe makes, or 1.
 * @param {unknown} value
 */
const servingsOr1 = (value) => (isRecipeServings(value) ? value : 1);

/**
 * The person's own foods, favorites and recipes.
 * @param {unknown} data
 * @param {(value: unknown) => string} uniqueId
 */
const readFoods = (data, uniqueId) =>
  recordsOf(data)
    .slice(0, MOST.foods)
    .map((food) => {
      /** @type {OwnFood} */
      const read = {
        id: uniqueId(food.id),
        kind: choiceOr(food.kind, ['food', 'meal'], 'food'),
        name: textOr(food.name, TEXT_MAX.foodName, 'Food') || 'Food',
        serving: textOr(food.serving, TEXT_MAX.unit) || '1 serving',
        g: gramsOrNull(food.g),
        n: nutrientsOf(food.n),
        items: /** @type {unknown[]} */ (Array.isArray(food.items) ? food.items : [])
          .filter((item) => typeof item === 'string')
          .slice(0, MEAL_ITEMS_MAX)
          .map((item) => item.slice(0, TEXT_MAX.foodName)),
        code: typeof food.code === 'string' && BARCODE_DIGITS.test(food.code) ? food.code : '',
        src: sourceOf(food.src),
      };
      const { makes, lines } = recordOf(food.recipe);
      if (food.kind === 'meal' && Array.isArray(lines)) {
        read.recipe = { makes: servingsOr1(makes), lines: readRecipeLines(lines) };
      }
      return read;
    });

/**
 * The recipe that was being put in, or null when there was nothing in it.
 * @param {unknown} data
 */
function readDraft(data) {
  const { name, makes, text, lines, fresh } = recordOf(data);
  const hasLines = Array.isArray(lines);
  if (typeof text !== 'string' || !(text.trim() || hasLines)) return null;
  return {
    name: textOr(name, TEXT_MAX.recipeName),
    makes: servingsOr1(makes),
    text: textOr(text, TEXT_MAX.recipeText),
    lines: hasLines ? readRecipeLines(lines) : null,
    fresh: booleanOr(fresh, false),
  };
}

/**
 * The scanned products, one for each barcode.
 * @param {unknown} data
 */
function readProducts(data) {
  const codes = new Set();
  /**
   * True the first time it sees a barcode.
   * @param {string} code
   */
  const isNewCode = (code) => !codes.has(code) && Boolean(codes.add(code));
  return recordsOf(data)
    .filter(({ code }) => typeof code === 'string' && BARCODE_DIGITS.test(code) && isNewCode(code))
    .slice(0, MOST.products)
    .map((product) => ({
      code: product.code,
      name: textOr(product.name, TEXT_MAX.productName) || 'Food',
      unitName: cleanUnitName(textOr(product.unitName, TEXT_MAX.productUnit)),
      gramsPerUnit: gramsOrNull(product.gramsPerUnit) ?? 100,
      defaultUnits: quantityOf(product.defaultUnits),
      per100g: nutrientsOf(product.per100g),
      src: sourceOf(product.src),
      check: choiceOr(product.check, ['', 'size', 'numbers'], ''),
    }));
}

/**
 * The keys of the starred foods, each once.
 * @param {unknown} data
 */
const readFavorites = (data) =>
  [
    ...new Set(
      (Array.isArray(data) ? data : []).filter(
        (key) => typeof key === 'string' && FOOD_KEY.test(key),
      ),
    ),
  ].slice(0, MOST.favorites);

/**
 * The person's profile, with the default for each answer that can't be read.
 * @param {unknown} data
 */
function readProfile(data) {
  const profile = recordOf(data);
  const isBirthYear =
    Number.isInteger(profile.born) &&
    isNumberBetween(profile.born, EARLIEST_BIRTH_YEAR, new Date().getFullYear());
  return {
    name: textOr(profile.name, TEXT_MAX.personName),
    sex: choiceOr(profile.sex, ['M', 'F'], ''),
    born: isBirthYear ? profile.born : null,
    cm: numberOrNull(profile.cm, 'cm'),
    activity: choiceOr(profile.activity, CHOICES.activity, CHOICES.activity[0]),
    goal: choiceOr(profile.goal, CHOICES.goal, CHOICES.goal[0]),
    goalSet: booleanOr(profile.goalSet, false),
    pace: choiceOr(profile.pace, CHOICES.pace, CHOICES.pace[0]),
    goalKg: numberOrNull(profile.goalKg, 'kg'),
    burn: isNumberBetween(profile.burn, ...BURN_KCAL) ? profile.burn : null,
  };
}

/**
 * The settings, with the default for each one that can't be read.
 * @param {unknown} data
 */
function readSettings(data) {
  const settings = recordOf(data);
  /**
   * A day, or `''` for never.
   * @param {unknown} value
   */
  const dayOrBlank = (value) => (isDateKey(value) ? value : '');
  const isVersion = typeof settings.seen === 'string' && VERSION_NUMBER.test(settings.seen);
  const isCount = Number.isInteger(settings.entriesAtBackup) && settings.entriesAtBackup >= 0;
  return {
    units: choiceOr(settings.units, CHOICES.units, CHOICES.units[0]),
    theme: choiceOr(settings.theme, CHOICES.theme, CHOICES.theme[0]),
    sound: booleanOr(settings.sound, true),
    show: choiceOr(settings.show, CHOICES.show, CHOICES.show[0]),
    welcomed: booleanOr(settings.welcomed, false),
    checkin: dayOrBlank(settings.checkin),
    installDismissed: dayOrBlank(settings.installDismissed),
    lastBackup: dayOrBlank(settings.lastBackup),
    entriesAtBackup: isCount ? settings.entriesAtBackup : 0,
    seen: isVersion ? settings.seen : '',
    water: booleanOr(settings.water, true),
    waterGoal: numberOrNull(settings.waterGoal, 'waterGoal'),
    glass: numberOrNull(settings.glass, 'glass'),
  };
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAY_HOLD_UNSAFE_KEYS = /__proto__|constructor|prototype|\\u/;

/**
 * A deep copy without keys that could tamper with every object. The slow key-by-key pass runs only when such a word is
 * in there at all: on years of data it made opening the app take a second longer on a slow phone.
 * @param {unknown} data
 */
function copySafely(data) {
  const json = JSON.stringify(data);
  if (!MAY_HOLD_UNSAFE_KEYS.test(json)) return JSON.parse(json);
  return JSON.parse(json, (key, value) => (UNSAFE_KEYS.has(key) ? undefined : value));
}

/**
 * Turns saved or imported data into a record the app can trust.
 * @param {unknown} input
 * @returns {AppState}
 */
export function hydrate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return createBlankState();
  const data = migrate(copySafely(input));
  const uniqueId = makeIdChecker();
  /** @type {AppState} */
  const state = {
    ...createBlankState(),
    log: readLog(data.log, uniqueId),
    body: readBody(data.body, uniqueId),
    targets: readTargets(data.targets),
    water: readWater(data.water),
    foods: readFoods(data.foods, uniqueId),
    draft: readDraft(data.draft),
    barcodes: readProducts(data.barcodes),
    favs: readFavorites(data.favs),
    profile: readProfile(data.profile),
    settings: readSettings(data.settings),
  };
  if (isNumberBetween(data._saved, 0, LATEST_TIMESTAMP)) state._saved = data._saved;
  return state;
}
