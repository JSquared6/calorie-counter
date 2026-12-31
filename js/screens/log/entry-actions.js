/**
 * Duplicating and deleting what is in the log.
 * @module screens/log/entry-actions
 */
import { $ } from '../../core/dom.js';
import { findEntry, logAgain } from '../../domain/food-log.js';
import { render } from '../../ui/router.js';
import { closeSheet, isSheetOpen } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { deleteWithUndo, undoAdding } from '../../ui/undo.js';

const NAME_IN_TOAST_MAX = 40;

/** Shows Today as it is now. A sheet that closes draws the screen by itself. */
function returnToScreen() {
  if (isSheetOpen()) closeSheet();
  else render();
}

/**
 * Deletes an entry with one tap, because Undo brings it back.
 * @param {string} id
 */
export function deleteEntry(id) {
  const undo = deleteWithUndo('log', id);
  if (!undo) return;
  haptics.tap();
  returnToScreen();
  showToast('Deleted', undo);
}

/**
 * Logs an entry a second time, on the same day and at the same time.
 * @param {string} id
 */
export function duplicateEntry(id) {
  const entry = findEntry(id);
  if (!entry) return;
  const copy = logAgain(entry, { date: entry.date });
  sounds.click();
  haptics.tap();
  returnToScreen();
  showToast(`${entry.name.slice(0, NAME_IN_TOAST_MAX)} added again`, () => undoAdding([copy.id]));
}

/**
 * The two buttons at the end of a sheet that changes an entry.
 * @param {string} deleteId
 */
export const entryButtons = (deleteId) =>
  '<div class="two-columns"><button type="button" class="btn plain" id="entryDuplicate">Duplicate</button>' +
  `<button type="button" class="btn plain" id="${deleteId}">Delete</button></div>`;

/**
 * Makes the Duplicate and Delete buttons work.
 * @param {string} deleteId
 * @param {string} entryId
 */
export function wireEntryButtons(deleteId, entryId) {
  $('#entryDuplicate').addEventListener('click', () => duplicateEntry(entryId));
  $('#' + deleteId).addEventListener('click', () => deleteEntry(entryId));
}
