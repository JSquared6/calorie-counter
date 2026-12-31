/**
 * Barcode numbers, and the list of products that ships with the app.
 * @module core/barcode
 */

/**
 * True when the last digit is the right check digit: counted from the right, the other digits weigh 3, 1, 3, 1 …
 * and the check digit brings their sum up to a multiple of ten.
 * @param {string} code
 */
function hasValidCheckDigit(code) {
  const digits = code.split('').map(Number);
  const checkDigit = digits.pop();
  const sum = digits
    .reverse()
    .reduce((total, digit, index) => total + digit * (index % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === checkDigit;
}

/**
 * Writes out the short code on cans (UPC-E) as the full UPC-A it stands for. The last of its six middle digits says
 * where the missing zeros go.
 * @param {string} code eight digits
 * @returns {string} twelve digits, or `''` when it isn't a UPC-E
 */
function expandUpcE(code) {
  if (!/^[01]\d{7}$/.test(code)) return '';
  const [system, a, b, c, d, e, rule, checkDigit] = code;
  let middle;
  if (rule < '3') middle = `${a}${b}${rule}0000${c}${d}${e}`;
  else if (rule === '3') middle = `${a}${b}${c}00000${d}${e}`;
  else if (rule === '4') middle = `${a}${b}${c}${d}00000${e}`;
  else middle = `${a}${b}${c}${d}${e}0000${rule}`;
  return system + middle + checkDigit;
}

/**
 * A scanned or typed barcode as the app stores it: digits only, with a valid check digit. A 12-digit UPC-A and its
 * 13-digit form with a leading 0 are one product, so both become 13 digits.
 * @param {unknown} text
 * @param {string} [format] what the reader called it, such as `UPC-E`
 * @returns {string} `''` when it isn't a barcode
 */
export function normalizeBarcode(text, format = '') {
  let code = String(text).replace(/\D/g, '');
  if (code.length === 8 && (/upc.?e/i.test(format) || !hasValidCheckDigit(code))) {
    code = expandUpcE(code) || code;
  }
  if (![8, 12, 13, 14].includes(code.length) || !hasValidCheckDigit(code)) return '';
  if (code.length === 12) return '0' + code;
  return code.length === 14 && code[0] === '0' ? code.slice(1) : code;
}

/** How many files the shipped list is split into, so a scan reads only a small one. Same as in `sw.js`. */
export const PRODUCT_LIST_PARTS = 64;

/**
 * Which part of the shipped list a barcode is in.
 * @param {string} code
 */
export const productListPart = (code) => Number(BigInt(code) % BigInt(PRODUCT_LIST_PARTS));
