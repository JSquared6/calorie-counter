/**
 * Taking things back. Anything a person can delete, or add in bulk, gets an Undo in its toast (`ui/toast.js`).
 * @module ui/undo
 */
import { removeEntries } from '../domain/food-log.js';
import { removeRecord } from '../domain/records.js';
import { render } from './router.js';
import { isSheetOpen } from './sheet.js';
import { haptics } from './sound.js';
import { showToast } from './toast.js';

/**
 * Shows the result and says so. Call it after a change was taken back.
 * @param {string} message
 */
export function finishUndo(message) {
  haptics.tap();
  if (!isSheetOpen()) render();
  showToast(message);
}

/**
 * Deletes one record.
 * @param {import('../domain/records.js').ListName} list
 * @param {string} id the record's id, or the barcode of a product
 * @returns {(() => void) | null} puts it back where it was. Null when there is no such record.
 */
export function deleteWithUndo(list, id) {
  const putBack = removeRecord(list, id);
  if (!putBack) return null;
  return () => {
    putBack();
    finishUndo('Put back');
  };
}

/**
 * Takes back everything one tap added to the log.
 * @param {string[]} ids
 */
export function undoAdding(ids) {
  removeEntries(ids);
  finishUndo('Taken back');
}
