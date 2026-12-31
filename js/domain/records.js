/**
 * Taking one record out of any of the lists, and putting it back.
 * @module domain/records
 */
import { changeRecord, state } from '../state/store.js';

/** @typedef {'log' | 'foods' | 'body' | 'barcodes'} ListName A list that a record can be deleted from. */

/**
 * Takes a record out of a list.
 * @param {ListName} list
 * @param {string} id the record's id, or the barcode of a product
 * @returns {(() => void) | null} puts it back where it was. Null when there is no such record.
 */
export function removeRecord(list, id) {
  /**
   * True for the record with this id. Products go by their barcode.
   * @param {{ id?: string, code?: string }} record
   */
  const isIt = (record) => (record.id ?? record.code) === id;
  /**
   * Replaces the list. TypeScript can't tell which list goes with which records.
   * @param {any} records
   */
  const setList = (records) =>
    changeRecord((all) => {
      all[list] = records;
    });

  const position = state[list].findIndex(isIt);
  if (position < 0) return null;
  const removed = state[list][position];
  setList(/** @type {any[]} */ (state[list]).filter((record) => !isIt(record)));
  return () => {
    const now = state[list];
    if (now.some(isIt)) return;
    setList([...now.slice(0, position), removed, ...now.slice(position)]);
  };
}
