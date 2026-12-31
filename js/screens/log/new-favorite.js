/**
 * Picking something eaten in the last week, to keep as a favorite.
 * @module screens/log/new-favorite
 */
import { addDays, formatDayName, today } from '../../core/dates.js';
import { escapeHtml } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import { KCAL } from '../../core/nutrients.js';
import { mealGroupName, mealGroupsOn, totalOf } from '../../domain/food-log.js';
import { state } from '../../state/store.js';
import { render } from '../../ui/router.js';
import { openSheet } from '../../ui/sheet.js';
import { adding } from './adding.js';
import { openMeal } from './meal.js';

/** @typedef {import('../../domain/food-log.js').MealGroup} MealGroup */

/** Today and the week before it. */
const DAYS = 8;
const MEALS_MAX = 30;
const FOOD_NAMES_LENGTH = 120;

const NOTHING_LOGGED =
  '<p class="muted">Log a meal first. Then you can save it here and add it again with one tap.</p>';

/**
 * The names of the foods in a meal.
 * @param {MealGroup} group
 */
const foodNames = ({ entries }) => entries.map(({ name }) => name);

/**
 * True for a meal that is only a favorite, so it is saved already.
 * @param {MealGroup} group
 */
function isFavoriteAlready({ entries }) {
  if (entries.length !== 1) return false;
  return state.foods.some(({ kind, id }) => kind === 'meal' && entries[0].key === 'c:' + id);
}

/** The meals to choose from, the latest first. The same foods are listed once. */
function recentMeals() {
  const seen = new Set();
  const meals = [];
  for (let daysAgo = 0; daysAgo < DAYS; daysAgo++) {
    const date = addDays(today(), -daysAgo);
    for (const group of mealGroupsOn(date).reverse()) {
      const foods = foodNames(group).join('|');
      if (seen.has(foods) || isFavoriteAlready(group)) continue;
      seen.add(foods);
      meals.push({ date, group });
    }
  }
  return meals.slice(0, MEALS_MAX);
}

/**
 * A recent meal to make a favorite of.
 * @param {{ date: string, group: MealGroup }} meal
 * @param {number} index
 */
function mealRow({ date, group }, index) {
  const names = foodNames(group).join(', ').slice(0, FOOD_NAMES_LENGTH);
  return (
    `<button class="food" data-meal="${index}"><span class="row-text"><b>${escapeHtml(names)}</b>` +
    `<small>${escapeHtml(formatDayName(date))}, ${escapeHtml(mealGroupName(group))}</small></span>` +
    `<span class="row-number">${formatNumber(totalOf(group.entries)[KCAL])}</span></button>`
  );
}

/**
 * Opens the list.
 * @param {{ addFood: (place: import('../../domain/food-log.js').LogPlace) => void }} options `addFood` opens the sheet that adds
 *   food, for the meal that is picked
 */
export function openNewFavorite({ addFood }) {
  const meals = recentMeals();
  const list =
    '<p class="muted">Pick a meal you had. Give it a name, and next time it’s one tap.</p>' +
    `<div>${meals.map(mealRow).join('')}</div>`;
  const body = openSheet('New favorite', meals.length ? list : NOTHING_LOGGED, {
    back: () => adding.goBack(),
    onClose: render,
  });
  body.addEventListener('click', (event) => {
    const row = event.target.closest('[data-meal]');
    if (!row) return;
    const { date, group } = meals[Number(row.dataset.meal)];
    openMeal(date, group, { addFood, isSavingFavorite: true });
  });
}
