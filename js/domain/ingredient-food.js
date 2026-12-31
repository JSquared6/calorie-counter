/**
 * Finding the food a recipe line means.
 *
 * It looks in this order, and stops at the first answer: what has next to no calories, what the person picked by hand
 * before, their own foods and products, the ingredient table (`js/data/grocery-data.js`), then a search of every food.
 * @module domain/ingredient-food
 */
import { singularWords, toWords } from '../core/text.js';
import { CALORIE_FREE_NAMES, GROCERY_ROWS, PREPARATION_WORDS } from '../data/grocery-data.js';
import { state } from '../state/store.js';
import { searchFoods, toComparableName } from './food-search.js';
import { findFood } from './foods.js';

/** @typedef {import('./ingredient-amount.js').IngredientAmount} IngredientAmount */
/** @typedef {import('../data/grocery-data.js').GroceryFacts} GroceryFacts */

/**
 * @typedef {GroceryFacts & { key: string, words: string[] }} GroceryItem
 * One name of an ingredient, with what is known about it.
 */

/**
 * @typedef {object} IngredientMatch
 * What a line was taken to be.
 * @property {string} said the words taken to be the food
 * @property {string} key the food, or `''`
 * @property {GroceryItem | null} item its row of the ingredient table
 * @property {boolean} isSure
 * @property {boolean} [isCalorieFree]
 * @property {boolean} [isPicked] true when the person picked the food
 */

const SAID_MAX_CHARACTERS = 60;

/**
 * A text split at its spaces.
 * @param {string} text
 */
const words = (text) => text.trim().split(/\s+/);
const preparationWords = new Set(singularWords(words(PREPARATION_WORDS).join(' ')));
const calorieFreeNames = new Set(
  CALORIE_FREE_NAMES.split(';').map((name) => singularWords(words(name).join(' ')).join(' ')),
);
/**
 * True for a word that says how a food is prepared and not what it is: `chopped`, `fresh`.
 * @param {string} word
 */
const isPreparationWord = (word) => preparationWords.has(word);

/** Salt content aside, these are the same food. */
const SALT_AND_GLUTEN_CLAIMS =
  /\b(?:(?:low|reduced|less|lower)[- ]sodium|(?:sodium|gluten)[- ]free|no[- ]salt[- ]added)\b/g;

/**
 * The words of an ingredient's name, in singular form.
 * @param {string} text
 */
export const wordsOfIngredient = (text) =>
  singularWords(
    toWords(text.replace(SALT_AND_GLUTEN_CLAIMS, ' ').replace(/&/g, ' and ').replace(/-/g, ' ')),
  ).filter(Boolean);

/* ---------- the ingredient table ---------- */

/** @type {GroceryItem[] | null} */
let groceryCache = null;

/** The ingredient table, one item for each name. Read on first use. */
function groceryItems() {
  groceryCache ??= GROCERY_ROWS.flatMap(([id, names, facts]) =>
    names
      .split(';')
      .map((name) => ({ key: 'u:' + id, words: singularWords(name.trim()), ...facts })),
  );
  return groceryCache;
}

/**
 * What the ingredient table knows about a food, or null.
 * @param {string} key
 */
export const groceryItemOf = (key) => groceryItems().find((item) => item.key === key) || null;

/** Points for how well a row fits. More is better. */
const FIT = { perWord: 10, perOddWord: -4, perWordLeft: -1, hasMainWord: 6, isWholeName: 5 };

/**
 * The row of the ingredient table that fits best. All its words must be there. It is sure only when every other word
 * just says how the food is cut, bought or served.
 * @param {string[]} spoken
 * @returns {{ item: GroceryItem, score: number, isSure: boolean } | null}
 */
function findGroceryItem(spoken) {
  const spokenSet = new Set(spoken);
  const mainWord = spoken.findLast((word) => !isPreparationWord(word)) || spoken.at(-1);
  let best = null;
  for (const item of groceryItems()) {
    if (!item.words.every((word) => spokenSet.has(word))) continue;
    const left = spoken.filter((word) => !item.words.includes(word));
    const sameFoodWords = left.length
      ? groceryItems()
          .filter(({ key }) => key === item.key)
          .flatMap((other) => other.words)
      : [];
    const odd = left.filter(
      (word) => !isPreparationWord(word) && !sameFoodWords.includes(word) && !/\d/.test(word),
    );
    const score =
      item.words.length * FIT.perWord +
      odd.length * FIT.perOddWord +
      left.length * FIT.perWordLeft +
      (item.words.includes(mainWord) ? FIT.hasMainWord : 0) +
      (item.words.join(' ') === spoken.join(' ') ? FIT.isWholeName : 0);
    if (!best || score > best.score) best = { item, score, isSure: !odd.length };
  }
  return best;
}

/* ---------- special cases of the table ---------- */

const GROUND_BEEF = 'u:23567';
/** Ground beef by how lean it is: the first row at or under the percentage applies. */
const GROUND_BEEF_BY_LEANNESS = [
  { lean: 95, key: 'u:23557' },
  { lean: 92, key: 'u:23472' },
  { lean: 88, key: 'u:23562' },
  { lean: 83, key: 'u:23567' },
  { lean: 78, key: 'u:23572' },
  { lean: 73, key: 'u:23577' },
  { lean: 0, key: 'u:13498' },
];

const GREEN_BEANS = 'u:11052';
const CANNED_GREEN_BEANS = { key: 'u:11056', gramsPerPack: 262, drainedShare: 0.6 };

const COOKED_BACON = 'u:10862';
const RAW_BACON = { key: 'u:10123', gramsEach: 28, gramsPerPack: 340 };

/**
 * Where one name means different foods, picks the one this line is about.
 * @param {GroceryItem | null} item
 * @param {string} food
 * @param {IngredientAmount} amount
 */
function refineItem(item, food, amount) {
  if (item.key === GROUND_BEEF) {
    const [, percent] = food.match(/(\d\d)\s*(?:%|\/\s*\d\d)/) ?? [];
    if (!percent) return item;
    const lean = Math.max(Number(percent), 100 - Number(percent)); // "20% fat" is 80% lean
    return { ...item, key: GROUND_BEEF_BY_LEANNESS.find((row) => lean >= row.lean).key };
  }
  if (item.key === GREEN_BEANS) {
    const isCanned = amount.unit === 'can' || /\b(?:canned|cans?)\b/.test(food);
    return isCanned ? { ...item, ...CANNED_GREEN_BEANS } : item;
  }
  if (item.key === COOKED_BACON) {
    // Slices are counted as cooked. A pound is weighed raw.
    const isWeighed = amount.kind === 'weight' || amount.kind === 'pack';
    return isWeighed ? { ...item, ...RAW_BACON } : item;
  }
  return item;
}

/* ---------- which words are the food ---------- */

/** Remarks that end the name of the food. Everything from there on is left out. */
const SERVING_NOTES = new RegExp(
  `\\s*\\b(?:${[
    'to taste|as needed|if desired|optional',
    'for (?:serving|garnish|greasing|frying|dusting|drizzling|topping|the [a-z ]+)',
    'to (?:serve|garnish|finish|cover)',
    'plus (?:more|extra)|or (?:more|to taste|as needed)',
  ].join('|')})\\b.*$`,
);

/**
 * The line without brackets, footnote marks and what comes after "to taste".
 * @param {string} food
 */
const withoutNotes = (food) =>
  food
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\*+|\bnote \d+\b/g, ' ')
    .replace(SERVING_NOTES, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * The part of the line that names the food: `boneless, skinless, chicken thighs` is about the last part.
 * @param {string} text
 */
function mainPart(text) {
  const parts = text.split(/\s*[,;]\s*|\s+-\s+/).filter(Boolean);
  const readable = parts.map((part, index) =>
    // "cooked, shredded chicken": how it is cooked changes the food, so it stays with what follows
    /^cooked(?: and \w+)?$/.test(part) ? `cooked ${parts.slice(index + 1).join(' ')}` : part,
  );
  /**
   * True when a part of a line has a word in it that can be a food.
   * @param {string} part
   */
  const namesAFood = (part) => wordsOfIngredient(part).some((word) => !isPreparationWord(word));
  return readable.find(namesAFood) || parts[0] || '';
}

/**
 * True for `salt and pepper`, and for anything else made up only of things with next to no calories.
 * @param {string} text
 */
function isCalorieFree(text) {
  const names = text
    .split(/\s*(?:,|\band\b|&|\+|\/|\bor\b)\s*/)
    .map((part) => {
      const spoken = wordsOfIngredient(part).filter((word) => word !== 'dried' && word !== 'dry');
      const plain = spoken.filter((word) => !isPreparationWord(word));
      return { whole: spoken.join(' '), plain: plain.join(' ') };
    })
    .filter(({ plain }) => plain);
  return (
    names.length > 0 &&
    names.every(({ whole, plain }) => calorieFreeNames.has(whole) || calorieFreeNames.has(plain))
  );
}

/**
 * What the person picked by hand for this ingredient in an earlier recipe, the latest first. Nobody should correct the
 * same thing twice.
 * @param {string} said
 */
function pickedBefore(said) {
  for (const { recipe } of [...state.foods].reverse()) {
    const line = recipe?.lines.find((other) => other.said === said && other.key && other.mine);
    if (line && findFood(line.key)) return line.key;
  }
  return '';
}

/**
 * The key of the person's own food or product of this name, or `''`.
 * @param {string} comparableName
 */
function ownFoodCalled(comparableName) {
  /**
   * True for a food with the wanted name, however either is written.
   * @param {{ name: string }} food
   */
  const isSameName = ({ name }) => toComparableName(toWords(name)) === comparableName;
  const food = state.foods.findLast(isSameName);
  if (food) return 'c:' + food.id;
  const product = state.barcodes.findLast(isSameName);
  return product ? 'b:' + product.code : '';
}

const ALTERNATIVES = / (?:or|with|in|from|like|such as) /;

/**
 * Finds the food a line means.
 * @param {string} food the line without its amount
 * @param {IngredientAmount} amount
 * @returns {IngredientMatch}
 */
export function matchIngredient(food, amount) {
  const text = withoutNotes(food);
  const main = mainPart(text);
  const said = toWords(main).slice(0, SAID_MAX_CHARACTERS);
  /** @type {IngredientMatch} */
  const match = { said, key: '', item: null, isSure: true };
  if (!said) {
    return { ...match, said: toWords(food).slice(0, SAID_MAX_CHARACTERS), isSure: false };
  }
  const isFirstChoiceFree = / or /.test(main) && isCalorieFree(main.split(' or ')[0]);
  if (isCalorieFree(text) || isCalorieFree(main) || isFirstChoiceFree) {
    return { ...match, isCalorieFree: true };
  }

  const pickedKey = pickedBefore(said);
  if (pickedKey) return { ...match, key: pickedKey, isPicked: true };
  const comparableName = toComparableName(said);
  const ownKey = ownFoodCalled(comparableName);
  if (ownKey) return { ...match, key: ownKey };

  const phrasings = ALTERNATIVES.test(main) ? [main, main.split(ALTERNATIVES)[0]] : [main];
  const found = phrasings.map((phrasing) => findGroceryItem(wordsOfIngredient(phrasing)));
  const sure = found.find((candidate) => candidate?.isSure);
  if (sure) {
    const item = refineItem(sure.item, food, amount);
    return { ...match, key: item.key, item };
  }

  const { hits, isNear } = searchFoods(said, 1);
  if (hits.length && !isNear) {
    const isSure = toComparableName(toWords(hits[0].name)) === comparableName;
    return { ...match, key: hits[0].key, isSure };
  }
  const guess = found.find(Boolean);
  return { ...match, key: guess?.item.key ?? '', item: guess?.item ?? null, isSure: false };
}

/**
 * The words of an ingredient that say what it is, for a search box.
 * @param {string} said
 */
export const withoutPreparationWords = (said) =>
  said
    .split(' ')
    .filter((word) => !isPreparationWord(singularWords(word)[0]))
    .join(' ');
