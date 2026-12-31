/**
 * The two charts: one quiet line, or a row of soft bars. Plain SVG.
 * @module ui/charts
 */
import { $$, escapeHtml } from '../core/dom.js';
import { average, clamp, formatNumber } from '../core/numbers.js';
import { haptics } from './sound.js';

/* The picture, in SVG units. The room at the right holds the numbers, the room at the bottom the dates. */
const WIDTH = 320;
const HEIGHT = 150;
const LEFT = 6;
const RIGHT = WIDTH - 38;
const TOP = 12;
const BOTTOM = HEIGHT - 22;
const PLOT_WIDTH = RIGHT - LEFT;
const PLOT_HEIGHT = BOTTOM - TOP;

const NUMBERS_X = RIGHT + 6;
const TEXT_DROP = 4; // moves a number down, so its middle is level with its line
const DATES_Y = HEIGHT - 4;

/** How big the dots are: each value, the latest one, and a day without a value under the bars. */
const DOT_RADIUS = { value: 2, latest: 4, missing: 1.5 };

/**
 * SVG coordinates, short enough to keep the HTML small.
 * @param {number} value
 */
const coordinate = (value) => value.toFixed(1);

/**
 * @typedef {object} ChartOptions
 * What goes with a chart.
 * @property {number | null} [reference] where to draw a dashed line, such as the goal
 * @property {string[]} [labels] the words under the left and the right end
 * @property {string} [name] what the chart shows, for screen readers
 * @property {number} [decimals]
 */

/**
 * The frame of a chart: its size, its description for screen readers, and the words under it.
 * @param {string} content
 * @param {string[]} labels
 * @param {string} description
 */
function chartSvg(content, labels, description) {
  const [first, last] = labels;
  return (
    `<svg class="chart" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${escapeHtml(description)}">${content}` +
    (first ? `<text x="${LEFT}" y="${DATES_Y}">${escapeHtml(first)}</text>` : '') +
    (last ? `<text x="${RIGHT}" y="${DATES_Y}" text-anchor="end">${escapeHtml(last)}</text>` : '') +
    '</svg>'
  );
}

/**
 * A number beside the chart, level with a height.
 * @param {number} y
 * @param {string} text
 */
const numberAt = (y, text) =>
  `<text x="${NUMBERS_X}" y="${coordinate(y + TEXT_DROP)}">${text}</text>`;

/**
 * A line across the chart for the goal or the target.
 * @param {number} y
 */
const dashedLineAt = (y) =>
  `<line x1="${LEFT}" x2="${RIGHT}" y1="${coordinate(y)}" y2="${coordinate(y)}" class="chart-reference"/>`;

/* ---------- the line ---------- */

/** The dashed line is only drawn when it is this near: 1.5 times the height of the line plus 3. */
const REFERENCE_REACH = 1.5;
const REFERENCE_EXTRA = 3;
const EDGE_SHARE = 0.12; // empty room above and below, as a part of the height

/**
 * @typedef {object} ChartPoint
 * One point of a line chart.
 * @property {number} x from 0 at the left to 1 at the right
 * @property {number} value where the line goes
 * @property {number | null} raw what was measured, drawn as a dot
 */

/**
 * A line. Missing days are gaps it crosses, never zeros.
 * @param {ChartPoint[]} points
 * @param {ChartOptions} [options]
 */
export function lineChart(points, { reference, decimals = 0, labels = [], name = '' } = {}) {
  const values = points.flatMap(({ value, raw }) => [value, raw]).filter((value) => value != null);
  if (!values.length) return '';
  let lowest = Math.min(...values);
  let highest = Math.max(...values);
  const reach = (highest - lowest + REFERENCE_EXTRA) * REFERENCE_REACH;
  const hasReference =
    reference != null && reference > lowest - reach && reference < highest + reach;
  if (hasReference) {
    lowest = Math.min(lowest, reference);
    highest = Math.max(highest, reference);
  }
  const edge = (highest - lowest) * EDGE_SHARE || 1;
  const bottomValue = lowest - edge;
  const topValue = highest + edge;
  /**
   * From a place along the line (0 to 1) to a place in the drawing.
   * @param {number} x
   */
  const toX = (x) => LEFT + x * PLOT_WIDTH;
  /**
   * From a value to a height in the drawing.
   * @param {number} value
   */
  const toY = (value) => TOP + (1 - (value - bottomValue) / (topValue - bottomValue)) * PLOT_HEIGHT;

  /**
   * A point on the line.
   * @param {number} x
   * @param {number} value
   * @param {number} radius
   * @param {string} className
   */
  const dotAt = (x, value, radius, className) =>
    `<circle cx="${coordinate(toX(x))}" cy="${coordinate(toY(value))}" r="${radius}" class="${className}"/>`;
  const linePath = points
    .map(
      ({ x, value }, index) =>
        `${index ? 'L' : 'M'}${coordinate(toX(x))},${coordinate(toY(value))}`,
    )
    .join('');
  const last = points.at(-1);

  const content = [
    numberAt(toY(lowest), formatNumber(lowest, decimals)),
    numberAt(toY(highest), formatNumber(highest, decimals)),
    hasReference ? dashedLineAt(toY(reference)) : '',
    ...points.map(({ x, raw }) =>
      raw == null ? '' : dotAt(x, raw, DOT_RADIUS.value, 'chart-raw'),
    ),
    points.length > 1 ? `<path d="${linePath}" class="chart-line"/>` : '',
    dotAt(last.x, last.value, DOT_RADIUS.latest, 'chart-point'),
  ];
  const description =
    `${name}: ${points.length} points, latest ${formatNumber(last.value, decimals)}` +
    (hasReference ? `. Dashed line at ${formatNumber(reference, decimals)}` : '');
  return chartSvg(content.join(''), labels, description);
}

/* ---------- the bars ---------- */

const ROOM_ABOVE_BARS = 1.08;
const BAR_MAX_WIDTH = 20;
const BAR_SHARE = 0.62; // how much of its place a bar fills
const BAR_ROUNDING = 1 / 3; // the round corners, as a part of its width

/**
 * Bars, with a small dot where a value is missing. {@link wireBars} makes them tell their value.
 * @param {(number | null)[]} values
 * @param {ChartOptions} [options]
 */
export function barChart(values, { reference, labels = [], name = '' } = {}) {
  const known = values.filter((value) => value != null);
  if (!known.length) return '';
  const topValue = Math.max(...known, reference || 0) * ROOM_ABOVE_BARS;
  const placeWidth = PLOT_WIDTH / values.length;
  const barWidth = Math.min(BAR_MAX_WIDTH, placeWidth * BAR_SHARE);
  /**
   * From a value to a height in the drawing. Bars start at zero.
   * @param {number} value
   */
  const toY = (value) => TOP + (1 - value / topValue) * PLOT_HEIGHT;

  const bars = values.map((value, index) => {
    const middle = LEFT + placeWidth * (index + 0.5);
    if (value == null) {
      return `<circle cx="${coordinate(middle)}" cy="${BOTTOM - DOT_RADIUS.value}" r="${DOT_RADIUS.missing}" class="chart-raw"/>`;
    }
    return (
      `<rect x="${coordinate(middle - barWidth / 2)}" y="${coordinate(toY(value))}" ` +
      `width="${coordinate(barWidth)}" height="${coordinate(BOTTOM - toY(value))}" ` +
      `rx="${coordinate(barWidth * BAR_ROUNDING)}" class="chart-bar" data-bar="${index}"/>`
    );
  });
  const referenceLine = reference
    ? dashedLineAt(toY(reference)) + numberAt(toY(reference), formatNumber(reference))
    : '';
  const description =
    `${name}: ${known.length} of ${values.length} with data, average ${formatNumber(average(known))}` +
    (reference ? `. Dashed line at ${formatNumber(reference)}` : '');
  return chartSvg(bars.join('') + referenceLine, labels, description);
}

/**
 * Lets the person pick a bar: with a tap, a finger drawn across, or the arrow keys.
 * @param {HTMLElement} element holds the chart
 * @param {number} count how many bars there are
 * @param {(index: number) => void} onPick
 * @param {(index: number) => string} describe a bar's value in words
 */
export function wireBars(element, count, onPick, describe) {
  const last = count - 1;
  let picked = -1;

  /**
   * Marks a bar and tells which one it is. Past the ends it stays on the last bar.
   * @param {number} wanted
   */
  const pick = (wanted) => {
    const index = clamp(wanted, 0, last);
    if (index === picked) return;
    picked = index;
    for (const bar of $$('[data-bar]', element)) {
      bar.classList.toggle('on', Number(bar.dataset.bar) === index);
    }
    element.setAttribute('aria-valuenow', String(index));
    element.setAttribute('aria-valuetext', describe(index));
    haptics.tap();
    onPick(index);
  };
  /**
   * Picks the bar under a finger or a mouse.
   * @param {PointerEvent} event
   */
  const pickAtPointer = ({ clientX }) => {
    const { left, width } = element.getBoundingClientRect();
    const x = ((clientX - left) / width) * WIDTH;
    pick(Math.floor(((x - LEFT) / PLOT_WIDTH) * count));
  };

  const attributes = {
    role: 'slider',
    tabindex: 0,
    'aria-valuemin': 0,
    'aria-valuemax': last,
    'aria-valuenow': last,
    'aria-valuetext': describe(last),
  };
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));

  element.addEventListener('click', pickAtPointer);
  element.addEventListener('pointermove', (event) => {
    if (event.buttons || event.pointerType === 'touch') pickAtPointer(event);
  });
  element.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    pick(picked < 0 ? last : picked + step);
  });
}
