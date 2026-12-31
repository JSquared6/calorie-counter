/**
 * Looking up a barcode in the list of products that ships with the app (`barcodes/`). The list is split into small
 * files, so a scan reads one of them. Nothing here asks another website.
 * @module domain/shipped-products
 */
import { productListPart } from '../core/barcode.js';
import { NUTRIENTS } from '../core/nutrients.js';

/** @typedef {import('../state/model.js').Product} Product */

/**
 * The file a barcode is in.
 * @param {string} code
 */
export const productListFile = (code) => `barcodes/${productListPart(code)}.txt`;

/** @type {Record<string, Product['check']>} */
const CHECKS = { s: 'size', n: 'numbers' };

/**
 * Reads one line: code, name, unit, grams per unit, usual units, check, then the eight numbers per 100 g. Blank means
 * the usual value, or unknown for a nutrient. `tools/build-barcodes.js` writes them.
 * @param {string} line
 * @returns {Product}
 */
function parseProductLine(line) {
  const [code, name, unitName, grams, units, check, ...nutrients] = line.split('\t');
  return {
    code,
    name,
    unitName: unitName || 'serving',
    gramsPerUnit: Number(grams) || 100,
    defaultUnits: Number(units) || 1,
    per100g: NUTRIENTS.map((_, index) => (nutrients[index] ? Number(nutrients[index]) : null)),
    src: 'off',
    check: CHECKS[check] || '',
  };
}

/**
 * Finds a product in the shipped list.
 * @param {string} code
 * @returns {Promise<Product | null | undefined>} null when the list doesn't have it, undefined when the file couldn't be
 *   read because its first download hasn't finished
 */
export async function findShippedProduct(code) {
  try {
    const response = await fetch(productListFile(code));
    if (!response.ok) return undefined;
    const text = await response.text();
    const line = text.split('\n').find((candidate) => candidate.startsWith(code + '\t'));
    return line ? parseProductLine(line) : null;
  } catch {
    return undefined;
  }
}
