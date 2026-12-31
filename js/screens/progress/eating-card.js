/**
 * The card on Progress about an average day of eating, with a bar for each day or week.
 * @module screens/progress/eating-card
 */
import { addDays, DAYS_PER_WEEK, today } from '../../core/dates.js';
import { $ } from '../../core/dom.js';
import { average, formatNumber } from '../../core/numbers.js';
import { eatenDays, fullDays } from '../../domain/food-log.js';
import { targetOn } from '../../domain/targets.js';
import { state } from '../../state/store.js';
import { barChart, wireBars } from '../../ui/charts.js';
import { goToDay } from '../today/day.js';
import {
  areBarsDays,
  barHint,
  barValues,
  chartLabels,
  dayOfBar,
  describeBar,
  firstDayShown,
} from './time-range.js';

/** @typedef {import('../../domain/food-log.js').EatenDay} EatenDay */

/** The days shown, and those of them to average: today isn't over yet. */
function readDays() {
  const days = eatenDays(firstDayShown(), today());
  return { days, finishedDays: fullDays(days.filter(({ date }) => date !== today())) };
}

/** The height of each bar: the calories of a day, or the average day of a week. */
function calorieBars() {
  const { days, finishedDays } = readDays();
  /**
   * A day in the shape that the bars take.
   * @param {EatenDay} day
   */
  const toAmount = ({ date, kcal }) => ({ date, amount: kcal });
  return barValues(days.map(toAmount), finishedDays.map(toAmount));
}

/** How many of the last seven days have something logged. */
function daysLoggedThisWeek() {
  const recent = state.log.filter(
    ({ date }) => date > addDays(today(), -DAYS_PER_WEEK) && date <= today(),
  );
  return new Set(recent.map(({ date }) => date)).size;
}

/** The card with calories by day. */
export function eatingCardHtml() {
  const { days, finishedDays } = readDays();
  const targetKcal = targetOn(today())?.kcal;
  const chart = barChart(calorieBars(), {
    reference: targetKcal,
    labels: chartLabels(firstDayShown()),
    name: 'Calories eaten',
  });
  const bars = `<div class="spread picked-line"><span id="eatingBarText" aria-live="polite">${barHint()}</span><button class="linkbtn" id="eatingBarOpen" hidden>Open day</button></div>
    <div id="eatingBars">${chart}</div>`;
  return `<section class="tile wide"><span class="muted">Average day</span>
    <b class="huge-number">${formatNumber(average(finishedDays.map(({ kcal }) => kcal)))}<small> cal</small></b>
    <p class="muted">${targetKcal ? `Target ${formatNumber(targetKcal)} · ` : ''}logged ${daysLoggedThisWeek()} of the last 7 days</p>
    ${days.length ? bars : '<p class="muted">Log a few days and they’ll show up here.</p>'}
  </section>`;
}

/** Tapping a bar says what it stands for, and offers to open its day. */
export function wireEatingCard() {
  const element = $('#eatingBars');
  if (!element) return;
  const values = calorieBars();
  const openButton = $('#eatingBarOpen');
  let pickedDay = '';
  /**
   * What a bar stands for, in words.
   * @param {number} index
   */
  const describe = (index) => {
    const kcal = values[index];
    return describeBar(index, kcal == null ? null : `${formatNumber(kcal)} cal`);
  };
  /**
   * Shows a tapped bar in words. A bar that is one day can be opened.
   * @param {number} index
   */
  const onPick = (index) => {
    pickedDay = dayOfBar(index);
    $('#eatingBarText').textContent = describe(index);
    openButton.hidden = !areBarsDays();
  };
  wireBars(element, values.length, onPick, describe);
  openButton.addEventListener('click', () => goToDay(pickedDay));
}
