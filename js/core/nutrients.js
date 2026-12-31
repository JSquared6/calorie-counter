/**
 * Nutrient lists. A food's numbers are always a list of eight in the order of {@link NUTRIENTS}, and an unknown
 * number is `null`, never 0.
 * @module core/nutrients
 */
import { isWithinLimit } from './limits.js';
import { roundTo2 } from './numbers.js';

/**
 * @typedef {readonly (number | null)[]} Nutrients
 * Eight numbers in the order of {@link NUTRIENTS}: calories, five in grams, saturated fat in grams, sodium in mg.
 * Null means unknown.
 */

/** The order of every nutrient list: calories, then grams, then sodium in milligrams. */
export const NUTRIENTS = ['kcal', 'p', 'c', 'f', 'fib', 'sug', 'sat', 'na'];

/** Where each nutrient sits in a list. */
export const KCAL = 0;
/** Grams of protein. */
export const PROTEIN = 1;
/** Grams of carbohydrates. */
export const CARBS = 2;
/** Grams of fat. */
export const FAT = 3;
/** Grams of fibre. */
export const FIBRE = 4;
/** Grams of sugar. */
export const SUGAR = 5;
/** Grams of saturated fat. */
export const SATURATED_FAT = 6;
/** Milligrams of sodium: the only one that isn’t in grams. */
export const SODIUM = 7;

/** Energy in one gram of each. */
export const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 };

/**
 * The entry of `LIMITS` that applies to the nutrient at a position.
 * @param {number} index
 */
export function limitOfNutrient(index) {
  if (index === KCAL) return 'kcal';
  return index === SODIUM ? 'na' : 'g';
}

/**
 * A list with nothing known.
 * @returns {(number | null)[]}
 */
export const unknownNutrients = () => Array(NUTRIENTS.length).fill(null);

/** For things with next to no calories, such as salt: 0 calories, and the rest unknown. */
export const calorieFreeNutrients = () => NUTRIENTS.map((_, index) => (index === KCAL ? 0 : null));

/**
 * True when a list is within what a reload keeps. Anything bigger is a typo, so the app says so instead of losing it
 * later.
 * @param {Nutrients} nutrients
 */
export const areNutrientsWithinLimits = (nutrients) =>
  nutrients.every((value, index) => value == null || isWithinLimit(value, limitOfNutrient(index)));

/**
 * The same food, `factor` times as much of it.
 * @param {Nutrients} nutrients
 * @param {number} factor
 * @returns {Nutrients}
 */
export const scaleNutrients = (nutrients, factor) =>
  nutrients.map((value) => (value == null ? null : roundTo2(value * factor)));

/**
 * Adds up lists. A nutrient nobody logged stays null, so it shows a dash and never a false zero.
 * @param {Nutrients[]} lists
 * @returns {Nutrients}
 */
export function sumNutrients(lists) {
  const total = unknownNutrients();
  for (const nutrients of lists) {
    nutrients.forEach((value, index) => {
      if (value != null) total[index] = (total[index] || 0) + value;
    });
  }
  return total.map(roundTo2);
}

/**
 * The calories that protein, carbs and fat add up to, counting unknown ones as none.
 * @param {Nutrients} nutrients
 */
export const energyFromMacros = (nutrients) =>
  (nutrients[PROTEIN] || 0) * KCAL_PER_GRAM.protein +
  (nutrients[CARBS] || 0) * KCAL_PER_GRAM.carbs +
  (nutrients[FAT] || 0) * KCAL_PER_GRAM.fat;
