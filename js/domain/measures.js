/**
 * The units of recipes: weights, kitchen measures, packs and pieces, and how people write them.
 * @module domain/measures
 */
import { GRAMS_PER_OUNCE } from '../core/serving-size.js';

/**
 * Grams in one of each weight.
 * @type {Record<string, number>}
 */
export const GRAMS_IN = { g: 1, kg: 1000, mg: 0.001, oz: GRAMS_PER_OUNCE, lb: 453.6 };

/**
 * Teaspoons in one of each kitchen measure.
 * @type {Record<string, number>}
 */
export const TEASPOONS_IN = {
  tsp: 1,
  tbsp: 3,
  cup: 48,
  'fl oz': 6,
  pint: 96,
  quart: 192,
  gallon: 768,
  ml: 0.2,
  l: 200,
  dl: 20,
  pinch: 0.06,
  dash: 0.12,
  drizzle: 2,
  splash: 2,
  knob: 3,
  handful: 12,
};

/** How recipes write each measure. The first pattern that fits wins, so the longer names come first. */
const MEASURE_SPELLINGS = [
  ['fl oz', 'fl\\.? ?oz\\.?|fluid ounces?'],
  ['tbsp', 'tablespoons?|tbsps?\\.?|tbs\\.?|tbl\\.?'],
  ['tsp', 'teaspoons?|tsps?\\.?'],
  ['cup', 'cups?|c\\.?(?= )'],
  ['kg', 'kilograms?|kilos?|kgs?\\.?'],
  ['mg', 'mg'],
  ['g', 'grams?|gr?m?s?\\.?'],
  ['lb', 'pounds?|lbs?\\.?|#'],
  ['oz', 'ounces?|ozs?\\.?'],
  ['ml', 'millilit(?:er|re)s?|mls?\\.?'],
  ['dl', 'dls?'],
  ['l', 'lit(?:er|re)s?|l'],
  ['pint', 'pints?|pts?\\.?'],
  ['quart', 'quarts?|qts?\\.?'],
  ['gallon', 'gallons?|gals?\\.?'],
  ['pinch', 'pinch(?:es)?'],
  ['dash', 'dash(?:es)?'],
  ['drizzle', 'drizzle'],
  ['splash', 'splash'],
  ['knob', 'knob'],
  ['handful', 'handfuls?'],
].map(([unit, spellings]) => ({
  unit,
  pattern: new RegExp(`^(?:${spellings})(?![a-z])\\s*(?:of\\s+)?`),
}));

/**
 * The measure a text starts with, and what comes after it. Null when there is none.
 * @param {string} text
 */
export function takeMeasure(text) {
  for (const { unit, pattern } of MEASURE_SPELLINGS) {
    const match = text.match(pattern);
    if (match) return { unit, rest: text.slice(match[0].length) };
  }
  return null;
}

/**
 * A pattern for one of these words at the start of a text, with the space or the "of" behind it. The word is its first
 * group.
 * @param {string[]} spellings patterns, with `|` between them
 */
const startsWithOneOf = (spellings) =>
  new RegExp(`^(${spellings.join('|')})(?![a-z])\\s*(?:of\\s+)?`);

/** Things food is sold in. */
export const PACK = startsWithOneOf([
  'cans?|tins?|jars?|bottles?|tubes?|tubs?|containers?|cartons?|boxe?s?',
  'packages?|packets?|packs?|pkgs?\\.?|pks?\\.?',
  'bags?|sachets?|envelopes?|pouch(?:es)?|sleeves?|blocks?|logs?',
]);

/** Pieces that food is counted in. */
export const PIECE = startsWithOneOf([
  'cloves?|stalks?|ribs?|heads?|bunch(?:es)?|ears?|sprigs?|leaf|leaves|bulbs?', // of a plant
  'fillets?|filets?|rashers?|strips?|links?', // of meat or fish
  'slices?|sticks?|pieces?|sheets?|squares?|cubes?|wedges?|rounds?', // cut or shaped
  'lo(?:af|aves)|scoops?|balls?',
]);

/** @type {Record<string, string>} */
const IRREGULAR_SINGULARS = {
  leaves: 'leaf',
  loaves: 'loaf',
  bunches: 'bunch',
  boxes: 'box',
  pouches: 'pouch',
  filet: 'fillet',
  filets: 'fillet',
  rasher: 'slice',
  rashers: 'slice',
};

/**
 * One of a pack or a piece: `cans` is `can`, `leaves` is `leaf`.
 * @param {string} word
 */
export const toSingularUnit = (word) =>
  IRREGULAR_SINGULARS[word] || word.replace(/\.$/, '').replace(/s$/, '');
