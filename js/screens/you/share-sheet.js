/**
 * Sharing the app. It sends one fixed link, the welcome page, and nothing about the person.
 * @module screens/you/share-sheet
 */
import { APP_NAME, WELCOME_URL } from '../../config.js';
import { $, escapeHtml } from '../../core/dom.js';
import { openSheet } from '../../ui/sheet.js';
import { showToast } from '../../ui/toast.js';

const MESSAGE = 'FMF Calories: a quiet calorie counter for your phone. Free, with no account.';

/** Opens the sheet to share the app with a friend, by link or by QR code. */
export function openShare() {
  const canSend = Boolean(navigator.share);
  openSheet(
    'Share with a friend',
    `<p class="muted">Sitting together? They can point their phone’s camera at this. It opens a page that shows the app and how to get it.</p>
    <img class="code" src="icons/welcome-code.png" width="492" height="492" alt="QR code that opens the welcome page">
    <p class="muted share-link" id="shareAddress">${escapeHtml(WELCOME_URL)}</p>
    ${canSend ? '<button class="btn primary" id="shareSend">Send the link</button>' : ''}
    <button class="btn${canSend ? '' : ' primary'}" id="shareCopy">Copy link</button>
    <p class="muted">Only the link is shared. Your log stays on your phone.</p>`,
  );
  $('#shareSend')?.addEventListener('click', sendLink);
  $('#shareCopy').addEventListener('click', copyLink);
}

/** Opens the phone's own share menu with the link. */
async function sendLink() {
  try {
    await navigator.share({ title: APP_NAME, text: MESSAGE, url: WELCOME_URL });
  } catch (error) {
    // The person closed the menu, or it is already open.
    const isHarmless = ['AbortError', 'InvalidStateError'].includes(error?.name);
    if (!isHarmless) copyLink();
  }
}

/** Copies the link, in the way this browser allows. */
async function copyLink() {
  const isCopied = (await copyWithClipboard()) || copyWithSelection();
  showToast(isCopied ? 'Link copied' : 'That didn’t copy. Press and hold the link to copy it.');
}

/** The usual way to copy. Returns false where the browser refuses it. */
async function copyWithClipboard() {
  try {
    await navigator.clipboard.writeText(WELCOME_URL);
    return true;
  } catch {
    return false;
  }
}

/** The older way, for browsers that don't allow the clipboard. It leaves the link selected. */
function copyWithSelection() {
  const link = $('#shareAddress');
  if (!link) return false;
  getSelection().selectAllChildren(link);
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}
