/**
 * Tape measurements on Progress: a tile for each, and a sheet with its history.
 * @module screens/progress/sizes
 */
import { formatShortDate } from '../../core/dates.js';
import { $$, escapeHtml } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import { recordsWith } from '../../domain/body.js';
import { formatLength, lengthUnit, toShownLength } from '../../domain/units.js';
import { BODY_SIZES } from '../../state/model.js';
import { lineChart } from '../../ui/charts.js';
import { render } from '../../ui/router.js';
import { openSheet } from '../../ui/sheet.js';
import { chartLabels, chartPoints } from './time-range.js';

const SMALLEST_CHANGE = 0.05; // in the unit on show; less than this shows as 0.0
const ROWS_MAX = 60;

function describeChange(first, last) {
  const change = toShownLength(last) - toShownLength(first);
  if (Math.abs(change) < SMALLEST_CHANGE) return 'No change';
  return `${change < 0 ? 'Down' : 'Up'} ${formatNumber(Math.abs(change), 1)} ${lengthUnit()}`;
}

function sizeTile(size, name) {
  const records = recordsWith(size);
  if (!records.length) return '';
  const first = records[0][size];
  const last = records.at(-1)[size];
  const change = records.length > 1 ? describeChange(first, last) : 'First one saved';
  return `<button class="tile" data-size="${size}"><span class="muted">${name}</span><b class="mid">${formatLength(last)}</b><small>${change}</small></button>`;
}

/** A tile for each body measurement that was ever taken. */
export function sizesHtml() {
  const tiles = Object.entries(BODY_SIZES).map(([size, name]) => sizeTile(size, name));
  const html = tiles.join('');
  return html ? `<h2 class="sec">Measurements</h2><div class="bento">${html}</div>` : '';
}

/** Opens the chart of a measurement with a tap on its tile. */
export function wireSizes(view) {
  for (const tile of $$('[data-size]', view)) {
    tile.addEventListener('click', () => openSize(tile.dataset.size));
  }
}

/**
 * Opens the history of one measurement.
 * @param {keyof typeof BODY_SIZES} size
 */
export function openSize(size) {
  const records = recordsWith(size);
  if (!records.length) {
    render(); // deleted a moment ago, or cleared in another tab: the tile is out of date
    return;
  }
  const from = records[0].date;
  // The line goes through what was measured. A tape doesn't need smoothing.
  const line = records.map(({ date, [size]: cm }) => ({ date, value: cm, trend: cm }));
  const points = chartPoints(line, from, toShownLength).map((point) => ({ ...point, raw: null }));
  const hasLine = from !== records.at(-1).date;
  const chart = lineChart(points, {
    decimals: 1,
    labels: chartLabels(from),
    name: `${BODY_SIZES[size]} in ${lengthUnit()}`,
  });
  const newestFirst = [...records].reverse().slice(0, ROWS_MAX);
  const rows = newestFirst.map(
    (record) =>
      `<div><dt>${escapeHtml(formatShortDate(record.date))}</dt><dd>${formatLength(record[size])}</dd></div>`,
  );
  openSheet(BODY_SIZES[size], `${hasLine ? chart : ''}<dl class="rows">${rows.join('')}</dl>`);
}
