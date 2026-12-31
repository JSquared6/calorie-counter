/**
 * + Log: the small tray by the thumb. Usual foods to add with one tap, quick calories, and the ways to more.
 * @module screens/log/tray
 */
import { addDays } from '../../core/dates.js';
import { $ } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import {
  areNutrientsWithinLimits,
  KCAL,
  KCAL_PER_GRAM,
  PROTEIN,
  sumNutrients,
  unknownNutrients,
} from '../../core/nutrients.js';
import {
  addEntry,
  findEntry,
  mealGroupsOn,
  QUICK_CALORIES,
  removeEntries,
  totalsOn,
  updateEntries,
  usualFoods,
} from '../../domain/food-log.js';
import { MEALS } from '../../state/model.js';
import { askForPersistentStorage } from '../../state/store.js';
import { icon, ICONS } from '../../ui/controls.js';
import { render } from '../../ui/router.js';
import { openSheet } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { mealChoices, timeChip, timeWheels, wireMealAndTime } from '../../ui/time-picker.js';
import { showToast } from '../../ui/toast.js';
import { finishUndo } from '../../ui/undo.js';
import { openRecipe } from '../recipe/recipe.js';
import { openAddFood } from './add-food.js';
import { adding, startAdding } from './adding.js';
import { openDayBefore, sameAsTitle } from './day-before.js';
import { foodRowHtml, rowOfEntry, wireFoodRows } from './food-rows.js';
import { logNewRecipe } from './new-recipe.js';
import { openQuickCalories } from './quick-calories.js';
import { openScanner } from './scan.js';

/** @typedef {import('../../domain/food-log.js').LogPlace} LogPlace */

const ROWS = 3;

/**
 * A quick entry with only calories, or calories and protein.
 * @param {number} kcal
 * @param {number | null} [protein]
 */
function quickNutrients(kcal, protein = null) {
  const nutrients = unknownNutrients();
  nutrients[KCAL] = kcal;
  nutrients[PROTEIN] = protein;
  return nutrients;
}

const QUICK_CHIPS = [
  { label: '+100 cal', nutrients: quickNutrients(100) },
  { label: '+250 cal', nutrients: quickNutrients(250) },
  { label: '+10 g protein', nutrients: quickNutrients(10 * KCAL_PER_GRAM.protein, 10) },
];

const BUTTONS = [
  { id: 'trayScan', label: 'Scan', path: ICONS.barcode, open: () => openScanner() },
  {
    id: 'trayFavorites',
    label: 'Favorites',
    path: ICONS.star,
    open: () => openAddFood(adding.place, { showsOnlyFavorites: true }),
  },
  { id: 'tQuick', label: 'Quick', path: ICONS.lightning, open: () => openQuickCalories() },
  {
    id: 'trayRecipe',
    label: 'Recipe',
    path: ICONS.pot,
    open: () => openRecipe({ onCreated: logNewRecipe }),
  },
  {
    id: 'trayFind',
    label: 'Search',
    path: ICONS.search,
    /** Opens the search with the keyboard up. */
    open() {
      openAddFood(adding.place);
      $('#foodSearch').focus();
    },
  },
];

/**
 * Opens the tray.
 * @param {LogPlace} place the day, the meal and the time it starts with
 */
export function openTray(place) {
  startAdding(place, backToTray);
  const { date, meal, at } = place;
  const dayBefore = addDays(date, -1);
  const hasDayBefore = mealGroupsOn(dayBefore).length > 0;
  const sameButton =
    `<button type="button" class="line" id="trayDayBefore"><span>${sameAsTitle(date)}</span>` +
    `<span class="muted">${formatNumber(totalsOn(dayBefore)[KCAL])} cal</span><i aria-hidden="true">›</i></button>`;
  const chips = QUICK_CHIPS.map(
    ({ label }, index) =>
      `<button type="button" class="chip" data-chip="${index}">${label}</button>`,
  );
  const buttons = BUTTONS.map(
    ({ id, label, path }) => `<button type="button" id="${id}">${icon(path)}${label}</button>`,
  );
  openSheet(
    'Log food',
    `<div id="trayRows">${hasDayBefore ? sameButton : ''}<div id="trayList"></div></div>
    <div class="chips" id="trayChips">${chips.join('')}</div>
    <div class="tray-actions">${buttons.join('')}</div>
    ${timeWheels('trayMeal')}${mealChoices('trayMeal', meal)}
    <div class="spread">${timeChip('trayMeal', at)}<button type="button" class="btn plain" data-close>Close</button></div>`,
    { onClose: render, isTray: true },
  );

  // the meals wait under the time, so the tray stays small; the chip says which one is picked
  $('#trayMealTime').insertAdjacentHTML('beforeend', ' <span id="trayDay"></span>');
  /** Shows which meal is being filled. */
  const showMeal = () => {
    $('#trayDay').textContent = MEALS[adding.place.meal] || 'Which meal?';
  };
  const showRows = wireFoodRows($('#trayList'));
  /** Shows the foods usual for this meal. The offer to copy the day before takes the place of one. */
  const showUsualFoods = () => {
    const count = hasDayBefore ? ROWS - 1 : ROWS;
    const rows = usualFoods(adding.place.meal, count).map(rowOfEntry);
    showRows(rows, rows.map(foodRowHtml).join(''));
  };
  showMeal();
  showUsualFoods();
  wireMealAndTime('trayMeal', (newMeal, newTime) => {
    const isSameMeal = adding.place.meal === newMeal;
    adding.place = { ...adding.place, meal: newMeal, at: newTime };
    showMeal();
    if (!isSameMeal) showUsualFoods();
  });

  wireQuickChips();
  $('#trayDayBefore')?.addEventListener('click', openDayBefore);
  for (const { id, open } of BUTTONS) $('#' + id).addEventListener('click', open);
}

/** Opens the tray again, where food was being added. */
export const backToTray = () => openTray(adding.place);

// Until another sheet says otherwise, Back leads here.
adding.goBack = backToTray;

/** Taps on the chips grow one entry, until the time or the meal changes. */
function wireQuickChips() {
  let entryId = '';

  /** The entry that more taps add calories to, or null once the meal or the time has changed. */
  const growingEntry = () => {
    const entry = findEntry(entryId);
    const { meal, at } = adding.place;
    return entry && entry.meal === meal && entry.at === at ? entry : null;
  };

  $('#trayChips').addEventListener('click', (event) => {
    const chip = event.target.closest('[data-chip]');
    if (!chip) return;
    const { nutrients } = QUICK_CHIPS[Number(chip.dataset.chip)];
    const before = growingEntry();
    const total = sumNutrients(before ? [nutrients, before.n] : [nutrients]);
    if (!areNutrientsWithinLimits(total)) {
      showToast('That’s a lot of food. Check the amount.');
      return;
    }
    if (before) {
      updateEntries([before.id], { n: total });
    } else {
      const { date, meal, at } = adding.place;
      const name = QUICK_CALORIES;
      entryId = addEntry({ date, at, meal, name, key: '', q: 1, unit: '', ug: null, n: total }).id;
    }
    askForPersistentStorage();
    sounds.click();
    haptics.tap();

    const changedId = entryId;
    const protein = total[PROTEIN] ? `, ${formatNumber(total[PROTEIN])} g protein` : '';
    showToast(`${formatNumber(total[KCAL])} cal${protein} logged`, () => {
      if (before) updateEntries([changedId], before);
      else removeEntries([changedId]);
      finishUndo('Taken back');
    });
  });
}
