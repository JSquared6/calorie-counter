/**
 * What moves on Today after something is logged: the arc and the rings sweep on from where they stood, the big number counts
 * to its new value, and new rows settle in.
 * @module screens/today/animations
 */
import { $, $$, allowsMotion } from '../../core/dom.js';
import { formatNumber, parseNumber } from '../../core/numbers.js';
import { entriesOn } from '../../domain/food-log.js';

const COUNTING_MS = 500;
const COUNTING_EASE = 3; // the power that makes it start fast and slow down
const EMPTY_LINE = '0 200';

/**
 * How the lines of the arc and the rings were drawn last.
 * @type {string[]}
 */
let lastLines = [];

/**
 * Lets the arc and the rings sweep from where they stood.
 * @param {HTMLElement} view
 */
export function sweepDials(view) {
  const lines = $$('.hero .arc-value,.macro .arc-value,.water-card .arc-value', view);
  const before = lastLines;
  lastLines = lines.map((line) => line.style.strokeDasharray);
  lines.forEach((line, index) => {
    const from = before[index] || EMPTY_LINE;
    const to = lastLines[index];
    if (to === from) return;
    line.style.transition = 'none';
    line.style.strokeDasharray = from;
    void line.getBoundingClientRect(); // makes the browser draw the old line first
    line.style.transition = '';
    line.style.strokeDasharray = to;
  });
}

/**
 * What Today showed last: the day, what the big number meant, its value, and which entries there were.
 * @type {{ date: string, meaning: string, number: number | null, ids: Set<string> }}
 */
let lastShown = { date: '', meaning: '', number: null, ids: new Set() };

/**
 * Counts the big number up or down and lets new rows settle in, but only when it is still the same day.
 * @param {HTMLElement} view
 * @param {string} date
 */
export function animateChanges(view, date) {
  const numberElement = $('.hero b', view);
  const before = lastShown;
  lastShown = {
    date,
    meaning: $('.hero>span', view).textContent,
    number: parseNumber(numberElement.textContent),
    ids: new Set(entriesOn(date).map(({ id }) => id)),
  };
  if (before.date !== date || !allowsMotion()) return;
  for (const row of $$('.food[data-entry]', view)) {
    if (!before.ids.has(row.dataset.entry)) row.parentElement.classList.add('new');
  }
  const isSameMeaning = before.meaning === lastShown.meaning;
  if (isSameMeaning && before.number !== lastShown.number) {
    countTo(numberElement, before.number, lastShown.number);
  }
}

/**
 * Counts a number up or down on screen to its new value.
 * @param {HTMLElement} element
 * @param {number} from
 * @param {number} to
 */
function countTo(element, from, to) {
  const start = performance.now();
  element.textContent = formatNumber(from);
  /**
   * Shows how far the counting is at one frame, and asks for the next.
   * @param {number} now
   */
  const step = (now) => {
    if (!element.isConnected) return;
    const progress = Math.min(1, Math.max(0, (now - start) / COUNTING_MS));
    const eased = 1 - (1 - progress) ** COUNTING_EASE;
    element.textContent = formatNumber(from + (to - from) * eased);
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
