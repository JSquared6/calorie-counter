/**
 * Reading a whole recipe, typed or pasted from anywhere: which lines are ingredients, which are headings or cooking
 * steps, what it is called and how many servings it makes.
 * @module domain/recipe-text
 */
import { RECIPE_LINES_MAX, TEXT_MAX } from '../core/limits.js';
import { NUMBER, tidyLine } from './ingredient-amount.js';
import { parseRecipeLine } from './recipe-line.js';

/**
 * @typedef {object} RecipeText
 * A recipe as it was read.
 * @property {string} name `''` when none was found
 * @property {number | null} makes servings, null when it doesn't say
 * @property {string[]} lines the ingredients
 * @property {string[]} leftOut lines that look like cooking steps
 */

/* ---------- what kind of line it is ---------- */

const INGREDIENTS_HEADING =
  /^(?:the )?ingredients?(?: list)?\b[^a-z0-9]*(?:\([^)]*\))?[^a-z0-9]*$/i;

/**
 * Any of these, for use inside a pattern.
 * @param {string[]} spellings patterns, with `|` between them
 */
const anyOf = (spellings) => `(?:${spellings.join('|')})`;

/** A heading after which nothing is an ingredient. */
const HEADING_AFTER_INGREDIENTS = new RegExp(
  `^${anyOf([
    'instructions?|directions?|methods?|preparation|steps?|how to make(?: it)?|equipment',
    'nutrition(?:al)?(?: facts| info(?:rmation)?)?',
    'notes?|recipe notes|tips',
  ])}\\b[^a-z0-9]*$`,
  'i',
);

/** What the ingredients under a heading are for: `For the sauce`, `Topping`. */
const PART_OF_A_DISH = anyOf([
  'toppings?|filling|sauce|dressing|marinade|crust|dough|glaze|frosting|icing',
  'garnish(?:es)?|optional|(?:for |to )(?:serving|serve|garnish)',
]);

/** Buttons and advertisements that come along when a list is copied from a web page. */
const PASTED_BUTTON = anyOf([
  'us customary.*|metric|(?:\\d\\/?\\d?x\\s*)+', // other units, and 1/2x 1x 2x
  '(?:de)?select all|check all|cook mode.*',
  'advertisement|ad',
]);

/** A line that names a part of the recipe, or a button. */
const PART_HEADING = new RegExp(`^(?:for )?(?:the )?(?:${PART_OF_A_DISH}|${PASTED_BUTTON})$`, 'i');

const SERVINGS_LABEL = '(?:recipe )?(?:serves|servings?|serving size|yields?|makes)\\b';
/** `4`, or the first number of `4-6`. But `Makes 3 cups` says nothing about servings. */
const SERVINGS_COUNT = '(\\d{1,3})(?:\\s*(?:-|–|to)\\s*\\d+)?(?!\\s*(?:cups?|g|oz|ml)\\b)';
const SERVINGS_AFTER_LABEL = new RegExp(`^${SERVINGS_LABEL}[^\\d]{0,20}${SERVINGS_COUNT}`, 'i');
const SERVINGS_BEFORE_LABEL = /^(\d{1,3})\s+(?:servings?|portions?|people)\b[^a-z]*$/i;

/** How cooking steps begin. */
const COOKING_VERB = new RegExp(
  `^${anyOf([
    'preheat|bake|cook|heat|bring|simmer|melt|saut[eé]|brown (?:the|beef|meat)',
    'mix|stir|combine|add|pour|whisk|fold|sprinkle|spread',
    'place|drain|let|remove|cover|chill|serve',
    'in an? \\w+ (?:bowl|pan|pot|skillet)',
  ])}\\b`,
  'i',
);
const NUMBERED_LINE = /^(?:step )?\d{1,2}[.):]\s+[A-Za-z]/;
const STARTS_WITH_AMOUNT = /^[\d½¼¾⅓⅔⅛]/;

/** The most words a line can have and still be a part's heading, or an ingredient. */
const PART_HEADING_MAX_WORDS = 6;
const NUMBERED_INGREDIENT_MAX_WORDS = 6;
const INGREDIENT_MAX_WORDS = 14;

/** Lines around the title of a web page that aren't the title. */
const PAGE_CLUTTER =
  /\d+ ?(?:min|hour|hr)|^(?:prep|cook|total|course|cuisine|author|by|print|pin|jump|rate|save|share)\b/i;

/**
 * How many words a line has.
 * @param {string} line
 */
const countWords = (line) => line.split(' ').length;

/**
 * The servings a line gives, or null when it is about something else.
 * @param {string} line
 */
function servingsIn(line) {
  const match = line.match(SERVINGS_AFTER_LABEL) || line.match(SERVINGS_BEFORE_LABEL);
  return match && Number(match[1]);
}

/**
 * True for a line that only names a part of the recipe: `For the sauce`, `Topping:`.
 * @param {string} line
 */
const isPartHeading = (line) =>
  /:$/.test(line) ||
  PART_HEADING.test(line) ||
  (/^for the\b/i.test(line) && countWords(line) <= PART_HEADING_MAX_WORDS);

/**
 * True for `1. Preheat the oven to…`, and for anything too long to be an ingredient.
 * @param {string} line
 */
function isCookingStep(line) {
  if (NUMBERED_LINE.test(line) && countWords(line) > NUMBERED_INGREDIENT_MAX_WORDS) return true;
  if (STARTS_WITH_AMOUNT.test(line)) return false;
  return countWords(line) > INGREDIENT_MAX_WORDS || COOKING_VERB.test(line);
}

/* ---------- putting the rows in order ---------- */

const COMMA_BEFORE_AMOUNT = /[,;]\s+(?=\d|[½¼¾⅓⅔])/;

/**
 * `1 onion, 2 carrots, 1 lb beef` on one line, as a line each.
 * @param {string[]} rows
 */
function splitSingleRow(rows) {
  if (rows.length !== 1) return rows;
  const parts = rows[0].split(COMMA_BEFORE_AMOUNT);
  return parts.length > 2 ? parts : rows;
}

/**
 * `chicken, rice, cheese` on one line and without amounts, as a line each.
 * @param {string[]} rows
 */
function splitSingleRowOfNames(rows) {
  const isListOfNames = rows.length === 1 && !/\d/.test(rows[0]) && rows[0].split(',').length > 2;
  return isListOfNames ? rows[0].split(/,\s*(?:and\s+)?/) : rows;
}

const ONLY_AMOUNT_OR_UNIT = new RegExp(
  `^(?:${NUMBER}|[½¼¾⅓⅔⅛]|(?:${NUMBER}\\s*)?(?:cups?|tbsp|tsp|tablespoons?|teaspoons?|oz|ounces?|lbs?|pounds?|` +
    'g|grams?|ml|cans?|cloves?))\\.?$',
  'i',
);

/**
 * Some pages paste the amount, the unit and the food on rows of their own. This puts them back on one line.
 * @param {string[]} rows
 */
function joinBrokenRows(rows) {
  const joined = [];
  let waiting = [];
  for (const row of rows) {
    waiting.push(row);
    if (ONLY_AMOUNT_OR_UNIT.test(row)) continue;
    joined.push(waiting.join(' '));
    waiting = [];
  }
  if (waiting.length) joined.push(waiting.join(' '));
  return joined;
}

/* ---------- the name ---------- */

const PAGE_TITLE_MAX = 70;
const FIRST_LINE_NAME_MAX = 60;

/**
 * Reads the name and the servings from what stands above the ingredients heading.
 * @param {string[]} rows
 */
function readTopOfPage(rows) {
  const title = rows.find(
    (row) => servingsIn(row) == null && !PAGE_CLUTTER.test(row) && row.length < PAGE_TITLE_MAX,
  );
  const servings = rows.map(servingsIn).filter((value) => value != null);
  return {
    name: (title || '').slice(0, TEXT_MAX.recipeName),
    makes: servings.at(-1) ?? null,
  };
}

const HAS_AMOUNT = /^[^\p{L}\p{N}½¼¾⅓⅔⅛]*[\d½¼¾⅓⅔⅛]/u;

/**
 * True when the first line has no amount and isn't a known food, over lines that mostly have amounts.
 * @param {string[]} rows
 */
function isFirstRowTheName([first, ...rest]) {
  if (rest.length < 2 || /\d/.test(first) || HAS_AMOUNT.test(first)) return false;
  if (first.length >= FIRST_LINE_NAME_MAX) return false;
  const withAmount = rest.filter((row) => HAS_AMOUNT.test(row)).length;
  return withAmount >= rest.length / 2 && parseRecipeLine(first).ask === 'food';
}

/* ---------- the whole text ---------- */

const MOST_BELIEVABLE_SERVINGS = 100;
const BULLET = /^[^\p{L}\p{N}½¼¾⅓⅔⅛(]+/u;
const LIST_NUMBER = /^\d{1,2}[.)]\s+(?=\S)/;

/**
 * Reads a recipe.
 * @param {string} text
 * @returns {RecipeText}
 */
export function parseRecipeText(text) {
  let rows = String(text)
    .split(/\r?\n/)
    .map(tidyLine)
    .filter((row) => /[\p{L}\p{N}]/u.test(row));
  const headingAt = rows.findIndex((row) => INGREDIENTS_HEADING.test(row));
  rows = splitSingleRow(rows);

  let name = '';
  let makes = null;
  if (headingAt > 0) {
    ({ name, makes } = readTopOfPage(rows.slice(0, headingAt)));
    rows = rows.slice(headingAt);
  }
  rows = joinBrokenRows(splitSingleRowOfNames(rows));
  if (headingAt < 0 && isFirstRowTheName(rows)) {
    name = rows.shift().replace(/:$/, '').slice(0, TEXT_MAX.recipeName);
  }

  const lines = [];
  const leftOut = [];
  let isPastIngredients = false;
  for (const row of rows) {
    const servings = servingsIn(row);
    if (servings != null) {
      makes = servings;
      continue;
    }
    if (INGREDIENTS_HEADING.test(row)) {
      isPastIngredients = false;
      continue;
    }
    if (HEADING_AFTER_INGREDIENTS.test(row)) isPastIngredients = true;
    if (isPastIngredients) continue;
    const line = row.replace(BULLET, '');
    if (isPartHeading(line)) continue;
    if (isCookingStep(line)) leftOut.push(row);
    else lines.push(line.replace(LIST_NUMBER, '').slice(0, TEXT_MAX.recipeLine));
  }
  const isBelievable = makes >= 1 && makes <= MOST_BELIEVABLE_SERVINGS;
  return {
    name,
    makes: isBelievable ? makes : null,
    lines: lines.slice(0, RECIPE_LINES_MAX),
    leftOut,
  };
}
