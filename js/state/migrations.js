/**
 * Bringing data saved by an older version up to the present shape.
 *
 * To change the shape: raise `SCHEMA_VERSION` in `js/config.js`, and add a step here named after the version it starts
 * from. Only add or reshape fields. Never drop what people logged.
 * @module state/migrations
 */
import { SCHEMA_VERSION } from '../config.js';
import { clockTimeOf, dateKeyOf, minutesOfDay } from '../core/dates.js';
import { isNumber, isNumberBetween } from '../core/numbers.js';
import { areNutrientsWithinLimits, NUTRIENTS } from '../core/nutrients.js';
import { dateOfId, hasOwn } from '../core/objects.js';
import { parseServingSize } from '../core/serving-size.js';
import { BARCODE_DIGITS } from './model.js';

/** @typedef {import('./model.js').SavedRecord} SavedRecord */

/**
 * True for a plain record: not null, and not a list.
 * @param {unknown} value
 */
const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
/**
 * The list, or an empty one. Data that old versions saved isn't checked yet at this point.
 * @param {unknown} value
 */
const listOf = (value) => (Array.isArray(value) ? value : []);

// The numbers in this file are frozen. They describe how old data was brought up to date once, on people's phones, so they
// stay as they are when the app's own limits change.

/** When meals usually are, in hours of the day. What falls outside is a snack. */
const BREAKFAST_ENDS = 10.5;
const LUNCH_ENDS = 15;
const DINNER = { starts: 17, ends: 21.5 };

/**
 * The meal that usually falls at a clock time.
 * @param {string} time
 */
function mealUsuallyAt(time) {
  const hour = minutesOfDay(time) / 60;
  if (hour < BREAKFAST_ENDS) return 'b';
  if (hour < LUNCH_ENDS) return 'l';
  return hour >= DINNER.starts && hour < DINNER.ends ? 'n' : 's';
}

/**
 * Version 2 added the time eaten and made the meal optional. An id starts with the moment it was logged, so an entry
 * logged on its own day, at an hour that suits its meal, gets that time. Any other keeps no time: better none than a
 * wrong one.
 * @param {SavedRecord} data
 */
function addTimeEaten(data) {
  for (const entry of listOf(data.log)) {
    if (!entry || typeof entry !== 'object' || hasOwn(entry, 'at')) continue;
    const loggedAt = typeof entry.id === 'string' ? dateOfId(entry.id) : null;
    if (!loggedAt || dateKeyOf(loggedAt) !== entry.date) continue;
    const time = clockTimeOf(loggedAt);
    if (mealUsuallyAt(time) === entry.meal) entry.at = time;
  }
  return data;
}

/**
 * Version 3 added `goalSet`. Losing used to be the goal before anyone chose it, so with no target built on it and no
 * goal weight it wasn't a choice: those people start at maintaining until they answer. Someone with a target keeps
 * it, and is asked once.
 * @param {SavedRecord} data
 */
function addGoalAnswered(data) {
  const { profile } = data;
  const hasTarget = listOf(data.targets).length > 0;
  if (!isRecord(profile) || hasTarget) return data;
  if (profile.goal === 'lose' && !profile.goalKg) profile.goal = 'keep';
  else profile.goalSet = profile.goal === 'lose' || profile.goal === 'gain';
  return data;
}

/**
 * The weight of a serving a scan could have, in grams.
 * @type {import('../core/limits.js').Range}
 */
const SCANNED_SERVING_GRAMS = [0.1, 5000];

/**
 * True for a scanned product saved among the person's own foods, with the weight of a serving.
 * @param {any} food
 */
const isWeighedScan = (food) =>
  Boolean(food) &&
  typeof food === 'object' &&
  food.kind !== 'meal' &&
  typeof food.id === 'string' &&
  typeof food.code === 'string' &&
  BARCODE_DIGITS.test(food.code) &&
  isNumberBetween(food.g, ...SCANNED_SERVING_GRAMS) &&
  Array.isArray(food.n);

const FOUR_DECIMALS = 10000;

/**
 * An amount per 100 g, with four decimals.
 * @param {number} amount in the serving
 * @param {number} grams of the serving
 */
const per100gOf = (amount, grams) =>
  Math.round((amount / grams) * (100 * FOUR_DECIMALS)) / FOUR_DECIMALS;

/**
 * Version 4 gave scanned products their own list, with the weight of one unit and the numbers per 100 g. Those saved
 * with a weight move there, and what was logged from them points to the new place. The logged numbers stay. Without a
 * weight there is no "per 100 g", so those stay where they are.
 * @param {SavedRecord} data
 */
function moveScansToProducts(data) {
  const foods = listOf(data.foods);
  const products = listOf(data.barcodes);
  const movedCodes = new Set();
  const newKeys = new Map();
  for (const food of foods) {
    if (!isWeighedScan(food) || movedCodes.has(food.code)) continue;
    const per100g = NUTRIENTS.map((_, index) =>
      isNumber(food.n[index]) ? per100gOf(food.n[index], food.g) : null,
    );
    if (!areNutrientsWithinLimits(per100g)) continue;
    const serving = parseServingSize(food.serving, food.g);
    movedCodes.add(food.code);
    newKeys.set('c:' + food.id, 'b:' + food.code);
    products.push({
      code: food.code,
      name: food.name,
      unitName: serving?.defaultUnits === 1 ? serving.unitName : 'serving',
      gramsPerUnit: food.g,
      defaultUnits: 1,
      per100g,
      src: food.src,
      check: !serving && food.src === 'off' ? 'size' : '',
    });
  }
  if (movedCodes.size) {
    data.foods = foods.filter((food) => !(food && newKeys.has('c:' + food.id)));
    for (const entry of listOf(data.log)) {
      if (entry && newKeys.has(entry.key)) entry.key = newKeys.get(entry.key);
    }
  }
  data.barcodes = products;
  return data;
}

/**
 * `MIGRATIONS[n]` turns data of version n into version n + 1.
 * @type {Record<number, (data: SavedRecord) => SavedRecord>}
 */
export const MIGRATIONS = {
  1: addTimeEaten,
  2: addGoalAnswered,
  3: moveScansToProducts,
  /**
   * Version 5 added `recipe` on a saved meal, `draft` and `water`. Nothing older has any of them.
   * @param {SavedRecord} data
   */
  4: (data) => data,
};

/**
 * The version a file says it has. Only a number, or text of one, counts: turning a hostile object into a number
 * throws.
 * @param {unknown} version
 * @returns {number} 1 when it says nothing sensible
 */
export function schemaVersionOf(version) {
  const canBeNumber = typeof version === 'number' || typeof version === 'string';
  return canBeNumber && Number.isInteger(+version) && +version > 0 ? +version : 1;
}

/**
 * Runs every step from the data's own version up to the present one. A step that fails is skipped.
 * @param {SavedRecord} data
 */
export function migrate(data) {
  let version = schemaVersionOf(data.schemaVersion);
  while (version < SCHEMA_VERSION && MIGRATIONS[version]) {
    try {
      data = MIGRATIONS[version](data) || data;
    } catch {
      // Damaged data: hydrate() checks every field afterwards, so what can be read still is.
    }
    version++;
    data.schemaVersion = version;
  }
  return data;
}
