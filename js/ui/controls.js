/**
 * Small pieces of HTML that several screens use, and the handlers that go with them.
 * @module ui/controls
 */
import { $, $$, escapeHtml } from '../core/dom.js';
import { haptics } from './sound.js';

/* ---------- rows of choices ---------- */

/** @typedef {(string | number)[]} Choice a value, then its label */

/**
 * A row of choices that act like radio buttons, with a highlight that slides between them. Read the answer with
 * {@link choiceValue}.
 * @param {string} id
 * @param {Choice[]} choices
 * @param {string | number} chosen
 * @param {string} label what is being chosen, for screen readers
 */
export function choiceRow(id, choices, chosen, label) {
  /**
   * True for the choice that starts out chosen.
   * @param {Choice} choice
   */
  const isChosen = (/** @type {Choice} */ [value]) => String(value) === String(chosen);
  const buttons = choices.map(
    (choice) =>
      `<button type="button" data-choice="${escapeHtml(choice[0])}" aria-pressed="${isChosen(choice)}">${escapeHtml(choice[1])}</button>`,
  );
  return (
    `<div class="segments" id="${id}" role="group" aria-label="${escapeHtml(label)}" data-count="${choices.length}" ` +
    `data-chosen="${choices.findIndex(isChosen)}"><i class="thumb" aria-hidden="true"></i>${buttons.join('')}</div>`
  );
}

/**
 * A list of choices, one under the other, each with a line that explains it. It works like {@link choiceRow}.
 * @param {string} id
 * @param {Record<string, { label: string, detail: string }>} choices
 * @param {string | null} chosen
 * @param {string} label
 */
export function choiceList(id, choices, chosen, label) {
  const buttons = Object.entries(choices).map(
    ([value, choice]) =>
      `<button type="button" data-choice="${value}" aria-pressed="${value === chosen}">` +
      `<b>${choice.label}</b><small>${choice.detail}</small></button>`,
  );
  return `<div class="options" id="${id}" role="group" aria-label="${label}">${buttons.join('')}</div>`;
}

/**
 * Selects one choice, or none.
 * @param {HTMLElement} row
 * @param {HTMLElement | null} button
 */
export function selectChoice(row, button) {
  const buttons = $$('button', row);
  const index = buttons.findIndex((other) => other === button);
  for (const other of buttons) other.setAttribute('aria-pressed', other === button);
  if (!row.dataset.count) return; // a list has no sliding highlight
  if (index >= 0) {
    row.style.setProperty('--choice-chosen', String(index));
    // The first choice fades in where it is. Sliding there from another would look like a change of mind.
    if (row.dataset.chosen === '-1') void row.offsetWidth;
  }
  row.dataset.chosen = String(index);
}

/**
 * Makes a row or list of choices work.
 * @param {string} id
 * @param {(value: string) => void} [onChoose]
 */
export function wireChoices(id, onChoose) {
  const row = $('#' + id);
  row.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    selectChoice(row, button);
    haptics.tap();
    onChoose?.(button.dataset.choice);
  });
}

/**
 * The chosen value, or `''`.
 * @param {string} id
 */
export const choiceValue = (id) => $(`#${id} [aria-pressed=true]`)?.dataset.choice ?? '';

/**
 * Marks which buttons of a group are on.
 * @param {HTMLElement[]} buttons
 * @param {(button: HTMLElement) => boolean} isOn
 */
export function setPressed(buttons, isOn) {
  for (const button of buttons) button.setAttribute('aria-pressed', String(isOn(button)));
}

/* ---------- fields and buttons ---------- */

/**
 * A text field with its label.
 * @param {string} id
 * @param {string} label
 * @param {string | number | null} value
 * @param {object} [options]
 * @param {string} [options.keyboard] which keyboard a phone shows: `text`, `numeric` or `decimal`
 * @param {string} [options.attributes] any other attributes
 */
export const textField = (id, label, value, { keyboard = 'decimal', attributes = '' } = {}) =>
  `<label class="field">${label}<input id="${id}" type="text" inputmode="${keyboard}" autocomplete="off" ` +
  `value="${escapeHtml(value ?? '')}" ${attributes}></label>`;

/**
 * The big number field that most amounts are typed in.
 * @param {string} id
 * @param {string} label
 * @param {string | number} value
 * @param {string} [attributes]
 */
export const bigNumberInput = (id, label, value, attributes = '') =>
  `<input id="${id}" class="big-input" type="text" inputmode="decimal" autocomplete="off" aria-label="${label}" ` +
  `value="${value}" ${attributes}>`;

/**
 * Selects the whole number when a field gets the focus, so typing replaces it.
 * @param {HTMLInputElement} input
 */
export const selectOnFocus = (input) => input.addEventListener('focus', () => input.select());

/**
 * A card that opens something: a title with a line under it.
 * @param {string} id
 * @param {string} title
 * @param {string} detail
 * @param {string} [sign] the character at the end
 */
export const noteButton = (id, title, detail, sign = '›') =>
  `<button type="button" class="note" id="${id}"><span><b>${title}</b><small>${detail}</small></span>` +
  `<i aria-hidden="true">${sign}</i></button>`;

/**
 * An outline icon, drawn from one SVG path.
 * @param {string} path
 */
export const icon = (path) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;

/** The drawings for {@link icon}, on a grid of 24 by 24. */
export const ICONS = {
  barcode: 'M4 6v12M8 6v12M11.5 6v12M15 6v12M20 6v12',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2L21 21',
  star: 'M12 4l2.4 5 5.6.7-4.1 3.9 1 5.5-4.9-2.7-4.9 2.7 1-5.5L4 9.7 9.6 9z',
  lightning: 'M13 3L6 13.5h5L10.5 21 18 10.5h-5z',
  pot: 'M5 11h14v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM2.5 13H5M19 13h2.5M9 7.5V5M12 7.5V4M15 7.5V5',
};

const CONFIRM_MS = 3000;

/**
 * Asks for a second tap before something that can't be missed. The first tap changes the button's words for a moment.
 * @param {HTMLElement} button the one that was tapped
 * @param {string} question
 * @param {() => void} action
 */
export function confirmOnSecondTap(button, question, action) {
  if (button.dataset.armed) {
    action();
    return;
  }
  const words = button.textContent;
  button.dataset.armed = '1';
  button.textContent = question;
  setTimeout(() => {
    if (!button.isConnected) return;
    delete button.dataset.armed;
    button.textContent = words;
  }, CONFIRM_MS);
}
