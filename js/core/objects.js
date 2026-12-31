/**
 * Small helpers for objects and ids.
 * @module core/objects
 */

/**
 * True when `key` is the object's own key, never an inherited one such as `__proto__`.
 * @param {object | null | undefined} object
 * @param {PropertyKey} key
 * @returns {boolean}
 */
export const hasOwn = (object, key) =>
  object != null && Object.prototype.hasOwnProperty.call(object, key);

const BASE_36 = 36;
const MOMENT_LENGTH = 8; // a time in milliseconds, in base 36, until the year 2059
const COUNTER_LENGTH = 4;
const COUNTER_LIMIT = BASE_36 ** COUNTER_LENGTH;
let idCounter = Math.floor(Math.random() * COUNTER_LIMIT);

/**
 * A new unique id: the moment, then four characters that count up from a random start, so two ids made in the same
 * millisecond never match.
 * @returns {string} twelve characters, 0-9 and a-z
 */
export function newId() {
  idCounter = (idCounter + 1) % COUNTER_LIMIT;
  return Date.now().toString(BASE_36) + idCounter.toString(BASE_36).padStart(COUNTER_LENGTH, '0');
}

/**
 * The moment an id was made, read back from its first characters. Null for an id this app didn't make.
 * @param {string} id
 * @returns {Date | null}
 */
export function dateOfId(id) {
  if (!/^[0-9a-z]{12}/.test(id)) return null;
  return new Date(parseInt(id.slice(0, MOMENT_LENGTH), BASE_36));
}
