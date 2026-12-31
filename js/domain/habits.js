/**
 * One plain sentence about how this person eats, from the last eight weeks.
 * @module domain/habits
 */
import { addDays, dayNumber, DAYS_PER_WEEK, toDate, today } from '../core/dates.js';
import { average, formatNumber, roundToTen } from '../core/numbers.js';
import { KCAL } from '../core/nutrients.js';
import { MEAL_LETTERS, MEALS } from '../state/model.js';
import { state } from '../state/store.js';
import { eatenDays, fullDays } from './food-log.js';

/** @typedef {import('./food-log.js').EatenDay} EatenDay */
/** @typedef {import('../state/model.js').LogEntry} LogEntry */

const DAYS_LOOKED_AT = 56;
const FEWEST_DAYS = 14;

/** With more light days left out than this, nothing is said about daily totals: it may be a habit, or half logged. */
const LEAST_SHARE_OF_FULL_DAYS = 0.9;

/** What it takes before a habit is worth a sentence. Below these it may be chance. */
const WEEKEND = { weekendDays: 4, weekdays: 8, gapKcal: 100, standardErrors: 2 };
const BIGGEST_MEAL = { namedShare: 0.8, share: 0.3, lead: 0.05 };
const FAVORITE_FOOD_SHARE_OF_DAYS = 1 / 3;
/** The usual distance from the average, as a part of it. */
const STEADY_SPREAD = 0.12;

const SUNDAY = 0;
const SATURDAY = 6;

/**
 * How far values spread around their average, squared.
 * @param {number[]} values
 */
const variance = (values) => {
  const mean = average(values);
  return average(values.map((value) => (value - mean) ** 2));
};

/**
 * True for a Saturday or a Sunday.
 * @param {{ date: string }} day
 */
const isWeekend = ({ date }) => [SUNDAY, SATURDAY].includes(toDate(date).getDay());

/**
 * Weekends against weekdays, said only when the gap is well clear of the usual ups and downs.
 * @param {EatenDay[]} days
 */
function weekendHabit(days) {
  const weekend = days.filter(isWeekend).map(({ kcal }) => kcal);
  const weekdays = days.filter((day) => !isWeekend(day)).map(({ kcal }) => kcal);
  if (weekend.length < WEEKEND.weekendDays || weekdays.length < WEEKEND.weekdays) return '';
  const gap = average(weekend) - average(weekdays);
  const standardError = Math.sqrt(
    variance(weekend) / weekend.length + variance(weekdays) / weekdays.length,
  );
  const isClear =
    Math.abs(gap) >= WEEKEND.gapKcal && Math.abs(gap) > WEEKEND.standardErrors * standardError;
  if (!isClear) return '';
  const size = formatNumber(roundToTen(Math.abs(gap)));
  return `You eat about ${size} calories ${gap > 0 ? 'more' : 'less'} a day on weekends than on weekdays.`;
}

/**
 * Says which meal is the biggest, when most food has a meal and one clearly leads.
 * @param {LogEntry[]} entries
 */
function biggestMealHabit(entries) {
  /**
   * The calories of some entries. Unknown ones count as none.
   * @param {LogEntry[]} list
   */
  const kcalOf = (list) => list.reduce((sum, entry) => sum + (entry.n[KCAL] || 0), 0);
  const total = kcalOf(entries);
  const areMealsNamed =
    kcalOf(entries.filter(({ meal }) => meal)) > total * BIGGEST_MEAL.namedShare;
  const [first, second] = MEAL_LETTERS.map((meal) => ({
    meal,
    share: kcalOf(entries.filter((entry) => entry.meal === meal)) / total,
  })).sort((a, b) => b.share - a.share);
  const isClear =
    first.share >= BIGGEST_MEAL.share && first.share - second.share >= BIGGEST_MEAL.lead;
  if (!areMealsNamed || !isClear) return '';
  const percent = Math.round(first.share * 100);
  return `${MEALS[first.meal]} is your biggest meal, with about ${percent}% of the day’s calories.`;
}

/**
 * Says which food is eaten on the most days, when that is often enough to mention.
 * @param {LogEntry[]} entries
 * @param {number} dayCount
 */
function favoriteFoodHabit(entries, dayCount) {
  const foods = new Map();
  for (const { key, name, date } of entries) {
    if (!key) continue;
    if (!foods.has(key)) foods.set(key, { name, dates: new Set() });
    foods.get(key).dates.add(date);
  }
  const [favorite] = [...foods.values()].sort((a, b) => b.dates.size - a.dates.size);
  if (!favorite || favorite.dates.size < dayCount * FAVORITE_FOOD_SHARE_OF_DAYS) return '';
  return `The food you have most often is ${favorite.name}: ${favorite.dates.size} of your last ${dayCount} logged days.`;
}

/**
 * Says that the days are alike, when their calories stay close to the average.
 * @param {EatenDay[]} days
 */
function steadyHabit(days) {
  const totals = days.map(({ kcal }) => kcal);
  const mean = average(totals);
  if (Math.sqrt(variance(totals)) >= mean * STEADY_SPREAD) return '';
  return `Your days are steady. Most land close to ${formatNumber(roundToTen(mean))} calories.`;
}

/**
 * A sentence about how they eat, or `''`. What is true changes slowly, so the true ones take turns, a week each. Only
 * facts: never praise, blame or advice.
 */
export function habitSentence() {
  const logged = eatenDays(addDays(today(), -DAYS_LOOKED_AT), addDays(today(), -1));
  const days = fullDays(logged);
  if (days.length < FEWEST_DAYS) return '';
  const areTotalsReliable = days.length >= logged.length * LEAST_SHARE_OF_FULL_DAYS;
  const dates = new Set(days.map(({ date }) => date));
  const entries = state.log.filter(({ date }) => dates.has(date));
  const sentences = [
    areTotalsReliable ? weekendHabit(days) : '',
    biggestMealHabit(entries),
    favoriteFoodHabit(entries, days.length),
    areTotalsReliable ? steadyHabit(days) : '',
  ].filter(Boolean);
  const week = Math.floor(dayNumber(today()) / DAYS_PER_WEEK);
  return sentences.length ? sentences[week % sentences.length] : '';
}
