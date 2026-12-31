/**
 * One ingredient of a recipe: another food, or another amount.
 * @module screens/recipe/ingredient-sheet
 */
import { $, escapeHtml, onEnter } from '../../core/dom.js';
import { isWithinLimit, TEXT_MAX } from '../../core/limits.js';
import { formatNumber, parseNumber } from '../../core/numbers.js';
import {
  areNutrientsWithinLimits,
  calorieFreeNutrients,
  KCAL,
  unknownNutrients,
} from '../../core/nutrients.js';
import { searchFoods } from '../../domain/food-search.js';
import { findFood, formatAmount } from '../../domain/foods.js';
import { withoutPreparationWords } from '../../domain/ingredient-food.js';
import { parseRecipeLine, unitsForLine } from '../../domain/recipe-line.js';
import { bigNumberInput, selectOnFocus } from '../../ui/controls.js';
import { render } from '../../ui/router.js';
import { isSheetOpen, openSheet } from '../../ui/sheet.js';
import { haptics } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { editableNumber } from '../log/portion-html.js';
import { recipe, setLines } from './draft.js';

/** @typedef {import('../../state/model.js').RecipeLine} RecipeLine */
/** @typedef {import('../../domain/foods.js').Food} Food */
/** @typedef {import('../../domain/foods.js').Unit} Unit */

/** How many foods are offered before the person searches, and after. */
const SUGGESTIONS_MAX = 4;
const RESULTS_MAX = 12;

const NOT_FOUND =
  '<p class="muted">This one isn’t in the food list by that name. Search for something close.</p>';
const NO_CALORIES = '<p class="muted">Next to no calories, so it counts as zero.</p>';

/**
 * Opens a line of the recipe.
 * @param {number} index
 * @param {{ back: () => void }} options
 */
export function openIngredient(index, { back }) {
  const original = recipe.lines[index];
  if (original) new IngredientSheet(index, original, back).open();
}

/** One open sheet: the ingredient, the food and amount picked for it so far, and what its buttons do with them. */
class IngredientSheet {
  /**
   * @param {number} index
   * @param {RecipeLine} line
   * @param {() => void} back
   */
  constructor(index, line, back) {
    this.index = index;
    this.original = line;
    /** The line as it is now. The recipe gets it with Done. */
    this.line = line;
    this.back = back;
    this.isAmountTyped = false;
    /**
     * The foods in the list, in order.
     * @type {ReturnType<typeof searchFoods>['hits']}
     */
    this.hits = [];
  }

  /** Shows the sheet and makes it work. */
  open() {
    const { line, back } = this;
    openSheet(
      'Ingredient',
      `<p class="lead">${escapeHtml(line.text)}</p><div class="stack" id="lineFood"></div>
      <div class="stack">
        <p class="eyebrow">${line.key ? 'Not the right food?' : 'Choose a food'}</p>
        <input id="lineSearch" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" placeholder="Search foods" aria-label="Search foods">
        <div class="options" id="lineFoods"></div>
      </div>
      <button type="button" class="btn primary" id="lineDone">Done</button>
      <div class="two-columns"><button type="button" class="btn plain" id="lineAsZero">Count as zero</button><button type="button" class="btn plain" id="lineDelete">Remove</button></div>`,
      { back, onClose: render },
    );
    this.showFood();
    this.showList();

    const search = $('#lineSearch');
    if (!line.key && line.ask) search.focus();
    search.addEventListener('input', () => this.showList());
    onEnter(search, () => search.blur()); // puts the keyboard away
    $('#lineFoods').addEventListener('click', (event) => {
      const button = event.target.closest('[data-hit]');
      if (button) this.chooseFood(this.hits[Number(button.dataset.hit)].key);
    });
    $('#lineDone').addEventListener('click', () => this.finish());
    $('#lineAsZero').addEventListener('click', () => this.countAsZero());
    $('#lineDelete').addEventListener('click', () => this.remove());
  }

  /* ---------- the food and its amount ---------- */

  /** Shows the food this line counts as, with its amount, or that there is none. */
  showFood() {
    const { line } = this;
    const box = $('#lineFood');
    const food = line.key && findFood(line.key);
    if (!food) {
      box.innerHTML = line.ask ? NOT_FOUND : NO_CALORIES;
      return;
    }
    const units = unitsForLine(food, line);
    let unitIndex = Math.max(
      0,
      units.findIndex(({ label }) => label === line.unit),
    );
    const options = units.map(({ label }, position) => {
      const selected = position === unitIndex ? ' selected' : '';
      return `<option value="${position}"${selected}>${escapeHtml(label)}</option>`;
    });
    box.innerHTML = `<p><b>${escapeHtml(food.name)}</b></p>
      <div class="amount-row">${bigNumberInput('lineAmount', 'Amount', editableNumber(line.q))}<select id="lineUnit" aria-label="Measure">${options.join('')}</select></div>
      <p class="muted center" id="lineSum" aria-live="polite"></p>`;
    this.showSummary();

    const input = $('#lineAmount');
    /** Takes the amount over from the field and the unit list. */
    const readAmount = () => this.setAmount(food, parseNumber(input.value), units[unitIndex]);
    input.addEventListener('input', readAmount);
    selectOnFocus(input);
    $('#lineUnit').addEventListener('change', (event) => {
      unitIndex = Number(event.target.value);
      readAmount();
    });
  }

  /**
   * Works the line out again for an amount. One that can't be saved leaves the line without calories.
   * @param {Food} food
   * @param {number | null} quantity
   * @param {Unit} unit
   */
  setAmount(food, quantity, unit) {
    const nutrients = isWithinLimit(quantity, 'q') ? food.nutrientsFor(quantity, unit) : null;
    if (nutrients && areNutrientsWithinLimits(nutrients)) {
      this.isAmountTyped = true;
      this.line = {
        ...this.line,
        q: quantity,
        unit: unit.label,
        ug: unit.ug ?? null,
        n: nutrients,
      };
    } else {
      this.line = { ...this.line, n: unknownNutrients() };
    }
    this.showSummary();
  }

  /** Shows what the amount comes to. */
  showSummary() {
    const { n, q, ug } = this.line;
    const grams = ug ? ` · ${formatNumber(q * ug)} g` : '';
    $('#lineSum').textContent =
      n[KCAL] == null ? 'Type an amount' : `${formatNumber(n[KCAL])} cal${grams}`;
  }

  /* ---------- choosing another food ---------- */

  /** Lists other foods the line could mean, found by its own words until something is typed. */
  showList() {
    const { line } = this;
    const typed = $('#lineSearch').value.trim();
    const query = typed || withoutPreparationWords(line.said) || line.said || line.text;
    const { hits } = searchFoods(query, typed ? RESULTS_MAX : SUGGESTIONS_MAX);
    const thisRecipe = 'c:' + recipe.id;
    this.hits = hits.filter(({ key }) => key !== line.key && key !== thisRecipe);
    const buttons = this.hits.map(
      ({ name }, position) =>
        `<button type="button" data-hit="${position}">${escapeHtml(name)}</button>`,
    );
    const nothing = typed ? `<p class="muted">Nothing called “${escapeHtml(typed)}”.</p>` : '';
    $('#lineFoods').innerHTML = buttons.join('') || nothing;
  }

  /**
   * Reads the line again as another food, so its amount fits that food.
   * @param {string} key
   */
  chooseFood(key) {
    this.line = parseRecipeLine(this.original.text, key);
    this.isAmountTyped = false;
    haptics.tap();
    $('#lineSearch').value = '';
    this.showFood();
    this.showList();
    $('#sheetBody').scrollTop = 0;
  }

  /* ---------- the ways out ---------- */

  /**
   * Puts the finished line in the recipe and goes back to it.
   * @param {RecipeLine} line
   */
  putInRecipe(line) {
    setLines(recipe.lines.map((other, index) => (index === this.index ? line : other)));
    haptics.tap();
    this.back();
  }

  /** Keeps the line as it is now. A food without an amount has to get one first. */
  finish() {
    const { line } = this;
    if (!line.key) {
      this.back();
      return;
    }
    if (line.n[KCAL] == null) {
      showToast('Enter an amount, like 1 or 1.5');
      return;
    }
    this.putInRecipe({ ...line, text: this.isAmountTyped ? textOf(line) : line.text, ask: '' });
  }

  /** Keeps the line with no calories, for things like water or a bay leaf. */
  countAsZero() {
    this.putInRecipe({
      ...this.original,
      key: '',
      q: 1,
      unit: '',
      ug: null,
      n: calorieFreeNutrients(),
      ask: '',
      mine: false,
    });
  }

  /** Takes the line out of the recipe, with an Undo that puts it back in its place. */
  remove() {
    const { index, original, back } = this;
    const openedRecipe = recipe;
    setLines(recipe.lines.filter((line) => line !== original));
    haptics.tap();
    back();
    showToast('Removed', () => {
      if (recipe !== openedRecipe) return; // another recipe was opened since
      setLines([...recipe.lines.slice(0, index), original, ...recipe.lines.slice(index)]);
      if (isSheetOpen()) back();
      showToast('Put back');
    });
  }
}

/**
 * A line written again with its new amount, so going back to the text keeps the change.
 * @param {RecipeLine} line
 */
function textOf(line) {
  const sizes = ['whole', 'small', 'medium', 'large'];
  let unit = line.unit.replace(/[,(].*$/, '').trim(); // "cup, chopped" is a cup
  if (sizes.includes(line.unit)) unit = line.unit === 'whole' ? '' : line.unit;
  const amount = formatAmount(line.q, unit) || formatNumber(line.q, 2);
  const food = line.said || findFood(line.key)?.name || '';
  return `${amount} ${food}`.slice(0, TEXT_MAX.recipeLine);
}
