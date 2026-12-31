/**
 * Showing weights and lengths in the person's own units. They are stored in kg and cm, whatever is shown.
 * @module domain/units
 */
import { formatNumber } from '../core/numbers.js';
import { state } from '../state/store.js';

const KG_PER_POUND = 0.45359237;
/** Centimetres in an inch. */
export const CM_PER_INCH = 2.54;
/** Inches in a foot. */
export const INCHES_PER_FOOT = 12;

/** True when pounds, inches and fluid ounces are shown. */
export const usesUsUnits = () => state.settings.units === 'us';

/** The unit for body weight, as chosen: `lb` or `kg`. */
export const weightUnit = () => (usesUsUnits() ? 'lb' : 'kg');
/** The unit for lengths, as chosen: `in` or `cm`. */
export const lengthUnit = () => (usesUsUnits() ? 'in' : 'cm');

/**
 * Kilograms as the number to show. Null stays null, here and in the three below.
 * @param {number} kg
 */
export function toShownWeight(kg) {
  if (kg == null) return null;
  return usesUsUnits() ? kg / KG_PER_POUND : kg;
}

/**
 * A typed weight as kilograms.
 * @param {number} weight
 */
export function fromShownWeight(weight) {
  if (weight == null) return null;
  return usesUsUnits() ? weight * KG_PER_POUND : weight;
}

/**
 * Centimetres as the number to show.
 * @param {number} cm
 */
export function toShownLength(cm) {
  if (cm == null) return null;
  return usesUsUnits() ? cm / CM_PER_INCH : cm;
}

/**
 * A typed length as centimetres.
 * @param {number} length
 */
export function fromShownLength(length) {
  if (length == null) return null;
  return usesUsUnits() ? length * CM_PER_INCH : length;
}

/**
 * A weight for a text field: one decimal, and no unit or thousands comma.
 * @param {number} kg
 */
export const editableWeight = (kg) => String(Number(toShownWeight(kg).toFixed(1)));

/**
 * A length for a text field.
 * @param {number} cm
 */
export const editableLength = (cm) => String(Number(toShownLength(cm).toFixed(1)));

/**
 * `176.4 lb`
 * @param {number} kg
 */
export const formatWeight = (kg) =>
  kg == null ? '—' : `${formatNumber(toShownWeight(kg), 1)} ${weightUnit()}`;

/**
 * `34.5 in`
 * @param {number} cm
 */
export const formatLength = (cm) =>
  cm == null ? '—' : `${formatNumber(toShownLength(cm), 1)} ${lengthUnit()}`;

/**
 * A height in inches, to the nearest half.
 * @param {number} cm
 */
export const toHalfInches = (cm) => Math.round((cm / CM_PER_INCH) * 2) / 2;

/**
 * `5′ 9.5″` or `176 cm`
 * @param {number} cm
 */
export function formatHeight(cm) {
  if (cm == null) return '—';
  if (!usesUsUnits()) return `${formatNumber(cm)} cm`;
  const inches = toHalfInches(cm);
  const feet = Math.floor(inches / INCHES_PER_FOOT);
  return `${feet}′ ${formatNumber(inches % INCHES_PER_FOOT, 1)}″`;
}
