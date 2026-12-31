/**
 * The water card on Progress. It appears once something has been logged.
 * @module screens/progress/water-chart-card
 */
import { today } from '../../core/dates.js';
import { $ } from '../../core/dom.js';
import { average, formatNumber } from '../../core/numbers.js';
import { formatVolume, toShownVolume, volumeUnit, waterGoalMl } from '../../domain/water.js';
import { state } from '../../state/store.js';
import { barChart, wireBars } from '../../ui/charts.js';
import { barHint, barValues, chartLabels, describeBar, firstDayShown } from './time-range.js';

/** The days shown that have water, in ml, and those of them that are over. */
function readDays() {
  const days = state.water
    .filter(({ date }) => date >= firstDayShown() && date <= today())
    .map(({ date, ml }) => ({ date, amount: ml }));
  return { days, pastDays: days.filter(({ date }) => date !== today()) };
}

/** The height of each bar: the water of a day, or the average day of a week. */
function waterBars() {
  const { days, pastDays } = readDays();
  return barValues(days, pastDays);
}

/** The card with water by day, or nothing when the person doesn’t track water. */
export function waterChartCardHtml() {
  if (!state.settings.water || !state.water.length) return '';
  const { days, pastDays } = readDays();
  const daysToAverage = pastDays.length ? pastDays : days;
  const averageMl = average(daysToAverage.map(({ amount }) => amount));
  const averageShown = averageMl == null ? null : toShownVolume(averageMl);
  const daysLogged = days.length ? ` · ${days.length} day${days.length > 1 ? 's' : ''} logged` : '';
  const bars = waterBars().map((ml) => (ml == null ? null : toShownVolume(ml)));
  const chart = barChart(bars, {
    reference: toShownVolume(waterGoalMl()),
    labels: chartLabels(firstDayShown()),
    name: `Water in ${volumeUnit()}`,
  });
  const chartHtml = `<div class="picked-line"><span id="waterBarText" aria-live="polite">${barHint()}</span></div>
    <div id="waterBars">${chart}</div>`;
  return `<section class="tile wide"><span class="muted">Water, average day</span>
    <b class="huge-number">${formatNumber(averageShown)}<small> ${volumeUnit()}</small></b>
    <p class="muted">Goal ${formatVolume(waterGoalMl())}${daysLogged}</p>
    ${chart ? chartHtml : ''}
  </section>`;
}

/** Draws the bars of {@link waterChartCardHtml}, once it is on the page. */
export function wireWaterChartCard() {
  const element = $('#waterBars');
  if (!element) return;
  const values = waterBars();
  /**
   * What a bar stands for, in words.
   * @param {number} index
   */
  const describe = (index) => {
    const ml = values[index];
    return describeBar(index, ml == null ? null : formatVolume(ml));
  };
  /**
   * Shows a tapped bar in words.
   * @param {number} index
   */
  const onPick = (index) => {
    $('#waterBarText').textContent = describe(index);
  };
  wireBars(element, values.length, onPick, describe);
}
