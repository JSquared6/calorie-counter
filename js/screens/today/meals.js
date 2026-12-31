/**
 * What was eaten on a day, as Today lists it: a card for each time something was eaten.
 * @module screens/today/meals
 */
import { formatClockTime, today } from '../../core/dates.js';
import { escapeHtml } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import { KCAL } from '../../core/nutrients.js';
import { mealGroupName, mealGroupsOn, totalOf } from '../../domain/food-log.js';
import { formatAmount, isWeightUnit } from '../../domain/foods.js';
import { MEALS } from '../../state/model.js';

/** @typedef {import('../../state/model.js').LogEntry} LogEntry */
/** @typedef {import('../../domain/food-log.js').MealGroup} MealGroup */

/**
 * `2 cups · 280 g`, or nothing for typed calories.
 * @param {LogEntry} entry
 */
function amountHtml({ q, unit, ug }) {
  if (!unit) return '';
  const grams = ug && !isWeightUnit(unit) ? ` · ${formatNumber(q * ug)} g` : '';
  return `<small>${escapeHtml(formatAmount(q, unit))}${grams}</small>`;
}

/**
 * One food. The row scrolls sideways to its two actions, so a swipe works like any other scroll.
 * @param {LogEntry} entry
 */
function entryRow(entry) {
  const id = escapeHtml(entry.id);
  const name = escapeHtml(entry.name);
  return (
    `<div class="swipe-row"><button class="food" data-entry="${id}"><span class="row-text"><b>${name}</b>${amountHtml(entry)}</span>` +
    `<span class="row-number">${formatNumber(entry.n[KCAL])}</span></button>` +
    `<button class="row-action" data-dup="${id}" aria-label="Duplicate ${name}">Duplicate</button>` +
    `<button class="row-action danger" data-del="${id}" aria-label="Delete ${name}">Delete</button></div>`
  );
}

/**
 * A card with what was eaten together, under its time and meal.
 * @param {MealGroup} group
 * @param {number} index
 */
function mealCard(group, index) {
  const heading = group.at
    ? `<b>${escapeHtml(formatClockTime(group.at))}</b><i>${MEALS[group.meal] || 'Which meal?'}</i>`
    : `<b>${escapeHtml(mealGroupName(group))}</b><i></i>`;
  const kcal = totalOf(group.entries)[KCAL] ?? 0;
  return (
    `<section class="meal"><button class="meal-heading" data-group="${index}">${heading}` +
    `<span>${formatNumber(kcal)}</span></button>${group.entries.map(entryRow).join('')}</section>`
  );
}

/**
 * The card of a day with nothing in it, which starts the first entry.
 * @param {string} date
 */
const emptyCard = (date) =>
  `<section class="meal"><button class="food first" data-first><span class="row-text">` +
  `<b>Nothing logged ${date === today() ? 'yet' : 'this day'}</b><small>Add what you ate and when.</small></span>` +
  '<i class="plus" aria-hidden="true">+</i></button></section>';

/**
 * The cards of a day.
 * @param {string} date
 */
export const mealCards = (date) => mealGroupsOn(date).map(mealCard).join('') || emptyCard(date);

const SWIPED_PX = 8;

/**
 * True when a row was swiped open.
 * @param {HTMLElement} row
 */
export const isSwipedOpen = (row) => row.scrollLeft > SWIPED_PX;

/**
 * Closes a swiped row when another one is opened.
 * @param {HTMLElement} view
 */
export function keepOneRowOpen(view) {
  /** @type {HTMLElement | null} */
  let openRow = null;
  /**
   * Closes the row that was open when another one is swiped.
   * @param {{ target: any }} event
   */
  const onScroll = ({ target }) => {
    if (!target.classList?.contains('swipe-row') || target === openRow) return;
    if (target.scrollLeft < SWIPED_PX) return;
    if (openRow?.isConnected) openRow.scrollLeft = 0;
    openRow = target;
  };
  view.addEventListener('scroll', onScroll, true);
}
