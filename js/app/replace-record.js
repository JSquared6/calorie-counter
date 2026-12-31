/**
 * Replacing the whole record: restoring a backup, undoing that, and starting over.
 *
 * A backup file is untrusted, so everything in it goes through `hydrate()`. Nothing changes unless the new record is safely
 * saved, and the one before it can be brought back.
 * @module app/replace-record
 */
import { APP_ID, APP_NAME, SCHEMA_VERSION } from '../config.js';
import { today } from '../core/dates.js';
import { database } from '../state/database.js';
import { hydrate } from '../state/hydrate.js';
import { schemaVersionOf } from '../state/migrations.js';
import {
  askForPersistentStorageAgain,
  flush,
  replaceState,
  state,
  tellOtherTabs,
} from '../state/store.js';
import { go, render } from '../ui/router.js';
import { showToast } from '../ui/toast.js';
import { applyTheme } from './theme.js';

/** @typedef {import('../state/store.js').UnchangeableState} UnchangeableState */

const CANT_SAVE = "Can't save on this device right now. Nothing was changed.";

/** One replacement at a time. */
let isReplacing = false;
/** How often everything was cleared, so that a file picked before that isn't restored after it. */
let clearCount = 0;

/**
 * Puts another record in place and saves it. When that fails, everything stays as it was.
 * @param {UnchangeableState} next
 */
async function swapRecord(next) {
  const previous = state;
  replaceState(next);
  if (await flush()) return true;
  replaceState(previous);
  return false;
}

/* ---------- restoring a backup ---------- */

/** The record from before the last import, so the import can be undone, and the day it happened. */
const BEFORE_IMPORT_KEY = 'preimport';
const IMPORT_DATE_KEY = `${APP_ID}-undo-import`;

/** Ten years of heavy logging is about 25 MB, so a real backup is never refused. */
const BACKUP_MAX_BYTES = 80e6;

const NOT_A_BACKUP = `That file isn't a ${APP_NAME} backup`;
const FROM_NEWER_VERSION =
  'This backup came from a newer version of the app. Update the app, then import it again.';

/**
 * True for a plain record: not null, and not a list.
 * @param {unknown} value
 */
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * Reads the text of a backup file.
 * @param {string} text
 * @returns {{ record?: UnchangeableState, problem?: string }}
 */
function parseBackup(text) {
  try {
    const file = JSON.parse(text);
    if (!isObject(file) || file.app !== APP_ID || !isObject(file.data)) {
      return { problem: NOT_A_BACKUP };
    }
    // A newer version may have saved fields this one doesn't know. Importing would silently drop them.
    const version = Math.max(
      schemaVersionOf(file.data.schemaVersion),
      schemaVersionOf(file.schemaVersion),
    );
    if (version > SCHEMA_VERSION) return { problem: FROM_NEWER_VERSION };
    return { record: hydrate(file.data) };
  } catch {
    return { problem: NOT_A_BACKUP };
  }
}

/**
 * Restores the file picked in a file field. Nothing changes unless the whole file checks out and the new data is safely
 * saved.
 * @param {Event} event the field's change event
 */
export function importBackup(event) {
  const input = /** @type {HTMLInputElement} */ (event.target);
  const file = input.files?.[0];
  input.value = ''; // so the same file can be picked again
  if (!file) return;
  if (file.size > BACKUP_MAX_BYTES) {
    showToast('That file is too big to be a backup');
    return;
  }
  const clearCountWhenPicked = clearCount;
  const reader = new FileReader();
  reader.onload = () => {
    if (!isReplacing && clearCountWhenPicked === clearCount) restoreBackup(String(reader.result));
  };
  reader.onerror = () => showToast("Couldn't read that file");
  reader.readAsText(file);
}

/**
 * Puts a backup in place of what is there now, after keeping a copy of that to go back to.
 * @param {string} text
 */
async function restoreBackup(text) {
  const { record, problem } = parseBackup(text);
  if (problem) {
    showToast(problem);
    return;
  }
  isReplacing = true;
  flush();
  const hasCopy = await database.keepCopy(BEFORE_IMPORT_KEY, state);
  const isSaved = await swapRecord(record);
  isReplacing = false;
  if (!isSaved) {
    if (hasCopy) database.dropCopy(BEFORE_IMPORT_KEY);
    showToast("Can't save the backup on this device. Nothing was changed.");
    return;
  }
  try {
    if (hasCopy) localStorage.setItem(IMPORT_DATE_KEY, today());
    else localStorage.removeItem(IMPORT_DATE_KEY);
  } catch {
    // Without the date there is no undo button, and nothing else is lost.
  }
  askForPersistentStorageAgain();
  applyTheme();
  showToast('Backup restored');
  go('#today');
}

/** The day of an import that can still be undone, or `''`. */
export function importDate() {
  try {
    return localStorage.getItem(IMPORT_DATE_KEY) || '';
  } catch {
    return '';
  }
}

/** Drops the copy from before the import, and the date that offers to bring it back. */
function forgetImport() {
  database.dropCopy(BEFORE_IMPORT_KEY);
  try {
    localStorage.removeItem(IMPORT_DATE_KEY);
  } catch {
    // nothing was stored there either
  }
}

/** Brings back the record from before the last import. */
export async function undoImport() {
  const before = await database.read(BEFORE_IMPORT_KEY);
  if (!before) {
    forgetImport();
    render();
    showToast('Nothing to undo');
    return;
  }
  if (!(await swapRecord(hydrate(before)))) {
    showToast(CANT_SAVE);
    return;
  }
  forgetImport();
  applyTheme();
  showToast('Import undone');
  render();
}

/* ---------- starting over ---------- */

/**
 * The record without its food and water log.
 * @returns {UnchangeableState}
 */
export const withoutLog = () => ({
  ...state,
  log: [],
  water: [],
  settings: { ...state.settings, checkin: '', entriesAtBackup: 0 },
});

/**
 * Puts an emptier record in place of this one, everywhere: nothing old stays in storage. Only the Undo of this moment still
 * has it.
 * @param {() => UnchangeableState} createNext
 * @param {string} message
 * @param {string} [nextScreen]
 */
export async function startOver(createNext, message, nextScreen = '#you') {
  if (isReplacing) return;
  isReplacing = true;
  clearCount++;
  await flush(); // first, so a slow save of the old record can't land on top of the new one
  const previous = state;
  tellOtherTabs('cleared');
  const isSaved = await swapRecord(createNext());
  isReplacing = false;
  if (!isSaved) {
    tellOtherTabs('saved');
    showToast(CANT_SAVE);
    return;
  }
  forgetImport();
  applyTheme();
  go(nextScreen);
  showToast(message, async () => {
    if (!(await swapRecord(previous))) {
      showToast(CANT_SAVE);
      return;
    }
    applyTheme();
    showToast('Your data is back');
    go('#today');
  });
}
