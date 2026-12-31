/**
 * Short messages: the toast at the bottom, with or without Undo, and the calm "well done" in the middle.
 * @module ui/toast
 */
import { $ } from '../core/dom.js';

const TOAST_MS = 2600;
const TOAST_WITH_UNDO_MS = 7000;
const MOMENT_MS = 2400;

/** @type {ReturnType<typeof setTimeout> | undefined} */
let toastTimer;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let momentTimer;

/** Hides the message and its Undo. */
function hideToast() {
  $('#toast').classList.remove('on', 'has-undo');
  $('#undo')?.remove();
}

/**
 * Shows a message. The next one replaces it.
 * @param {string} message
 * @param {(() => void) | null} [undo] takes the change back. With it the toast gets an Undo button and stays longer.
 */
export function showToast(message, undo) {
  const toast = $('#toast');
  const sheet = $('#sheet');
  // An open sheet covers the whole page, so the toast moves inside it to stay visible.
  const home = sheet.open ? sheet : document.body;
  if (toast.parentNode !== home) home.append(toast);
  toast.textContent = message;
  toast.classList.toggle('has-undo', Boolean(undo));
  if (undo) toast.append(undoButton(undo));
  toast.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, undo ? TOAST_WITH_UNDO_MS : TOAST_MS);
}

/**
 * A button that undoes once and then hides the message.
 * @param {() => void} undo
 */
function undoButton(undo) {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'undo';
  button.textContent = 'Undo';
  button.addEventListener('click', () => {
    hideToast();
    undo();
  });
  return button;
}

/**
 * A small "well done" for the few things worth it: setup finished, a meal saved, a new target. It never blocks a tap.
 * @param {string} title
 * @param {string} [detail]
 */
export function showMoment(title, detail = '') {
  const moment = $('#moment');
  clearTimeout(momentTimer);
  $('#toast').classList.remove('on', 'has-undo');
  moment.hidden = true;
  $('b', moment).textContent = title;
  $('small', moment).textContent = detail;
  void moment.offsetWidth; // makes the browser start the animation again
  moment.hidden = false;
  momentTimer = setTimeout(() => {
    moment.hidden = true;
  }, MOMENT_MS);
}
