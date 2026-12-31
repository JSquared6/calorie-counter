/**
 * The food log: adding to it, reading a day, and what it says about usual foods and amounts.
 * @module domain/food-log
 */
import {
  addDays,
  byDate,
  daysBetween,
  formatClockTime,
  minutesOfDay,
  today,
} from '../core/dates.js';
import { areNutrientsWithinLimits, KCAL, scaleNutrients, sumNutrients } from '../core/nutrients.js';
import { newId } from '../core/objects.js';
import { MEALS } from '../state/model.js';
import { changeRecord, state } from '../state/store.js';
import { findFood, startingQuantity, withWeights } from './foods.js';

/** @typedef {import('../state/model.js').LogEntry} LogEntry */
/** @typedef {import('./foods.js').Food} Food */
/** @typedef {import('./foods.js').Unit} Unit */

/** The name of an entry that is only a number of calories. */
export const QUICK_CALORIES = 'Quick calories';

/**
 * Everything eaten on a day, in the order it was logged.
 * @param {string} date
 */
export const entriesOn = (date) => state.log.filter((entry) => entry.date === date);

/**
 * The nutrients of some entries together.
 * @param {LogEntry[]} entries
 */
export const totalOf = (entries) => sumNutrients(entries.map((entry) => entry.n));

/**
 * The nutrients of a day.
 * @param {string} date
 */
export const totalsOn = (date) => totalOf(entriesOn(date));

/**
 * The entry with an id, or undefined.
 * @param {string} id
 */
export const findEntry = (id) => state.log.find((entry) => entry.id === id);

/* ---------- adding and changing ---------- */

/**
 * @typedef {{ date: string, meal: LogEntry['meal'], at: string }} LogPlace
 * Where something is logged: the day, the meal and the time.
 */

/**
 * Adds a finished entry and gives it an id.
 * @param {Omit<LogEntry, 'id'> & { id?: string }} entry
 */
export function addEntry(entry) {
  const added = { id: newId(), ...entry };
  changeRecord(({ log }) => log.push(added));
  return added;
}

/**
 * Logs an amount of a food.
 * @param {LogPlace} place
 * @param {Food} food
 * @param {number} quantity
 * @param {Unit} unit
 * @returns {LogEntry | null} null when it is more than can be saved: the caller then asks to check the amount
 */
export function logFood({ date, meal, at }, food, quantity, unit) {
  const nutrients = food.nutrientsFor(quantity, unit);
  if (!areNutrientsWithinLimits(nutrients)) return null;
  return addEntry({
    date,
    at,
    meal,
    name: food.name,
    key: food.key,
    q: quantity,
    unit: unit.label,
    ug: unit.ug,
    n: nutrients,
  });
}

/**
 * Logs an entry again somewhere else. Its numbers stay as they were.
 * @param {LogEntry} entry
 * @param {{ date: string, meal?: LogEntry['meal'], at?: string }} place
 */
export const logAgain = (entry, { date, meal = entry.meal, at = entry.at }) =>
  addEntry({ ...entry, id: newId(), date, at, meal, n: [...entry.n] });

/**
 * Changes some fields of some entries.
 * @param {string[]} ids
 * @param {Partial<LogEntry>} changes
 */
export function updateEntries(ids, changes) {
  const changed = new Set(ids);
  changeRecord((record) => {
    record.log = record.log.map((entry) =>
      changed.has(entry.id) ? { ...entry, ...changes } : entry,
    );
  });
}

/* ---------- a day, as it was eaten ---------- */

/** Entries of one meal this close together sit in one card. */
const SAME_MEAL_MINUTES = 30;

/** Where an entry with no time sits: when that meal usually falls, or last. */
const USUAL_TIME = { b: '08:00', l: '12:30', s: '15:30', n: '18:30', '': '23:59' };

/**
 * @typedef {object} MealGroup
 * Things eaten together.
 * @property {LogEntry['meal']} meal
 * @property {string} at the time of the first one, or `''`
 * @property {number} startsAt minutes since midnight
 * @property {LogEntry[]} entries
 */

/**
 * A day in order of time, with entries of one meal within half an hour of the first one together.
 * @param {string} date
 * @returns {MealGroup[]}
 */
export function mealGroupsOn(date) {
  /**
   * Where an entry sits in the day, in minutes since midnight.
   * @param {LogEntry} entry
   */
  const minutesOf = (entry) => minutesOfDay(entry.at || USUAL_TIME[entry.meal]);
  /** @type {MealGroup[]} */
  const groups = [];
  for (const entry of entriesOn(date).sort((a, b) => minutesOf(a) - minutesOf(b))) {
    const minutes = minutesOf(entry);
    const group = groups.findLast(
      ({ meal, at, startsAt }) =>
        meal === entry.meal &&
        Boolean(at) === Boolean(entry.at) &&
        minutes - startsAt <= SAME_MEAL_MINUTES,
    );
    if (group) group.entries.push(entry);
    else groups.push({ meal: entry.meal, at: entry.at, startsAt: minutes, entries: [entry] });
  }
  return groups;
}

/**
 * `8:15 AM, Breakfast`, with whatever of it is known.
 * @param {{ at: string, meal: LogEntry['meal'] }} entry
 */
export const mealGroupName = ({ at, meal }) =>
  [formatClockTime(at), meal && MEALS[meal]].filter(Boolean).join(', ') || 'No time set';

/* ---------- days of eating ---------- */

/**
 * @typedef {{ date: string, kcal: number }} EatenDay
 * A day and what was eaten on it.
 */

/**
 * The days from one to another that have food logged, oldest first.
 * @param {string} from
 * @param {string} to
 * @returns {EatenDay[]}
 */
export function eatenDays(from, to) {
  const entriesByDate = new Map();
  for (const entry of state.log) {
    if (entry.date < from || entry.date > to) continue;
    if (!entriesByDate.has(entry.date)) entriesByDate.set(entry.date, []);
    entriesByDate.get(entry.date).push(entry);
  }
  return [...entriesByDate]
    .map(([date, entries]) => ({ date, kcal: totalOf(entries)[KCAL] }))
    .filter(({ kcal }) => kcal > 0)
    .sort(byDate);
}

/**
 * Leaves out days under half of a usual day: they were probably not finished, so averages and estimates don't count
 * them.
 * @param {EatenDay[]} days
 */
export function fullDays(days) {
  const sorted = days.map(({ kcal }) => kcal).sort((a, b) => a - b);
  const usual = sorted[Math.floor(sorted.length / 2)] || 0;
  return days.filter(({ kcal }) => kcal >= usual / 2);
}

/* ---------- what this person usually has ---------- */

/* Which foods count as usual: how far back to look, how many to list, and how fast an old one fades. */
const USUAL_FOODS_DAYS = 90;
const MOST_USUAL_FOODS = 25;
const SAME_MEAL_WEIGHT = 3;
const FADING_DAYS = 21;

/**
 * Frequent and recent foods, each as it was last logged. Foods eaten at this meal before count three times as much, so
 * breakfast opens with breakfast.
 * @param {string} meal
 * @param {number} [most]
 * @returns {LogEntry[]}
 */
export function usualFoods(meal, most = MOST_USUAL_FOODS) {
  const now = today();
  const from = addDays(now, -USUAL_FOODS_DAYS);
  const foods = new Map();
  for (const entry of state.log) {
    const isBareNumber = !entry.key && entry.name === QUICK_CALORIES; // says nothing about what it was
    if (entry.date < from || isBareNumber) continue;
    const identity = entry.key || `q:${entry.name}${entry.n[KCAL]}`;
    if (!foods.has(identity)) foods.set(identity, { latest: entry, score: 0 });
    const food = foods.get(identity);
    if (entry.date >= food.latest.date) food.latest = entry;
    const age = Math.max(0, daysBetween(entry.date, now));
    const weight = meal && entry.meal === meal ? SAME_MEAL_WEIGHT : 1;
    food.score += weight * Math.exp(-age / FADING_DAYS);
  }
  return [...foods.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, most)
    .map(({ latest }) => latest);
}

/**
 * The last time a food was logged, or undefined.
 * @param {string} key
 */
export const lastEntryOf = (key) => state.log.findLast((entry) => entry.key === key);

/**
 * The amount to start with: the last one used, or the usual portion.
 * @param {Food} food
 * @param {LogEntry | null} [last]
 * @returns {{ quantity: number, unit: Unit }}
 */
export function usualAmount(food, last = lastEntryOf(food.key)) {
  if (last?.unit) return { quantity: last.q, unit: { label: last.unit, ug: last.ug } };
  const unit = food.units[0];
  return { quantity: startingQuantity(unit), unit };
}

/**
 * What an amount of a logged entry adds up to, worked out from the entry itself: days already logged keep their numbers
 * when the food has changed since.
 * @param {LogEntry} entry
 * @param {Food} food
 * @returns {Food['nutrientsFor']}
 */
export const nutrientsFromEntry = (entry, food) => (quantity, unit) => {
  if (unit.label === entry.unit && unit.ug === entry.ug) {
    return scaleNutrients(entry.n, quantity / entry.q);
  }
  if (unit.ug && entry.ug) {
    return scaleNutrients(entry.n, (quantity * unit.ug) / (entry.q * entry.ug));
  }
  return food.nutrientsFor(quantity, unit);
};

/**
 * Takes entries out of the log.
 * @param {string[]} ids
 */
export function removeEntries(ids) {
  const removed = new Set(ids);
  changeRecord((record) => {
    record.log = record.log.filter((entry) => !removed.has(entry.id));
  });
}

/**
 * The food an entry came from. When that is gone, the entry itself says enough to change its amount.
 * @param {LogEntry} entry
 * @returns {Food | null} null for typed calories
 */
export function foodOfEntry(entry) {
  const food = entry.key && findFood(entry.key);
  if (food) return food;
  if (!entry.unit) return null;
  const unit = { label: entry.unit, ug: entry.ug };
  return {
    key: '',
    name: entry.name,
    own: null,
    units: entry.ug ? withWeights([unit]) : [unit],
    nutrientsFor: () => entry.n,
  };
}
