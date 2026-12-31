/**
 * Adding water to a day, with an Undo.
 * @module screens/water/add-water
 */
import { isWithinLimit } from '../../core/limits.js';
import { formatVolume, setWater, waterOn } from '../../domain/water.js';
import { askForPersistentStorage } from '../../state/store.js';
import { haptics, sounds } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { finishUndo } from '../../ui/undo.js';

/**
 * True when a day can take this much more: a reload keeps no more than the limit.
 * @param {string} date
 * @param {number} ml
 */
export const hasRoomFor = (date, ml) => isWithinLimit(waterOn(date) + ml, 'ml');

/**
 * Adds water to a day.
 * @param {string} date
 * @param {number} ml
 * @returns {boolean} false when that would be too much
 */
export function addWater(date, ml) {
  if (!hasRoomFor(date, ml)) {
    showToast('That’s a lot of water. Check the amount.');
    return false;
  }
  setWater(date, waterOn(date) + ml);
  askForPersistentStorage();
  sounds.click();
  haptics.tap();
  // Undo takes back this one, and not what was added since.
  showToast(`${formatVolume(ml)} of water added`, () => {
    setWater(date, waterOn(date) - ml);
    finishUndo('Taken back');
  });
  return true;
}
