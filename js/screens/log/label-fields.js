/**
 * The number fields of a nutrition label, shared by every form that takes them.
 * @module screens/log/label-fields
 */
import { $ } from '../../core/dom.js';
import { isWithinLimit } from '../../core/limits.js';
import { parseNumber, roundTo2 } from '../../core/numbers.js';
import {
  areNutrientsWithinLimits,
  CARBS,
  energyFromMacros,
  FAT,
  KCAL,
  limitOfNutrient,
  NUTRIENTS,
  PROTEIN,
  unknownNutrients,
} from '../../core/nutrients.js';
import { textField } from '../../ui/controls.js';

/** @typedef {import('../../core/nutrients.js').Nutrients} Nutrients */

/** The words beside each field, in the order of a nutrient list. */
const FIELD_LABELS = [
  'Calories',
  'Protein (g)',
  'Carbs (g)',
  'Fat (g)',
  'Fiber (g)',
  'Sugar (g)',
  'Saturated fat (g)',
  'Sodium (mg)',
];

/** All the fields of a label. */
export const ALL_FIELDS = NUTRIENTS.length;
/** Calories, protein, carbs and fat. */
export const MAIN_FIELDS = 4;

/**
 * The field of the nutrient at a position.
 * @param {number} index
 */
export const nutrientField = (index) => $('#nutrient_' + NUTRIENTS[index]);

/**
 * The fields.
 * @param {Nutrients | null | undefined} nutrients what they start with
 * @param {number} count {@link ALL_FIELDS} or {@link MAIN_FIELDS}
 */
export function nutrientFields(nutrients, count) {
  const fields = FIELD_LABELS.slice(0, count).map((label, index) =>
    textField('nutrient_' + NUTRIENTS[index], label, nutrients?.[index]),
  );
  return `<div class="two-columns">${fields.join('')}</div>`;
}

/**
 * Puts numbers in the first fields.
 * @param {Nutrients} nutrients
 * @param {number} count
 */
export function fillNutrientFields(nutrients, count) {
  nutrients.slice(0, count).forEach((value, index) => {
    nutrientField(index).value = value == null ? '' : String(value);
  });
}

/**
 * Reads the fields. Blank calories are added up from protein, carbs and fat.
 * @param {number} count
 * @returns {{ nutrients: Nutrients, problem?: undefined } | { problem: string, nutrients?: undefined }}
 */
export function readNutrientFields(count) {
  const nutrients = unknownNutrients();
  for (let index = 0; index < count; index++) {
    const value = parseNumber(nutrientField(index).value);
    if (value == null) continue;
    if (!isWithinLimit(value, limitOfNutrient(index))) {
      return { problem: `Check ${FIELD_LABELS[index].toLowerCase()}` };
    }
    nutrients[index] = roundTo2(value);
  }
  if (nutrients[KCAL] != null) return { nutrients };

  const hasMacros = [PROTEIN, CARBS, FAT].some((index) => nutrients[index] != null);
  if (!hasMacros) return { problem: 'Enter the calories' };
  nutrients[KCAL] = Math.round(energyFromMacros(nutrients));
  if (!areNutrientsWithinLimits(nutrients)) {
    return { problem: 'Those grams add up to too much. Check them.' };
  }
  return { nutrients };
}
