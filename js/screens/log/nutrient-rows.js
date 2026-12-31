/**
 * All eight nutrients, one on each line.
 * @module screens/log/nutrient-rows
 */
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
import { openSheet } from '../../ui/sheet.js';

/** @typedef {import('../../core/nutrients.js').Nutrients} Nutrients */

/** Each line: its words, its place in a nutrient list, its unit and its decimals. */
const LINES = [
  { label: 'Calories', index: KCAL, unit: '', decimals: 0 },
  { label: 'Protein', index: PROTEIN, unit: ' g', decimals: 1 },
  { label: 'Carbs', index: CARBS, unit: ' g', decimals: 1 },
  { label: 'Fiber', index: FIBRE, unit: ' g', decimals: 1 },
  { label: 'Sugar', index: SUGAR, unit: ' g', decimals: 1 },
  { label: 'Fat', index: FAT, unit: ' g', decimals: 1 },
  { label: 'Saturated fat', index: SATURATED_FAT, unit: ' g', decimals: 1 },
  { label: 'Sodium', index: SODIUM, unit: ' mg', decimals: 0 },
];

/**
 * The list. A nutrient nobody logged shows a dash and never a zero.
 * @param {Nutrients} nutrients
 */
export function nutrientRows(nutrients) {
  const rows = LINES.map(({ label, index, unit, decimals }) => {
    const value = nutrients[index];
    const shown = value == null ? '—' : formatNumber(value, decimals) + unit;
    return `<div><dt>${label}</dt><dd>${shown}</dd></div>`;
  });
  return `<dl class="rows">${rows.join('')}</dl>`;
}

/**
 * Opens a sheet with all the numbers of a day.
 * @param {string} title
 * @param {Nutrients} nutrients
 */
export function openNutrients(title, nutrients) {
  openSheet(
    title,
    `${nutrientRows(nutrients)}<p class="muted">Some foods don’t list every number, so fiber, sugar, saturated fat and sodium can read a little low.</p>`,
  );
}
