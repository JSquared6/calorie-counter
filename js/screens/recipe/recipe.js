/**
 * Recipes: paste or type the ingredients, look over what was understood, and the calories in a serving are worked out. A
 * recipe is kept with the favorites, with its lines.
 *
 * There are three sheets, and this file says how they lead to each other: the text, the review, and one ingredient.
 * @module screens/recipe/recipe
 */
import { $ } from '../../core/dom.js';
import { recipe, startRecipe } from './draft.js';
import { openIngredient } from './ingredient-sheet.js';
import { openRecipeReview } from './review-sheet.js';
import { openRecipeText } from './text-sheet.js';

/**
 * @typedef {object} RecipeSteps
 * The ways from one sheet to another.
 * @property {() => void} toText to the pasted text
 * @property {(scrollTop?: number) => void} toReview to the list of ingredients
 * @property {(index: number, scrollTop: number) => void} toIngredient to one ingredient, to change it
 * @property {() => void} restart opens the draft as it was saved
 * @property {(key: string) => void} [onCreated] logs a new recipe that was just saved
 */

/**
 * Opens a recipe.
 * @param {object} [options]
 * @param {string} [options.id] a saved recipe. Left out, it is a new one, or the draft of one.
 * @param {(key: string) => void} [options.onCreated] logs the recipe, for "Save and log"
 */
export function openRecipe({ id, onCreated } = {}) {
  startRecipe(id);
  /** @type {RecipeSteps} */
  const steps = {
    toText: () => openRecipeText(steps),
    /**
     * Shows the ingredients, scrolled to where the person was.
     * @param {number} [scrollTop]
     */
    toReview(scrollTop = 0) {
      openRecipeReview(steps);
      $('#sheetBody').scrollTop = scrollTop;
    },
    toIngredient: (index, scrollTop) =>
      openIngredient(index, { back: () => steps.toReview(scrollTop) }),
    restart: () => openRecipe({ onCreated }),
    onCreated,
  };
  if (recipe.lines) steps.toReview();
  else steps.toText();
}
