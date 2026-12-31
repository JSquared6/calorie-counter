/**
 * The weight card on Progress: the trend, its pace and its chart.
 * @module screens/progress/weight-card
 */
import { today } from '../../core/dates.js';
import { $ } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import { describeSlope, trendLine, weightSlope } from '../../domain/body.js';
import { formatWeight, toShownWeight, weightUnit } from '../../domain/units.js';
import { state } from '../../state/store.js';
import { lineChart } from '../../ui/charts.js';
import { openBody } from './body-sheet.js';
import { openHistory } from './history-sheet.js';
import { chartLabels, chartPoints, firstDayShown } from './time-range.js';

/** @typedef {import('../../domain/body.js').TrendPoint} TrendPoint */

/**
 * The chart of the weigh-ins and their trend. One weigh-in makes no line yet.
 * @param {TrendPoint[]} line
 * @param {number | null} goalKg
 */
function weightChart(line, goalKg) {
  if (line.length < 2) return '';
  // A short history fills the chart instead of hugging its right edge.
  const from = line[0].date > firstDayShown() ? line[0].date : firstDayShown();
  return lineChart(chartPoints(line, from, toShownWeight), {
    reference: goalKg ? toShownWeight(goalKg) : null,
    decimals: 1,
    labels: chartLabels(from),
    name: `Weight trend in ${weightUnit()}`,
  });
}

/**
 * Where the trend stands, how fast it moves, and the chart.
 * @param {TrendPoint[]} line
 */
function trendHtml(line) {
  const { goalKg } = state.profile;
  const slope = weightSlope();
  const shown = line.filter(({ date }) => date >= firstDayShown() && date <= today());
  const pace = slope == null ? 'Weigh in for two weeks to see your pace' : describeSlope(slope);
  const goal = goalKg ? ` · goal ${formatWeight(goalKg)}` : '';
  const kg = line.at(-1).trend;
  return `<b class="huge-number">${formatNumber(toShownWeight(kg), 1)}<small> ${weightUnit()}</small></b>
    <p class="muted">${pace}${goal}</p>${weightChart(shown, goalKg)}`;
}

const EMPTY_HTML =
  '<p>Your weight goes up and down from day to day. The trend line shows where it’s really heading.</p>';

/** The card with the weight trend and the button to weigh in. */
export function weightCardHtml() {
  const line = trendLine();
  const hasWeighIns = line.length > 0;
  return `<section class="tile wide">
    <div class="spread"><span class="muted">Weight trend</span>${hasWeighIns ? '<button class="linkbtn" id="openHistory">History</button>' : ''}</div>
    ${hasWeighIns ? trendHtml(line) : EMPTY_HTML}
    <button class="btn primary" id="weigh">${hasWeighIns ? 'Add weight or measurements' : 'Add your first weigh-in'}</button>
  </section>`;
}

/** Makes {@link weightCardHtml} work, once it is on the page. */
export function wireWeightCard() {
  $('#weigh').addEventListener('click', () => openBody());
  $('#openHistory')?.addEventListener('click', openHistory);
}
