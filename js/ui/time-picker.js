/**
 * When something was eaten, and which meal it was.
 *
 * A chip shows the time. A tap on it opens wheels to scroll: the hour, the minutes, and AM or PM on phones that use
 * them. Opening them sets nothing: only a turn of a wheel, or the button under them, does. The meal is the person's to
 * say, and both can stay blank.
 *
 * One id names all of it: the meals are `#id`, the chip `#idTime` and the wheels `#idWheels`.
 * @module ui/time-picker
 */
import {
  clockTimeNow,
  formatClockTime,
  isClockTime,
  padTwo,
  splitClockTime,
} from '../core/dates.js';
import { $, $$, escapeHtml } from '../core/dom.js';
import { clamp } from '../core/numbers.js';
import { MEALS } from '../state/model.js';
import { choiceRow, choiceValue, selectChoice } from './controls.js';
import { haptics } from './sound.js';

/** @typedef {import('../core/dom.js').PageElement} PageElement */
/** @typedef {import('../state/model.js').LogEntry} LogEntry */
/** @typedef {'h' | 'm' | 'p'} WheelName hours, minutes, and AM or PM */

/** The height of one row of a wheel, as in css/times.css (`.wheel span`). */
export const WHEEL_ROW_HEIGHT = 48;

const usesTwelveHours = (() => {
  try {
    const { hour12 } = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions();
    return hour12 !== false;
  } catch {
    return true;
  }
})();

/**
 * The rows of a wheel: 00, 01, 02 and on.
 * @param {number} count
 */
const countTo = (count) => Array.from({ length: count }, (_, index) => padTwo(index));

/** The wheels, by the letter in their `data-wheel`. */
const WHEELS = {
  h: {
    label: 'Hour',
    rows: usesTwelveHours
      ? ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']
      : countTo(24),
  },
  m: { label: 'Minutes', rows: countTo(60) },
  ...(usesTwelveHours && { p: { label: 'AM or PM', rows: ['AM', 'PM'] } }),
};

/**
 * The chip that shows the time.
 * @param {string} id
 * @param {string} time
 */
export const timeChip = (id, time) =>
  `<button type="button" class="time-chip" id="${id}Time" data-at="${escapeHtml(time)}" aria-expanded="false" ` +
  `aria-controls="${id}Wheels"><span class="visually-hidden">Eaten at</span>` +
  `<b>${escapeHtml(formatClockTime(time) || 'Set a time')}</b></button>`;

/**
 * One wheel, with an empty row above and under it so the first and last can reach the middle.
 * @param {[string, { label: string, rows: string[] }]} wheel
 */
const wheelHtml = ([name, { label, rows }]) =>
  `<div class="wheel" data-wheel="${name}" tabindex="0" role="spinbutton" aria-label="${label}" aria-valuemin="0" ` +
  `aria-valuemax="${rows.length - 1}">${rows.map((row, index) => `<span data-row="${index}">${row}</span>`).join('')}</div>`;

/**
 * The wheels, closed until the chip is tapped.
 * @param {string} id
 */
export const timeWheels = (id) =>
  `<div class="wheels" id="${id}Wheels" hidden>${Object.entries(WHEELS).map(wheelHtml).join('')}` +
  `<button type="button" class="linkbtn use-time"></button></div>`;

/**
 * The meals to choose from.
 * @param {string} id
 * @param {string} meal
 */
export const mealChoices = (id, meal) => choiceRow(id, Object.entries(MEALS), meal, 'Which meal');

/**
 * The chosen meal, or `''`.
 * @param {string} id
 */
export const chosenMeal = (id) => /** @type {LogEntry['meal']} */ (choiceValue(id));

/**
 * The time that is set, or `''`.
 * @param {string} id
 */
export function chosenTime(id) {
  const time = $(`#${id}Time`).dataset.at;
  return isClockTime(time) ? time : '';
}

/**
 * Makes the meals, the chip and the wheels work.
 * @param {string} id
 * @param {(meal: LogEntry['meal'], time: string) => void} [onChange]
 */
export function wireMealAndTime(id, onChange) {
  /** Tells the sheet about a new meal or time. */
  const tellChange = () => onChange?.(chosenMeal(id), chosenTime(id));
  new TimePicker(id, tellChange).start();

  // a second tap on the chosen meal clears it
  const meals = $('#' + id);
  meals.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const isChosen = button.getAttribute('aria-pressed') === 'true';
    selectChoice(meals, isChosen ? null : button);
    haptics.tap();
    tellChange();
  });
}

const HOURS_IN_HALF_DAY = 12;

/** Makes the time in the header of a sheet work, and the wheels that set it. */
class TimePicker {
  /** Which row each wheel is on. */
  #rows = { h: 0, m: 0, p: 0 };

  /**
   * @param {string} id
   * @param {() => void} tellChange
   */
  constructor(id, tellChange) {
    this.id = id;
    this.tellChange = tellChange;
    this.chip = $(`#${id}Time`);
    this.panel = $(`#${id}Wheels`);
    this.setButton = $('.use-time', this.panel);
    this.wheels = $$('.wheel', this.panel);
  }

  /** Shows the time and answers taps, scrolling and keys. */
  start() {
    this.showTime();
    this.chip.addEventListener('click', () => this.togglePanel());
    this.setButton.addEventListener('click', () => this.setOrClear());
    for (const wheel of this.wheels) this.wireWheel(wheel);
  }

  /** Shows the time, and what the button would do to it. */
  showTime() {
    const { at } = this.chip.dataset;
    $('b', this.chip).textContent = formatClockTime(at) || 'Set a time';
    this.setButton.textContent = at ? 'Leave the time blank' : 'Use this time';
  }

  /**
   * Takes over a time, or `''` for none.
   * @param {string} time
   */
  setTime(time) {
    if (time === this.chip.dataset.at) return;
    this.chip.dataset.at = time;
    this.showTime();
    this.tellChange();
  }

  /** Takes over the time the wheels are on. */
  setTimeFromWheels() {
    const { h, m, p } = this.#rows;
    const hour = usesTwelveHours ? h + p * HOURS_IN_HALF_DAY : h;
    this.setTime(`${padTwo(hour)}:${padTwo(m)}`);
  }

  /** Opens the wheels on the present time, or closes them. */
  togglePanel() {
    const { chip, panel } = this;
    panel.hidden = !panel.hidden;
    chip.setAttribute('aria-expanded', String(!panel.hidden));
    haptics.tap();
    if (panel.hidden) return;
    const { hour, minute } = splitClockTime(chosenTime(this.id) || clockTimeNow());
    this.#rows = {
      h: usesTwelveHours ? hour % HOURS_IN_HALF_DAY : hour,
      m: minute,
      p: hour >= HOURS_IN_HALF_DAY ? 1 : 0,
    };
    for (const wheel of this.wheels) {
      this.markRow(wheel);
      this.scrollToRow(wheel);
    }
  }

  /** The button under the wheels: sets the time when there is none, and clears it otherwise. */
  setOrClear() {
    haptics.tap();
    if (!this.chip.dataset.at) {
      this.setTimeFromWheels();
      return;
    }
    this.chip.click(); // closes the wheels
    this.setTime('');
    this.chip.focus();
  }

  /**
   * Marks the row a wheel is on, for the eye and for screen readers.
   * @param {PageElement} wheel
   */
  markRow(wheel) {
    const name = nameOfWheel(wheel);
    const row = this.#rows[name];
    $$('span', wheel).forEach((span, index) => span.classList.toggle('on', index === row));
    wheel.setAttribute('aria-valuenow', row);
    wheel.setAttribute('aria-valuetext', WHEELS[name].rows[row]);
  }

  /**
   * Scrolls a wheel to the row it is on.
   * @param {PageElement} wheel
   */
  scrollToRow(wheel) {
    wheel.scrollTop = this.#rows[nameOfWheel(wheel)] * WHEEL_ROW_HEIGHT;
  }

  /**
   * Takes over a row of a wheel, with a small tap.
   * @param {PageElement} wheel
   * @param {number} wantedRow
   */
  turnTo(wheel, wantedRow) {
    const name = nameOfWheel(wheel);
    const row = clamp(wantedRow, 0, WHEELS[name].rows.length - 1);
    if (row === this.#rows[name]) return;
    this.#rows[name] = row;
    this.markRow(wheel);
    haptics.tap();
    this.setTimeFromWheels();
  }

  /**
   * Lets a wheel be scrolled, tapped and turned with the arrow keys.
   * @param {PageElement} wheel
   */
  wireWheel(wheel) {
    /**
     * Turns the wheel to a row that was not scrolled to, so it has to scroll there.
     * @param {number} row
     */
    const spinTo = (row) => {
      this.turnTo(wheel, row);
      this.scrollToRow(wheel);
    };
    wheel.addEventListener('scroll', () => {
      if (!wheel.isConnected || this.panel.hidden) return;
      this.turnTo(wheel, Math.round(wheel.scrollTop / WHEEL_ROW_HEIGHT));
    });
    wheel.addEventListener('click', ({ target }) => {
      if (target.dataset.row) spinTo(Number(target.dataset.row));
    });
    wheel.addEventListener('keydown', (event) => {
      const step = ARROW_STEPS.get(event.key);
      if (!step) return;
      event.preventDefault();
      spinTo(this.#rows[nameOfWheel(wheel)] + step);
    });
  }
}

/** How many rows an arrow key turns a wheel. */
const ARROW_STEPS = new Map([
  ['ArrowUp', -1],
  ['ArrowDown', 1],
]);

/**
 * Which of the {@link WHEELS} an element is.
 * @param {PageElement} wheel
 */
const nameOfWheel = (wheel) => /** @type {WheelName} */ (wheel.dataset.wheel);
