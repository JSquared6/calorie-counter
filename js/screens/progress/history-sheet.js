/**
 * The list of every weigh-in and measurement, newest first.
 * @module screens/progress/history-sheet
 */
import { byDate, formatDayName } from '../../core/dates.js';
import { escapeHtml } from '../../core/dom.js';
import { formatWeight } from '../../domain/units.js';
import { BODY_SIZE_FIELDS } from '../../state/model.js';
import { state } from '../../state/store.js';
import { render } from '../../ui/router.js';
import { openSheet } from '../../ui/sheet.js';
import { openBody } from './body-sheet.js';

/** @typedef {import('../../state/model.js').BodyRecord} BodyRecord */

const ROWS_MAX = 400;

/**
 * One weigh-in in the list, which opens it to change it.
 * @param {BodyRecord} record
 */
function recordRow(record) {
  const count = BODY_SIZE_FIELDS.filter((size) => record[size] != null).length;
  const sizes = count ? `<small>${count} measurement${count > 1 ? 's' : ''}</small>` : '';
  const weight = record.kg == null ? '' : formatWeight(record.kg);
  return `<button class="food" data-record="${escapeHtml(record.id)}"><span class="row-text"><b>${escapeHtml(formatDayName(record.date))}</b>${sizes}</span><span class="row-number">${weight}</span></button>`;
}

/** Opens the list of weigh-ins and measurements. A tap on one changes it. */
export function openHistory() {
  const records = [...state.body].sort(byDate).reverse().slice(0, ROWS_MAX);
  const rows = records.map(recordRow).join('');
  const body = openSheet('History', rows || '<p class="muted">Nothing here yet.</p>', {
    onClose: render,
  });
  body.addEventListener('click', (event) => {
    const row = event.target.closest('[data-record]');
    if (row) openBody(row.dataset.record);
  });
}
