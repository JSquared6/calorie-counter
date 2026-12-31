/**
 * The bottom sheet: one dialog that every form and detail opens in. Opening another sheet replaces what is in it.
 * @module ui/sheet
 */
import { $, $$, allowsMotion, applyDataStyles, escapeHtml } from '../core/dom.js';
import { syncUpdatePopup } from './banners.js';
import { timeChip, timeWheels } from './time-picker.js';

/** @typedef {import('../core/dom.js').PageElement} PageElement */

const dialog = $('#sheet');

/** @type {(() => void) | null} */
let onSheetClose = null;

/** True while a sheet covers the screen. */
export const isSheetOpen = () => dialog.open;

/**
 * What to do once the sheet closes, however it closes.
 * @param {(() => void) | null} handler
 */
export function setOnSheetClose(handler) {
  onSheetClose = handler;
}

/**
 * @typedef {object} SheetOptions
 * What a sheet has besides its title and content.
 * @property {(() => void) | null} [onClose] runs once when the sheet closes, however it closes
 * @property {(() => void) | null} [back] adds a Back button that does this
 * @property {{ id: string, at: string }} [time] puts a time picker in the header (`ui/time-picker.js`)
 * @property {boolean} [isTray] the small floating panel that + Log opens. It has no header.
 */

/**
 * The top of a sheet: Back, the title or the time, and Close.
 * @param {string} title
 * @param {SheetOptions} options
 */
function headerHtml(title, { back, time }) {
  const backButton = back
    ? '<button type="button" class="icon-button" data-back aria-label="Back">‹</button>'
    : '';
  // with a time and a Back button there is no room for a third
  const closeButton =
    time && back
      ? ''
      : '<button type="button" class="icon-button" data-close aria-label="Close">✕</button>';
  return (
    `<div class="sheet-heading">${backButton}<h2>${escapeHtml(title)}</h2>` +
    `${time ? timeChip(time.id, time.at) : ''}${closeButton}</div>${time ? timeWheels(time.id) : ''}`
  );
}

/**
 * Opens a sheet, or puts something else in the one that is open.
 * @param {string} title
 * @param {string} body HTML
 * @param {SheetOptions} [options]
 * @returns {PageElement} the element that holds the body
 */
export function openSheet(title, body, options = {}) {
  const { onClose = null, back, isTray = false } = options;
  // A fresh body, so the handlers of the last one go with it.
  const oldBody = $('#sheetBody');
  const newBody = oldBody.cloneNode(false);
  newBody.inert = false;
  oldBody.replaceWith(newBody);

  dialog.classList.toggle('tray', isTray);
  dialog.setAttribute('aria-label', title);
  newBody.innerHTML = isTray ? body : headerHtml(title, options) + body;
  applyDataStyles(newBody);
  newBody.scrollTop = 0;
  onSheetClose = onClose;
  for (const button of $$('[data-close]', newBody)) button.addEventListener('click', closeSheet);
  if (back) $('[data-back]', newBody).addEventListener('click', back);
  if (!$('#undo')) $('#toast').classList.remove('on'); // the last sheet's message would cover this one
  if (!dialog.open) dialog.showModal();
  return newBody;
}

/** Closes the sheet, if one is open. */
export function closeSheet() {
  if (dialog.open) dialog.close();
}

/* ---------- closing ---------- */

/** A little longer than the sheet takes to slide away (css/sheets.css). */
const SLIDE_AWAY_MS = 260;

/** True when the sheet slides out, so its content has to stay until it is gone. */
const slidesAway = () =>
  allowsMotion() && window.CSS && CSS.supports('transition-behavior', 'allow-discrete');

/**
 * Empties a sheet that has closed. Its form must not answer for one on screen with the same field names, or to a wheel
 * that is still turning. While the sheet slides away, a lifeless picture of it stays.
 */
function emptySheet() {
  const body = $('#sheetBody');
  if (!slidesAway()) {
    body.replaceChildren();
    return;
  }
  const picture = pictureOf(body);
  setTimeout(() => {
    if (picture.isConnected && !dialog.open) picture.replaceChildren();
  }, SLIDE_AWAY_MS);
}

/**
 * Replaces the body with a copy that looks the same and does nothing: no ids, no forms, no handlers.
 * @param {PageElement} body
 */
function pictureOf(body) {
  /**
   * Everything in it that scrolls by itself, which a copy doesn't remember.
   * @param {HTMLElement} root
   */
  const scrollers = (root) => [root, ...$$('.ruler,.wheel', root)];
  const scrollPositions = scrollers(body).map(({ scrollTop, scrollLeft }) => ({
    scrollTop,
    scrollLeft,
  }));
  const picture = body.cloneNode(true);
  picture.inert = true;
  for (const form of $$('form', picture)) {
    const plain = document.createElement('div');
    plain.className = form.className;
    plain.append(...form.childNodes);
    form.replaceWith(plain);
  }
  for (const element of $$('[id]', picture)) element.removeAttribute('id');
  body.replaceWith(picture);
  scrollers(picture).forEach((element, index) => Object.assign(element, scrollPositions[index]));
  return picture;
}

dialog.addEventListener('close', () => {
  if (!dialog.open) emptySheet();
  document.body.append($('#toast'));
  const handler = onSheetClose;
  onSheetClose = null;
  handler?.();
  syncUpdatePopup();
});

// The browser reports the closing a moment later, and only then is the form emptied. Until then a closed sheet answers
// nothing.
for (const type of ['click', 'submit', 'input', 'change']) {
  dialog.addEventListener(
    type,
    (event) => {
      if (dialog.open) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
}

// A tap outside the sheet closes it.
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) closeSheet();
});

/* ---------- dragging the top edge down closes it too ---------- */

const CLOSING_DRAG_PX = 90;
/**
 * Where the finger went down, or null while nothing is dragged.
 * @type {number | null}
 */
let dragStartY = null;
let draggedPx = 0;

dialog.addEventListener('pointerdown', (event) => {
  const target = /** @type {HTMLElement} */ (event.target);
  if (!target.closest('.sheet-heading') || target.closest('button')) return;
  dragStartY = event.clientY;
  draggedPx = 0;
  try {
    dialog.setPointerCapture(event.pointerId);
  } catch {
    // the finger is already gone
  }
});

dialog.addEventListener('pointermove', (event) => {
  if (dragStartY == null) return;
  draggedPx = Math.max(0, event.clientY - dragStartY);
  dialog.style.transform = `translateY(${draggedPx}px)`;
});

/** Closes the sheet when it was pulled down far enough, and puts it back otherwise. */
function endDrag() {
  if (dragStartY == null) return;
  dragStartY = null;
  dialog.style.transform = '';
  if (draggedPx > CLOSING_DRAG_PX) closeSheet();
}
dialog.addEventListener('pointerup', endDrag);
dialog.addEventListener('pointercancel', endDrag);
