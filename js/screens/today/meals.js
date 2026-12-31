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

/** `2 cups · 280 g`, or nothing for typed calories. */
function amountHtml({ q, unit, ug }) {
  if (!unit) return '';
  const grams = ug && !isWeightUnit(unit) ? ` · ${formatNumber(q * ug)} g` : '';
  return `<small>${escapeHtml(formatAmount(q, unit))}${grams}</small>`;
}

/** One food. The row scrolls sideways to its two actions, so a swipe works like any other scroll. */
function entryRow(entry) {
  const id = escapeHtml(entry.id);
  const name = escapeHtml(entry.name);
  return (
    `<div class="sw"><button class="food" data-e="${id}"><span class="t"><b>${name}</b>${amountHtml(entry)}</span>` +
    `<span class="num">${formatNumber(entry.n[KCAL])}</span></button>` +
    `<button class="act" data-dup="${id}" aria-label="Duplicate ${name}">Duplicate</button>` +
    `<button class="act del" data-del="${id}" aria-label="Delete ${name}">Delete</button></div>`
  );
}

function mealCard(group, index) {
  const heading = group.at
    ? `<b>${escapeHtml(formatClockTime(group.at))}</b><i>${MEALS[group.meal] || 'Which meal?'}</i>`
    : `<b>${escapeHtml(mealGroupName(group))}</b><i></i>`;
  const kcal = totalOf(group.entries)[KCAL] ?? 0;
  return (
    `<section class="meal"><button class="meal-n" data-group="${index}">${heading}` +
    `<span>${formatNumber(kcal)}</span></button>${group.entries.map(entryRow).join('')}</section>`
  );
}

const emptyCard = (date) =>
  `<section class="meal"><button class="food first" data-first><span class="t">` +
  `<b>Nothing logged ${date === today() ? 'yet' : 'this day'}</b><small>Add what you ate and when.</small></span>` +
  '<i class="plus" aria-hidden="true">+</i></button></section>';

/** The cards of a day. */
export const mealCards = (date) => mealGroupsOn(date).map(mealCard).join('') || emptyCard(date);

const SWIPED_PX = 8;

/** True when a row was swiped open. */
export const isSwipedOpen = (row) => row.scrollLeft > SWIPED_PX;

/** Closes a swiped row when another one is opened. */
export function keepOneRowOpen(view) {
  let openRow = null;
  const onScroll = ({ target }) => {
    if (!target.classList?.contains('sw') || target === openRow) return;
    if (target.scrollLeft < SWIPED_PX) return;
    if (openRow?.isConnected) openRow.scrollLeft = 0;
    openRow = target;
  };
  view.addEventListener('scroll', onScroll, true);
}
