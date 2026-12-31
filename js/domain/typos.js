/**
 * Guessing which word someone meant to type.
 * @module domain/typos
 */
import { singular } from '../core/text.js';
import { builtInFoods } from './foods.js';

const EVERYDAY_WORD_WEIGHT = 20;
const OWN_WORD_WEIGHT = 40;

/** @type {Map<string, number> | null} */
let vocabularyCache = null;

/** Every word of the built-in list, with how common it is. Everyday foods count most. */
export function vocabulary() {
  if (vocabularyCache) return vocabularyCache;
  vocabularyCache = new Map();
  for (const food of builtInFoods()) {
    const weight = food.isEveryday ? EVERYDAY_WORD_WEIGHT : 1;
    for (const word of (food.searchName + food.searchOtherNames).split(' ')) {
      if (word) vocabularyCache.set(word, (vocabularyCache.get(word) || 0) + weight);
    }
  }
  return vocabularyCache;
}

/**
 * How many slips turn one word into another: a letter missing, extra or wrong, or two swapped. This is the
 * Damerau-Levenshtein distance, worked out row by row. It stops counting past `max`.
 * @param {string} from
 * @param {string} to
 * @param {number} max
 */
function countSlips(from, to, max) {
  if (Math.abs(from.length - to.length) > max) return max + 1;
  /** @type {number[]} */
  let twoRowsBack = [];
  let previousRow = Array.from({ length: to.length + 1 }, (_, column) => column);
  for (let i = 1; i <= from.length; i++) {
    const row = [i];
    let fewest = i;
    for (let j = 1; j <= to.length; j++) {
      const isSameLetter = from[i - 1] === to[j - 1];
      let slips = Math.min(
        previousRow[j] + 1,
        row[j - 1] + 1,
        previousRow[j - 1] + (isSameLetter ? 0 : 1),
      );
      const isSwapped = i > 1 && j > 1 && from[i - 1] === to[j - 2] && from[i - 2] === to[j - 1];
      if (isSwapped) slips = Math.min(slips, twoRowsBack[j - 2] + 1);
      row.push(slips);
      fewest = Math.min(fewest, slips);
    }
    if (fewest > max) return max + 1;
    twoRowsBack = previousRow;
    previousRow = row;
  }
  return previousRow[to.length];
}

const OTHER_FIRST_LETTER_COST = 0.7;
const HALF_TYPED_COST = 0.5;
const NEARLY_AS_LIKELY = 0.2;
const MOST_GUESSES = 5;

/** Lengths in letters. Short words have too many neighbours to guess from. */
const SHORTEST_GUESSABLE = 4;
const SHORTEST_GUESS = 3;
/** From this length a word may have two slips, and may be only half typed. */
const LONG_WORD = 7;
const HALF_TYPED_WORD = 5;

/**
 * The likeliest words someone meant: the fewest slips, the same first letter, then the commonest word.
 * @param {string} word as typed
 * @param {Iterable<string>} ownWords words in the names of the person's own foods
 * @returns {string[]} in singular form, the likeliest first
 */
export function guessWords(word, ownWords) {
  if (word.length < SHORTEST_GUESSABLE || /\d/.test(word)) return [];
  const maxSlips = word.length >= LONG_WORD ? 2 : 1;
  /** @type {{ candidate: string, cost: number, weight: number }[]} */
  const guesses = [];
  /**
   * Adds a word to the guesses when it is few enough slips away.
   * @param {string} candidate
   * @param {number} weight
   */
  const consider = (candidate, weight) => {
    if (candidate.length < SHORTEST_GUESS || candidate === word) return;
    let slips = countSlips(word, candidate, maxSlips);
    const mayBeHalfTyped = word.length >= HALF_TYPED_WORD && candidate.length > word.length;
    if (slips > maxSlips && mayBeHalfTyped) {
      slips = countSlips(word, candidate.slice(0, word.length), 1) + HALF_TYPED_COST;
    }
    if (slips > maxSlips) return;
    const cost = slips + (candidate[0] === word[0] ? 0 : OTHER_FIRST_LETTER_COST);
    guesses.push({ candidate, cost, weight });
  };
  for (const [candidate, weight] of vocabulary()) consider(candidate, weight);
  for (const candidate of ownWords) consider(candidate, OWN_WORD_WEIGHT);
  guesses.sort((a, b) => a.cost - b.cost || b.weight - a.weight);
  return guesses
    .filter(({ cost }) => cost <= guesses[0].cost + NEARLY_AS_LIKELY)
    .slice(0, MOST_GUESSES)
    .map(({ candidate }) => singular(candidate));
}
