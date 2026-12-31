/**
 * Foods to add with one tap: the rows in the + Log tray, the search, the favorites and the usual foods.
 * @module screens/log/food-rows
 */
import { escapeHtml } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import { KCAL } from '../../core/nutrients.js';
import { logAgain, logFood, removeEntries, usualAmount } from '../../domain/food-log.js';
import { findFood, formatAmount, isSavedMeal, kcalIn } from '../../domain/foods.js';
import { askForPersistentStorage } from '../../state/store.js';
import { haptics, sounds } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { addedMessage, adding } from './adding.js';
import { openPortion } from './portion.js';
import { openQuickCalories } from './quick-calories.js';

/** @typedef {import('../../state/model.js').LogEntry} LogEntry */
/** @typedef {import('../../state/model.js').OwnFood} OwnFood */
/** @typedef {import('../../domain/foods.js').Food} Food */

/**
 * @typedef {object} FoodRow
 * One row.
 * @property {string} name
 * @property {string} detail how much, and its calories
 * @property {string} key
 * @property {LogEntry} [entry] what it repeats, for something without a food
 * @property {() => LogEntry | null} add logs it. It reads the time and meal when tapped, so a later choice still counts.
 */

const MEAL_ITEMS_LENGTH = 70;

/**
 * Calories with their unit.
 * @param {number} kcal
 */
const caloriesText = (kcal) => `${formatNumber(kcal)} cal`;

/**
 * Something eaten before, in the same amount.
 * @param {LogEntry} entry
 * @returns {FoodRow}
 */
export const rowOfEntry = (entry) => ({
  name: entry.name,
  detail:
    (entry.unit ? `${formatAmount(entry.q, entry.unit)} · ` : '') + caloriesText(entry.n[KCAL]),
  key: entry.key,
  entry,
  add: () => logAgain(entry, adding.place),
});

/**
 * A food in the amount this person usually has.
 * @param {Food} food
 * @param {{ name?: string, lastEntry?: LogEntry | null }} [options]
 * @returns {FoodRow}
 */
export function rowOfFood(food, { name = food.name, lastEntry } = {}) {
  const { quantity, unit } = usualAmount(food, lastEntry);
  const kcal = kcalIn(food, quantity, unit);
  return {
    name,
    detail: `${formatAmount(quantity, unit.label)} · ${caloriesText(kcal)}`,
    key: food.key,
    add: () => logFood(adding.place, food, quantity, unit),
  };
}

/**
 * A favorite: a food with a star, or a saved meal, which is always added whole.
 * @param {string} key
 * @returns {FoodRow}
 */
export function rowOfFavorite(key) {
  const food = findFood(key);
  if (!isSavedMeal(food)) return rowOfFood(food);
  const { name, items, n } = /** @type {OwnFood} */ (food.own);
  const contents = items.length > 1 ? `${items.join(', ').slice(0, MEAL_ITEMS_LENGTH)} · ` : '';
  return {
    name,
    detail: contents + caloriesText(n[KCAL]),
    key,
    add: () => logFood(adding.place, food, 1, food.units[0]),
  };
}

/**
 * The HTML of one row: its name opens the amount, its + adds it.
 * @param {FoodRow} row
 * @param {number} index
 */
export function foodRowHtml({ name, detail }, index) {
  const safeName = escapeHtml(name);
  return (
    `<div class="pick-row"><button type="button" class="pick-text" data-open="${index}"><b>${safeName}</b>` +
    `<small>${escapeHtml(detail)}</small></button>` +
    `<button type="button" class="icon-button plus" data-quick="${index}" aria-pressed="false" aria-label="Add ${safeName}">+</button></div>`
  );
}

/**
 * Shows on a + button whether its row was added.
 * @param {HTMLElement} button
 * @param {boolean} isAdded
 */
export function markAdded(button, isAdded) {
  button.classList.toggle('on', isAdded);
  button.setAttribute('aria-pressed', String(isAdded));
  button.textContent = isAdded ? '✓' : '+';
}

/**
 * Makes rows work: + adds with one tap, and a second tap takes it back.
 * @param {import('../../core/dom.js').PageElement} box the element to show them in
 * @returns {(rows: FoodRow[], html: string) => void} shows other rows, with the HTML that holds them
 */
export function wireFoodRows(box) {
  /** @type {FoodRow[]} */
  let rows = [];
  /** The entry each row added. */
  const addedEntries = new Map();

  /**
   * Logs the food of a row, or takes that back at a second tap.
   * @param {number} index
   * @param {HTMLElement} button
   */
  const toggle = (index, button) => {
    const row = rows[index];
    const added = addedEntries.get(index);
    if (added) {
      removeEntries([added.id]);
      addedEntries.delete(index);
    } else {
      if (!row.entry && findFood(row.key)?.product?.check) {
        openPortion(row.key); // it asks for the label first
        return;
      }
      const entry = row.add();
      if (!entry) {
        openPortion(row.key);
        showToast('That’s a lot of food. Check the amount.');
        return;
      }
      addedEntries.set(index, entry);
      askForPersistentStorage();
      sounds.click();
    }
    haptics.tap();
    markAdded(button, !added);
    button.setAttribute('aria-label', `${added ? 'Add' : 'Added'} ${row.name}`);
    showToast(added ? 'Taken back' : addedMessage(adding.place));
  };

  /**
   * Opens a food to choose its amount. An entry of a food that is gone opens as calories only.
   * @param {FoodRow} row
   */
  const open = (/** @type {FoodRow} */ { key, entry }) => {
    if (key && findFood(key)) openPortion(key);
    else if (entry) openQuickCalories({ entry, isCopy: true });
  };

  box.addEventListener('click', (event) => {
    const addButton = event.target.closest('[data-quick]');
    const nameButton = event.target.closest('[data-open]');
    if (addButton) toggle(Number(addButton.dataset.quick), addButton);
    else if (nameButton) open(rows[Number(nameButton.dataset.open)]);
  });

  return (newRows, html) => {
    rows = newRows;
    addedEntries.clear();
    box.innerHTML = html;
  };
}
