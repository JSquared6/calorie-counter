/**
 * What can come up over every screen: the "Update available" popup, and the warning when saving fails. What their
 * buttons do is wired in `app/updates.js` and `app/backup.js`.
 * @module ui/banners
 */
import { $ } from '../core/dom.js';
import { isOnSetupScreen } from './route.js';
import { showToast } from './toast.js';

/** True while the person is in the middle of something that a reload would break. */
export const isBusy = () => $('#sheet').open || isOnSetupScreen();

/* ---------- update available ---------- */

/** True when a new version has been downloaded and waits. */
export let isUpdateWaiting = false;
let isUpdatePutOff = false;

/** True while a field has the cursor. */
const isTyping = () => Boolean(document.activeElement?.matches('input, select, textarea'));

/**
 * True when the update popup belongs on screen. It never interrupts a task, it leaves an Undo button within reach, and
 * the save warning goes before it.
 * @returns {boolean}
 */
export function shouldOfferUpdate() {
  if (!isUpdateWaiting || isUpdatePutOff) return false;
  const hasWarning = !$('#saveWarn').hidden;
  const hasUndo = Boolean($('#undo'));
  return !isBusy() && !isTyping() && !hasWarning && !hasUndo;
}

/** Opens or closes the update popup, whichever is right at the moment. */
export function syncUpdatePopup() {
  const popup = $('#updatePopup');
  const shouldBeOpen = shouldOfferUpdate();
  if (shouldBeOpen && !popup.open) popup.showModal();
  if (!shouldBeOpen && popup.open) popup.close();
}

/** Call it when a new version has been downloaded. It is offered even when an earlier one was put off. */
export function setUpdateWaiting() {
  isUpdateWaiting = true;
  isUpdatePutOff = false;
  syncUpdatePopup();
}

/** "Later": the update stays available on the You screen. */
export function putOffUpdate() {
  isUpdatePutOff = true;
  syncUpdatePopup();
}

/* ---------- trouble saving ---------- */

/**
 * @typedef {'failed' | 'full' | 'low'} SaveTrouble
 * What went wrong with saving. The same words as in `SaveStatus`.
 */

/** @type {Record<SaveTrouble, string>} */
const SAVE_WARNINGS = {
  failed:
    "Your latest changes couldn't be saved on this device. Save a backup now so nothing is lost.",
  full: "This device is out of space, so your latest changes couldn't be saved. Save a backup now, then free up some space.",
  low: 'This device is almost out of space for app data. Save a backup to be safe.',
};

/** @type {SaveTrouble | ''} */
let shownTrouble = '';
/** @type {SaveTrouble | ''} */
let dismissedTrouble = '';

/**
 * Says that saving doesn’t work as it should, and offers a backup. A worse trouble replaces a lighter one.
 * @param {SaveTrouble} trouble
 */
export function showSaveWarning(trouble) {
  const isUrgent = trouble !== 'low';
  const isShowingWorse = shownTrouble && shownTrouble !== 'low' && !isUrgent;
  if (dismissedTrouble === trouble || isShowingWorse) return;
  shownTrouble = trouble;
  $('#saveWarnText').textContent = SAVE_WARNINGS[trouble];
  $('#saveWarn').classList.toggle('urgent', isUrgent);
  $('#saveWarn').hidden = false;
  syncUpdatePopup();
}

/** Takes the warning away once saving works again. */
export function clearSaveWarning() {
  if (!shownTrouble) return;
  const wasUrgent = shownTrouble !== 'low';
  shownTrouble = '';
  dismissedTrouble = '';
  $('#saveWarn').hidden = true;
  syncUpdatePopup();
  if (wasUrgent) showToast('Saving works again');
}

$('#saveWarnClose').addEventListener('click', () => {
  dismissedTrouble = shownTrouble;
  $('#saveWarn').hidden = true;
  syncUpdatePopup();
});
