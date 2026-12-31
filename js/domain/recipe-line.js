/**
 * Turning one line of a recipe into a food and an amount in grams. What the app isn't sure of is marked (`ask`), so the
 * person can check it. The food it picked is always on screen.
 * @module domain/recipe-line
 */
import { LIMITS, TEXT_MAX, UNIT_GRAMS } from '../core/limits.js';
import { clamp, roundTo2 } from '../core/numbers.js';
import {
  areNutrientsWithinLimits,
  calorieFreeNutrients,
  unknownNutrients,
} from '../core/nutrients.js';
import { findFood, GRAM, OUNCE, withoutRepeats } from './foods.js';
import { NUMBER, parseAmount, tidyLine } from './ingredient-amount.js';
import { groceryItemOf, matchIngredient, wordsOfIngredient } from './ingredient-food.js';
import { gramsPerTeaspoon, weighOne } from './ingredient-weight.js';
import { GRAMS_IN, TEASPOONS_IN } from './measures.js';

/** @typedef {import('../state/model.js').RecipeLine} RecipeLine */
/** @typedef {import('./foods.js').Food} Food */
/** @typedef {import('./foods.js').Unit} Unit */
/** @typedef {import('./ingredient-amount.js').IngredientAmount} IngredientAmount */
/** @typedef {import('./ingredient-food.js').GroceryItem} GroceryItem */

/** `Chicken, 2 lbs` or `butter 2 tbsp`: the amount comes last. */
const AMOUNT_AT_END = new RegExp(
  `^([^\\d(]+?)[\\s,:–—-]+(${NUMBER}(?:\\s*(?:-|to)\\s*\\d+)?\\s*` +
    '(?:cups?|c|tbsps?|tsps?|tablespoons?|teaspoons?|oz|ounces?|lbs?|pounds?|g|grams?|kg|ml|l|cans?|jars?|' +
    'packages?|packets?|bags?|box(?:es)?|cloves?|heads?|slices?|sticks?|bunch(?:es)?|stalks?)?\\.?)$',
  'i',
);
const STARTS_WITH_NUMBER = /^\W*[\d½¼¾]/;

/**
 * The line with its amount in front, wherever it was written.
 * @param {string} text
 */
function amountFirst(text) {
  const [, food, amount] = (!STARTS_WITH_NUMBER.test(text) && text.match(AMOUNT_AT_END)) || [];
  return food ? `${amount} ${food}` : text;
}

const GUESSED_GRAMS_PER_TEASPOON = 5; // that of water

/**
 * @typedef {object} MeasuredAmount
 * How much of a food a line means.
 * @property {number} quantity
 * @property {string} unit
 * @property {number | null} grams in one unit
 * @property {boolean} isSure
 */

/**
 * An amount that is simply a number of grams.
 * @param {number} grams
 * @returns {MeasuredAmount}
 */
const inGrams = (grams) => ({ quantity: grams, unit: 'g', grams: 1, isSure: true });

/**
 * A food of the person's own that has no weight can only be counted in its servings.
 * @param {Unit} usualUnit
 * @param {IngredientAmount} amount
 * @returns {MeasuredAmount}
 */
function measureInServings(usualUnit, { quantity, unit, kind }) {
  const saysServings = !kind || unit === 'serving';
  return {
    quantity: quantity ?? 1,
    unit: usualUnit.label,
    grams: null,
    isSure: saysServings && quantity != null,
  };
}

/**
 * The line gives the weight itself: `1 (14.5 oz) can`. The label of a can counts the liquid too.
 * @param {GroceryItem | null} item
 * @param {IngredientAmount} amount
 */
function measureWrittenWeight(item, { grams, unit, kind }) {
  const isDrained = kind === 'pack' && unit !== 'bag' && item?.drainedShare;
  return inGrams(isDrained ? grams * item.drainedShare : grams);
}

/**
 * An amount written as a weight. Milligrams become grams, because the app has no unit that small.
 * @param {IngredientAmount} amount
 */
function measureWeight({ quantity, unit }) {
  if (unit === 'mg') return inGrams(quantity / 1000);
  return { quantity, unit, grams: GRAMS_IN[unit], isSure: true };
}

/**
 * An amount in spoons or cups. Without a known weight it counts as heavy as water, and gets a check mark.
 * @param {Food} food
 * @param {GroceryItem | null} item
 * @param {IngredientAmount} amount
 * @param {string[]} spoken
 */
function measureSpoons(food, item, { quantity, unit }, spoken) {
  const grams = gramsPerTeaspoon(food, item, unit, spoken);
  return {
    quantity,
    unit,
    grams: (grams ?? GUESSED_GRAMS_PER_TEASPOON) * TEASPOONS_IN[unit],
    isSure: grams != null,
  };
}

/**
 * No amount at all: a tablespoon of anything that is spooned, one of anything else.
 * @param {Food} food
 * @param {GroceryItem | null} item
 * @param {IngredientAmount} amount
 * @param {string[]} spoken
 */
function guessAmount(food, item, amount, spoken) {
  const grams = gramsPerTeaspoon(food, item, 'tbsp', spoken);
  if (grams) return { quantity: 1, unit: 'tbsp', grams: grams * TEASPOONS_IN.tbsp, isSure: false };
  const one = weighOne(food, item, amount, spoken);
  return { quantity: 1, unit: 'whole', grams: one.grams, isSure: false };
}

/**
 * An amount counted in things: eggs, slices, cans.
 * @param {Food} food
 * @param {GroceryItem | null} item
 * @param {IngredientAmount} amount
 * @param {string[]} spoken
 */
function measurePieces(food, item, amount, spoken) {
  const { quantity, unit, kind, size } = amount;
  const usual = food.units[0];
  if (food.own) {
    const isSure = !kind || unit === usual.label;
    return { quantity, unit: unit || size || usual.label, grams: usual.ug, isSure };
  }
  const { grams, isKnown } = weighOne(food, item, amount, spoken);
  return { quantity, unit: unit || size || 'whole', grams, isSure: isKnown };
}

/**
 * Turns the amount of a line into a quantity of a unit with a known weight, by the first way that fits.
 * @param {Food} food
 * @param {GroceryItem | null} item
 * @param {IngredientAmount} amount
 * @param {string[]} spoken
 * @returns {MeasuredAmount}
 */
function measure(food, item, amount, spoken) {
  const usual = food.units[0];
  if (food.own && !usual.ug) return measureInServings(usual, amount);
  if (amount.grams) return measureWrittenWeight(item, amount);
  if (amount.kind === 'weight') return measureWeight(amount);
  if (amount.kind === 'spoon') return measureSpoons(food, item, amount, spoken);
  if (amount.quantity == null) return guessAmount(food, item, amount, spoken);
  return measurePieces(food, item, amount, spoken);
}

/**
 * Reads one line of a recipe.
 * @param {string} text
 * @param {string} [pickedKey] the food, when the person picked it
 * @returns {RecipeLine}
 */
export function parseRecipeLine(text, pickedKey) {
  const tidied = tidyLine(text).slice(0, TEXT_MAX.recipeLine);
  const amount = parseAmount(amountFirst(tidied));
  const match = matchIngredient(amount.food, amount);
  if (pickedKey) {
    Object.assign(match, {
      key: pickedKey,
      item: groceryItemOf(pickedKey),
      isSure: true,
      isPicked: true,
      isCalorieFree: false,
    });
  }
  /** @type {RecipeLine} */
  const line = {
    text: tidied,
    said: match.said,
    key: '',
    q: 1,
    unit: '',
    ug: null,
    n: unknownNutrients(),
    ask: 'food',
    mine: false,
  };
  const isBareSeasoning =
    match.item?.isSeasoning && amount.quantity == null && amount.grams == null;
  if (match.isCalorieFree || isBareSeasoning)
    return { ...line, n: calorieFreeNutrients(), ask: '' };
  const food = match.key && findFood(match.key);
  if (!food) return line;

  const measured = measure(food, match.item, amount, wordsOfIngredient(tidied));
  const quantity = clamp(roundTo2(measured.quantity), ...LIMITS.q);
  const grams =
    measured.grams == null ? null : clamp(Math.round(measured.grams * 1000) / 1000, ...UNIT_GRAMS);
  const nutrients = food.nutrientsFor(quantity, { label: measured.unit, ug: grams });
  if (!areNutrientsWithinLimits(nutrients)) return { ...line, key: match.key, ask: 'amount' };
  /** @type {RecipeLine['ask']} */
  let ask = '';
  if (!match.isSure) ask = 'food';
  else if (!measured.isSure) ask = 'amount';
  return {
    ...line,
    key: match.key,
    q: quantity,
    unit: measured.unit,
    ug: grams,
    n: nutrients,
    ask,
    mine: Boolean(match.isPicked),
  };
}

/**
 * The units offered for a line: the one it has, the food's own portions, then the kitchen measures that make sense for
 * it.
 * @param {import('./foods.js').Food} food
 * @param {RecipeLine} line
 * @returns {import('./foods.js').Unit[]}
 */
export function unitsForLine(food, line) {
  const present = line.unit && line.key === food.key ? [{ label: line.unit, ug: line.ug }] : [];
  const units = [...present, ...food.units];
  if (food.own && !food.units[0].ug) return withoutRepeats(units);
  const item = groceryItemOf(food.key);
  const spoken = wordsOfIngredient(line.text);
  for (const measureName of ['cup', 'tbsp', 'tsp']) {
    const grams = gramsPerTeaspoon(food, item, measureName, spoken);
    if (grams != null) {
      units.push({ label: measureName, ug: grams * TEASPOONS_IN[measureName] });
    }
  }
  return withoutRepeats([...units, GRAM, OUNCE, { label: 'lb', ug: GRAMS_IN.lb }]);
}
