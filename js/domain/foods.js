/**
 * Every food the app knows, whichever list it comes from: the built-in list, the person's own foods and saved meals,
 * and scanned products.
 * @module domain/foods
 */
import { formatNumber } from '../core/numbers.js';
import { KCAL, NUTRIENTS, scaleNutrients } from '../core/nutrients.js';
import { GRAMS_PER_OUNCE } from '../core/serving-size.js';
import { toWords } from '../core/text.js';
import { EVERYDAY_FOOD_COUNT, FOODS_TEXT } from '../data/foods-data.js';
import { changeRecord, state } from '../state/store.js';

/** @typedef {import('../core/nutrients.js').Nutrients} Nutrients */
/** @typedef {import('../state/model.js').Product} Product */
/** @typedef {import('../state/model.js').OwnFood} OwnFood */

/**
 * @typedef {object} Unit
 * Something a food is counted in.
 * @property {string} label such as `large`, `cup` or `g`
 * @property {number | null} ug grams in one, null when nobody said
 * @property {number} [usualQuantity] how many people usually have
 */

/**
 * @typedef {object} Food
 * A food ready to log.
 * @property {string} key what a log entry points to
 * @property {string} name
 * @property {OwnFood | Product | null} own the person's own record; null for a built-in food
 * @property {Product} [product] only on a scanned product
 * @property {Unit[]} units the usual one first
 * @property {(quantity: number, unit: Unit) => Nutrients} nutrientsFor what is in some of it
 */

/**
 * Every weighed food can be logged in grams.
 * @type {Unit}
 */
export const GRAM = { label: 'g', ug: 1 };
/**
 * The ounce of weight. A fluid ounce belongs to a drink, and comes with it.
 * @type {Unit}
 */
export const OUNCE = { label: 'oz', ug: GRAMS_PER_OUNCE };

/**
 * The units that are a weight, and not a thing.
 * @param {string} label
 */
export const isWeightUnit = (label) => label === 'g' || label === 'oz';

/**
 * Keeps the first unit of each name.
 * @param {Unit[]} units
 */
export const withoutRepeats = (units) =>
  units.filter((unit, index) => units.findIndex(({ label }) => label === unit.label) === index);

/**
 * Units with grams and ounces added, unless one of them is called that already.
 * @param {Unit[]} units
 */
export const withWeights = (units) => withoutRepeats([...units, GRAM, OUNCE]);

/* ---------- the built-in list ---------- */

/**
 * What a search looks at: the words of the name, and the other names people use for it (`coke` for cola). Each has a
 * space on both sides, so a word can be found by its start.
 * @param {string} name
 * @param {string} [otherNames] separated by `;`
 */
export const searchableNames = (name, otherNames = '') => ({
  searchName: ` ${toWords(name)} `,
  searchOtherNames: otherNames ? ` ${toWords(otherNames)} ` : '',
  otherNames,
});

/**
 * @typedef {object} BuiltInFood
 * A food of the built-in list.
 * @property {string} key
 * @property {string} name
 * @property {Nutrients} per100g
 * @property {string} portions as in the data file
 * @property {number} position in the list, which starts with the everyday foods
 * @property {boolean} isEveryday
 * @property {string} searchName
 * @property {string} searchOtherNames
 * @property {string} otherNames separated by `;`
 * @property {boolean} [isOwn] true for the person's own foods, which a search looks through as well
 */

/** @type {BuiltInFood[] | null} */
let builtInList = null;
/** @type {Map<string, BuiltInFood>} */
const builtInByKey = new Map();

/**
 * The built-in list, read on first use, so opening the app never waits for it. The data file holds it column by
 * column: id, name, one column for each nutrient, portions, other names.
 */
export function builtInFoods() {
  if (builtInList) return builtInList;
  const [ids, names, ...rest] = FOODS_TEXT.split('\t').map((column) => column.split('\n'));
  const nutrientColumns = rest.slice(0, NUTRIENTS.length);
  const [portions, otherNames] = rest.slice(NUTRIENTS.length);
  builtInList = ids.map((id, position) => ({
    key: 'u:' + id,
    name: names[position],
    per100g: nutrientColumns.map((column) =>
      column[position] === '' ? null : Number(column[position]),
    ),
    portions: portions[position] || '',
    position,
    isEveryday: position < EVERYDAY_FOOD_COUNT,
    ...searchableNames(names[position], otherNames[position]),
  }));
  for (const food of builtInList) builtInByKey.set(food.key, food);
  return builtInList;
}

/**
 * Reads `cup, diced~140|piece~20~6`: names with grams, and how many to start with where that isn't one.
 * @param {string} text
 */
function parsePortions(text) {
  if (!text) return [];
  return text.split('|').map((portion) => {
    const [label, grams, usualQuantity] = portion.split('~');
    /** @type {Unit} */
    const unit = { label, ug: Number(grams) };
    if (usualQuantity) unit.usualQuantity = Number(usualQuantity);
    return unit;
  });
}

/**
 * A food of the built-in list, ready to log.
 * @param {string} key
 * @returns {Food | null}
 */
function findBuiltInFood(key) {
  builtInFoods();
  const food = builtInByKey.get(key);
  if (!food) return null;
  return {
    key,
    name: food.name,
    own: null,
    units: withWeights(parsePortions(food.portions)),
    nutrientsFor: (quantity, unit) => scaleNutrients(food.per100g, (quantity * unit.ug) / 100),
  };
}

/* ---------- the person's own ---------- */

/**
 * A food, favorite or recipe of the person's own, ready to log. Without a weight it can only be logged in servings.
 * @param {string} id
 * @returns {Food | null}
 */
function findOwnFood(id) {
  const own = state.foods.find((food) => food.id === id);
  if (!own) return null;
  const serving = { label: own.serving, ug: own.g };
  return {
    key: 'c:' + own.id,
    name: own.name,
    own,
    units: own.g ? withWeights([serving]) : [serving],
    /**
     * Counts in servings when the food has no weight, and by weight otherwise.
     * @param {number} quantity
     * @param {Unit} unit
     */
    nutrientsFor(quantity, unit) {
      const isServings = unit.label === own.serving || !own.g;
      return scaleNutrients(own.n, isServings ? quantity : (quantity * unit.ug) / own.g);
    },
  };
}

/**
 * Adds a food of the person's own, or puts it in place of the one with the same id.
 * @param {OwnFood} food
 */
export function saveOwnFood(food) {
  const isKnown = state.foods.some(({ id }) => id === food.id);
  changeRecord((record) => {
    record.foods = isKnown
      ? record.foods.map((other) => (other.id === food.id ? food : other))
      : [...record.foods, food];
  });
}

/**
 * The person's own version of a scanned product, or null.
 * @param {string} code
 */
export const savedProduct = (code) =>
  state.barcodes.find((product) => product.code === code) ?? null;

/**
 * Adds a product, or puts it in place of the one with the same barcode.
 * @param {Product} product
 */
export function saveProduct(product) {
  const isKnown = Boolean(savedProduct(product.code));
  changeRecord((record) => {
    record.barcodes = isKnown
      ? record.barcodes.map((other) => (other.code === product.code ? product : other))
      : [...record.barcodes, product];
  });
}

/**
 * A product as something to log: by its own unit, in grams or in ounces.
 * @param {Product} product
 * @returns {Food}
 */
export const productAsFood = (product) => ({
  key: 'b:' + product.code,
  name: product.name,
  own: product,
  product,
  units: [
    {
      label: product.unitName,
      ug: product.gramsPerUnit,
      usualQuantity: product.defaultUnits,
    },
    GRAM,
    OUNCE,
  ],
  nutrientsFor: (quantity, unit) => scaleNutrients(product.per100g, (quantity * unit.ug) / 100),
});

/**
 * Finds a food by its key.
 * @param {string} key
 * @returns {Food | null}
 */
export function findFood(key) {
  if (key.startsWith('u:')) return findBuiltInFood(key);
  const id = key.slice(2);
  if (key.startsWith('c:')) return findOwnFood(id);
  if (!key.startsWith('b:')) return null;
  const product = savedProduct(id);
  return product && productAsFood(product);
}

/**
 * The calories in some of a food.
 * @param {Food} food
 * @param {number} quantity
 * @param {Unit} unit
 */
export const kcalIn = (food, quantity, unit) => food.nutrientsFor(quantity, unit)[KCAL];

/* ---------- a recipe being put in ---------- */

/** While typing, the draft is saved this long after the last key. */
const TYPING_PAUSE_MS = 700;

/**
 * Keeps an unfinished recipe, or drops it.
 * @param {import('../state/model.js').RecipeDraft | null} draft
 * @param {{ isTyping?: boolean }} [options] while typing it is saved once the typing stops, and not at every letter
 */
export const setDraft = (draft, { isTyping = false } = {}) =>
  changeRecord(
    (record) => {
      record.draft = draft;
    },
    isTyping ? { delayMs: TYPING_PAUSE_MS } : {},
  );

/* ---------- favorites ---------- */

/**
 * True for a saved meal, recipes included.
 * @param {Food} food
 */
export const isSavedMeal = ({ own }) => Boolean(own) && 'kind' in own && own.kind === 'meal';

/**
 * True for a food with a star.
 * @param {string} key
 */
export const isStarred = (key) => state.favs.includes(key);

/**
 * Stars a food, or takes the star off.
 * @param {string} key
 * @param {boolean} isOn
 */
export function setStarred(key, isOn) {
  changeRecord((record) => {
    const others = record.favs.filter((starred) => starred !== key);
    record.favs = isOn ? [...others, key] : others;
  });
}

/** Keys of the favorites: saved meals, and any food with a star. The ones used last come first. */
export function favoriteKeys() {
  const lastUse = new Map();
  state.log.forEach((entry, position) => {
    if (entry.key) lastUse.set(entry.key, position);
  });
  const meals = state.foods.filter(({ kind }) => kind === 'meal').map(({ id }) => 'c:' + id);
  /**
   * Where in the log a food was last used, or -1. Later is higher.
   * @param {string} key
   */
  const lastUseOf = (key) => lastUse.get(key) ?? -1;
  return [...new Set([...meals, ...state.favs])]
    .filter(findFood)
    .reverse() // of those never used, the newest first
    .sort((a, b) => lastUseOf(b) - lastUseOf(a));
}

/* ---------- amounts in words ---------- */

const USUAL_GRAMS = 100;

/**
 * How much of a unit to start with: what people usually have (`6 pieces`, `1.25 cups`) where the list says so.
 * @param {Unit} unit
 */
export const startingQuantity = (unit) =>
  unit.usualQuantity || (unit.label === 'g' ? USUAL_GRAMS : 1);

/** Unit names that get a plural: `2 cups, chopped`, but `2 large`. */
const COUNTED_THINGS = new RegExp(
  '^((?:crab|egg|pizza|baby|breakfast|small|medium|large|peanut butter) )?' +
    '(cup|slice|piece|can|container|bar|cookie|cake|patty|fillet|bagel|muffin|tortilla|date|stalk|ear|serving|' +
    'bottle|packet|burger|burrito|glass|shot|scoop|doughnut|pancake|waffle|pita|fruit|cracker|thigh|drumstick|' +
    'sandwich|nugget|stick|wing|tender|link|egg|olive|meatball|roll|marshmallow|tamale|pastry|square|pouch|jar|' +
    'tub|pack|package|bag|box|carton|bowl|tray|biscuit|crisp|chip|gummy|capsule|tablet|cube|shell|wafer|wrap|pie|' +
    'pretzel|sachet|ball|bun|meal|jug|taco|cupcake|brownie)\\b',
);

/**
 * The plural of a unit: `patty` is `patties`, `box` is `boxes`.
 * @param {string} word
 */
function toPlural(word) {
  if (/(patty|pastry|gummy)$/.test(word)) return word.slice(0, -1) + 'ies';
  return word + (/(glass|sandwich|pouch|box)$/.test(word) ? 'es' : 's');
}

/**
 * An amount in words: `2 large`, `150 g`, `2 cups, chopped`, `2 × 3 oz`.
 * @param {number} quantity
 * @param {string} unit
 */
export function formatAmount(quantity, unit) {
  if (!unit) return '';
  const count = formatNumber(quantity, 2);
  const startsWithNumber = /^(\d|half)/.test(unit);
  if (startsWithNumber) return quantity === 1 ? unit : `${count} × ${unit}`;
  return `${count} ${quantity > 1 ? unit.replace(COUNTED_THINGS, toPlural) : unit}`;
}
