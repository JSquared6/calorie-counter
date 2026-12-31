/**
 * The fields for tape measurements, used by setup and Progress.
 * @module screens/forms/size-fields
 */
import { $ } from '../../core/dom.js';
import { isWithinLimit } from '../../core/limits.js';
import { parseNumber } from '../../core/numbers.js';
import { editableLength, fromShownLength, lengthUnit } from '../../domain/units.js';
import { BODY_SIZE_FIELDS, BODY_SIZES } from '../../state/model.js';
import { textField } from '../../ui/controls.js';

/** @typedef {import('../../state/model.js').BodyRecord} BodyRecord */

/**
 * The id of the field for one tape measurement.
 * @param {string} size
 */
const fieldId = (size) => 'size_' + size;

/**
 * One field for each tape measurement.
 * @param {Partial<BodyRecord>} [record] what to fill in
 */
export function sizeFields(record) {
  const fields = BODY_SIZE_FIELDS.map((size) => {
    const value = record?.[size] == null ? '' : editableLength(record[size]);
    return textField(fieldId(size), `${BODY_SIZES[size]} (${lengthUnit()})`, value);
  });
  return `<div class="two-columns">${fields.join('')}</div>`;
}

/**
 * Reads the fields that are filled in.
 * @returns {{ sizes?: Record<string, number>, problem?: string }} the sizes in cm, or what needs fixing
 */
export function readSizeFields() {
  /** @type {Record<string, number>} */
  const sizes = {};
  for (const [size, name] of Object.entries(BODY_SIZES)) {
    const length = parseNumber($('#' + fieldId(size)).value);
    if (length == null) continue;
    const cm = fromShownLength(length);
    if (!isWithinLimit(cm, 'size')) return { problem: `Check ${name.toLowerCase()}` };
    sizes[size] = cm;
  }
  return { sizes };
}
