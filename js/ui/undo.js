/**
 * Taking things back. Anything a person can delete, or add in bulk, gets an Undo in its toast (`ui/toast.js`).
 * @module ui/undo
 */
import { removeEntries } from '../domain/food-log.js';
import { save, state } from '../state/store.js';
import { render } from './router.js';
import { isSheetOpen } from './sheet.js';
import { haptics } from './sound.js';
import { showToast } from './toast.js';

/**
 * Saves, shows the result and says so. Call it after a change was taken back.
 * @param {string} message
 */
export function finishUndo(message) {
  save();
  haptics.tap();
  if (!isSheetOpen()) render();
  showToast(message);
}

/**
 * Deletes one record.
 * @param {'log' | 'foods' | 'body' | 'barcodes'} list
 * @param {string} id the record's id, or the barcode of a product
 * @returns {(() => void) | null} puts it back where it was. Null when there is no such record.
 */
export function deleteWithUndo(list, id) {
  const records = /** @type {any} */ (state); // TypeScript can't tell which list goes with which record
  /**
   * True for the record with this id. Products go by their barcode.
   * @param {{ id?: string, code?: string }} record
   */
  const isIt = (record) => (record.id ?? record.code) === id;
  const position = records[list].findIndex(isIt);
  if (position < 0) return null;
  const record = records[list][position];
  records[list] = records[list].filter((/** @type {any} */ other) => !isIt(other));
  save();
  return () => {
    if (!records[list].some(isIt)) {
      records[list] = [
        ...records[list].slice(0, position),
        record,
        ...records[list].slice(position),
      ];
    }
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
