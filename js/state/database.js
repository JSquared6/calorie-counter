/**
 * Where the record is kept: IndexedDB, with a copy ("the mirror") in localStorage.
 *
 * IndexedDB can be missing or blocked, as in private browsing. The app then runs on the mirror alone. The names and
 * the version below are frozen: renaming a database or a store strands what people have saved.
 * @module state/database
 */
import { APP_ID } from '../config.js';
import { schemaVersionOf } from './migrations.js';

/** @typedef {import('./model.js').AppState} AppState */
/** @typedef {import('./model.js').Product} Product */

/** The key the record is saved under. */
export const STATE_KEY = 'state';

/**
 * The version only goes up: an app that opens a lower one than the phone has gets no database at all. Bringing back an
 * old release keeps this number.
 */
const DATABASE_VERSION = 2;
const RECORD_STORE = 'kv';
const PRODUCT_STORE = 'custom_barcodes'; // one row for each barcode; in memory they are `state.barcodes`
const FIRST_SCHEMA_WITH_PRODUCT_STORE = 4;

/** Never hang start-up on a database that doesn't open. */
const OPEN_TIMEOUT_MS = 2500;

/**
 * localStorage holds about 5 MB for every app on this origin together. After a couple of years of logging, the mirror
 * would crowd out the others (the FMF Program lives here too), so a longer record is kept only in the database.
 */
const MIRROR_MAX_CHARACTERS = 1.5e6;

/**
 * @typedef {'ok' | 'low' | 'full' | 'failed'} SaveStatus
 * How saving is going.
 *
 * - `ok`: saved
 * - `low`: only the small mirror has it, because the database is full
 * - `full`: nothing was saved, for want of space
 * - `failed`: nothing was saved, for another reason
 */

/**
 * Told how each save went. The app sets it when it starts.
 * @type {(status: SaveStatus) => void}
 */
let onSaveStatus = () => {};

/**
 * Sets what is told how each save went.
 * @param {(status: SaveStatus) => void} listener
 */
export function setSaveStatusListener(listener) {
  onSaveStatus = listener;
}

/** The codes old browsers give "out of space": Chrome and Safari, and Firefox. */
const OUT_OF_SPACE_CODES = [22, 1014];

/**
 * True when the phone has no room left. Browsers name that differently.
 * @param {any} error a storage error, or null
 */
const isOutOfSpace = (error) =>
  Boolean(error) &&
  (error.name === 'QuotaExceededError' ||
    error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    OUT_OF_SPACE_CODES.includes(error.code));

/**
 * Works out what to tell about a save from the errors of its two places. `low` means it was only just saved.
 * @param {boolean} isSaved
 * @param {unknown} mirrorError
 * @param {unknown} databaseError
 */
function reportSave(isSaved, mirrorError, databaseError) {
  if (!isSaved) {
    onSaveStatus(isOutOfSpace(mirrorError) || isOutOfSpace(databaseError) ? 'full' : 'failed');
  } else {
    onSaveStatus(isOutOfSpace(databaseError) ? 'low' : 'ok');
  }
}

/**
 * The name a key has in localStorage, which other apps on this site share.
 * @param {string} key
 */
const mirrorKey = (key) => `${APP_ID}-${key}`;

/**
 * What the mirror holds, or null when there is nothing readable in it.
 * @param {string} key
 */
function readMirror(key) {
  try {
    return JSON.parse(localStorage.getItem(mirrorKey(key)));
  } catch {
    return null;
  }
}

/**
 * Writes the mirror. Returns the error, or null when it worked.
 * @param {string} key
 * @param {string} json
 */
function writeMirror(key, json) {
  try {
    localStorage.setItem(mirrorKey(key), json);
    return null;
  } catch (error) {
    return error;
  }
}

/**
 * Removes a mirror, so an old copy can't be taken for the newest.
 * @param {string} key
 */
function dropMirror(key) {
  try {
    localStorage.removeItem(mirrorKey(key));
  } catch {
    // Storage is blocked, so there is nothing to remove.
  }
}

/**
 * Makes the stores that are missing, in a new database or in one from an older version.
 * @param {IDBDatabase} connection
 */
function createStores(connection) {
  /**
   * True when a store is there already.
   * @param {string} name
   */
  const has = (name) => connection.objectStoreNames.contains(name);
  if (!has(RECORD_STORE)) connection.createObjectStore(RECORD_STORE);
  if (!has(PRODUCT_STORE)) connection.createObjectStore(PRODUCT_STORE, { keyPath: 'code' });
}

/**
 * Every product as text by its barcode, to see which ones changed.
 * @param {readonly Product[]} products
 */
const rowsByCode = (products) =>
  new Map(products.map((product) => [product.code, JSON.stringify(product)]));

/**
 * Whichever of two copies was saved last.
 * @param {AppState | null} mirror
 * @param {AppState | null} stored
 */
function newerOf(mirror, stored) {
  if (!stored) return mirror;
  if (!mirror) return stored;
  return (mirror._saved || 0) > (stored._saved || 0) ? mirror : stored;
}

/** The one IndexedDB database of the app, with what everything in it needs: opening, reading and writing. */
export const database = {
  /** @type {IDBDatabase | null} */
  connection: null,

  /** What the product store holds for each barcode, as text, so a save writes only what changed. */
  productRows: new Map(),

  /** Opens the database. Resolves whether or not it worked; `connection` stays null when it didn't. */
  open() {
    return new Promise((resolve) => {
      const timeout = setTimeout(resolve, OPEN_TIMEOUT_MS);
      /**
       * Ends the opening once, with a connection or without one.
       * @param {IDBDatabase | null} connection
       */
      const finish = (connection) => {
        clearTimeout(timeout);
        database.connection = connection;
        resolve();
      };
      try {
        if (!window.indexedDB) return finish(null);
        const request = indexedDB.open(APP_ID, DATABASE_VERSION);
        request.onupgradeneeded = () => createStores(request.result);
        request.onsuccess = () => {
          const connection = request.result;
          connection.onversionchange = () => {
            connection.close();
            database.connection = null;
          };
          finish(connection);
        };
        request.onerror = request.onblocked = () => finish(null);
      } catch {
        finish(null);
      }
    });
  },

  /**
   * Reads both copies and gives whichever was saved last.
   * @param {string} key
   * @returns {Promise<any>} null when there is nothing
   */
  read(key) {
    const mirror = readMirror(key);
    if (!database.connection) return Promise.resolve(mirror);
    return new Promise((resolve) => {
      try {
        const isRecord = key === STATE_KEY;
        const stores = isRecord ? [RECORD_STORE, PRODUCT_STORE] : RECORD_STORE;
        const transaction = database.connection.transaction(stores);
        const record = transaction.objectStore(RECORD_STORE).get(key);
        const products = isRecord ? transaction.objectStore(PRODUCT_STORE).getAll() : null;
        transaction.oncomplete = () => {
          const stored = record.result ?? null;
          if (products) {
            database.productRows = rowsByCode(products.result);
            const keepsProductsApart =
              stored &&
              !Array.isArray(stored.barcodes) &&
              schemaVersionOf(stored.schemaVersion) >= FIRST_SCHEMA_WITH_PRODUCT_STORE;
            if (keepsProductsApart) stored.barcodes = products.result;
          }
          resolve(newerOf(mirror, stored));
        };
        transaction.onerror = transaction.onabort = () => resolve(mirror);
      } catch {
        resolve(mirror);
      }
    });
  },

  /**
   * Writes both copies, each all or nothing, so a failed write leaves the last good copy instead of half of a new one.
   * @param {string} key
   * @param {import('./model.js').Unchangeable<AppState>} state
   * @returns {Promise<boolean>} true once at least one copy holds it
   */
  write(key, state) {
    let json;
    try {
      json = JSON.stringify(state);
    } catch (error) {
      reportSave(false, error, null);
      return Promise.resolve(false);
    }
    const { connection } = database;
    const isTooLongForMirror = Boolean(connection) && json.length > MIRROR_MAX_CHARACTERS;
    let isMirrored = false;
    /** @type {unknown} */
    let mirrorError = null;
    /** Writes the mirror and remembers how that went. */
    const saveMirror = () => {
      mirrorError = writeMirror(key, json);
      isMirrored = !mirrorError;
    };
    if (isTooLongForMirror) dropMirror(key);
    else saveMirror();
    if (!connection) {
      reportSave(isMirrored, mirrorError, null);
      return Promise.resolve(isMirrored);
    }

    return new Promise((resolve) => {
      let isSettled = false;
      /**
       * Answers once, whichever of success, error and timeout comes first. A failed save falls back to the mirror.
       * @param {boolean} isStored
       * @param {unknown} databaseError
       */
      const settle = (isStored, databaseError) => {
        if (isSettled) return;
        isSettled = true;
        if (!isStored) saveMirror();
        const isSaved = isStored || isMirrored;
        reportSave(isSaved, mirrorError, databaseError);
        resolve(isSaved);
      };
      try {
        // Both stores change together, or not at all.
        const transaction = connection.transaction([RECORD_STORE, PRODUCT_STORE], 'readwrite');
        const { barcodes: products, ...record } = state;
        const newRows = rowsByCode(products);
        transaction.objectStore(RECORD_STORE).put(record, key);
        writeChangedProducts(transaction.objectStore(PRODUCT_STORE), products, newRows);
        transaction.oncomplete = () => {
          database.productRows = newRows;
          settle(true, null);
        };
        transaction.onerror = transaction.onabort = () =>
          settle(false, transaction.error || new Error('write failed'));
      } catch (error) {
        settle(false, error);
      }
    });
  },

  /**
   * Keeps a spare copy under a key of its own, such as the data from before an import.
   * @param {string} key
   * @param {import('./model.js').Unchangeable<AppState>} state
   * @returns {Promise<boolean>} true when it was stored
   */
  keepCopy(key, state) {
    const json = JSON.stringify(state);
    return new Promise((resolve) => {
      /** Keeps the copy in localStorage when the database can't. */
      const keepInMirror = () => resolve(!writeMirror(key, json));
      if (!database.connection) return keepInMirror();
      try {
        const transaction = database.connection.transaction(RECORD_STORE, 'readwrite');
        transaction.objectStore(RECORD_STORE).put(JSON.parse(json), key);
        transaction.oncomplete = () => resolve(true);
        transaction.onerror = transaction.onabort = keepInMirror;
      } catch {
        keepInMirror();
      }
    });
  },

  /**
   * Removes a spare copy.
   * @param {string} key
   */
  dropCopy(key) {
    dropMirror(key);
    try {
      database.connection
        ?.transaction(RECORD_STORE, 'readwrite')
        .objectStore(RECORD_STORE)
        .delete(key);
    } catch {
      // The database is closing. The copy does no harm where it is.
    }
  },
};

/**
 * Writes only the products that are new, changed or gone since the last save.
 * @param {IDBObjectStore} store
 * @param {readonly Product[]} products
 * @param {Map<string, string>} newRows
 */
function writeChangedProducts(store, products, newRows) {
  if (!newRows.size) {
    store.clear();
    return;
  }
  for (const product of products) {
    if (database.productRows.get(product.code) !== newRows.get(product.code)) store.put(product);
  }
  for (const code of database.productRows.keys()) {
    if (!newRows.has(code)) store.delete(code);
  }
}
