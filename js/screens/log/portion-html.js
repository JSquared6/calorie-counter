/**
 * The HTML of the portion sheet.
 * @module screens/log/portion-html
 */
import { escapeHtml } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import {
  CARBS,
  FAT,
  FIBRE,
  KCAL,
  PROTEIN,
  SATURATED_FAT,
  SODIUM,
  SUGAR,
} from '../../core/nutrients.js';
import { COMMON_UNITS } from '../../core/serving-size.js';
import { choiceRow, textField } from '../../ui/controls.js';
import { isWeighedThing } from './portion-amount.js';

/** @typedef {import('../../core/nutrients.js').Nutrients} Nutrients */
/** @typedef {import('./portion-amount.js').PortionAmount} PortionAmount the amount on the sheet */
/** @typedef {import('../../state/model.js').Product} Product */

const LIGHT_UNIT_GRAMS = 20; // below this a decimal matters
const UNIT_CHIPS_MAX = 6;

/**
 * A number for a text field, without thousands commas.
 * @param {number} value
 */
export const editableNumber = (value) => formatNumber(value, 2).replace(/,/g, '');

/**
 * Says whether a scanned product is known, and what its numbers are based on.
 * @param {Product} product
 * @param {{ isSaved: boolean, isEdited: boolean, kcalInOne: number | null }} known
 */
export function productNote(product, { isSaved, isEdited, kcalInOne }) {
  if (isSaved && !product.check) return tagLine('<span class="tag">Saved</span>', '');
  if (product.check || isSaved) return tagLine('', '');
  return tagLine(
    '',
    isEdited
      ? 'Your numbers. They’re saved when you add it.'
      : `New to you. One ${escapeHtml(product.unitName)} is ${formatNumber(kcalInOne)} calories. Does the label agree?`,
  );
}

/**
 * The line under the name of a product: a tag, a few words, or both.
 * @param {string} tag
 * @param {string} words
 */
const tagLine = (tag, words) =>
  `<div class="tags">${tag}<span class="muted" id="portionTag">${words}</span></div>`;

/**
 * Asks for the calories on the label, when a product's size or numbers can't be trusted.
 * @param {Product['check']} check
 * @param {string} unitName
 */
export function labelQuestion(check, unitName) {
  const units = [...new Set([unitName, ...COMMON_UNITS])].slice(0, UNIT_CHIPS_MAX);
  const chips = units.map(
    (unit) =>
      `<button type="button" class="chip" data-unit="${escapeHtml(unit)}" aria-pressed="${unit === unitName}">${escapeHtml(unit)}</button>`,
  );
  const problem =
    check === 'size' ? 'The list doesn’t say how big this is.' : 'These numbers don’t add up.';
  return (
    `<div class="tile inset stack question"><p><b>${problem}</b> Copy the calories from the label and the rest is worked out.</p>` +
    `<div class="chips wrap" id="labelUnits" role="group" aria-label="What the label counts in">${chips.join('')}</div>` +
    `${textField('labelCalories', 'Calories on the label', '', { attributes: 'maxlength="6"' })}</div>`
  );
}

/**
 * The units to choose from: `cup (240 g)`.
 * @param {PortionAmount} amount
 */
export const unitOptions = ({ units, unitIndex }) =>
  units
    .map((unit, index) => {
      const decimals = unit.ug < LIGHT_UNIT_GRAMS ? 1 : 0;
      const grams = isWeighedThing(unit) ? ` (${formatNumber(unit.ug, decimals)} g)` : '';
      const selected = index === unitIndex ? ' selected' : '';
      return `<option value="${index}"${selected}>${escapeHtml(unit.label)}${grams}</option>`;
    })
    .join('');

/**
 * The switch between the food's own unit (`u`) and grams (`g`), for a food that has both.
 * @param {PortionAmount} amount
 */
export function gramsSwitch(amount) {
  if (!amount.canSwitchToGrams) return '';
  let chosen = '';
  if (amount.unit.label === 'g') chosen = 'g';
  else if (amount.unitIndex === amount.homeIndex) chosen = 'u';
  const choices = [
    ['u', amount.homeUnit.label],
    ['g', 'Grams'],
  ];
  return choiceRow('portionMode', choices, chosen, 'Log by');
}

const MINOR_NUTRIENTS = [
  { label: 'Fiber', index: FIBRE, unit: ' g', decimals: 1 },
  { label: 'Sugar', index: SUGAR, unit: ' g', decimals: 1 },
  { label: 'Sat. fat', index: SATURATED_FAT, unit: ' g', decimals: 1 },
  { label: 'Sodium', index: SODIUM, unit: ' mg', decimals: 0 },
];

/**
 * The numbers in two lines, the everyday ones first. What a food doesn't list is left out.
 * @param {Nutrients} nutrients
 */
export function nutrientLines(nutrients) {
  const minor = MINOR_NUTRIENTS.filter(({ index }) => nutrients[index] != null).map(
    ({ label, index, unit, decimals }) =>
      `${label} ${formatNumber(nutrients[index], decimals)}${unit}`,
  );
  return (
    `<b>${formatNumber(nutrients[PROTEIN])} g protein · ${formatNumber(nutrients[CARBS])} g carbs · ` +
    `${formatNumber(nutrients[FAT])} g fat</b><small>${minor.join(' · ')}</small>`
  );
}

/**
 * ` · 250 cal`, for the button.
 * @param {Nutrients | null} nutrients
 */
export const caloriesOnButton = (nutrients) =>
  nutrients ? ` · ${formatNumber(nutrients[KCAL])} cal` : '';
