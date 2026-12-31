/**
 * Opening something that is in the log.
 * @module screens/log/entry
 */
import { findEntry, foodOfEntry } from '../../domain/food-log.js';
import { adding } from './adding.js';
import { openPortion } from './portion.js';
import { openQuickCalories } from './quick-calories.js';

/**
 * Opens an entry to change it: its amount, or its numbers when it was typed by hand.
 * @param {string} id
 */
export function openEntry(id) {
  const entry = findEntry(id);
  if (!entry) return;
  if (!foodOfEntry(entry)) {
    openQuickCalories({ entry });
    return;
  }
  adding.place = { date: entry.date, meal: entry.meal, at: entry.at };
  openPortion(entry.key, { entry });
}
