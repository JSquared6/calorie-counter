/**
 * The water card on Today: how much was drunk, and a button that adds a glass.
 * @module screens/water/water-card
 */
import {
  formatVolume,
  formatVolumeNumber,
  glassMl,
  waterGoalMl,
  waterOn,
} from '../../domain/water.js';
import { ringSvg } from '../../ui/dials.js';

/**
 * The card. Today wires its two buttons.
 * @param {string} date
 */
export function waterCardHtml(date) {
  const drunk = waterOn(date);
  const goal = waterGoalMl();
  const drunkText = formatVolumeNumber(drunk);
  const goalText = formatVolume(goal);
  const glassText = formatVolume(glassMl());
  return (
    `<section class="water-card"><button type="button" class="water-text" id="waterOpen" ` +
    `aria-label="Water: ${drunkText} of ${goalText}. Tap for more.">${ringSvg(drunk, goal)}` +
    `<span><b>Water</b><small>${drunkText} / ${goalText}</small></span></button>` +
    `<button type="button" class="btn" id="waterAdd" aria-label="Add ${glassText} of water">+ ${glassText}</button></section>`
  );
}
