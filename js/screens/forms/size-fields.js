/**
 * The fields for tape measurements, used by setup and Progress.
 * @module screens/forms/size-fields
 */
import { $ } from '../../core/dom.js';
import { isWithinLimit } from '../../core/limits.js';
import { parseNumber } from '../../core/numbers.js';
import { editableLength, fromShownLength, lengthUnit } from '../../domain/units.js';
import { BODY_SIZES } from '../../state/model.js';
import { textField } from '../../ui/controls.js';

/** @typedef {import('../../state/model.js').BodyRecord} BodyRecord */

const fieldId = (size) => 'b_' + size;

/**
 * One field for each tape measurement.
 * @param {Partial<BodyRecord>} [record] what to fill in
 */
export function sizeFields(record) {
  const fields = Object.entries(BODY_SIZES).map(([size, name]) => {
    const value = record?.[size] == null ? '' : editableLength(record[size]);
    return textField(fieldId(size), `${name} (${lengthUnit()})`, value);
  });
  return `<div class="g2">${fields.join('')}</div>`;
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
