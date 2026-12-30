/**
 * One plain sentence about how this person eats, from the last eight weeks.
 * @module domain/habits
 */
import { addDays, dayNumber, toDate, today } from '../core/dates.js';
import { average, formatNumber, roundToTen } from '../core/numbers.js';
import { KCAL } from '../core/nutrients.js';
import { MEALS } from '../state/model.js';
import { state } from '../state/store.js';
import { eatenDays, fullDays } from './food-log.js';

/** @typedef {import('./food-log.js').EatenDay} EatenDay */

const DAYS_LOOKED_AT = 56;
const FEWEST_DAYS = 14;

/** With more light days left out than this, nothing is said about daily totals: it may be a habit, or half logged. */
const LEAST_SHARE_OF_FULL_DAYS = 0.9;

const variance = (values) => {
  const mean = average(values);
  return average(values.map((value) => (value - mean) ** 2));
};

const isWeekend = ({ date }) => [0, 6].includes(toDate(date).getDay());

/** Weekends against weekdays, said only when the gap is well clear of the usual ups and downs. */
function weekendHabit(days) {
  const weekend = days.filter(isWeekend).map(({ kcal }) => kcal);
  const weekdays = days.filter((day) => !isWeekend(day)).map(({ kcal }) => kcal);
  if (weekend.length < 4 || weekdays.length < 8) return '';
  const gap = average(weekend) - average(weekdays);
  const standardError = Math.sqrt(
    variance(weekend) / weekend.length + variance(weekdays) / weekdays.length,
  );
  const isClear = Math.abs(gap) >= 100 && Math.abs(gap) > 2 * standardError;
  if (!isClear) return '';
  const size = formatNumber(roundToTen(Math.abs(gap)));
  return `You eat about ${size} calories ${gap > 0 ? 'more' : 'less'} a day on weekends than on weekdays.`;
}

function biggestMealHabit(entries) {
  const kcalOf = (list) => list.reduce((sum, entry) => sum + (entry.n[KCAL] || 0), 0);
  const total = kcalOf(entries);
  const areMealsNamed = kcalOf(entries.filter(({ meal }) => meal)) > total * 0.8;
  const [first, second] = Object.keys(MEALS)
    .map((meal) => ({
      meal,
      share: kcalOf(entries.filter((entry) => entry.meal === meal)) / total,
    }))
    .sort((a, b) => b.share - a.share);
  const isClear = first.share >= 0.3 && first.share - second.share >= 0.05;
  if (!areMealsNamed || !isClear) return '';
  const percent = Math.round(first.share * 100);
  return `${MEALS[first.meal]} is your biggest meal, with about ${percent}% of the day’s calories.`;
}

function favoriteFoodHabit(entries, dayCount) {
  const foods = new Map();
  for (const { key, name, date } of entries) {
    if (!key) continue;
    if (!foods.has(key)) foods.set(key, { name, dates: new Set() });
    foods.get(key).dates.add(date);
  }
  const [favorite] = [...foods.values()].sort((a, b) => b.dates.size - a.dates.size);
  if (!favorite || favorite.dates.size < dayCount / 3) return '';
  return `The food you have most often is ${favorite.name}: ${favorite.dates.size} of your last ${dayCount} logged days.`;
}

function steadyHabit(days) {
  const totals = days.map(({ kcal }) => kcal);
  const mean = average(totals);
  if (Math.sqrt(variance(totals)) >= mean * 0.12) return '';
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
  const week = Math.floor(dayNumber(today()) / 7);
  return sentences.length ? sentences[week % sentences.length] : '';
}
