/**
 * Turning what a source says about a product into a record the app can trust, and settling what doesn't add up with
 * one number from the label.
 * @module core/product-facts
 */
import { PRODUCT_UNIT_GRAMS, TEXT_MAX } from './limits.js';
import { isNumber, isNumberBetween, roundTo4 } from './numbers.js';
import {
  areNutrientsWithinLimits,
  CARBS,
  energyFromMacros,
  FAT,
  FIBRE,
  KCAL,
  NUTRIENTS,
  PROTEIN,
  SODIUM,
} from './nutrients.js';
import { parseServingSize } from './serving-size.js';
import { toPlainText } from './text.js';

/** @typedef {import('./nutrients.js').Nutrients} Nutrients */
/** @typedef {import('../state/model.js').Product} Product */

const KILOJOULES_PER_KCAL = 4.184;

/* Limits on what 100 g of a food can hold. Beyond them it is a typing mistake. */
const MAX_KCAL_PER_100G = 950; // pure fat has about 900
const MAX_GRAMS_PER_100G = 101; // a little over 100 for rounding
const MAX_MACRO_GRAMS_PER_100G = 105;
const MAX_SODIUM_MG_PER_100G = 10000;

/** Below this, a drink such as diet soda has too few calories for any check to say much. */
const NEAR_ZERO_KCAL = 3;
const MAX_BELIEVABLE_SERVING_KCAL = 1500;

/**
 * How far apart two numbers are, as a ratio: 0 when equal, the same for double and for half.
 * @param {number} a
 * @param {number} b
 */
const ratioGap = (a, b) => Math.abs(Math.log(a / b));

/** Numbers this close, as a {@link ratioGap}, count as the same. About a third. */
const CLOSE_RATIO = 0.3;

/**
 * How far two numbers may differ, as a part of the second, and still be the same number on a label, or the same energy
 * worked out from protein, carbs and fat. Labels round.
 */
const SAME_LABEL_NUMBER = 0.04;
const SAME_ENERGY = 0.15;
/** Kilojoules this close to the calories are calories, typed into the wrong box. */
const SAME_TYPED_NUMBER = 0.03;

/**
 * True when `a` and `b` differ by less than a part of `b`: 0.1 is 10%.
 * @param {number} a
 * @param {number} b
 * @param {number} part
 */
const isWithin = (a, b, part) => Math.abs(a / b - 1) < part;

/** A serving between these weights is too close to 100 g to tell which of the two was meant. */
const NEAR_100G = { above: 67, below: 150 };

/** Calories and what adds up to them may be this far apart: at least so many, or this part of the higher one. */
const ENERGY_LEEWAY = { kcal: 30, part: 0.3 };
const FIBRE_KCAL_PER_GRAM = 2;

/**
 * Finds numbers that were typed for one serving as if they were for 100 g.
 *
 * People often copy a label that way. The source's kilojoules then disagree with its calories by just that much. When
 * they do, the calories are the label's, and so is each other number that adds up with them. Sodium is entered on its
 * own there, so it stays.
 * @param {Nutrients} nutrients as given, supposedly per 100 g
 * @param {number | null | undefined} kilojoules per 100 g
 * @param {number} servingGrams
 * @returns {Nutrients | null} the real numbers per 100 g, or null when nothing is wrong
 */
function fixPerServingNumbers(nutrients, kilojoules, servingGrams) {
  const kcal = nutrients[KCAL];
  if (!kcal || !(kilojoules > 0)) return null;
  const isNear100g = servingGrams > NEAR_100G.above && servingGrams < NEAR_100G.below;
  const isKcalInKilojouleBox = isWithin(kilojoules, kcal, SAME_TYPED_NUMBER);
  if (isNear100g || isKcalInKilojouleBox) return null;

  const kcalFromKilojoules = kilojoules / KILOJOULES_PER_KCAL;
  const disagreement = Math.log(kcalFromKilojoules / kcal);
  const expected = Math.log(100 / servingGrams);
  const isServingMistake =
    Math.abs(disagreement) >= CLOSE_RATIO && Math.abs(disagreement - expected) <= CLOSE_RATIO;
  if (!isServingMistake) return null;

  const energy = energyFromMacros(nutrients);
  const areMacrosPerServing =
    !energy || ratioGap(energy, kcal) <= ratioGap(energy, kcalFromKilojoules);
  return nutrients.map((value, index) => {
    const isPerServing = index === KCAL || (areMacrosPerServing && index !== SODIUM);
    return value != null && isPerServing ? (value * 100) / servingGrams : value;
  });
}

/**
 * True when the calories can't come from the protein, carbs and fat beside them, or there is more in the food than
 * its own weight.
 * @param {Nutrients} nutrients
 */
function areNumbersImpossible(nutrients) {
  const [kcal, protein, carbs, fat] = [KCAL, PROTEIN, CARBS, FAT].map((index) => nutrients[index]);
  if ((protein || 0) + (carbs || 0) + (fat || 0) > MAX_MACRO_GRAMS_PER_100G) return true;
  if (protein == null || carbs == null || fat == null) return false;
  // Labels may leave out the energy of fibre, so anything between with and without it is fine.
  const energy = energyFromMacros(nutrients);
  const energyWithoutFibre = energy - (nutrients[FIBRE] || 0) * FIBRE_KCAL_PER_GRAM;
  if (kcal < energy && kcal >= energyWithoutFibre) return false;
  const lowest = Math.min(energyWithoutFibre, kcal);
  const highest = Math.max(energy, kcal);
  return highest - lowest > Math.max(ENERGY_LEEWAY.kcal, highest * ENERGY_LEEWAY.part);
}

/**
 * `SWEET TEA` is a habit of data entry, not a name: it becomes `Sweet Tea`.
 * @param {string} name
 */
const calmCapitals = (name) =>
  /[a-z]/.test(name)
    ? name
    : name
        .toLowerCase()
        .replace(/(^|[\s(/&-])([a-z])/g, (_, before, letter) => before + letter.toUpperCase());

/**
 * `Sweet Tea, Pure Leaf`: the brand is added unless the name already has it.
 * @param {string} title
 * @param {string} brand
 */
function productName(title, brand) {
  if (!title || !brand || toPlainText(title).includes(toPlainText(brand))) {
    return calmCapitals(title || brand);
  }
  return `${calmCapitals(title)}, ${calmCapitals(brand)}`;
}

/**
 * @typedef {object} ProductSource
 * What a source says about a product.
 * @property {string} code barcode digits
 * @property {string} [name]
 * @property {string} [brand] one or more, separated by commas
 * @property {string} [serving] as written, such as `2 scoops (36 g)`
 * @property {number | null} [grams] the weight of a serving, when given on its own
 * @property {Nutrients} n per 100 g
 * @property {number | null} [kj] kilojoules per 100 g
 */

/**
 * Checks a product before anyone sees it. The record's `check` says what is still open: `size` when the source has no
 * serving size, `numbers` when they can't all be right. Logging it then asks for the one number that settles it, the
 * calories on the label.
 *
 * The app itself doesn't call this. `tools/build-barcodes.js` does, for every product in the list that ships with it.
 * @param {ProductSource} source
 * @returns {Product | null} null without a name and believable calories
 */
export function parseProduct(source) {
  const nutrients = NUTRIENTS.map((_, index) => {
    const value = source.n[index];
    return isNumber(value) && value >= 0 ? value : null;
  });
  if (nutrients[KCAL] == null && source.kj > 0) nutrients[KCAL] = source.kj / KILOJOULES_PER_KCAL;
  if (nutrients[KCAL] == null || nutrients[KCAL] > MAX_KCAL_PER_100G) return null;
  const grams = nutrients.slice(PROTEIN, SODIUM);
  if (grams.some((value) => value != null && value > MAX_GRAMS_PER_100G)) return null;
  // More than 10 g of sodium is a mix-up of grams and milligrams, common there: better unknown than wrong.
  if (nutrients[SODIUM] > MAX_SODIUM_MG_PER_100G) nutrients[SODIUM] = null;

  const title = String(source.name || '')
    .replace(/\s+/g, ' ')
    .trim();
  const brand = String(source.brand || '')
    .split(',')[0]
    .trim();
  if (!title && !brand) return null;

  const size = parseServingSize(source.serving, source.grams);
  const servingGrams = size ? size.gramsPerUnit * size.defaultUnits : null;
  const fixed = size && fixPerServingNumbers(nutrients, source.kj, servingGrams);
  const per100g = (fixed || nutrients).map(roundTo4);
  return {
    code: source.code,
    name: productName(title, brand).slice(0, TEXT_MAX.productName),
    ...(size || { unitName: 'serving', gramsPerUnit: 100, defaultUnits: 1 }),
    per100g,
    src: 'off',
    check: openQuestion(per100g, servingGrams),
  };
}

/**
 * What has to be settled from the label: `size`, `numbers`, or `''` for nothing.
 * @param {Nutrients} per100g
 * @param {number} servingGrams
 */
function openQuestion(per100g, servingGrams) {
  if (per100g[KCAL] < NEAR_ZERO_KCAL) return '';
  if (servingGrams == null) return 'size';
  const servingKcal = (per100g[KCAL] * servingGrams) / 100;
  const isWrong = areNumbersImpossible(per100g) || servingKcal > MAX_BELIEVABLE_SERVING_KCAL;
  return isWrong ? 'numbers' : '';
}

/**
 * Settles a product with the calories its label gives for one unit.
 *
 * With no serving size, the calories give the size: 140 on a label, of 28 per 100 g, is a 500 g bottle. With one,
 * either the numbers were typed for a serving instead of 100 g, or the calories alone are wrong, or the recipe has
 * changed.
 * @param {Product} product
 * @param {number | null} labelKcal calories in one unit
 * @param {string} [unitName]
 * @returns {Product | null} null when the calories can't settle it
 */
export function correctFromLabel(product, labelKcal, unitName = product.unitName) {
  const kcalPer100g = product.per100g[KCAL];
  if (!(labelKcal > 0) || !(kcalPer100g > 0)) return null;

  if (product.check === 'size') {
    const gramsPerUnit = Math.round((labelKcal / kcalPer100g) * 1000) / 10;
    if (!isNumberBetween(gramsPerUnit, ...PRODUCT_UNIT_GRAMS)) return null;
    return { ...product, unitName, gramsPerUnit, defaultUnits: 1, check: '' };
  }

  const realKcal = (labelKcal * 100) / product.gramsPerUnit;
  const energy = energyFromMacros(product.per100g);
  const wereTypedPerServing = isWithin(labelKcal, kcalPer100g, SAME_LABEL_NUMBER);
  const areOnlyCaloriesWrong =
    !wereTypedPerServing && energy > 0 && isWithin(energy, realKcal, SAME_ENERGY);
  const per100g = product.per100g
    .map((value, index) => {
      if (value == null) return null;
      if (index === KCAL) return realKcal;
      return areOnlyCaloriesWrong || index === SODIUM ? value : (value * realKcal) / kcalPer100g;
    })
    .map(roundTo4);
  return areNutrientsWithinLimits(per100g) ? { ...product, unitName, per100g, check: '' } : null;
}
