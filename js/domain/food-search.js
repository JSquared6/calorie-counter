/**
 * Searching foods: forgiving about plurals, word order, everyday names and typos.
 *
 * Every candidate gets a score, and the lowest comes first. Each typed word is matched against a food's name and other
 * names, and what doesn't fit exactly costs points. Then come three attempts, each more forgiving than the last:
 *
 * 1. Every word has to fit, itself or as another word for the same thing.
 * 2. With too few results, words are also tried as typos and as two words written together.
 * 3. With none at all, the foods that fit most of the words come back, marked `isNear`.
 * @module domain/food-search
 */
import { hasOwn } from '../core/objects.js';
import { singular, singularWords, toWords } from '../core/text.js';
import { SYNONYMS } from '../data/synonyms.js';
import { state } from '../state/store.js';
import { builtInFoods, searchableNames } from './foods.js';
import { guessWords, vocabulary } from './typos.js';

/** @typedef {import('./foods.js').BuiltInFood} BuiltInFood */

/**
 * @typedef {{ key: string, name: string, score: number }} SearchHit
 * A food that was found.
 */

/**
 * @typedef {{ terms: string[], cost: number }} Reading
 * One reading of a typed word: terms that must all fit, and what it costs to read it that way.
 */

/* ---------- words ---------- */

/** What may follow a word for it to count as whole. */
const PLURAL_ENDINGS = ['', 's', 'es', 'y', 'ies'];
const WHOLE_WORD_END = /^(y|ies|s|es)? /;
const LONGEST_ENDING = 5; // "ies" and the space, with one to spare

const SMALL_WORDS = new Set('a an and the of with in on or for from n w my some'.split(' '));

/**
 * The words to look for in place of a typed one, each as a list of terms that must all fit.
 * @param {string} word
 * @param {string} stem
 */
function synonymsOf(word, stem) {
  let match = '';
  if (hasOwn(SYNONYMS, word)) match = SYNONYMS[word];
  else if (hasOwn(SYNONYMS, stem)) match = SYNONYMS[stem];
  return match ? match.split(',').map(singularWords) : [];
}

/** `2 eggs`, `100 g chicken`, `a cup of rice`: the amount comes later, on a screen of its own. */
const LEADING_AMOUNT = (() => {
  const count = '(?:\\d+(?:[.,]\\d+)?|\\d\\/\\d|an?|one|two|three|half)';
  const thing = 'cups?|slices?|bowls?|glass(?:es)?|pieces?|cans?|bottles?';
  const weight = 'oz|ounces?|g|grams?|tbsp|tsp|servings?';
  const counted = `${count}\\s+(?:(?:${thing}|${weight})\\s+)?(?:of\\s+)?`;
  const uncounted = `(?:${thing}|handfuls?)\\s+of\\s+`;
  return new RegExp(`^(?:${counted}|${uncounted})([a-z].*)$`, 'i');
})();

/** The names in the list of foods that are restaurants, or frozen food named after one. */
const RESTAURANTS = new RegExp(
  [
    'burger king|mcdonald|wendy|arby|hardee|jack in the box|subway',
    'kfc|kentucky|popeye|chick fil',
    'domino|pizza hut|papa john|little caesar|digiorno',
    'taco bell|on the border|olive garden|carrabba',
    'applebee|denny|friday|cracker barrel|restaurant',
  ].join('|'),
);

/**
 * A whole name made comparable, so `Mac & cheese` and `mac and cheese` are the same.
 * @param {string} name
 */
export const toComparableName = (name) =>
  name
    .split(' ')
    .filter((word) => !SMALL_WORDS.has(word))
    .map(singular)
    .join(' ');

/* ---------- how well one word fits one food ---------- */

/** What it costs a word to be only the start of a longer one. "ham" is a word itself, so it rarely means hamburger. */
const START_OF_WORD_COST = { usual: 6, whenAlsoAWord: 16 };
const OTHER_NAME_COST = 14;
const MOST_POSITION_COST = 6;
const LETTERS_PER_POSITION_POINT = 6;

/**
 * True when the word that was found stops at `end`, or has only a plural ending after it.
 * @param {string} text
 * @param {number} end
 */
const isWholeWord = (text, end) => WHOLE_WORD_END.test(text.slice(end, end + LONGEST_ENDING));

/**
 * What it costs to fit a word to a food. 0 is a whole word at the front of its name.
 * @param {{ searchName: string, searchOtherNames: string }} food
 * @param {string} term in singular form
 * @param {number} startOfWordCost
 * @returns {number | null} null when it doesn't fit at all
 */
function costOfTerm(food, term, startOfWordCost) {
  const { searchName, searchOtherNames } = food;
  const needle = ' ' + term;
  let best = null;
  for (let at = searchName.indexOf(needle); at >= 0; at = searchName.indexOf(needle, at + 1)) {
    const positionCost = Math.min(MOST_POSITION_COST, at / LETTERS_PER_POSITION_POINT);
    const wordCost = isWholeWord(searchName, at + needle.length) ? 0 : startOfWordCost;
    if (best == null || positionCost + wordCost < best) best = positionCost + wordCost;
  }
  if (!searchOtherNames || (best != null && best <= OTHER_NAME_COST)) return best;
  const at = searchOtherNames.indexOf(needle);
  if (at < 0) return best;
  const isWhole = isWholeWord(searchOtherNames, at + needle.length);
  const cost = OTHER_NAME_COST + (isWhole ? 0 : startOfWordCost);
  return best == null || cost < best ? cost : best;
}

/* ---------- one search ---------- */

const SHORTEST_PART = 3; // of a word written as one: `cheese` + `burger`
const MOST_WORDS = 12;
const MOST_NEAR_HITS = 12;
const ENOUGH_HITS = 3;
const RECENT_ENTRIES = 600;

/** What reading a word another way costs. */
const READING_COST = { asTyped: 0, twoWords: 3, synonym: 4, typo: 9 };

/** Points for what a food is. Less is better. */
const RANK = {
  own: -200,
  everyday: -45,
  positionsPerPoint: 60, // the further down the everyday list, the less common
  recentlyUsed: -25,
  lettersPerPoint: 8, // a longer name is more specific than what was asked for
  unaskedRestaurant: 12,
};

/** Points for a food whose whole name was typed. */
const SAME_NAME = { otherName: -50, name: -40, startOfName: -8 };

/** What a result of a later, more forgiving attempt costs. */
const FORGIVING_COST = { besideExactHits: 200, alone: 5 };

/** A food that fits only some of the words needs this share of their meaning. */
const LEAST_SHARE_OF_MEANING = 0.36;
const MISSING_MEANING_COST = 220;

/** The person's own foods and products, shaped like the built-in ones for searching. */
const ownCandidates = () =>
  [
    ...state.foods.map(({ id, name }) => ({ key: 'c:' + id, name })),
    ...state.barcodes.map(({ code, name }) => ({ key: 'b:' + code, name })),
  ].map((food) => ({ ...food, isOwn: true, ...searchableNames(food.name) }));

/**
 * The words that matter in what was typed.
 * @param {string} query
 */
function wordsOfQuery(query) {
  const typed = toWords(query.trim().replace(LEADING_AMOUNT, '$1')).split(' ').filter(Boolean);
  const meaningful = typed.filter((word) => !SMALL_WORDS.has(word));
  return (meaningful.length ? meaningful : typed).slice(0, MOST_WORDS);
}

/**
 * Keeps the best score of each food, best first.
 * @param {SearchHit[]} hits
 * @param {number} most
 */
function rankHits(hits, most) {
  const bestByKey = new Map();
  for (const hit of hits) {
    const best = bestByKey.get(hit.key);
    if (!best || hit.score < best.score) bestByKey.set(hit.key, hit);
  }
  return [...bestByKey.values()].sort((a, b) => a.score - b.score).slice(0, most);
}

/** Holds what one search needs to know, so every step can use it. */
class FoodSearch {
  /** @param {string[]} words */
  constructor(words) {
    this.words = words;
    const own = ownCandidates();
    /** @type {any[]} */
    this.candidates = [...own, ...builtInFoods()];
    this.knownWords = vocabulary();
    this.ownWords = new Set(own.flatMap((food) => food.searchName.split(' ')).filter(Boolean));
    this.recentKeys = new Set(state.log.slice(-RECENT_ENTRIES).map((entry) => entry.key));
    this.namesARestaurant = RESTAURANTS.test(words.join(' '));
    this.startOfWordCosts = new Map();
    this.typedNames = new Set([
      toComparableName(words.join(' ')),
      words.map((word) => this.correctSpelling(word)).join(' '),
    ]);
  }

  /**
   * True when a known word starts with these letters.
   * @param {string} letters
   */
  startsKnownWord(letters) {
    for (const word of this.knownWords.keys()) if (word.startsWith(letters)) return true;
    for (const word of this.ownWords) if (word.startsWith(letters)) return true;
    return false;
  }

  /**
   * The word as the food list spells it, or as it was typed when nothing looks like it.
   * @param {string} word
   */
  correctSpelling(word) {
    const stem = singular(word);
    if (this.startsKnownWord(stem)) return stem;
    return guessWords(word, this.ownWords)[0] || word;
  }

  /**
   * The ways to read a typed word.
   * @param {string} word
   * @param {boolean} [isForgiving] also as a typo, even when it is a known word
   * @returns {Reading[]}
   */
  readingsOf(word, isForgiving = false) {
    const stem = singular(word);
    const readings = [{ terms: [stem], cost: READING_COST.asTyped }];
    if (/[^r]ies$/.test(word)) {
      readings.push({ terms: [word.replace(/ies$/, 'y')], cost: READING_COST.asTyped });
    }
    for (const terms of synonymsOf(word, stem)) {
      readings.push({ terms, cost: READING_COST.synonym });
    }
    if (isForgiving || !this.startsKnownWord(stem)) {
      readings.push(...this.splitInTwo(word));
      if (!this.knownWords.has(word)) {
        for (const guess of guessWords(word, this.ownWords)) {
          readings.push({ terms: [guess], cost: READING_COST.typo });
        }
      }
    }
    return readings;
  }

  /**
   * `cheeseburger` as `cheese` and `burger`.
   * @param {string} word
   */
  splitInTwo(word) {
    const readings = [];
    for (let at = SHORTEST_PART; at <= word.length - SHORTEST_PART; at++) {
      const [first, second] = [word.slice(0, at), word.slice(at)];
      if (this.knownWords.has(first) && this.knownWords.has(second)) {
        readings.push({
          terms: [singular(first), singular(second)],
          cost: READING_COST.twoWords,
        });
      }
    }
    return readings;
  }

  /**
   * What it costs when the term is only the start of a word in a name. Kept, because every food asks for it.
   * @param {string} term
   */
  startOfWordCost(term) {
    if (!this.startOfWordCosts.has(term)) {
      const isWord = PLURAL_ENDINGS.some((ending) => this.knownWords.has(term + ending));
      this.startOfWordCosts.set(
        term,
        isWord ? START_OF_WORD_COST.whenAlsoAWord : START_OF_WORD_COST.usual,
      );
    }
    return this.startOfWordCosts.get(term);
  }

  /**
   * The cheapest way to fit one typed word to a food.
   * @param {any} food
   * @param {Reading[]} readings
   * @returns {number | null} null when none of them fits
   */
  costOfWord(food, readings) {
    let best = null;
    for (const { terms, cost } of readings) {
      let total = cost;
      for (const term of terms) {
        const termCost = costOfTerm(food, term, this.startOfWordCost(term));
        if (termCost == null) {
          total = null;
          break;
        }
        total += termCost;
      }
      if (total != null && (best == null || total < best)) best = total;
    }
    return best;
  }

  /**
   * Points for what a food is, however well the words fit.
   * @param {BuiltInFood} food
   */
  rankOf(food) {
    let rank = 0;
    if (food.isOwn) rank = RANK.own;
    else if (food.isEveryday) rank = food.position / RANK.positionsPerPoint + RANK.everyday;
    if (this.recentKeys.has(food.key)) rank += RANK.recentlyUsed;
    rank += food.name.length / RANK.lettersPerPoint;
    const isUnaskedRestaurant =
      !this.namesARestaurant && !food.isEveryday && RESTAURANTS.test(food.searchName);
    if (isUnaskedRestaurant) rank += RANK.unaskedRestaurant;
    return rank + this.sameNameBonus(food);
  }

  /**
   * Points off for a food called exactly what was typed. Lower ranks come first, so the bonus is negative.
   * @param {BuiltInFood} food
   */
  sameNameBonus({ searchName, otherNames }) {
    if (this.typedNames.has(toComparableName(searchName.trim()))) return SAME_NAME.name;
    const isOtherName =
      otherNames &&
      otherNames.split(';').some((name) => this.typedNames.has(toComparableName(toWords(name))));
    if (isOtherName) return SAME_NAME.otherName;
    return searchName.startsWith(` ${this.words.join(' ')} `) ? SAME_NAME.startOfName : 0;
  }

  /**
   * The foods that every word fits.
   * @param {Reading[][]} readingsOfWords
   * @returns {SearchHit[]}
   */
  findAll(readingsOfWords) {
    const hits = [];
    for (const food of this.candidates) {
      let score = 0;
      for (const readings of readingsOfWords) {
        const cost = this.costOfWord(food, readings);
        if (cost == null) {
          score = null;
          break;
        }
        score += cost;
      }
      if (score != null) {
        hits.push({ key: food.key, name: food.name, score: score + this.rankOf(food) });
      }
    }
    return hits;
  }

  /** The words with two neighbours joined, wherever that makes a known word: `cheese burger`. */
  withJoinedWords() {
    const { words, knownWords } = this;
    const phrasings = [];
    for (let i = 0; i < words.length - 1; i++) {
      const joined = words[i] + words[i + 1];
      if (knownWords.has(joined) || knownWords.has(singular(joined))) {
        phrasings.push([...words.slice(0, i), joined, ...words.slice(i + 2)]);
      }
    }
    return phrasings;
  }

  /**
   * The foods that fit most of what was typed. Rare words say more than common ones.
   * @param {Reading[][]} readingsOfWords
   * @returns {SearchHit[]}
   */
  findNear(readingsOfWords) {
    const { candidates, words } = this;
    const meanings = readingsOfWords.map((readings) => {
      const matches = candidates.filter((food) => this.costOfWord(food, readings) != null).length;
      return matches ? Math.sqrt(Math.log(candidates.length / matches)) : 0;
    });
    const wholeMeaning = meanings.reduce((sum, meaning) => sum + meaning, 0);
    if (!wholeMeaning) return [];
    const hits = [];
    for (const food of candidates) {
      let meaning = 0;
      let cost = 0;
      readingsOfWords.forEach((readings, index) => {
        const wordCost = this.costOfWord(food, readings);
        if (wordCost == null) return;
        if (words[index].length > 2) meaning += meanings[index];
        cost += wordCost;
      });
      if (meaning <= wholeMeaning * LEAST_SHARE_OF_MEANING) continue;
      const missingCost = (1 - meaning / wholeMeaning) * MISSING_MEANING_COST;
      hits.push({
        key: food.key,
        name: food.name,
        score: cost + this.rankOf(food) + missingCost,
      });
    }
    return hits;
  }
}

const MOST_HITS = 40;

/**
 * Searches every food. The person's own come first, then everyday foods, then the long tail.
 * @param {string} query as typed
 * @param {number} [most]
 * @returns {{ hits: SearchHit[], isNear: boolean }} `isNear` when nothing fits all the words, so the screen can say that
 *   these are only close
 */
export function searchFoods(query, most = MOST_HITS) {
  const words = wordsOfQuery(query);
  if (!words.length) return { hits: [], isNear: false };
  const search = new FoodSearch(words);

  const exact = [words, ...search.withJoinedWords()].flatMap((phrasing) =>
    search.findAll(phrasing.map((word) => search.readingsOf(word))),
  );
  if (exact.length >= ENOUGH_HITS) return { hits: rankHits(exact, most), isNear: false };

  const readings = words.map((word) => search.readingsOf(word, true));
  const extraCost = exact.length ? FORGIVING_COST.besideExactHits : FORGIVING_COST.alone;
  const forgiving = search
    .findAll(readings)
    .map((hit) => ({ ...hit, score: hit.score + extraCost }));
  const hits = [...exact, ...forgiving];
  if (hits.length || words.length < 2) return { hits: rankHits(hits, most), isNear: false };

  const near = rankHits(search.findNear(readings), Math.min(most, MOST_NEAR_HITS));
  return { hits: near, isNear: near.length > 0 };
}
