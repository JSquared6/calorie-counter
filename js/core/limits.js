/**
 * The smallest and largest values the app accepts. What is typed is checked against them before it is saved, and saved
 * data is checked against them when it is read back, so the two always agree.
 * @module core/limits
 */
import { isNumberBetween } from './numbers.js';

/** @typedef {[lowest: number, highest: number]} Range Both ends are allowed. */

/** Every limit as `[lowest, highest]`. Weights are in kg, lengths in cm and volumes in ml. */
export const LIMITS = /** @satisfies {Record<string, Range>} */ ({
  kg: [20, 400],
  cm: [90, 250],
  size: [10, 300],
  fat: [2, 70],
  kcal: [0, 20000],
  g: [0, 5000],
  na: [0, 100000],
  q: [0.01, 10000],
  ml: [0, 20000],
  waterGoal: [200, 5000],
  glass: [10, 2000],
});

/** The most that one unit or one serving can weigh, in grams. */
export const HEAVIEST_GRAMS = 5000;

/**
 * The weight of one unit of a food, in grams, as `[lowest, highest]`.
 * @type {Range}
 */
export const UNIT_GRAMS = [0.01, HEAVIEST_GRAMS];

/**
 * The weight of a serving read from a label. Less than a tenth of a gram is a mistake there.
 * @type {Range}
 */
export const SERVING_GRAMS = [0.1, HEAVIEST_GRAMS];

/**
 * The weight of one unit of a scanned product. Stricter than {@link UNIT_GRAMS}: a source that says a unit weighs less
 * than half a gram has nearly always got it wrong.
 * @type {Range}
 */
export const PRODUCT_UNIT_GRAMS = [0.5, HEAVIEST_GRAMS];

/**
 * How many servings a recipe can make, as `[lowest, highest]`.
 * @type {Range}
 */
export const RECIPE_SERVINGS = [0.5, 200];

/** The longest text kept in each kind of field, in characters. */
export const TEXT_MAX = {
  id: 40,
  personName: 40,
  foodName: 160,
  productName: 120,
  unit: 60,
  productUnit: 30,
  recipeName: 60,
  recipeLine: 200,
  recipeText: 21000, // 100 lines of 200, and their line breaks
};

/** The most ingredients one recipe holds. */
export const RECIPE_LINES_MAX = 100;

/** The most item names kept with a saved meal. */
export const MEAL_ITEMS_MAX = 60;

/**
 * True when a value is a number within one of the {@link LIMITS}.
 * @param {unknown} value
 * @param {keyof typeof LIMITS} limit
 * @returns {value is number}
 */
export const isWithinLimit = (value, limit) => isNumberBetween(value, ...LIMITS[limit]);

/**
 * True for a number of servings a recipe can make.
 * @param {unknown} value
 * @returns {value is number}
 */
export const isRecipeServings = (value) => isNumberBetween(value, ...RECIPE_SERVINGS);
