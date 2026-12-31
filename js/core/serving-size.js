/**
 * Reading serving sizes and weights the way labels, people and Open Food Facts write them.
 * @module core/serving-size
 */
import { SERVING_GRAMS } from './limits.js';
import { isNumberBetween, roundTo2 } from './numbers.js';
import { hasOwn } from './objects.js';

/** Grams in an ounce. */
export const GRAMS_PER_OUNCE = 28.3495;

/** Millilitres in a US fluid ounce. */
export const ML_PER_FLUID_OUNCE = 29.5735;

const GRAMS_PER_POUND_ON_LABELS = 453.6;

/** What one unit of a product can be called, as offered on the label form. */
export const COMMON_UNITS = [
  'serving',
  'bottle',
  'can',
  'bar',
  'scoop',
  'slice',
  'piece',
  'packet',
];

/** The kinds of thing a serving is counted in. */
const UNIT_WORDS = new Set(
  (
    'bottle can bar scoop slice piece cookie cracker chip pouch packet pack package bag container bowl stick egg ' +
    'tortilla bun bagel muffin link roll sandwich patty burger burrito waffle pancake pizza cake tray box carton ' +
    'meal wrap pretzel olive meatball ball square biscuit crisp gummy capsule tablet jar cube shell stalk fillet ' +
    'nugget wafer pie pastry taco doughnut cupcake brownie jug tub sachet cup tbsp tsp'
  ).split(' '),
);

/**
 * Other spellings of the unit words, typing mistakes included.
 * @type {Record<string, string>}
 */
const UNIT_SPELLINGS = {
  tablespoon: 'tbsp',
  tbs: 'tbsp',
  thsp: 'tbsp',
  tbsps: 'tbsp',
  teaspoon: 'tsp',
  tsps: 'tsp',
  pc: 'piece',
  pcs: 'piece',
  plece: 'piece',
  pleces: 'piece',
  cups: 'cup',
  patties: 'patty',
  pastries: 'pastry',
  gummies: 'gummy',
  pouches: 'pouch',
  boxes: 'box',
  sandwiches: 'sandwich',
  donut: 'doughnut',
  donuts: 'doughnut',
  pkg: 'package',
  envelope: 'packet',
};

/**
 * The unit a word stands for (`scoops` is `scoop`), or `''`.
 * @param {string} word
 */
function toUnitWord(word) {
  const spelled = hasOwn(UNIT_SPELLINGS, word) ? UNIT_SPELLINGS[word] : word;
  if (UNIT_WORDS.has(spelled)) return spelled;
  const single = spelled.replace(/s$/, '');
  return UNIT_WORDS.has(single) ? single : '';
}

/**
 * Grams in one of a written weight unit. A millilitre counts as a gram, as labels and Open Food Facts do.
 * @param {string} unit
 */
function gramsPerWrittenUnit(unit) {
  if (!unit || /^(g|gr|grm|gram|grams|ml|mlt)$/.test(unit)) return 1;
  if (/^lb/.test(unit)) return GRAMS_PER_POUND_ON_LABELS;
  if (unit === 'kg' || /^l/.test(unit)) return 1000; // kilograms and litres
  if (unit === 'cl') return 10;
  return /^fl|^oza/.test(unit) ? ML_PER_FLUID_OUNCE : GRAMS_PER_OUNCE;
}

const WEIGHT =
  /(\d+(?:[.,]\d+)?)\s*(kg|g|gr|grm|grams?|ml|mlt|cl|l|litres?|liters?|fl\.? ?oz|fluid ounces?|oza|oz|onz|ounces?|lbs?)?(?![a-z])/i;

/**
 * Reads the first weight in a text.
 * @param {unknown} text for example `500 ml`, `16.9 fl oz` or `1.1 oz`
 * @param {boolean} [allowBareNumber] also take a number alone, such as `32`, as grams
 * @returns {number | null} grams, to one decimal
 */
export function parseWeight(text, allowBareNumber = false) {
  let rest = String(text ?? '').toLowerCase();
  let match;
  while ((match = WEIGHT.exec(rest))) {
    const [written, digits, unit = ''] = match;
    const isWholeText = rest.trim() === written.trim();
    if (unit || (allowBareNumber && isWholeText)) {
      const amount = Number(digits.replace(',', '.'));
      return amount > 0 ? Math.round(amount * gramsPerWrittenUnit(unit) * 10) / 10 : null;
    }
    rest = rest.slice(match.index + written.length);
  }
  return null;
}

/**
 * Parts of a cup or spoon that labels write as decimals, and how people write them.
 * @type {[number, string][]}
 */
const FRACTIONS = [
  [0.25, '1/4'],
  [0.33, '1/3'],
  [0.5, '1/2'],
  [0.67, '2/3'],
  [0.75, '3/4'],
  [0.13, '1/8'],
];
const FRACTION_TOLERANCE = 0.012;

const MOST_UNITS_IN_A_SERVING = 100;
const LIGHTEST_UNIT_GRAMS = 0.05;

/** "100 g", or nothing at all: what a form fills in when nobody entered a serving size. */
const PLACEHOLDER_SERVING = /^(100(\.0+)?) ?(g|ml|gr|grams?)?$|^$/;
const SAME_WEIGHT_GRAMS = 0.01; // two weights closer than this are the same
const COUNT_AND_WORDS = /^(\d+(?:[.,]\d+)?|\d+ ?\/ ?\d+)? ?([a-z][a-z .,-]*)$/;

/**
 * @typedef {object} ServingSize
 * How a product is counted.
 * @property {string} unitName what one unit is called, such as `scoop` or `1/4 cup`
 * @property {number} gramsPerUnit
 * @property {number} defaultUnits how many units people usually have
 */

/**
 * The count at the front of a serving, `2` or `1/2`, as a number.
 * @param {string} text
 */
function parseCount(text) {
  const [top, bottom] = (text || '1').replace(',', '.').split('/').map(Number);
  return bottom ? top / bottom : top;
}

/**
 * Reads a serving size.
 *
 * - `2 scoops (36 g)` is a scoop of 18 g, usually 2
 * - `1 bottle (500 ml)` is a bottle of 500 g
 * - `0.25 cup (45 g)` is a `1/4 cup` of 45 g
 * @param {unknown} text
 * @param {number | null} [knownGrams] the weight, when the source gives it on its own
 * @returns {ServingSize | null} null without a weight, or with only the "100 g" a form fills in
 */
export function parseServingSize(text, knownGrams) {
  const serving = String(text ?? '')
    .toLowerCase()
    .replace(/["#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const inBrackets = /\(([^()]*)\)/.exec(serving)?.[1] ?? '';
  const grams = isNumberBetween(knownGrams, ...SERVING_GRAMS)
    ? knownGrams
    : parseWeight(inBrackets) || parseWeight(serving);
  if (!isNumberBetween(grams, ...SERVING_GRAMS)) return null;
  const isAbout100 = Math.abs(grams - 100) < SAME_WEIGHT_GRAMS;
  if (isAbout100 && PLACEHOLDER_SERVING.test(serving)) return null;

  const wholeServing = { unitName: 'serving', gramsPerUnit: roundTo2(grams), defaultUnits: 1 };
  for (const part of [serving.split('(')[0], inBrackets]) {
    const [, countText, words] = COUNT_AND_WORDS.exec(part.trim()) ?? [];
    const unitName = words
      ?.split(/[ .,-]+/)
      .map(toUnitWord)
      .find(Boolean);
    if (!unitName) continue;
    const count = parseCount(countText);
    const isBelievable =
      count > 0 && count <= MOST_UNITS_IN_A_SERVING && grams / count >= LIGHTEST_UNIT_GRAMS;
    if (!isBelievable) return wholeServing;
    if (Number.isInteger(count)) {
      const gramsPerUnit = Math.round((grams / count) * 1000) / 1000;
      return { unitName, gramsPerUnit, defaultUnits: count };
    }
    const fraction = FRACTIONS.find(([value]) => Math.abs(value - count) < FRACTION_TOLERANCE);
    return {
      unitName: `${fraction ? fraction[1] : roundTo2(count)} ${unitName}`,
      gramsPerUnit: roundTo2(grams),
      defaultUnits: 1,
    };
  }
  return wholeServing;
}

/**
 * The name for one unit of a product. Grams and ounces are always offered beside it, so it can't be called that.
 * @param {string} name
 */
export function cleanUnitName(name) {
  const trimmed = name.trim();
  return !trimmed || /^(g|gr|grams?|oz|ounces?|ml)$/i.test(trimmed) ? 'serving' : trimmed;
}
