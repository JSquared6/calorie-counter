/**
 * What is being added right now. The sheets for adding food share it, so the day, the meal and the time picked in one still
 * count in the next, and Back knows where to go.
 * @module screens/log/adding
 */
import { formatClockTime } from '../../core/dates.js';
import { MEALS } from '../../state/model.js';

/**
 * Shared by the sheets for logging, so the place chosen in one holds in the next.
 * @typedef {import('../../domain/food-log.js').LogPlace} LogPlace
 */
export const adding = {
  /** @type {LogPlace} the day, the meal and the time that food is added to */
  place: { date: '', meal: '', at: '' },
  /** What is typed in the search field, kept for when the person comes back to it. */
  searchText: '',
  /** What Back does, and where the person lands after adding something. */
  goBack: () => {},
};

/**
 * Starts adding food somewhere, with an empty search.
 * @param {LogPlace} place
 * @param {() => void} goBack
 */
export function startAdding(place, goBack) {
  adding.place = place;
  adding.searchText = '';
  adding.goBack = goBack;
}

/**
 * `Added at 8:15 AM`, `Added to lunch`, or just `Added`.
 * @param {Omit<LogPlace, 'date'>} place
 */
export function addedMessage({ meal, at }) {
  if (at) return `Added at ${formatClockTime(at)}`;
  return MEALS[meal] ? `Added to ${MEALS[meal].toLowerCase()}` : 'Added';
}
