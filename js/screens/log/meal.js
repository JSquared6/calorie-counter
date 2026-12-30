/**
 * One meal in the log: when it was, its totals, and the ways to save it as a favorite or bring it to today.
 * @module screens/log/meal
 */
import { today } from '../../core/dates.js';
import { $, escapeHtml } from '../../core/dom.js';
import { isNumberBetween, parseNumber } from '../../core/numbers.js';
import { areNutrientsWithinLimits, scaleNutrients } from '../../core/nutrients.js';
import { MEAL_ITEMS_MAX } from '../../core/limits.js';
import { newId } from '../../core/objects.js';
import { findEntry, logAgain, totalOf, updateEntries } from '../../domain/food-log.js';
import { MEALS } from '../../state/model.js';
import { save, state } from '../../state/store.js';
import { choiceValue, textField } from '../../ui/controls.js';
import { go, render } from '../../ui/router.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { chosenTime, mealChoices, wireMealAndTime } from '../../ui/time-picker.js';
import { showMoment, showToast } from '../../ui/toast.js';
import { undoAdding } from '../../ui/undo.js';
import { nutrientRows } from './nutrient-rows.js';

/** @typedef {import('../../domain/food-log.js').LogPlace} LogPlace */
/** @typedef {import('../../domain/food-log.js').MealGroup} MealGroup */

const FAVORITE_SERVINGS = [0.1, 100];
const FAVORITE_NAME_MAX = 60;
const FOOD_NAMES_LENGTH = 300;

const mealTitle = (meal) => MEALS[meal] || 'What you ate';

/**
 * Opens a meal.
 * @param {string} date
 * @param {MealGroup} group
 * @param {object} options
 * @param {(place: LogPlace) => void} options.addFood opens the sheet that adds food
 * @param {boolean} [options.isSavingFavorite] opens the favorite form right away
 */
export function openMeal(date, { meal, at, entries }, { addFood, isSavingFavorite = false }) {
  const totals = totalOf(entries);
  const names = entries.map(({ name }) => name);
  const isPast = date !== today();
  openSheet(
    mealTitle(meal),
    `${mealChoices('mWhen', meal)}
    <button type="button" class="btn primary" id="mAdd">Add food here</button>
    <button type="button" class="btn" id="mFav" aria-expanded="false">☆ Save as a favorite</button>
    <form id="mSave" class="stack tile inset" autocomplete="off" hidden>
      <div class="g2">
        ${textField('mName', 'Name', '', { keyboard: 'text', attributes: `maxlength="${FAVORITE_NAME_MAX}" placeholder="Usual breakfast"` })}
        ${textField('mServ', 'Servings it makes', '1')}
      </div>
      <button class="btn primary">Save favorite</button>
    </form>
    <p class="muted">${escapeHtml(names.join(', ').slice(0, FOOD_NAMES_LENGTH))}</p>
    ${nutrientRows(totals)}
    ${isPast ? '<button class="btn" id="mCopy">Copy to today</button>' : ''}`,
    { onClose: render, time: { id: 'mWhen', at } },
  );
  const ids = entries.map(({ id }) => id);
  const place = () => ({ date, meal: choiceValue('mWhen'), at: chosenTime('mWhen') });

  // another time or meal moves everything in it
  wireMealAndTime('mWhen', (newMeal, newTime) => {
    updateEntries(ids, { meal: newMeal, at: newTime });
    $('#sheetBody h2').textContent = mealTitle(newMeal);
  });
  $('#mAdd').addEventListener('click', () => addFood(place()));
  $('#mCopy')?.addEventListener('click', () => copyToToday(ids, place().meal));

  const openFavoriteForm = () => {
    $('#mSave').hidden = false;
    $('#mFav').hidden = true;
    $('#mName').focus();
  };
  $('#mFav').addEventListener('click', openFavoriteForm);
  if (isSavingFavorite) openFavoriteForm();
  $('#mSave').addEventListener('submit', (event) => {
    event.preventDefault();
    const problem = saveFavorite(totals, names);
    if (problem) showToast(problem);
  });
}

function copyToToday(ids, meal) {
  const copies = ids
    .map(findEntry)
    .filter(Boolean)
    .map((entry) => logAgain(entry, { date: today() }).id);
  sounds.click();
  closeSheet();
  go('#today');
  showToast(`${MEALS[meal] || 'Everything there'} copied to today`, () => undoAdding(copies));
}

/**
 * Saves the meal as a favorite.
 * @returns {string} what needs fixing, or `''`
 */
function saveFavorite(totals, names) {
  const name = $('#mName').value.trim().slice(0, FAVORITE_NAME_MAX);
  const servings = parseNumber($('#mServ').value);
  if (!name) return 'Give it a name';
  if (!isNumberBetween(servings, ...FAVORITE_SERVINGS)) {
    return 'Servings must be a number like 1 or 4';
  }
  const inOneServing = scaleNutrients(totals, 1 / servings);
  if (!areNutrientsWithinLimits(inOneServing)) return 'Check how many servings it makes';
  state.foods.push({
    id: newId(),
    kind: 'meal',
    name,
    serving: '1 serving',
    g: null,
    n: inOneServing,
    items: names.slice(0, MEAL_ITEMS_MAX),
    code: '',
    src: '',
  });
  save();
  sounds.triad();
  haptics.success();
  closeSheet();
  showMoment(`${name} saved`, 'It’s in your favorites when you add food');
  return '';
}
