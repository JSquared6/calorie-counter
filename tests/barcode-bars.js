// Draws the bars of a barcode number, as ones (black) and zeros (white), for the tests that show codes to the readers.

/** How each digit is drawn in the left half. The right half swaps black and white. */
const LEFT = [
  ...['0001101', '0011001', '0010011', '0111101', '0100011'],
  ...['0110001', '0101111', '0111011', '0110111', '0001011'],
];
/** The same bars with black and white the other way round. */
const swapped = (bars) => [...bars].map((bar) => (bar === '1' ? '0' : '1')).join('');
const RIGHT = LEFT.map(swapped);
/** The right half read backwards. Mixing it into the left half is how 13 digits fit in 12 places. */
const MIRRORED = RIGHT.map((bars) => [...bars].reverse().join(''));

/** Which left digits are mirrored (M) tells the first digit of an EAN-13. */
const FIRST_DIGIT = [
  ...['LLLLLL', 'LLMLMM', 'LLMMLM', 'LLMMML', 'LMLLMM'],
  ...['LMMLLM', 'LMMMLL', 'LMLMLM', 'LMLMML', 'LMMLML'],
];
/** And in a UPC-E, the short code on cans, it tells the check digit. */
const CHECK_DIGIT = [
  ...['MMMLLL', 'MMLMLL', 'MMLLML', 'MMLLLM', 'MLMMLL'],
  ...['MLLMML', 'MLLLMM', 'MLMLML', 'MLMLLM', 'MLLMLM'],
];

/** The bars of the left six digits, each plain or mirrored as the first digit asks. */
const drawLeft = (digits, pattern) =>
  digits.map((digit, at) => (pattern[at] === 'M' ? MIRRORED : LEFT)[digit]).join('');

/** The bars of a 13-digit EAN, or of an 8-digit UPC-E. */
export function barsOf(code) {
  const digits = [...code].map(Number);
  if (digits.length === 8)
    return `101${drawLeft(digits.slice(1, 7), CHECK_DIGIT[digits[7]])}010101`;
  const right = digits.slice(7).map((digit) => RIGHT[digit]);
  return `101${drawLeft(digits.slice(1, 7), FIRST_DIGIT[digits[0]])}01010${right.join('')}101`;
}
