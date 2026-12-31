/**
 * The recipe on screen. A new one is kept as it is typed, so a look at the web page it comes from loses nothing.
 * @module screens/recipe/draft
 */
import { MEAL_ITEMS_MAX, TEXT_MAX } from '../../core/limits.js';
import { scaleNutrients, sumNutrients } from '../../core/nutrients.js';
import { newId } from '../../core/objects.js';
import { tidyLine } from '../../domain/ingredient-amount.js';
import { parseRecipeLine } from '../../domain/recipe-line.js';
import { parseRecipeText } from '../../domain/recipe-text.js';
import { save, state } from '../../state/store.js';

/** @typedef {import('../../state/model.js').RecipeLine} RecipeLine */
/** @typedef {import('../../core/nutrients.js').Nutrients} Nutrients */

/**
 * @typedef {object} OpenRecipe
 * A recipe being made or changed.
 * @property {string} id `''` while it is new
 * @property {string} name
 * @property {number} makes servings
 * @property {string} text as typed
 * @property {RecipeLine[] | null} lines null until the text has been read
 * @property {boolean} [fresh] true while nobody has set the servings
 * @property {number} [leftOut] how many lines looked like cooking steps
 */

/** What a recipe makes until the person says otherwise. */
const USUAL_SERVINGS = 4;

/** While typing, the draft is saved this long after the last key. */
const TYPING_PAUSE_MS = 700;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let typingTimer;

/** Saves the draft at once, in place of the save that waits for a pause in typing. */
function saveNow() {
  clearTimeout(typingTimer);
  save();
}

/** Saves once the typing stops for a moment, and not at every letter. */
function saveAfterTyping() {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(save, TYPING_PAUSE_MS);
}

/**
 * A recipe with nothing in it.
 * @returns {OpenRecipe}
 */
const blankRecipe = () => ({
  id: '',
  name: '',
  makes: USUAL_SERVINGS,
  text: '',
  lines: null,
  fresh: true,
});

/**
 * The recipe that the recipe sheets work on.
 * @type {OpenRecipe}
 */
export let recipe = blankRecipe();

/**
 * Starts with a saved recipe, or else with the draft, or else with an empty one.
 * @param {string} id
 */
export function startRecipe(id) {
  const saved = id && state.foods.find((food) => food.id === id);
  if (saved?.recipe) {
    const { makes, lines } = saved.recipe;
    recipe = { id, name: saved.name, makes, text: '', lines: lines.map((line) => ({ ...line })) };
  } else if (state.draft) {
    recipe = { id: '', ...state.draft };
  } else {
    recipe = blankRecipe();
  }
}

/** Throws the draft away. Returns what it was. */
export function clearDraft() {
  const { draft } = state;
  recipe = blankRecipe();
  state.draft = null;
  save();
  return draft;
}

/**
 * Keeps a new recipe as it is now. A saved one only changes when the person taps Save.
 * @param {{ isTyping?: boolean }} [options] while typing it waits a little
 */
export function keepDraft({ isTyping = false } = {}) {
  if (recipe.id) return;
  const { name, makes, text, lines, fresh } = recipe;
  const hasSomething = text.trim() || lines;
  state.draft = hasSomething ? { name, makes, text, lines, fresh: Boolean(fresh) } : null;
  if (isTyping) saveAfterTyping();
  else saveNow();
}

/**
 * Sets how many servings it makes.
 * @param {number} makes
 */
export function setServings(makes) {
  recipe.makes = makes;
  recipe.fresh = false;
}

/**
 * Takes the text as typed.
 * @param {string} text
 */
export function setRecipeText(text) {
  recipe.text = text.slice(0, TEXT_MAX.recipeText);
}

/**
 * Reads the text into lines. A line that was there before keeps what the person chose for it.
 * @param {string} text
 * @returns {boolean} false when there is no ingredient in it
 */
export function readRecipeText(text) {
  const { name, makes, lines, leftOut } = parseRecipeText(text);
  if (!lines.length) return false;
  const known = recipe.lines || [];
  setRecipeText(text);
  recipe.lines = lines.map(
    (line) => known.find((other) => other.text === tidyLine(line)) || parseRecipeLine(line),
  );
  recipe.leftOut = leftOut.length;
  if (name) recipe.name = name;
  if (makes) setServings(makes);
  keepDraft();
  return true;
}

/** Puts the lines back into text, to change them there. */
export function linesToText() {
  recipe.text = recipe.lines.map(({ text }) => text).join('\n');
  recipe.leftOut = 0;
  keepDraft();
}

/** The nutrients of one serving. */
export const servingNutrients = () =>
  scaleNutrients(sumNutrients(recipe.lines.map(({ n }) => n)), 1 / recipe.makes);

/**
 * Saves the recipe with the person's own foods.
 * @param {string} name
 * @param {Nutrients} nutrients
 * @returns {import('../../state/model.js').OwnFood}
 */
export function saveRecipe(name, nutrients) {
  const counted = recipe.lines.filter(({ key }) => key);
  /** @type {import('../../state/model.js').OwnFood} */
  const food = {
    id: recipe.id || newId(),
    kind: 'meal',
    name,
    serving: '1 serving',
    g: null,
    n: nutrients,
    items: counted
      .map(({ said, text }) => (said || text).slice(0, TEXT_MAX.foodName))
      .slice(0, MEAL_ITEMS_MAX),
    code: '',
    src: '',
    recipe: { makes: recipe.makes, lines: recipe.lines },
  };
  if (recipe.id) {
    state.foods = state.foods.map((other) => (other.id === food.id ? food : other));
  } else {
    state.foods.push(food);
    state.draft = null;
  }
  saveNow();
  return food;
}
