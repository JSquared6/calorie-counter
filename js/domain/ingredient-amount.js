/**
 * Reading the amount at the front of a recipe line: `2 cups`, `1 (14.5 oz) can`, `2 x 400g tins`, `3 cloves`.
 *
 * {@link parseAmount} works from left to right. Each step takes off what it understood and passes on the rest, until
 * only the food is left.
 * @module domain/ingredient-amount
 */
import { parseNumber } from '../core/numbers.js';
import { hasOwn } from '../core/objects.js';
import { GRAMS_IN, PACK, PIECE, takeMeasure, TEASPOONS_IN, toSingularUnit } from './measures.js';

/* ---------- numbers ---------- */

/** A number as recipes write it: `1 1/2`, `1/2`, `1,200`, `1.5` or `2`. For use inside other patterns. */
export const NUMBER = '(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d{1,3}(?:,\\d{3})+|\\d*[.,]\\d+|\\d+)';

const WEIGHT_WORDS = 'fl\\.? ?oz\\.?|fluid ounces?|ounces?|oz\\.?|grams?|g|ml|kg|pounds?|lbs?\\.?';

/** @type {Record<string, number>} */
const NUMBER_WORDS = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  eight: 8,
  ten: 10,
  twelve: 12,
  dozen: 12,
  'a dozen': 12,
  'half a': 0.5,
  'half an': 0.5,
  'a half': 0.5,
  'a couple': 2,
  'a couple of': 2,
  'a few': 3,
};

/**
 * `1 1/2` as 1.5.
 * @param {string} text
 */
function toNumber(text) {
  const [, whole, top, bottom] = text.trim().match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/) ?? [];
  if (!top) return parseNumber(text);
  return (Number(whole) || 0) + (Number(bottom) ? Number(top) / Number(bottom) : 0);
}

/** @type {Record<string, string>} */
const FRACTION_CHARACTERS = {
  '½': '1/2',
  '⅓': '1/3',
  '⅔': '2/3',
  '¼': '1/4',
  '¾': '3/4',
  '⅕': '1/5',
  '⅖': '2/5',
  '⅗': '3/5',
  '⅘': '4/5',
  '⅙': '1/6',
  '⅚': '5/6',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8',
};

/**
 * A line with plain characters only: fractions written out, no invisible characters, single spaces.
 * @param {string} text
 */
export const tidyLine = (text) =>
  String(text)
    .replace(
      /(\d)?\s?([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])\s*/g,
      (_, digit, fraction) => `${digit ? digit + ' ' : ' '}${FRACTION_CHARACTERS[fraction]} `,
    )
    .normalize('NFKC')
    .replace(/⁄/g, '/')
    .replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/* ---------- reading a line, step by step ---------- */

/**
 * @typedef {object} IngredientAmount
 * An amount that was read.
 * @property {number | null} quantity null when the line gives none
 * @property {string} unit such as `cup`, `can` or `clove`, or `''`
 * @property {string} kind what sort of unit it is; `spoon` is any kitchen measure
 * @property {number | null} grams the weight of it all, when the line itself gives one
 * @property {'small' | 'medium' | 'large' | ''} size
 * @property {string} food what is left of the line
 */

/**
 * The grams written in a text, such as `14.5 oz`. The middle of a range. Null without a weight.
 * @param {string} text
 */
function gramsWrittenIn(text) {
  const match = text.match(
    new RegExp(`(${NUMBER})\\s*-?\\s*(kilograms?|kgs?|grams?|g|ounces?|oz|pounds?|lbs?)\\b`),
  );
  const unit = match && takeMeasure(match[2])?.unit;
  if (!unit || !GRAMS_IN[unit]) return null;
  const rangeStart = text.slice(0, match.index).match(new RegExp(`(${NUMBER})\\s*(?:-|to)\\s*$`));
  const amount = rangeStart
    ? (toNumber(rangeStart[1]) + toNumber(match[1])) / 2
    : toNumber(match[1]);
  return amount * GRAMS_IN[unit];
}

/**
 * Bullets taken off, ranges and shorthand (`2 T sugar`, `1 t salt`) written out, in lower case.
 * @param {string} line
 */
const normalizeLine = (line) =>
  tidyLine(line)
    .replace(/^[^\p{L}\p{N}(.]+/u, '')
    .replace(/^\.(?!\d)/, '')
    .replace(/(\d)\s*-\s*(\d+\/\d+)/, '$1 $2')
    .replace(/(\d)\s*[–—]\s*(\d)/g, '$1-$2')
    .replace(/^(\d*\s*\d*\/?\d*\s*)T(?:bs)?\.? (?=[a-zA-Z])/, '$1tbsp ')
    .replace(/^(\d[\d\s/.]*)t\.? (?=[a-zA-Z])/, '$1tsp ')
    .toLowerCase();

const JUICE_OR_ZEST = /^(?:the )?(juice|zest)(?: and (?:juice|zest))?(?: (?:of|from))? (.*)$/;

/**
 * `juice of 2 lemons` is 2 of `lemon juice`.
 * @param {string} text
 */
function parseJuiceOf(text) {
  const [, , fruit] = text.match(JUICE_OR_ZEST) ?? [];
  if (fruit == null) return null;
  const amount = parseAmount(fruit);
  const wordsBefore = text.slice(0, text.length - fruit.length);
  const part = wordsBefore.includes('juice') ? 'juice' : 'zest';
  return {
    ...amount,
    quantity: amount.quantity ?? 1,
    food: `${amount.food.replace(/s$/, '')} ${part}`,
  };
}

const VAGUE_START =
  /^(?:about|approximately|approx\.?|around|scant|heaping|generous|a generous|a good|a scant|a heaping|up to)\s+/;
const VAGUE_BEFORE_UNIT = /^(?:heaping|scant|level|rounded|packed|generous|generously)\s+/;

/** One number or a range, but not `2% milk`, and not `2-15 oz cans`, where the second number is a weight. */
const COUNT_OR_RANGE = new RegExp(
  `^(${NUMBER})(?!\\s*%)` +
    `(?:\\s*(?:-|to|or)\\s*(${NUMBER})(?!\\s*%)` +
    `(?!\\s*-?\\s*(?:oz|ounce|lb|pound|g\\b|inch)[^a-z]*(?:can|jar|pack|pkg|tin|box|bag)))?\\s*`,
);
/** The longest first, so `a couple of` isn't read as `a`. */
const COUNT_IN_WORDS = new RegExp(
  `^(${Object.keys(NUMBER_WORDS)
    .sort((a, b) => b.length - a.length)
    .join('|')})\\s+`,
);
const VAGUE_BEFORE_PINCH =
  /^(?:generous|good|heaping|small|large|big)\s+(?=pinch|handful|splash|drizzle|knob|dash)/;
const STARTS_WITH_PINCH = /^(?:pinch|dash|handful|splash|drizzle|knob)\b/;

/**
 * Takes the count off the front. A range counts as its middle.
 * @param {string} text
 */
function takeQuantity(text) {
  const digits = text.match(COUNT_OR_RANGE);
  if (digits) {
    const from = toNumber(digits[1]);
    const to = digits[2] ? toNumber(digits[2]) : null;
    const quantity = to != null && to > from ? (from + to) / 2 : from;
    return { quantity, rest: text.slice(digits[0].length) };
  }
  const words = /^half (?:and|&) half/.test(text) ? null : text.match(COUNT_IN_WORDS);
  if (words) {
    const rest = text.slice(words[0].length).replace(VAGUE_BEFORE_PINCH, '');
    return { quantity: NUMBER_WORDS[words[1]], rest };
  }
  return { quantity: null, rest: text };
}

/** `2 inch piece ginger` is measured as a knob of it. */
const LENGTH_OF_ROOT =
  /^[- ]?(?:inch|in\.?|")[- ](?:long )?(?:piece|knob|chunk|slice)s?\s+(?:of\s+)?(?=.*ginger|.*turmeric|.*galangal)/;

/** What can stand between the count and the weight of each: `2 x `, `1 (about `. */
const BEFORE_WEIGHT = '(?:x\\s*|×\\s*)?\\(?\\s*(?:about\\s+)?';
/** One weight or a range: `15-ounce`, `8 to 10 oz`. */
const WRITTEN_WEIGHT = `${NUMBER}\\s*-?\\s*(?:to\\s*${NUMBER}\\s*)?(?:${WEIGHT_WORDS})`;
/** The same weight again, or a remark: `14 oz/400 g`, `400 g, drained`, `14 oz (400 g)`. */
const AFTER_WEIGHT = '(?:\\s*\\/[^)]*|\\s*,[^)]*|\\s*\\([^)]*\\))?\\s*\\)?[\\s-]*';

/** A weight for each one, before the word for the pack: `2 x 400 g tins`, `1 (15-ounce) can`, `one 8 oz package`. */
const WEIGHT_OF_EACH = new RegExp(`^${BEFORE_WEIGHT}(${WRITTEN_WEIGHT})${AFTER_WEIGHT}(?=[a-z])`);
const SOLD_BY_THE_PIECE = /\b(?:steaks?|breasts?|chops?|fillets?)\b/;
const GRAMS_PER_FLUID_OUNCE_CAN = 30;

/**
 * Takes off the weight of each one, but only where the rest shows that it isn't the whole amount.
 * @param {string} text
 */
function takeWeightOfEach(text) {
  /** @type {{ gramsEach: number | null, rest: string }} */
  const nothing = { gramsEach: null, rest: text };
  const match = text.match(WEIGHT_OF_EACH);
  if (!match) return nothing;
  const [whole, written] = match;
  const rest = text.slice(whole.length);
  /** The number in the written weight, for volumes that `gramsWrittenIn` doesn't know. */
  const firstNumber = () => toNumber(written.match(new RegExp(NUMBER))[0]);
  let grams = gramsWrittenIn(written);
  if (grams == null && /ml/.test(written)) grams = firstNumber();
  else if (grams == null && /fl/.test(written)) grams = firstNumber() * GRAMS_PER_FLUID_OUNCE_CAN;
  const isForEach =
    PACK.test(rest) || /^[x×(]/.test(text) || PIECE.test(rest) || SOLD_BY_THE_PIECE.test(rest);
  return grams && isForEach ? { gramsEach: grams, rest } : nothing;
}

/** The same amount again in another unit: `1 cup / 240 ml`. */
const REPEATED_AMOUNT = new RegExp(
  `^(?:[/=]\\s*|\\s*)${NUMBER}\\s*-?\\s*(?:grams?|g|ounces?|oz|ml|cups?|lbs?|pounds?|kg)\\b\\.?\\s*(?=[a-z(])`,
);
const PLUS_MORE = new RegExp(`^(?:\\+|plus|and)\\s+(${NUMBER})\\s*`);

/**
 * Takes a weight or a kitchen measure off the front, with what is added to it: `1 cup plus 2 tbsp`.
 * @param {string} text
 * @param {number | null} quantity
 */
function takeUnit(text, quantity) {
  const measure = takeMeasure(text);
  if (!measure) return null;
  const { unit } = measure;
  let rest = measure.rest.replace(/^\/\s*/, '').replace(REPEATED_AMOUNT, '');
  if (hasOwn(GRAMS_IN, unit)) return { unit, kind: 'weight', quantity, rest };
  const more = rest.match(PLUS_MORE);
  const added = more && takeMeasure(rest.slice(more[0].length));
  if (added && TEASPOONS_IN[added.unit]) {
    quantity += (toNumber(more[1]) * TEASPOONS_IN[added.unit]) / TEASPOONS_IN[unit];
    rest = added.rest;
  }
  return { unit, kind: 'spoon', quantity, rest };
}

const SIZE = /^(?:extra[- ])?(small|medium|large|big|jumbo)(?:[- ]sized?)?\s+/;

/**
 * Takes `large` off the front.
 * @param {string} text
 * @returns {{ size: IngredientAmount['size'], rest: string }}
 */
function takeSize(text) {
  const match = text.match(SIZE);
  if (!match) return { size: '', rest: text };
  const isBig = match[1] === 'big' || match[1] === 'jumbo';
  const size = isBig ? 'large' : /** @type {IngredientAmount['size']} */ (match[1]);
  return { size, rest: text.slice(match[0].length) };
}

/**
 * Takes a pack or a piece off the front. A pack without a number is one; a piece needs a number.
 * @param {string} text
 * @param {number | null} quantity
 */
function takePackOrPiece(text, quantity) {
  const pack = text.match(PACK);
  const match = pack || (quantity != null && text.match(PIECE));
  if (!match) return null;
  const rest = text.slice(match[0].length);
  if (!rest.trim()) return null; // "3 cloves" with nothing after it is the spice
  return {
    unit: toSingularUnit(match[1]),
    kind: pack ? 'pack' : 'piece',
    quantity: quantity ?? 1,
    rest,
  };
}

const PIECE_AFTER_FOOD =
  /^([^,(]*?)\s+(cloves?|stalks?|ribs?|slices?|fillets?|florets?)\b(?=\s*(?:[,(]|$))/;

/**
 * `3 garlic cloves`: the piece comes after the food.
 * @param {string} text
 */
function takePieceAfterFood(text) {
  const match = text.match(PIECE_AFTER_FOOD);
  if (!match || /floret/.test(match[2])) return null;
  return { unit: toSingularUnit(match[2]), rest: text.replace(match[0], match[1]) };
}

/**
 * Weights in brackets. One is for each piece when it says so, or when it follows the pack. Otherwise it is the whole
 * amount: `1 cup (125 g) flour`.
 * @param {string} text
 * @param {string} kind
 */
function readBracketedWeights(text, kind) {
  let gramsEach = null;
  let gramsInAll = null;
  for (const bracket of text.match(/\([^)]*\)/g) || []) {
    const grams = gramsWrittenIn(bracket);
    if (!grams) continue;
    const isForEach = /each|apiece/.test(bracket) || (/^\s*\(/.test(text) && kind === 'pack');
    if (isForEach) gramsEach ??= grams;
    else if (kind !== 'weight') gramsInAll = grams;
  }
  return { gramsEach, gramsInAll };
}

/**
 * Reads the amount of a recipe line.
 * @param {string} line
 * @returns {IngredientAmount}
 */
export function parseAmount(line) {
  let rest = normalizeLine(line);
  const juice = parseJuiceOf(rest);
  if (juice) return juice;

  let quantity;
  let unit = '';
  let kind = '';
  let gramsEach = null;

  ({ quantity, rest } = takeQuantity(rest.replace(VAGUE_START, '')));
  if (quantity != null) rest = rest.replace(LENGTH_OF_ROOT, 'knob ');
  else if (STARTS_WITH_PINCH.test(rest)) quantity = 1;
  rest = rest.replace(VAGUE_BEFORE_UNIT, '');

  if (quantity != null) {
    ({ gramsEach, rest } = takeWeightOfEach(rest));
    const measured = gramsEach ? null : takeUnit(rest, quantity);
    if (measured) ({ unit, kind, quantity, rest } = measured);
  }

  rest = rest.replace(/^\s*of\s+/, '');
  const sized = takeSize(rest);
  const { size } = sized;
  ({ rest } = sized);

  if (!unit) {
    const counted = takePackOrPiece(rest, quantity);
    if (counted) ({ unit, kind, quantity, rest } = counted);
    const isPieceExpected = !kind && !gramsEach && quantity != null;
    const piece = isPieceExpected ? takePieceAfterFood(rest) : null;
    if (piece) {
      ({ unit, rest } = piece);
      kind = 'piece';
    }
  }

  const bracketed = readBracketedWeights(rest, kind);
  gramsEach ??= bracketed.gramsEach;
  const grams = gramsEach ? gramsEach * (quantity ?? 1) : bracketed.gramsInAll;
  const food = rest.replace(/^\([^)]*\)\s*/, '').trim();
  return { quantity, unit, kind, grams, size, food };
}
