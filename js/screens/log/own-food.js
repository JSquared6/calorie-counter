/**
 * A food of the person's own, copied from its label. Scanned products have a form of their own (`product-label.js`).
 * @module screens/log/own-food
 */
import { $ } from '../../core/dom.js';
import { HEAVIEST_GRAMS, TEXT_MAX } from '../../core/limits.js';
import { parseNumber, roundTo2 } from '../../core/numbers.js';
import { newId } from '../../core/objects.js';
import { askForPersistentStorage, save, state } from '../../state/store.js';
import { confirmOnSecondTap, textField } from '../../ui/controls.js';
import { render } from '../../ui/router.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';
import { haptics } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { deleteWithUndo } from '../../ui/undo.js';
import { openRecipe } from '../recipe/recipe.js';
import { adding } from './adding.js';
import { CREDIT_LINE } from './credit.js';
import { ALL_FIELDS, nutrientFields, readNutrientFields } from './label-fields.js';

/** @typedef {import('../../state/model.js').OwnFood} OwnFood */

/**
 * What one of the person's own foods is called in a button: `food`, `favorite` or `recipe`.
 * @param {OwnFood} food
 */
export function kindName(food) {
  if (food.recipe) return 'recipe';
  return food.kind === 'meal' ? 'favorite' : 'food';
}

/**
 * Opens the form.
 * @param {object} options
 * @param {string} [options.id] the food to change. Left out, the form makes a new one.
 * @param {string} [options.name] what a new food starts with
 * @param {(key: string) => void} [options.onCreated] runs after a new food was saved
 */
export function openOwnFood({ id, name = '', onCreated }) {
  const current = id ? state.foods.find((food) => food.id === id) : null;
  if (id && !current) return;
  if (current?.recipe) {
    openRecipe({ id });
    return;
  }
  openSheet(current ? `Edit ${kindName(current)}` : 'New food', formHtml(current, name), {
    back: current ? null : () => adding.goBack(),
    onClose: render,
  });

  $('#fForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const { food, problem } = readForm(current);
    if (problem) {
      showToast(problem);
      return;
    }
    if (current) state.foods = state.foods.map((other) => (other.id === food.id ? food : other));
    else state.foods.push(food);
    save();
    askForPersistentStorage();
    haptics.tap();
    if (current) {
      closeSheet();
      showToast('Saved');
    } else {
      onCreated('c:' + food.id);
    }
  });
  $('#fDel')?.addEventListener('click', (event) => {
    confirmOnSecondTap(event.target, 'Tap again to delete', () => {
      const undo = deleteWithUndo('foods', current.id);
      closeSheet();
      showToast('Deleted', undo);
    });
  });
}

/**
 * The form for a food: its name, its serving and what is in one.
 * @param {OwnFood | null} current
 * @param {string} newName what a new food starts with
 */
function formHtml(current, newName) {
  /**
   * Options for a field that takes words, where the others take numbers.
   * @param {string} attributes
   */
  const text = (attributes) => ({ keyboard: 'text', attributes });
  const deleteButton =
    current &&
    `<button class="btn plain" id="fDel">Delete this ${kindName(current)}</button><p class="muted center">Days you already logged keep their numbers.</p>`;
  return `<form id="fForm" class="stack" autocomplete="off">
      ${textField('fName', 'Name', current?.name ?? newName, text(`maxlength="${TEXT_MAX.productName}" placeholder="Oat bar"`))}
      <div class="g2">
        ${textField('fServ', 'One serving is', current?.serving, text(`maxlength="${TEXT_MAX.unit}" placeholder="1 bar"`))}
        ${textField('fG', 'Grams in a serving (optional)', current?.g ? roundTo2(current.g) : '')}
      </div>
      <p class="eyebrow">In one serving</p>
      ${nutrientFields(current?.n, ALL_FIELDS)}
      <button class="btn primary">${current ? 'Save' : 'Save and add'}</button>
    </form>
    ${deleteButton ?? ''}
    ${current?.src === 'off' ? CREDIT_LINE : ''}`;
}

/**
 * Reads the form.
 * @param {OwnFood | null} current
 * @returns {{ food?: OwnFood, problem?: string }}
 */
function readForm(current) {
  const name = $('#fName').value.trim().slice(0, TEXT_MAX.productName);
  const { nutrients, problem } = readNutrientFields(ALL_FIELDS);
  const grams = parseNumber($('#fG').value);
  if (!name) return { problem: 'Give the food a name' };
  if (problem) return { problem };
  if (grams != null && !(grams > 0 && grams <= HEAVIEST_GRAMS)) {
    return { problem: 'Check the grams in a serving' };
  }
  return {
    food: {
      id: current?.id ?? newId(),
      kind: current?.kind ?? 'food',
      name,
      serving: $('#fServ').value.trim().slice(0, TEXT_MAX.unit) || '1 serving',
      g: grams,
      n: nutrients,
      items: current?.items ?? [],
      code: current?.code || '',
      src: current?.src === 'off' ? 'off' : '',
    },
  };
}
