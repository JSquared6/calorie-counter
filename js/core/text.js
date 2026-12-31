/**
 * Making names comparable: plain letters, single words, plurals taken off.
 * @module core/text
 */

/**
 * Lower case, with accents and apostrophes taken off: `Crème` becomes `creme`.
 * @param {unknown} text
 */
export const toPlainText = (text) =>
  String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '');

/**
 * Only letters, digits and %, with one space between words.
 * @param {unknown} text
 */
export const toWords = (text) =>
  toPlainText(text)
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();

const SHORTEST_PLURAL = 4;
/** @type {Record<string, string>} */
const PLURAL_STEMS = { rries: 'rr', oes: 'o', oe: 'o', berry: 'berr' };

/**
 * A word without its plural ending, so both forms compare the same: `eggs` and `egg`, `tomatoes` and `tomato`,
 * `blueberries` and `blueberry` (both become `blueberr`).
 * @param {string} word
 */
export function singular(word) {
  if (word.length < SHORTEST_PLURAL) return word;
  return word
    .replace(/rries$|oes?$|berry$/, (ending) => PLURAL_STEMS[ending])
    .replace(/([^s])s$/, '$1');
}

/**
 * Every word of a phrase in its {@link singular} form.
 * @param {string} phrase
 */
export const singularWords = (phrase) => phrase.split(' ').map(singular);
