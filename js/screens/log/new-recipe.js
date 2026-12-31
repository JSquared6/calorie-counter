/**
 * What "Save and log" does with a recipe that was just saved.
 * @module screens/log/new-recipe
 */
import { logFood } from '../../domain/food-log.js';
import { findFood } from '../../domain/foods.js';
import { closeSheet } from '../../ui/sheet.js';
import { sounds } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { undoAdding } from '../../ui/undo.js';
import { addedMessage, adding } from './adding.js';

/**
 * Logs one serving, at the time and meal picked before. For another amount, the person taps it in the day.
 * @param {string} key the recipe's key
 */
export function logNewRecipe(key) {
  const recipe = findFood(key);
  const entry = logFood(adding.place, recipe, 1, recipe.units[0]);
  sounds.click();
  closeSheet();
  const where = addedMessage(adding.place).replace('Added', 'added');
  showToast(`Saved. 1 serving ${where}`, () => undoAdding([entry.id]));
}
