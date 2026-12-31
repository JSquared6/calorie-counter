/**
 * Rounding, showing and reading numbers.
 * @module core/numbers
 */

const THOUSANDS_WITH_COMMAS = /^\d{1,3}(,\d{3})+(\.\d+)?$/;
const PLAIN_DECIMAL = /^\d*\.?\d+$|^\d+\.$/;

/**
 * True for a real number: not NaN, not Infinity, not text.
 * @param {unknown} value
 * @returns {value is number}
 */
export const isNumber = (value) => typeof value === 'number' && isFinite(value);

/**
 * True for a number from `low` to `high`, both included.
 * @param {unknown} value
 * @param {number} low
 * @param {number} high
 * @returns {value is number}
 */
export const isNumberBetween = (value, low, high) =>
  isNumber(value) && value >= low && value <= high;

/**
 * The number, or the nearest end of the range when it falls outside.
 * @param {number} value
 * @param {number} low
 * @param {number} high
 */
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/**
 * Rounds to two decimals. Unknown (null) stays null.
 * @param {number | null} value
 */
export const roundTo2 = (value) => (value == null ? null : Math.round(value * 100) / 100);

const FOUR_DECIMALS = 10000;

/**
 * Rounds to four decimals. Unknown (null) stays null.
 * @param {number | null} value
 */
export const roundTo4 = (value) =>
  value == null ? null : Math.round(value * FOUR_DECIMALS) / FOUR_DECIMALS;

/**
 * Rounds to the nearest ten, as calorie targets are shown.
 * @param {number} value
 */
export const roundToTen = (value) => Math.round(value / 10) * 10;

/**
 * The mean of a list, or null when it is empty.
 * @param {number[]} values
 */
export const average = (values) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

/**
 * A number as text for the screen. Every number shown goes through here, so NaN or Infinity can never show: they
 * become a dash.
 * @param {number | null | undefined} value
 * @param {number} [decimals] the most decimals to show
 * @returns {string} for example `1,200` or `12.5`
 */
export function formatNumber(value, decimals = 0) {
  if (!isNumber(value)) return '—';
  const rounded = Number(value.toFixed(decimals)) || 0; // `|| 0` turns -0 into 0
  return rounded.toLocaleString('en-US', { maximumFractionDigits: decimals });
}

/**
 * Reads a number someone typed: `1,200`, `1200`, `12.5` or `12,5`.
 * @param {unknown} text
 * @returns {number | null} null when blank, NaN when it isn't a number
 */
export function parseNumber(text) {
  let digits = String(text ?? '').trim();
  if (!digits) return null;
  if (THOUSANDS_WITH_COMMAS.test(digits)) digits = digits.replace(/,/g, '');
  digits = digits.replace(',', '.');
  return PLAIN_DECIMAL.test(digits) ? Number(digits) : NaN;
}
