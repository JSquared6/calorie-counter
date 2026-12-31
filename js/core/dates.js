/**
 * Days and clock times.
 *
 * A day is always a "date key", the text `2026-12-30`, in the phone's own time zone. Date keys sort and compare as
 * text. A clock time is the text `08:15`, or `''` when nobody said.
 * @module core/dates
 */

/** Milliseconds in a day of 24 hours. */
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Days in a week. */
export const DAYS_PER_WEEK = 7;

const DATE_KEY = /^\d{4}-\d\d-\d\d$/;
const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const LOCALE = 'en-US';

/**
 * Two digits: `7` becomes `"07"`.
 * @param {number} number
 */
export const padTwo = (number) => String(number).padStart(2, '0');

/**
 * The date key of a moment.
 * @param {Date} date
 * @returns {string}
 */
export const dateKeyOf = (date) =>
  `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}`;

/** Today's date key. */
export const today = () => dateKeyOf(new Date());

/**
 * True for a real day written as a date key.
 * @param {unknown} value
 * @returns {value is string}
 */
export const isDateKey = (value) =>
  typeof value === 'string' && DATE_KEY.test(value) && !isNaN(Date.parse(value + 'T00:00:00'));

/**
 * Midnight at the start of a day, some days later or earlier.
 * @param {string} dateKey
 * @param {number} [offsetDays]
 * @returns {Date}
 */
export function toDate(dateKey, offsetDays = 0) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day + offsetDays);
}

/**
 * The date key `count` days after `dateKey`, or before it when `count` is negative.
 * @param {string} dateKey
 * @param {number} count
 */
export const addDays = (dateKey, count) => dateKeyOf(toDate(dateKey, count));

/**
 * Days since 1970, the same in every time zone, for measuring gaps.
 * @param {string} dateKey
 */
export function dayNumber(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

/**
 * Whole days from one date key to a later one.
 * @param {string} from
 * @param {string} to
 */
export const daysBetween = (from, to) => dayNumber(to) - dayNumber(from);

/**
 * Sorts records that have a `date`, oldest first.
 * @param {{ date: string }} a
 * @param {{ date: string }} b
 */
export const byDate = (a, b) => (a.date < b.date ? -1 : Number(a.date > b.date));

/**
 * `Dec 30`
 * @param {string} dateKey
 */
export const formatShortDate = (dateKey) =>
  toDate(dateKey).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' });

/**
 * `Today`, `Yesterday`, or `Wednesday, Dec 30`.
 * @param {string} dateKey
 */
export function formatDayName(dateKey) {
  if (dateKey === today()) return 'Today';
  if (dateKey === addDays(today(), -1)) return 'Yesterday';
  return toDate(dateKey).toLocaleDateString(LOCALE, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * True for a clock time such as `08:15`.
 * @param {unknown} value
 * @returns {value is string}
 */
export const isClockTime = (value) => typeof value === 'string' && CLOCK_TIME.test(value);

/**
 * The clock time of a moment.
 * @param {Date} date
 */
export const clockTimeOf = (date) => `${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`;

/** The clock time now. */
export const clockTimeNow = () => clockTimeOf(new Date());

const MINUTES_START = 3; // where the minutes stand in `08:15`

/**
 * Splits a clock time into its numbers.
 * @param {string} time
 * @returns {{ hour: number, minute: number }}
 */
export const splitClockTime = (time) => ({
  hour: Number(time.slice(0, 2)),
  minute: Number(time.slice(MINUTES_START)),
});

/**
 * Minutes since midnight.
 * @param {string} time
 */
export function minutesOfDay(time) {
  const { hour, minute } = splitClockTime(time);
  return hour * 60 + minute;
}

/** A day on which no country moved its clocks, so every time of the day exists. */
const ORDINARY_DAY = { year: 2000, month: 0, day: 1 };

/**
 * A clock time the way the phone shows times (`8:15 AM` or `08:15`), or `''` when there is none.
 * @param {string} time
 */
export function formatClockTime(time) {
  if (!isClockTime(time)) return '';
  const { hour, minute } = splitClockTime(time);
  const { year, month, day } = ORDINARY_DAY;
  const moment = new Date(year, month, day, hour, minute);
  return moment.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
