/**
 * Quick calories: an entry that is only numbers, typed by hand.
 * @module screens/log/quick-calories
 */
import { $ } from '../../core/dom.js';
import { KCAL, scaleNutrients } from '../../core/nutrients.js';
import { addEntry, QUICK_CALORIES, updateEntries } from '../../domain/food-log.js';
import { askForPersistentStorage } from '../../state/store.js';
import { textField } from '../../ui/controls.js';
import { render } from '../../ui/router.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { chosenMeal, chosenTime, mealChoices, wireMealAndTime } from '../../ui/time-picker.js';
import { showToast } from '../../ui/toast.js';
import { addedMessage, adding } from './adding.js';
import { entryButtons, wireEntryButtons } from './entry-actions.js';
import {
  fillNutrientFields,
  MAIN_FIELDS,
  nutrientField,
  nutrientFields,
  readNutrientFields,
} from './label-fields.js';
import { markMultiples, multipleChips, wireMultiples } from './multiples.js';

/** @typedef {import('../../state/model.js').LogEntry} LogEntry */

const NAME_MAX = 60;

/**
 * Opens the form.
 * @param {object} [options]
 * @param {LogEntry} [options.entry] what the numbers start from
 * @param {boolean} [options.isCopy] logs a new entry instead of changing that one
 */
export function openQuickCalories({ entry, isCopy = false } = {}) {
  const isEditing = Boolean(entry) && !isCopy;
  const place = isEditing ? entry : adding.place;
  openSheet(
    isEditing ? 'Edit' : 'Quick calories',
    `<form id="quickForm" class="stack" autocomplete="off">
      ${textField('quickName', 'Name (optional)', entry ? entry.name : '', { keyboard: 'text', attributes: `maxlength="${NAME_MAX}" placeholder="Dinner out"` })}
      ${nutrientFields(entry?.n, MAIN_FIELDS)}
      ${entry ? multipleChips('quickMultiples') : ''}
      <p class="muted">A good guess beats a blank. Leave calories empty and they’re added up from the grams.</p>
      ${mealChoices('qMeal', place.meal)}
      <button class="btn primary">${isEditing ? 'Save' : 'Add'}</button>
    </form>${isEditing ? entryButtons('quickDelete') : ''}`,
    {
      back: isEditing ? null : () => adding.goBack(),
      onClose: render,
      time: { id: 'qMeal', at: place.at },
    },
  );

  let times = 1; // how many times the entry as it was; numbers typed over the result stand
  if (entry) {
    /** Marks the chosen multiple, if there is one. */
    const mark = () => markMultiples('quickMultiples', (chip) => chip === times);
    mark();
    wireMultiples('quickMultiples', (chosen) => {
      times = chosen;
      mark();
      fillNutrientFields(scaleNutrients(entry.n, times), MAIN_FIELDS);
    });
  }
  wireMealAndTime('qMeal');
  if (!entry) nutrientField(KCAL).focus();

  $('#quickForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const { nutrients, problem } = readNutrientFields(MAIN_FIELDS);
    if (problem) {
      showToast(problem);
      return;
    }
    const name = $('#quickName').value.trim().slice(0, NAME_MAX) || QUICK_CALORIES;
    const meal = chosenMeal('qMeal');
    const at = chosenTime('qMeal');
    if (isEditing) {
      // the form doesn't show fiber, sugar and the rest, but they grow along
      const others = scaleNutrients(entry.n.slice(MAIN_FIELDS), times);
      const n = [...nutrients.slice(0, MAIN_FIELDS), ...others];
      updateEntries([entry.id], { name, meal, at, n });
    } else {
      const { date } = adding.place;
      addEntry({ date, at, meal, name, key: '', q: 1, unit: '', ug: null, n: nutrients });
    }
    askForPersistentStorage();
    sounds.click();
    haptics.tap();
    closeSheet();
    showToast(isEditing ? 'Saved' : addedMessage({ meal, at }));
  });
  if (isEditing) wireEntryButtons('quickDelete', entry.id);
}
