/**
 * The sheet behind the water card: other sizes, the day's total, the goal and the size of a glass.
 * @module screens/water/water-sheet
 */
import { formatShortDate, today } from '../../core/dates.js';
import { $ } from '../../core/dom.js';
import { isWithinLimit, LIMITS } from '../../core/limits.js';
import { parseNumber, roundTo2 } from '../../core/numbers.js';
import { usesUsUnits } from '../../domain/units.js';
import {
  drinkSizes,
  editableVolume,
  formatVolume,
  fromShownVolume,
  glassMl,
  setWater,
  toShownVolume,
  volumeUnit,
  waterGoalMl,
  waterOn,
} from '../../domain/water.js';
import { changeSettings } from '../../state/store.js';
import { bigNumberInput, selectOnFocus, textField } from '../../ui/controls.js';
import { render } from '../../ui/router.js';
import { rulerHtml, wireRuler } from '../../ui/ruler.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { addWater, hasRoomFor } from './add-water.js';

const RULER_SCALE = {
  us: { from: 0, to: 160, step: 1, stepsPerLabel: 8, unit: 'ounces' },
  metric: { from: 0, to: 5000, step: 50, stepsPerLabel: 5, unit: 'millilitres' },
};

/**
 * Opens the sheet for a day's water.
 * @param {string} date
 */
export function openWater(date) {
  const unit = volumeUnit();
  const shownTotal = editableVolume(waterOn(date));
  const shownGoal = editableVolume(waterGoalMl());
  const shownGlass = editableVolume(glassMl());
  const sizeButtons = drinkSizes().map(
    (size) =>
      `<button type="button" class="chip" data-sip="${size}" aria-label="Add ${size} ${unit}">+ ${size} ${unit}</button>`,
  );
  const body = openSheet(
    date === today() ? 'Water' : `Water, ${formatShortDate(date)}`,
    `<div class="chips wrap even">${sizeButtons.join('')}</div>
    <form id="waterForm" class="stack" autocomplete="off">
      <p class="eyebrow">Or set the day’s total</p>
      <div class="amount-row">${bigNumberInput('waterTotal', `Water this day (${unit})`, shownTotal)}<span>${unit}</span></div>
      ${rulerHtml('waterRuler', 'Water this day')}
      <details><summary>Daily goal and glass size</summary>
        <div class="two-columns">${textField('waterGoal', `Goal (${unit})`, shownGoal)}${textField('glassSize', `One glass (${unit})`, shownGlass)}</div>
        <p class="muted">The + button on Today adds one glass. How much water people need differs, so pick a goal that suits you.</p>
      </details>
      <button class="btn primary">Save</button>
    </form>`,
    { onClose: render },
  );

  const totalInput = $('#waterTotal');
  const ruler = wireRuler('waterRuler', (volume) => {
    totalInput.value = String(volume);
  });
  ruler.setScale(usesUsUnits() ? RULER_SCALE.us : RULER_SCALE.metric);
  ruler.moveTo(toShownVolume(waterOn(date)));
  totalInput.addEventListener('input', () => ruler.moveTo(parseNumber(totalInput.value)));
  selectOnFocus(totalInput);

  body.addEventListener('click', (event) => {
    const button = event.target.closest('[data-sip]');
    if (!button) return;
    const ml = fromShownVolume(Number(button.dataset.sip));
    if (hasRoomFor(date, ml)) closeSheet();
    if (addWater(date, ml)) render();
  });

  $('#waterForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const problem = saveWater(date, { shownTotal, shownGoal, shownGlass });
    if (problem) {
      showToast(problem);
      return;
    }
    sounds.click();
    haptics.tap();
    closeSheet();
    showToast('Saved');
  });
}

/**
 * Saves the form. A number left as it was shown keeps its exact amount, so opening and saving never drifts.
 * @param {string} date
 * @param {{ shownTotal: string, shownGoal: string, shownGlass: string }} shown
 * @returns {string} what needs fixing, or `''`
 */
function saveWater(date, { shownTotal, shownGoal, shownGlass }) {
  /**
   * What is in a field, as text and as millilitres.
   * @param {string} id
   */
  const readField = (id) => {
    const text = $('#' + id).value.trim();
    const volume = parseNumber(text);
    return { text, ml: volume == null ? null : fromShownVolume(volume) };
  };
  const total = readField('waterTotal');
  const goal = readField('waterGoal');
  const glass = readField('glassSize');
  const isGoalChanged = goal.text !== shownGoal;
  const isGlassChanged = glass.text !== shownGlass;

  if (total.text && !isWithinLimit(total.ml, 'ml')) return 'Check the day’s total';
  if (isGoalChanged && !isWithinLimit(goal.ml, 'waterGoal')) {
    const [lowest, highest] = LIMITS.waterGoal.map(formatVolume);
    return `Choose a goal between ${lowest} and ${highest}`;
  }
  if (isGlassChanged && !isWithinLimit(glass.ml, 'glass')) {
    const [lowest, highest] = LIMITS.glass.map(formatVolume);
    return `A glass can be ${lowest} to ${highest}`;
  }

  if (isGoalChanged) changeSettings({ waterGoal: roundTo2(goal.ml) });
  if (isGlassChanged) changeSettings({ glass: roundTo2(glass.ml) });
  if (total.text !== shownTotal) setWater(date, total.ml ?? 0);
  return '';
}
