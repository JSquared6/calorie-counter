/**
 * Adding or changing a weigh-in, with tape measurements and body fat. Any mix of fields will do, one record a day.
 * @module screens/progress/body-sheet
 */
import { isDateKey, today } from '../../core/dates.js';
import { $, $$ } from '../../core/dom.js';
import { isWithinLimit, LIMITS } from '../../core/limits.js';
import { formatNumber, parseNumber } from '../../core/numbers.js';
import { latestWeighIn, saveBodyRecord } from '../../domain/body.js';
import { editableWeight, fromShownWeight, toShownWeight, weightUnit } from '../../domain/units.js';
import { BODY_SIZE_FIELDS } from '../../state/model.js';
import { state } from '../../state/store.js';
import { bigNumberInput, confirmOnSecondTap, selectOnFocus, textField } from '../../ui/controls.js';
import { render } from '../../ui/router.js';
import { rulerHtml, wireRuler } from '../../ui/ruler.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { deleteWithUndo } from '../../ui/undo.js';
import { readSizeFields, sizeFields } from '../forms/size-fields.js';

/** @typedef {import('../../state/model.js').BodyRecord} BodyRecord */

/** How far the ruler reaches on either side of the weight. */
const RULER_REACH = 15;
const RULER_STEPS = { step: 0.1, stepsPerLabel: 10 };

/**
 * The form for a weigh-in and the tape measurements, filled in when it changes an old one.
 * @param {BodyRecord | undefined} record the one being changed
 * @param {BodyRecord | undefined} last the last weigh-in
 */
function formHtml(record, last) {
  const weight = record?.kg == null ? '' : editableWeight(record.kg);
  const placeholder = last && !record ? formatNumber(toShownWeight(last.kg), 1) : '—';
  const weightInput = bigNumberInput(
    'bKg',
    `Weight (${weightUnit()})`,
    weight,
    `placeholder="${placeholder}"`,
  );
  const hasSizes = record && BODY_SIZE_FIELDS.some((size) => record[size] != null);
  return `<form id="bForm" class="stack" autocomplete="off">
      <label class="f">Date<input type="date" id="bDate" value="${record ? record.date : today()}" max="${today()}"></label>
      <div class="amt">${weightInput}<span>${weightUnit()}</span></div>
      ${rulerHtml('bR', 'Weight')}
      ${last && !record ? '<div class="chips"><button type="button" class="chip" id="bSame">Same as last time</button></div>' : ''}
      <details${hasSizes ? ' open' : ''}><summary>Tape measurements and body fat</summary>
        <p class="muted">Fill in what you like. Measure the waist at the belly button, relaxed. The same time of day each week works best.</p>
        ${sizeFields(record)}${textField('bFat', 'Body fat (%)', record?.fat)}
      </details>
      <button class="btn primary" id="bSave">Save</button>
    </form>
    ${record ? '<button class="btn plain" id="bDel">Delete</button>' : ''}`;
}

/**
 * Opens the form.
 * @param {string} [id] the record to change. Without it, a new one.
 */
export function openBody(id) {
  const record = state.body.find((other) => other.id === id);
  const last = latestWeighIn();
  openSheet(record ? 'Edit' : 'How are you today?', formHtml(record, last), { onClose: render });
  wireWeight(record, last);

  $('#bForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const problem = saveForm(record, last);
    if (problem) {
      showToast(problem);
      return;
    }
    sounds.click();
    haptics.tap();
    closeSheet();
    showToast('Saved');
  });
  $('#bDel')?.addEventListener('click', (event) => {
    confirmOnSecondTap(event.target, 'Tap again to delete', () => {
      const undo = deleteWithUndo('body', record.id);
      closeSheet();
      showToast('Deleted', undo);
    });
  });
}

/**
 * The weight field and its ruler. The ruler starts at the last weight but fills in the number only when it is moved, and
 * nothing can be saved until something is filled in, so last week's weight is never logged by accident.
 * @param {BodyRecord | null} record
 * @param {BodyRecord | null} last
 */
function wireWeight(record, last) {
  const input = $('#bKg');
  const rulerElement = $('#bR');

  /** A new record needs at least one number before it can be saved. */
  const updateSaveButton = () => {
    const inputs = $$('#bForm input:not([type=date])');
    $('#bSave').disabled = !record && !inputs.some(({ value }) => value.trim());
  };
  const ruler = wireRuler('bR', (weight) => {
    input.value = String(weight);
    updateSaveButton();
  });
  /**
   * Moves the ruler to a typed weight, with a new scale when it is off the present one.
   * @param {number | null} weight
   */
  const showOnRuler = (weight) => {
    if (!isWithinLimit(fromShownWeight(weight), 'kg')) return;
    if (!ruler.covers(weight)) {
      const middle = Math.round(weight);
      ruler.setScale({
        from: Math.max(1, middle - RULER_REACH),
        to: middle + RULER_REACH,
        ...RULER_STEPS,
        unit: weightUnit(),
      });
    }
    rulerElement.hidden = false;
    ruler.moveTo(weight);
  };

  rulerElement.hidden = true;
  showOnRuler(toShownWeight((record || last)?.kg));
  updateSaveButton();
  selectOnFocus(input);
  $('#bForm').addEventListener('input', (event) => {
    if (event.target === input) showOnRuler(parseNumber(input.value));
    updateSaveButton();
  });
  $('#bSame')?.addEventListener('click', () => {
    input.value = editableWeight(last.kg);
    haptics.tap();
    showOnRuler(toShownWeight(last.kg));
    updateSaveButton();
  });
}

/**
 * The weight typed, in kg. The same number as shown means the same weight, to the gram.
 * @param {BodyRecord | null} record
 * @param {BodyRecord | null} last
 */
function readWeight(record, last) {
  const weight = parseNumber($('#bKg').value);
  const shownKg = (record || last)?.kg;
  const isUnchanged = shownKg != null && weight === Number(editableWeight(shownKg));
  return isUnchanged ? shownKg : fromShownWeight(weight);
}

/**
 * Saves the form. Returns what is wrong, or `''`.
 * @param {BodyRecord | null} record
 * @param {BodyRecord | null} last
 * @returns {string} what needs fixing, or `''`
 */
function saveForm(record, last) {
  const date = $('#bDate').value;
  const kg = readWeight(record, last);
  const fat = parseNumber($('#bFat').value);
  const { sizes, problem } = readSizeFields();

  if (!isDateKey(date) || date > today()) return 'Pick a date up to today';
  if (kg != null && !isWithinLimit(kg, 'kg')) return `Check the weight in ${weightUnit()}`;
  if (fat != null && !isWithinLimit(fat, 'fat')) {
    return `Body fat should be between ${LIMITS.fat[0]} and ${LIMITS.fat[1]}`;
  }
  if (problem) return problem;
  const isEmpty = kg == null && fat == null && !Object.keys(sizes).length;
  if (isEmpty) return 'Fill in at least one number';

  if (record) {
    // A field that was emptied is taken out.
    /** @type {Partial<BodyRecord>} */
    const noSizes = {};
    for (const size of BODY_SIZE_FIELDS) noSizes[size] = null;
    saveBodyRecord(date, { ...noSizes, ...sizes, kg, fat }, record.id);
  } else {
    // A blank field leaves what this day already had.
    const filledIn = Object.entries({ ...sizes, kg, fat }).filter(([, value]) => value != null);
    saveBodyRecord(date, Object.fromEntries(filledIn));
  }
  return '';
}
