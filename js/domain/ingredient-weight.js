/**
 * What one unit of an ingredient weighs: a teaspoon of flour, a can of beans, a medium onion.
 *
 * The answer comes from the ingredient table, or from the portions the food list gives. Where neither says, it is a
 * guess, and the line is marked for the person to check.
 * @module domain/ingredient-weight
 */
import { isWeightUnit } from './foods.js';
import { TEASPOONS_IN } from './ingredient-amount.js';
import { wordsOfIngredient } from './ingredient-food.js';

/** @typedef {import('./foods.js').Food} Food */
/** @typedef {import('./foods.js').Unit} Unit */
/** @typedef {import('./ingredient-amount.js').IngredientAmount} IngredientAmount */
/** @typedef {import('./ingredient-food.js').GroceryItem} GroceryItem */

/**
 * @typedef {{ grams: number, isKnown: boolean }} UnitWeight
 * What one unit of an ingredient weighs, and whether that is known or a guess.
 */

/**
 * A weight the lists give.
 * @param {number} grams
 */
const known = (grams) => ({ grams, isKnown: true });
/**
 * A usual weight. The line is then marked, so the person looks at it.
 * @param {number} grams
 */
const guess = (grams) => ({ grams, isKnown: false });

/* ---------- by the spoon or cup ---------- */

/** A portion that is a kitchen measure: `cup, shredded`, `half cup`, `2 tablespoons`. */
const SPOON_PORTION = /^(half|\d+(?:\.\d+)?)?\s*(cup|tbsp|tsp|fl oz|tablespoon|teaspoon)s?\b/;
/** @type {Record<string, string>} */
const LONG_NAMES = { tablespoon: 'tbsp', teaspoon: 'tsp' };

/** Portions that weigh something else than the ingredient as it goes into the pan. */
const OTHER_STATE = /yield|cooked|dry,|pureed|popped/;

/** How well a portion fits a line: the size counts most, then the same measure and each word they share. */
const FIT = { sameSize: 4, sameMeasure: 2, sharedWord: 2 };

/**
 * True for spoons, which measure out spices and oils, unlike cups.
 * @param {string} unit
 */
const isSmallSpoon = (unit) => unit === 'tsp' || unit === 'tbsp';

/**
 * Grams in a teaspoon of an ingredient, worked out from the portion that fits best: one of about the same size, whose
 * name shares words with the line.
 * @param {Food} food
 * @param {GroceryItem | null} item
 * @param {string} unit the measure asked for
 * @param {string[]} spoken the words of the line
 * @returns {number | null} null when nothing says
 */
export function gramsPerTeaspoon(food, item, unit, spoken) {
  let best = null;
  for (const portion of food.units) {
    const match = portion.label.match(SPOON_PORTION);
    if (!match || OTHER_STATE.test(portion.label)) continue;
    const [written, countText, name] = match;
    const count = countText === 'half' ? 0.5 : Number(countText) || 1;
    const measure = LONG_NAMES[name] || name;
    const isSameSize = isSmallSpoon(unit) === isSmallSpoon(measure);
    const sharedWords = wordsOfIngredient(portion.label.slice(written.length)).filter((word) =>
      spoken.includes(word),
    );
    const score =
      (isSameSize ? FIT.sameSize : 0) +
      (measure === unit ? FIT.sameMeasure : 0) +
      sharedWords.length * FIT.sharedWord;
    if (!best || score > best.score) {
      const grams = portion.ug / count / TEASPOONS_IN[measure];
      best = { score, grams, isCup: measure === 'cup' };
    }
  }
  const hasSpoonPortion = isSmallSpoon(unit) && best && !best.isCup;
  if (item?.gramsPerCup && !hasSpoonPortion) return item.gramsPerCup / TEASPOONS_IN.cup;
  return best ? best.grams : null;
}

/* ---------- by the piece or pack ---------- */

const USUAL_PACK_GRAMS = 400;
const USUAL_PIECE_GRAMS = 50;
const USUAL_BUNCH_GRAMS = 100;

const GARLIC = 'u:11215';
const GARLIC_HEAD_GRAMS = 40;

/**
 * What a piece weighs when neither the table nor the food list says.
 * @type {Record<string, number>}
 */
const TYPICAL_PIECE_GRAMS = {
  slice: 28,
  bunch: 100,
  head: 500,
  leaf: 5,
  sprig: 1,
  wedge: 30,
  loaf: 450,
};

/**
 * How much a small or a large one weighs, next to a medium one.
 * @type {Record<string, number>}
 */
const SIZE_FACTOR = { small: 0.7, large: 1.35 };

/** Pieces that are a part of one, or several of them, so the weight of one says nothing about them. */
const PART_OR_SEVERAL = /^(slice|piece|bunch|head|leaf|wedge|strip|cube|round)$/;

/** Something light enough to be sold by the bunch or the handful, such as a carrot or a green onion. */
const LIGHT_PIECE_GRAMS = 60;
const HEAVY_PIECE_GRAMS = 100;
const TINY_PIECE_GRAMS = 40;

const WEIGHT_OR_NUMBER_PORTION = /^\d*\.?\d* ?(?:oz|lb|fl)\b|yield|^\d/;

/**
 * The portions that are a thing: `medium`, `slice`, `can`.
 * @param {Food} food
 */
const wholePortions = (food) =>
  food.units.filter(
    ({ label }) =>
      !SPOON_PORTION.test(label) && !isWeightUnit(label) && !WEIGHT_OR_NUMBER_PORTION.test(label),
  );

/**
 * Makes a test for portions with a whole word in their name.
 * @param {string} word
 * @returns {(portion: Unit) => boolean}
 */
const hasWord = (word) => {
  const pattern = new RegExp(`\\b${word}\\b`);
  return ({ label }) => pattern.test(label);
};
/**
 * True for the portion that stands for one without a size.
 * @param {Unit} portion
 */
const isMedium = ({ label }) => /medium/.test(label);

/**
 * One can, bottle or package: from the grocery list, else from the portions of the food.
 * @param {GroceryItem | null} item
 * @param {IngredientAmount} amount
 * @param {Unit[]} portions
 * @returns {UnitWeight}
 */
function weighPack(item, amount, portions) {
  if (item?.gramsPerPack) return known(item.gramsPerPack);
  const portion =
    portions.find(hasWord(amount.unit)) ||
    portions.find(({ label }) => /\b(can|package|container|bottle)\b/.test(label));
  return portion ? known(portion.ug) : guess(USUAL_PACK_GRAMS);
}

/**
 * One slice, clove or stalk, by the size that was written if the food has a portion for it.
 * @param {GroceryItem | null} item
 * @param {IngredientAmount} amount
 * @param {Unit[]} portions
 * @param {number} sizeFactor
 * @returns {UnitWeight}
 */
function weighPiece(item, amount, portions, sizeFactor) {
  const sameKind = portions.filter(hasWord(amount.unit));
  const sameSize = amount.size && sameKind.find(hasWord(amount.size));
  if (sameSize) return known(sameSize.ug);
  const portion = sameKind.find(isMedium) || sameKind[0];
  if (portion) return known(portion.ug * sizeFactor);

  const gramsEach = item?.gramsEach;
  if (gramsEach) {
    const isWholeOne = !PART_OR_SEVERAL.test(amount.unit);
    const isBigOne = /^(head|bunch|loaf)$/.test(amount.unit) && gramsEach > HEAVY_PIECE_GRAMS;
    if (isWholeOne || isBigOne || gramsEach < LIGHT_PIECE_GRAMS) return known(gramsEach);
  }
  return guess(TYPICAL_PIECE_GRAMS[amount.unit] || gramsEach || USUAL_PIECE_GRAMS);
}

/**
 * One whole egg, onion or apple. The grocery list goes before the portions, except for a written size.
 * @param {GroceryItem | null} item
 * @param {IngredientAmount} amount
 * @param {Unit[]} portions
 * @param {number} sizeFactor
 * @param {string[]} spoken
 * @returns {UnitWeight}
 */
function weighWholeOne(item, amount, portions, sizeFactor, spoken) {
  const gramsEach = item?.gramsEach;
  const sameSize = amount.size && portions.find(hasWord(amount.size));
  if (sameSize && !(gramsEach && gramsEach < TINY_PIECE_GRAMS)) return known(sameSize.ug);
  if (gramsEach) return known(gramsEach * sizeFactor);
  const portion =
    portions.find(isMedium) ||
    portions.find(({ label }) => wordsOfIngredient(label).some((word) => spoken.includes(word))) ||
    portions.find(({ label }) => /^(fruit|piece|whole)\b/.test(label));
  return portion ? known(portion.ug * sizeFactor) : guess(portions[0]?.ug ?? 100);
}

/**
 * What one of an ingredient weighs: a pack, a piece, or a whole one.
 * @param {Food} food
 * @param {GroceryItem | null} item
 * @param {IngredientAmount} amount
 * @param {string[]} spoken the words of the line
 * @returns {UnitWeight}
 */
export function weighOne(food, item, amount, spoken) {
  const portions = wholePortions(food);
  const sizeFactor = SIZE_FACTOR[amount.size] || 1;
  if (amount.kind === 'pack') return weighPack(item, amount, portions);
  if (amount.unit === 'bunch' && item?.gramsEach < LIGHT_PIECE_GRAMS) {
    return known(USUAL_BUNCH_GRAMS);
  }
  if (item?.key === GARLIC && /^(head|bulb)$/.test(amount.unit)) return known(GARLIC_HEAD_GRAMS);
  if (amount.kind === 'piece') return weighPiece(item, amount, portions, sizeFactor);
  return weighWholeOne(item, amount, portions, sizeFactor, spoken);
}
