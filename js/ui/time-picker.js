/**
 * When something was eaten, and which meal it was.
 *
 * A chip shows the time. A tap on it opens wheels to scroll: the hour, the minutes, and AM or PM on phones that use
 * them. Opening them sets nothing: only a turn of a wheel, or the button under them, does. The meal is the person's to
 * say, and both can stay blank.
 *
 * One id names all of it: the meals are `#id`, the chip `#idT` and the wheels `#idD`.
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

/** The height of one row of a wheel, as in styles.css (`.wheel span`). */
export const WHEEL_ROW_HEIGHT = 48;

const usesTwelveHours = (() => {
  try {
    const { hour12 } = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions();
    return hour12 !== false;
  } catch {
    return true;
  }
})();

const countTo = (count) => Array.from({ length: count }, (_, index) => padTwo(index));

/** The wheels, by the letter in their `data-w`. */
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

/** The chip that shows the time. */
export const timeChip = (id, time) =>
  `<button type="button" class="at" id="${id}T" data-at="${escapeHtml(time)}" aria-expanded="false" ` +
  `aria-controls="${id}D"><span class="vh">Eaten at</span>` +
  `<b>${escapeHtml(formatClockTime(time) || 'Set a time')}</b></button>`;

const wheelHtml = ([name, { label, rows }]) =>
  `<div class="wheel" data-w="${name}" tabindex="0" role="spinbutton" aria-label="${label}" aria-valuemin="0" ` +
  `aria-valuemax="${rows.length - 1}">${rows.map((row, index) => `<span data-i="${index}">${row}</span>`).join('')}</div>`;

/** The wheels, closed until the chip is tapped. */
export const timeWheels = (id) =>
  `<div class="wheels" id="${id}D" hidden>${Object.entries(WHEELS).map(wheelHtml).join('')}` +
  `<button type="button" class="linkbtn use"></button></div>`;

/** The meals to choose from. */
export const mealChoices = (id, meal) => choiceRow(id, Object.entries(MEALS), meal, 'Which meal');

/** The time that is set, or `''`. */
export function chosenTime(id) {
  const time = $(`#${id}T`).dataset.at;
  return isClockTime(time) ? time : '';
}

/**
 * Makes the meals, the chip and the wheels work.
 * @param {string} id
 * @param {(meal: string, time: string) => void} [onChange]
 */
export function wireMealAndTime(id, onChange) {
  const tellChange = () => onChange?.(choiceValue(id), chosenTime(id));
  wireTime(id, tellChange);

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

function wireTime(id, tellChange) {
  const chip = $(`#${id}T`);
  const panel = $(`#${id}D`);
  const setButton = $('.use', panel);
  const wheels = $$('.wheel', panel);
  /** Which row each wheel is on. */
  const position = { h: 0, m: 0, p: 0 };

  const showTime = () => {
    $('b', chip).textContent = formatClockTime(chip.dataset.at) || 'Set a time';
    setButton.textContent = chip.dataset.at ? 'Leave the time blank' : 'Use this time';
  };
  const setTime = (time) => {
    if (time === chip.dataset.at) return;
    chip.dataset.at = time;
    showTime();
    tellChange();
  };
  const setTimeFromWheels = () => {
    const hours = position.h + (usesTwelveHours ? position.p * 12 : 0);
    setTime(`${padTwo(hours)}:${padTwo(position.m)}`);
  };

  const markRow = (wheel) => {
    const row = position[wheel.dataset.w];
    $$('span', wheel).forEach((span, index) => span.classList.toggle('on', index === row));
    wheel.setAttribute('aria-valuenow', row);
    wheel.setAttribute('aria-valuetext', WHEELS[wheel.dataset.w].rows[row]);
  };
  const scrollToRow = (wheel) => {
    wheel.scrollTop = position[wheel.dataset.w] * WHEEL_ROW_HEIGHT;
  };
  const turnTo = (wheel, wantedRow) => {
    const name = wheel.dataset.w;
    const row = clamp(wantedRow, 0, WHEELS[name].rows.length - 1);
    if (row === position[name]) return;
    position[name] = row;
    markRow(wheel);
    haptics.tap();
    setTimeFromWheels();
  };

  showTime();

  chip.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    chip.setAttribute('aria-expanded', String(!panel.hidden));
    haptics.tap();
    if (panel.hidden) return;
    const { hour, minute } = splitClockTime(chosenTime(id) || clockTimeNow());
    position.h = usesTwelveHours ? hour % 12 : hour;
    position.p = hour >= 12 ? 1 : 0;
    position.m = minute;
    for (const wheel of wheels) {
      markRow(wheel);
      scrollToRow(wheel);
    }
  });

  setButton.addEventListener('click', () => {
    haptics.tap();
    if (!chip.dataset.at) {
      setTimeFromWheels();
      return;
    }
    chip.click(); // closes the wheels
    setTime('');
    chip.focus();
  });

  for (const wheel of wheels) {
    const spinTo = (row) => {
      turnTo(wheel, row);
      scrollToRow(wheel);
    };
    wheel.addEventListener('scroll', () => {
      if (wheel.isConnected && !panel.hidden)
        turnTo(wheel, Math.round(wheel.scrollTop / WHEEL_ROW_HEIGHT));
    });
    wheel.addEventListener('click', (event) => {
      if (event.target.dataset.i) spinTo(Number(event.target.dataset.i));
    });
    wheel.addEventListener('keydown', (event) => {
      const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      spinTo(position[wheel.dataset.w] + step);
    });
  }
}
