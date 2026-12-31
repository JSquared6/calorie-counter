/**
 * The day before, to have again: one meal or all of it, at the times it was eaten.
 * @module screens/log/day-before
 */
import { addDays, today } from '../../core/dates.js';
import { $, escapeHtml } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import { KCAL } from '../../core/nutrients.js';
import {
  logAgain,
  mealGroupName,
  mealGroupsOn,
  removeEntries,
  totalOf,
} from '../../domain/food-log.js';
import { askForPersistentStorage } from '../../state/store.js';
import { render } from '../../ui/router.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { finishUndo, undoAdding } from '../../ui/undo.js';
import { adding } from './adding.js';
import { markAdded } from './food-rows.js';

/** @typedef {import('../../state/model.js').LogEntry} LogEntry */
/** @typedef {import('../../domain/food-log.js').MealGroup} MealGroup */

/** How much of a list of foods fits in a line. */
const FOOD_NAMES_LENGTH = 90;

/**
 * `Same as yesterday`, or `Same as the day before` when another day is on.
 * @param {string} date
 */
export const sameAsTitle = (date) => `Same as ${date === today() ? 'yesterday' : 'the day before'}`;

/**
 * `Toast, Egg · 240 cal`
 * @param {LogEntry[]} entries
 */
export function entriesInWords(entries) {
  const names = entries.map(({ name }) => name).join(', ');
  return `${escapeHtml(names.slice(0, FOOD_NAMES_LENGTH))} · ${formatNumber(totalOf(entries)[KCAL])} cal`;
}

/**
 * One meal of the day before, with a button that copies it.
 * @param {MealGroup} group
 * @param {number} index
 */
function mealRow(group, index) {
  const name = escapeHtml(mealGroupName(group));
  return (
    `<div class="pick-row"><span class="pick-text"><b>${name}</b><small>${entriesInWords(group.entries)}</small></span>` +
    `<button type="button" class="icon-button plus" data-meal="${index}" aria-pressed="false" aria-label="Add ${name}">+</button></div>`
  );
}

/** Opens the meals of the day before the one that food is being added to. */
export function openDayBefore() {
  const { date } = adding.place;
  const groups = mealGroupsOn(addDays(date, -1));
  const hasMany = groups.length > 1;
  const body = openSheet(
    sameAsTitle(date),
    `<div>${groups.map(mealRow).join('')}</div>${hasMany ? '<button type="button" class="btn" id="copyWholeDay">Add the whole day</button>' : ''}`,
    { back: () => adding.goBack(), onClose: render },
  );

  /** The ids that each meal added. */
  const addedIds = new Map();
  /**
   * Logs a meal again on this day, and returns the new ids.
   * @param {MealGroup} group
   */
  const copy = ({ entries }) => entries.map((entry) => logAgain(entry, { date }).id);
  /**
   * Undoes the copy of one meal.
   * @param {number} index
   */
  const takeBack = (index) => {
    removeEntries(addedIds.get(index) || []);
    addedIds.delete(index);
    const button = $(`[data-meal="${index}"]`, body);
    if (button) markAdded(button, false);
    finishUndo('Taken back');
  };

  body.addEventListener('click', (event) => {
    const button = event.target.closest('[data-meal]');
    if (!button) return;
    const index = Number(button.dataset.meal);
    if (addedIds.has(index)) {
      takeBack(index);
      return;
    }
    haptics.tap();
    addedIds.set(index, copy(groups[index]));
    askForPersistentStorage();
    sounds.click();
    markAdded(button, true);
    showToast(`${mealGroupName(groups[index])} added`, () => takeBack(index));
  });

  $('#copyWholeDay')?.addEventListener('click', () => {
    const missing = groups.filter((_, index) => !addedIds.has(index));
    if (!missing.length) {
      closeSheet();
      return;
    }
    const ids = missing.flatMap(copy);
    askForPersistentStorage();
    sounds.click();
    haptics.tap();
    closeSheet();
    showToast('The whole day added', () => undoAdding(ids));
  });
}
