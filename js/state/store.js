/**
 * The record in memory, and saving it.
 *
 * Every screen reads `state`. Changing it takes {@link changeRecord}, which also saves, so a change can't be forgotten:
 * the type check refuses any other way. Only {@link replaceState} puts a different record in its place.
 * @module state/store
 */
import { APP_ID } from '../config.js';
import { database, STATE_KEY } from './database.js';
import { createBlankState } from './model.js';

/** @typedef {import('./model.js').AppState} AppState */
/** @typedef {import('./model.js').Unchangeable<AppState>} UnchangeableState the record as everything but `changeRecord()` sees it */

/**
 * The person’s whole record, as it is now, to read from. To change it, see {@link changeRecord}.
 * @type {UnchangeableState}
 */
export let state = createBlankState();

/** True once the saved data has been read. Nothing is written before that. */
export let isLoaded = false;

/**
 * Puts another record in place of the present one, without saving it.
 * @param {UnchangeableState} next
 */
export function replaceState(next) {
  state = next;
}

/**
 * Says whether what is in `state` is the real record, so saving is allowed.
 * @param {boolean} value
 */
export function setLoaded(value) {
  isLoaded = value;
}

/* ---------- saving ---------- */

/** Changes made close together are written once. */
const SAVE_DELAY_MS = 150;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let saveTimer;

/**
 * Changes the record and saves it soon after. The functions that say what was changed (`logFood`, `setTarget`, …) are in
 * `domain/`; screens use those.
 * @param {(record: AppState) => void} change gets the record, to change in place
 * @param {{ delayMs?: number }} [options] how long to wait for more changes, such as the next letter typed
 */
export function changeRecord(change, { delayMs = SAVE_DELAY_MS } = {}) {
  change(/** @type {AppState} */ (state));
  if (!isLoaded) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, delayMs);
}

/**
 * Changes some settings.
 * @param {Partial<AppState['settings']>} changes
 */
export const changeSettings = (changes) =>
  changeRecord(({ settings }) => Object.assign(settings, changes));

/**
 * Changes some of what the app knows about the person.
 * @param {Partial<AppState['profile']>} changes
 */
export const changeProfile = (changes) =>
  changeRecord(({ profile }) => Object.assign(profile, changes));

/** Forgets a save that is still waiting. */
export function cancelSave() {
  clearTimeout(saveTimer);
}

/**
 * Saves now.
 * @returns {Promise<boolean>} true when it was stored
 */
export function flush() {
  // Closing or hiding the app while it is still opening must not write the empty record over the real one.
  if (!isLoaded) return Promise.resolve(false);
  clearTimeout(saveTimer);
  saveTimer = undefined;
  /** @type {AppState} */ (state)._saved = Date.now();
  const hasTouchedPage = navigator.userActivation?.hasBeenActive ?? true;
  if (hasTouchedPage && hasOwnData()) askForPersistentStorage();
  const writing = database.write(STATE_KEY, state);
  writing.then((isSaved) => {
    if (isSaved) tellOtherTabs('saved');
  });
  return writing;
}

// A frozen background tab may never run its timers, so a save that is waiting happens when the app is hidden or
// closed. Nothing typed is lost to a locked screen.
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flush();
});

/* ---------- other tabs ---------- */

/** @type {BroadcastChannel | null} */
let channel = null;

/**
 * Listens to other tabs of the app.
 * @param {(message: 'saved' | 'cleared') => void} onMessage
 */
export function connectTabs(onMessage) {
  try {
    channel = new BroadcastChannel(APP_ID);
    channel.onmessage = (event) => onMessage(event.data);
  } catch {
    channel = null; // an old browser: tabs then notice each other through the storage event
  }
}

/**
 * Tells other open tabs of the app that the saved data has changed, so they read it again.
 * @param {'saved' | 'cleared'} message
 */
export function tellOtherTabs(message) {
  try {
    channel?.postMessage(message);
  } catch {
    // The channel is closed because the page is going away.
  }
}

/* ---------- asking the browser to keep the data ---------- */

let hasAskedToPersist = false;

/** True once the person has logged anything. */
export const hasOwnData = () =>
  state.log.length > 0 || state.body.length > 0 || state.water.length > 0;

/**
 * Asks the browser not to clear the data when space runs low. It is asked after the first real use and not at launch:
 * Firefox shows a prompt, and browsers agree more readily to an app that is used.
 */
export async function askForPersistentStorage() {
  if (hasAskedToPersist) return;
  hasAskedToPersist = true;
  try {
    const { storage } = navigator;
    if (storage?.persist && !(await storage.persisted())) await storage.persist();
  } catch {
    // Not supported here. Backups are the safety net.
  }
}

/** Lets {@link askForPersistentStorage} ask once more, for example after a backup was restored. */
export function askForPersistentStorageAgain() {
  hasAskedToPersist = false;
  return askForPersistentStorage();
}

const BYTES_PER_MB = 1e6;

/** What the browser says about storage, in words for the You screen. */
export async function describeStorage() {
  const unknown = 'Unknown on this browser';
  const status = { persisted: unknown, use: unknown };
  try {
    if (navigator.storage?.persisted) {
      status.persisted = (await navigator.storage.persisted())
        ? "Yes. The browser won't clear it to make room."
        : 'Not yet. Keep backing up.';
    }
  } catch {
    // stays unknown
  }
  try {
    const { usage, quota } = (await navigator.storage?.estimate?.()) ?? {};
    if (usage != null && quota) {
      const used = (usage / BYTES_PER_MB).toFixed(1);
      status.use = `${used} MB of ${(quota / BYTES_PER_MB).toFixed(0)} MB`;
    }
  } catch {
    // stays unknown
  }
  return status;
}
