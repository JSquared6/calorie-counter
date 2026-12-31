/**
 * Which day Today shows. It is in the address: `#today`, or `#today/2026-12-29` for a day before.
 * @module screens/today/day
 */
import { clockTimeNow, isDateKey, today } from '../../core/dates.js';
import { route } from '../../ui/route.js';
import { go } from '../../ui/router.js';

/** The day in the address, or today. */
export function shownDay() {
  const [date] = route.args;
  return isDateKey(date) && date <= today() ? date : today();
}

/**
 * Shows a day on Today.
 * @param {string} date
 */
export const goToDay = (date) => go(date >= today() ? '#today' : '#today/' + date);

/**
 * The time new food starts with. Today that is now. For another day it would be a guess, so it stays blank.
 * @param {string} date
 */
export const startingTime = (date) => (date === today() ? clockTimeNow() : '');
