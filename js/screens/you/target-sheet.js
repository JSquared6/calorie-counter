/**
 * The daily target: the app's suggestion, or the person's own numbers.
 * @module screens/you/target-sheet
 */
import { today } from '../../core/dates.js';
import { $, escapeHtml } from '../../core/dom.js';
import { formatNumber, isNumberBetween, parseNumber } from '../../core/numbers.js';
import { trendKg } from '../../domain/body.js';
import { planFor, setTarget, targetOn } from '../../domain/targets.js';
import { state } from '../../state/store.js';
import { selectOnFocus, textField } from '../../ui/controls.js';
import { render } from '../../ui/router.js';
import { rulerHtml, wireRuler } from '../../ui/ruler.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';
import { sounds } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';

/** @typedef {import('../../state/model.js').Target} Target */

/** What a person can set themselves. The lowest is the safe floor for women, the lower of the two. */
const OWN_KCAL = { from: 1200, to: 10000 };
const OWN_GRAMS_MAX = 1000;

const RULER_SCALE = { ...OWN_KCAL, step: 25, stepsPerLabel: 4, unit: 'calories' };
const RULER_START_KCAL = 2000;

/**
 * The suggested target with a button to take it, or what is missing for one.
 * @param {import('../../domain/targets.js').Plan} plan
 * @param {boolean} isMainChoice
 */
function suggestionHtml(plan, isMainChoice) {
  if (!plan) {
    return '<p class="muted">Add your birth year, height and weight under About you to get a suggestion.</p>';
  }
  return `<div class="sum"><b>${formatNumber(plan.kcal)}</b> cal suggested<span>You burn about ${formatNumber(plan.burn)} · ${formatNumber(plan.p)} g protein · ${formatNumber(plan.c)} g carbs · ${formatNumber(plan.f)} g fat</span></div>
    ${plan.note ? `<p class="muted">${escapeHtml(plan.note)}</p>` : ''}
    <button class="btn${isMainChoice ? ' primary' : ''}" id="targetUsePlan">Use the suggestion</button>`;
}

/**
 * The form for a target of the person's own.
 * @param {Target | null} target
 * @param {boolean} isMainChoice
 */
function ownTargetForm(target, isMainChoice) {
  /**
   * A number of the present target as whole, or empty when there is none.
   * @param {number} value
   */
  const shown = (value) => (target ? String(Math.round(value)) : '');
  const { kcal, p, c, f } = target ?? {};
  const wholeNumbers = { keyboard: 'numeric' };
  return `<form id="targetForm" class="stack" autocomplete="off">
    <p class="eyebrow">Or set your own</p>
    <div class="amount-row"><input id="targetCalories" class="big-input" type="text" inputmode="numeric" autocomplete="off" aria-label="Calories a day" placeholder="—" value="${shown(kcal)}"><span>cal a day</span></div>
    ${rulerHtml('targetRuler', 'Calories a day')}
    <div class="two-columns three-columns">${textField('targetProtein', 'Protein (g)', shown(p), wholeNumbers)}${textField('targetCarbs', 'Carbs (g)', shown(c), wholeNumbers)}${textField('targetFat', 'Fat (g)', shown(f), wholeNumbers)}</div>
    <button class="btn${isMainChoice ? ' primary' : ''}">Save my own</button>
  </form>`;
}

/** Opens the sheet to set the daily target by hand, or go back to the suggested one. */
export function openTarget() {
  const target = targetOn(today());
  const plan = planFor(state.profile, trendKg());
  // The suggestion stands out until it is in use. Then their own numbers do, unless there is nothing to suggest.
  const usesPlan = Boolean(target) && target.by !== 'own';
  openSheet(
    'Daily target',
    suggestionHtml(plan, !usesPlan) + ownTargetForm(target, !plan || usesPlan),
    { onClose: render },
  );

  const kcalInput = $('#targetCalories');
  const ruler = wireRuler('targetRuler', (kcal) => {
    kcalInput.value = String(kcal);
  });
  ruler.setScale(RULER_SCALE);
  ruler.moveTo((target ?? plan)?.kcal ?? RULER_START_KCAL);
  kcalInput.addEventListener('input', () => ruler.moveTo(parseNumber(kcalInput.value)));
  selectOnFocus(kcalInput);

  $('#targetUsePlan')?.addEventListener('click', () => {
    setTarget(plan, 'plan');
    sounds.click();
    closeSheet();
    showToast(`Your target is now ${formatNumber(plan.kcal)}`);
  });
  $('#targetForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const problem = saveOwnTarget();
    if (problem) {
      showToast(problem);
      return;
    }
    sounds.click();
    closeSheet();
    showToast('Saved');
  });
}

/**
 * Saves a typed target. Returns what is wrong, or `''`.
 * @returns {string} what needs fixing, or `''`
 */
function saveOwnTarget() {
  const kcal = parseNumber($('#targetCalories').value);
  const grams = ['targetProtein', 'targetCarbs', 'targetFat'].map((id) =>
    parseNumber($('#' + id).value),
  );
  if (!isNumberBetween(kcal, OWN_KCAL.from, OWN_KCAL.to)) {
    return `Choose between ${formatNumber(OWN_KCAL.from)} and ${formatNumber(OWN_KCAL.to)} calories. Going lower needs a doctor’s help.`;
  }
  const areGramsRight = grams.every(
    (value) => value == null || isNumberBetween(value, 0, OWN_GRAMS_MAX),
  );
  if (!areGramsRight) return 'Check the grams';
  const [p, c, f] = grams.map((value) => value ?? 0);
  setTarget({ kcal: Math.round(kcal), p, c, f }, 'own');
  return '';
}
