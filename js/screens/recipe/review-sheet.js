/**
 * Recipes, step 2: look over what was understood, and save it.
 * @module screens/recipe/review-sheet
 */
import { $, escapeHtml, onEnter } from '../../core/dom.js';
import { isRecipeServings, RECIPE_LINES_MAX, TEXT_MAX } from '../../core/limits.js';
import { formatNumber, parseNumber } from '../../core/numbers.js';
import { areNutrientsWithinLimits, CARBS, FAT, KCAL, PROTEIN } from '../../core/nutrients.js';
import { findFood } from '../../domain/foods.js';
import { parseRecipeLine } from '../../domain/recipe-line.js';
import { askForPersistentStorage } from '../../state/store.js';
import { selectOnFocus, textField } from '../../ui/controls.js';
import { render } from '../../ui/router.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { showMoment, showToast } from '../../ui/toast.js';
import { deleteWithUndo } from '../../ui/undo.js';
import {
  keepDraft,
  linesToText,
  recipe,
  saveRecipe,
  servingNutrients,
  setLines,
  setServings,
} from './draft.js';

/** @typedef {import('../../state/model.js').RecipeLine} RecipeLine */

/* ---------- the pieces ---------- */

/**
 * What a line was taken for: the food and its weight, or why it isn't counted.
 * What a line was taken for: `Onions, raw · 110 g`.
 * @param {RecipeLine} line
 */
function lineDetail({ key, ask, said, q, ug }) {
  if (!key) return ask ? 'Not found, so not counted. Tap to choose a food.' : 'Next to no calories';
  const name = findFood(key)?.name || said;
  return name + (ug ? ` · ${formatNumber(q * ug)} g` : '');
}

/**
 * One ingredient, which opens to change it.
 * @param {RecipeLine} line
 * @param {number} index
 */
const lineRow = (/** @type {RecipeLine} */ line, index) =>
  `<button type="button" class="food" data-line="${index}"><span class="row-text"><b>${escapeHtml(line.text)}</b>` +
  `<small>${line.ask ? '<span class="check">Check</span> ' : ''}${escapeHtml(lineDetail(line))}</small></span>` +
  `<span class="row-number">${formatNumber(line.n[KCAL])}</span></button>`;

/**
 * Says how many lines of the text were not taken as ingredients.
 * @param {number} count
 */
function leftOutNote(count) {
  if (!count) return '';
  const words =
    count === 1
      ? 'One line looked like cooking steps, so it was left out.'
      : `${count} lines looked like cooking steps, so they were left out.`;
  return `<p class="muted">${words}</p>`;
}

/** What one serving comes to. */
function servingSummary() {
  const nutrients = servingNutrients();
  const hint = recipe.fresh
    ? `<span>If it makes ${formatNumber(recipe.makes, 1)} servings. Change that if it doesn’t.</span>`
    : '';
  return (
    `<b>${formatNumber(nutrients[KCAL])}</b> cal in each serving<span>${formatNumber(nutrients[PROTEIN])} g protein · ` +
    `${formatNumber(nutrients[CARBS])} g carbs · ${formatNumber(nutrients[FAT])} g fat</span>${hint}`
  );
}

/** How many lines need a look. */
function linesHeading() {
  const count = recipe.lines.filter(({ ask }) => ask).length;
  return count ? `${count} to check. Tap any line to change it.` : 'Tap a line to change it';
}

/** The number of servings as typed now. */
const typedServings = () => parseNumber($('#recipeServings').value);

/** Shows the sum and the lines again after a change. */
function showRecipe() {
  $('#recipeSum').innerHTML = isRecipeServings(typedServings())
    ? servingSummary()
    : 'How many servings does it make?';
  $('#recipeHeading').textContent = linesHeading();
  $('#recipeLines').innerHTML =
    recipe.lines.map(lineRow).join('') || '<p class="muted">No ingredients yet.</p>';
}

/* ---------- the sheet ---------- */

/**
 * Opens the sheet to look a recipe over: its ingredients, servings and calories.
 * @param {import('./recipe.js').RecipeSteps} steps
 */
export function openRecipeReview(steps) {
  const isEditing = Boolean(recipe.id);
  /** Goes back to the text, with the changed lines written into it. */
  const goBack = () => {
    linesToText();
    steps.toText();
  };
  const body = openSheet(isEditing ? 'Edit recipe' : 'Your recipe', formHtml(isEditing), {
    back: isEditing ? null : goBack,
    onClose: render,
  });
  showRecipe();

  $('#recipeName').addEventListener('input', (event) => {
    recipe.name = event.target.value.slice(0, TEXT_MAX.recipeName);
    keepDraft({ isTyping: true });
  });
  $('#recipeServings').addEventListener('input', () => {
    if (isRecipeServings(typedServings())) {
      setServings(typedServings());
      keepDraft({ isTyping: true });
    }
    showRecipe();
  });
  selectOnFocus($('#recipeServings'));
  $('#recipeAddLine').addEventListener('click', addTypedLine);
  onEnter($('#recipeNewLine'), addTypedLine);
  $('#recipeLines').addEventListener('click', (event) => {
    const row = event.target.closest('[data-line]');
    if (!row) return;
    haptics.tap();
    steps.toIngredient(Number(row.dataset.line), body.scrollTop);
  });

  $('#recipeForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const food = saveTyped();
    if (!food) return;
    if (isEditing) {
      closeSheet();
      showToast('Saved');
    } else {
      steps.onCreated('c:' + food.id);
    }
  });
  $('#recipeKeep')?.addEventListener('click', () => {
    const food = saveTyped();
    if (!food) return;
    sounds.triad();
    closeSheet();
    showMoment(`${food.name} saved`, 'It’s in your favorites when you add food');
  });
  $('#recipeDelete')?.addEventListener('click', () => {
    const undo = deleteWithUndo('foods', recipe.id);
    closeSheet();
    if (undo) showToast('Deleted', undo);
  });
}

/**
 * The sheet: name, servings, sum and ingredients.
 * @param {boolean} isEditing
 */
function formHtml(isEditing) {
  const nameOptions = {
    keyboard: 'text',
    attributes: `maxlength="${TEXT_MAX.recipeName}" placeholder="Beef stew"`,
  };
  const buttons = isEditing
    ? '<button class="btn primary">Save</button>'
    : '<button class="btn primary">Save and log</button><button type="button" class="btn plain" id="recipeKeep">Just save</button>';
  const deleteButton =
    '<button type="button" class="btn plain" id="recipeDelete">Delete this recipe</button><p class="muted center">Days you already logged keep their numbers.</p>';
  return `<form id="recipeForm" class="stack" autocomplete="off">
      <div class="two-columns name-and-number">${textField('recipeName', 'Name', recipe.name, nameOptions)}${textField('recipeServings', 'Servings it makes', recipe.makes)}</div>
      <div class="sum" id="recipeSum" aria-live="polite"></div>
      <div><p class="eyebrow" id="recipeHeading"></p><div id="recipeLines"></div></div>
      <div class="find"><input id="recipeNewLine" type="text" enterkeyhint="done" autocomplete="off" maxlength="${TEXT_MAX.recipeLine}" placeholder="Add an ingredient" aria-label="Add an ingredient, like 1 cup rice"><button type="button" class="btn" id="recipeAddLine">Add</button></div>
      ${leftOutNote(recipe.leftOut)}
      ${buttons}
    </form>
    ${isEditing ? deleteButton : ''}`;
}

/** Adds the ingredient in the field under the list. */
function addTypedLine() {
  const input = $('#recipeNewLine');
  const text = input.value.trim();
  if (!text) {
    input.focus();
    return;
  }
  if (recipe.lines.length >= RECIPE_LINES_MAX) {
    showToast('That’s as many ingredients as one recipe holds');
    return;
  }
  setLines([...recipe.lines, parseRecipeLine(text)]);
  input.value = '';
  haptics.tap();
  showRecipe();
  input.focus();
}

/** Checks what is typed and saves the recipe. Returns null, and says why, when something needs fixing. */
function saveTyped() {
  if ($('#recipeNewLine').value.trim()) addTypedLine(); // typed, but Add wasn't tapped yet
  const name = $('#recipeName').value.trim().slice(0, TEXT_MAX.recipeName);
  if (!name) {
    $('#recipeName').focus();
    showToast('Give the recipe a name');
    return null;
  }
  if (!isRecipeServings(typedServings())) {
    showToast('How many servings does it make?');
    return null;
  }
  recipe.makes = typedServings();
  const nutrients = servingNutrients();
  if (nutrients[KCAL] == null) {
    showToast('Add an ingredient first');
    return null;
  }
  if (!areNutrientsWithinLimits(nutrients)) {
    showToast('That’s a lot of food. Check the amounts.');
    return null;
  }
  const food = saveRecipe(name, nutrients);
  askForPersistentStorage();
  haptics.success();
  return food;
}
