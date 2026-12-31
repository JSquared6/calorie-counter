/**
 * The ruler that sets an amount: a row of ticks that scrolls sideways and stops on one.
 *
 * The number it sets lives in a text field, so typing always works too. Moving the field moves the ruler, but only the
 * person's own drag, tap or arrow key changes the number: a typed 0.33 stays 0.33.
 * @module ui/ruler
 */
import { $, escapeHtml } from '../core/dom.js';
import { clamp, formatNumber, isNumberBetween, roundTo2 } from '../core/numbers.js';
import { haptics } from './sound.js';

/** The width of one tick, as in css/ruler.css (`.ruler i`). */
export const TICK_WIDTH = 12;

/**
 * An empty ruler.
 * @param {string} id
 * @param {string} label
 */
export const rulerHtml = (id, label) =>
  `<div class="ruler" id="${id}" role="slider" tabindex="0" aria-label="${escapeHtml(label)}"></div>`;

/**
 * @typedef {object} RulerScale
 * What the ticks stand for.
 * @property {number} from
 * @property {number} to
 * @property {number} step
 * @property {number} stepsPerLabel a number stands at every this many steps
 * @property {string} unit for screen readers
 */

/**
 * @typedef {object} Ruler
 * What {@link wireRuler} gives back, to change the ruler from outside.
 * @property {(scale: RulerScale) => void} setScale draws other ticks, when the unit changes
 * @property {(value: number | null) => void} moveTo puts a value under the needle
 * @property {(value: number) => boolean} covers whether a value is on the ruler
 */

/**
 * Makes a ruler work.
 * @param {string} id
 * @param {(value: number) => void} onTurn runs when the person moves it
 * @returns {Ruler}
 */
export function wireRuler(id, onTurn) {
  const element = $('#' + id);
  /** @type {RulerScale | null} */
  let scale = null;
  let firstStep = 0; // counted in steps from zero
  let lastTick = 0;
  let tick = 0;

  /**
   * The value a tick stands for.
   * @param {number} index
   */
  const valueAt = (index) => roundTo2((firstStep + index) * scale.step);
  /**
   * The nearest tick there is.
   * @param {number} index
   */
  const onRuler = (index) => clamp(index, 0, lastTick);

  /**
   * Tells screen readers the value.
   * @param {number} value
   */
  const describe = (value) => {
    element.setAttribute('aria-valuenow', value);
    element.setAttribute('aria-valuetext', `${formatNumber(value, 2)} ${scale.unit}`.trim());
  };
  /**
   * Takes over the tick that was scrolled to, with a small tap.
   * @param {number} index
   */
  const turnTo = (index) => {
    if (index === tick) return;
    tick = index;
    describe(valueAt(tick));
    haptics.tap();
    onTurn(valueAt(tick));
  };
  /**
   * Moves to a tick, for the arrow keys.
   * @param {number} index
   */
  const jumpTo = (index) => {
    turnTo(onRuler(index));
    element.scrollLeft = tick * TICK_WIDTH;
  };

  element.addEventListener('scroll', () => {
    if (element.isConnected && scale) turnTo(onRuler(Math.round(element.scrollLeft / TICK_WIDTH)));
  });
  element.addEventListener('click', (event) => {
    const tapped = event.target.closest('[data-tick]');
    if (tapped) jumpTo(Number(tapped.dataset.tick));
  });
  element.addEventListener('keydown', (event) => {
    if (!scale) return;
    /** @type {Record<string, number>} */
    const stepsByKey = {
      ArrowLeft: -1,
      ArrowDown: -1,
      ArrowRight: 1,
      ArrowUp: 1,
      PageDown: -scale.stepsPerLabel,
      PageUp: scale.stepsPerLabel,
    };
    const steps = stepsByKey[event.key];
    if (!steps) return;
    event.preventDefault();
    jumpTo(tick + steps);
  });

  /**
   * One tick, with a number at every few.
   * @param {unknown} _
   * @param {number} index
   */
  const tickHtml = (_, index) => {
    const hasLabel = (firstStep + index) % scale.stepsPerLabel === 0;
    const label = hasLabel ? `<b>${formatNumber(valueAt(index), 2)}</b>` : '';
    return `<i data-tick="${index}"${hasLabel ? ' class="major"' : ''}>${label}</i>`;
  };

  return {
    /**
     * Draws the ruler again for another range or unit.
     * @param {RulerScale} newScale
     */
    setScale(newScale) {
      scale = newScale;
      firstStep = Math.round(scale.from / scale.step);
      lastTick = Math.round((scale.to - scale.from) / scale.step);
      tick = 0;
      element.innerHTML = Array.from({ length: lastTick + 1 }, tickHtml).join('');
      element.setAttribute('aria-valuemin', valueAt(0));
      element.setAttribute('aria-valuemax', valueAt(lastTick));
      describe(valueAt(0));
    },
    /**
     * Moves the ruler to a value without telling that it turned.
     * @param {number | null} value
     */
    moveTo(value) {
      if (!scale || !(value >= 0)) return;
      tick = onRuler(Math.round(value / scale.step) - firstStep);
      describe(value);
      element.scrollLeft = tick * TICK_WIDTH;
    },
    covers: (value) => scale != null && isNumberBetween(value, valueAt(0), valueAt(lastTick)),
  };
}
