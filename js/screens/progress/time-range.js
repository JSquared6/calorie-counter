/**
 * The time shown on Progress, and what charts need to draw it.
 * @module screens/progress/time-range
 */
import { addDays, daysBetween, formatDayName, formatShortDate, today } from '../../core/dates.js';
import { average } from '../../core/numbers.js';

const FOUR_WEEKS = 28;
const DAYS_IN_WEEK = 7;

/** The choices, in days. */
export const TIME_RANGES = [
  [FOUR_WEEKS, '4 weeks'],
  [84, '12 weeks'],
  [365, 'Year'],
];

/** How many days are shown. It is kept while the app is open. */
export let daysShown = FOUR_WEEKS;

/**
 * Changes how many days the charts show.
 * @param {number} days
 */
export function setDaysShown(days) {
  daysShown = days;
}

/** The first day shown. */
export const firstDayShown = () => addDays(today(), 1 - daysShown);

/**
 * The words under a chart.
 * @param {string} from
 */
export const chartLabels = (from) => [formatShortDate(from), 'Today'];

/* ---------- lines ---------- */

/**
 * The points of a line chart that runs from a day until today.
 * @param {import('../../domain/body.js').TrendPoint[]} line
 * @param {string} from
 * @param {(value: number) => number} toShown the unit on screen
 * @returns {import('../../ui/charts.js').ChartPoint[]}
 */
export function chartPoints(line, from, toShown) {
  const days = Math.max(1, daysBetween(from, today()));
  return line.map(({ date, value, trend }) => ({
    x: Math.max(0, daysBetween(from, date)) / days,
    value: toShown(trend),
    raw: toShown(value),
  }));
}

/* ---------- bars: one a day for four weeks, else one a week ---------- */

/** True when a bar is a day, false when it is a week. */
export const areBarsDays = () => daysShown === FOUR_WEEKS;

/** How many bars a chart has: one a day for four weeks, and one a week for longer. */
const barCount = () => (areBarsDays() ? FOUR_WEEKS : Math.floor(daysShown / DAYS_IN_WEEK));

/**
 * The day of a bar, or the last day of its week.
 * @param {number} index
 */
export function dayOfBar(index) {
  const barsAgo = barCount() - 1 - index;
  return addDays(today(), -barsAgo * (areBarsDays() ? 1 : DAYS_IN_WEEK));
}

/**
 * The height of every bar: the amount of its day, or the average day of its week.
 * @param {{ date: string, amount: number }[]} days
 * @param {{ date: string, amount: number }[]} daysToAverage without the days that would pull a week down
 * @returns {(number | null)[]} null where nothing was logged
 */
export function barValues(days, daysToAverage) {
  const amounts = new Map(days.map(({ date, amount }) => [date, amount]));
  return Array.from({ length: barCount() }, (_, index) => {
    const lastDay = dayOfBar(index);
    if (areBarsDays()) return amounts.get(lastDay) ?? null;
    const dayBefore = addDays(lastDay, -DAYS_IN_WEEK);
    const week = daysToAverage.filter(({ date }) => date > dayBefore && date <= lastDay);
    return average(week.map(({ amount }) => amount));
  });
}

/** What to show before a bar is picked. */
export const barHint = () =>
  areBarsDays() ? 'Tap a bar to see its day' : 'Tap a bar to see its week';

/**
 * A bar in words: `Yesterday: 1,850 cal` or `Week to Dec 30: 1,900 cal a day`.
 * @param {number} index
 * @param {string | null} amount with its unit, or null when nothing was logged
 */
export function describeBar(index, amount) {
  const day = dayOfBar(index);
  const when = areBarsDays() ? formatDayName(day) : `Week to ${formatShortDate(day)}`;
  if (amount == null) return `${when}: nothing logged`;
  return `${when}: ${amount}${areBarsDays() ? '' : ' a day'}`;
}
