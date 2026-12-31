/**
 * The chips 0.5×, 1×, 1.5× and 2×: times the usual amount.
 * @module screens/log/multiples
 */
import { $, $$ } from '../../core/dom.js';
import { setPressed } from '../../ui/controls.js';
import { haptics } from '../../ui/sound.js';

const MULTIPLES = [0.5, 1, 1.5, 2];

/**
 * Buttons for half, once, one and a half and twice the usual amount.
 * @param {string} id
 */
export const multipleChips = (id) =>
  `<div class="chips" id="${id}" role="group" aria-label="Times the usual amount">` +
  MULTIPLES.map(
    (times) =>
      `<button type="button" class="chip" data-times="${times}" aria-pressed="false">${times}×</button>`,
  ).join('') +
  '</div>';

/**
 * Makes the buttons work.
 * @param {string} id
 * @param {(times: number) => void} onChoose
 */
export function wireMultiples(id, onChoose) {
  $('#' + id).addEventListener('click', (event) => {
    const chip = event.target.closest('[data-times]');
    if (!chip) return;
    haptics.tap();
    onChoose(Number(chip.dataset.times));
  });
}

/**
 * Marks the chips that match what is typed now.
 * @param {string} id
 * @param {(times: number) => boolean} isChosen
 */
export const markMultiples = (id, isChosen) =>
  setPressed($$(`#${id} button`), (chip) => isChosen(Number(chip.dataset.times)));
