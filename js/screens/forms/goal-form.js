/**
 * The goal: one question with three answers, then a pace and a goal weight, which only losing and gaining need. Setup asks
 * them on two pages, and You on one sheet.
 * @module screens/forms/goal-form
 */
import { $, applyDataStyles } from '../../core/dom.js';
import { isWithinLimit } from '../../core/limits.js';
import { parseNumber } from '../../core/numbers.js';
import { describeGoal, hasGoal, pacesFor, paceToShow, saveGoal } from '../../domain/goals.js';
import { GOALS } from '../../domain/targets.js';
import { editableWeight, fromShownWeight, weightUnit } from '../../domain/units.js';
import { state } from '../../state/store.js';
import { choiceList, choiceRow, choiceValue, textField, wireChoices } from '../../ui/controls.js';

/** @typedef {import('../../domain/targets.js').Goal} Goal */

/** The question above the three goals. */
export const GOAL_QUESTION = 'What would you like to do?';

/** The three goals. None is chosen until the person has answered. */
export const goalChoices = () =>
  choiceList('goalChoice', GOALS, hasGoal() ? state.profile.goal : null, 'Goal');

/** The goal that is chosen on screen, or `''`. */
export const chosenGoal = () => /** @type {Goal | ''} */ (choiceValue('goalChoice'));

/* ---------- pace and goal weight ---------- */

/**
 * The fields that follow the goals of losing and gaining: how fast, and up to what weight.
 * @param {Goal} goal
 */
export function paceForm(goal) {
  const { goal: savedGoal, goalKg } = state.profile;
  const hint = '<p class="muted" id="goalHint" aria-live="polite"></p>';
  if (goal === 'keep') return hint;
  const paces = choiceRow('goalPace', pacesFor(goal), paceToShow(goal), 'Pace');
  const goalWeight = goal === savedGoal && goalKg ? editableWeight(goalKg) : '';
  return (
    `<div class="field"><span>At what pace?</span>${paces}</div>` +
    textField('goalWeight', `Goal weight in ${weightUnit()} (optional)`, goalWeight) +
    hint
  );
}

/**
 * What is filled in. For maintaining there is nothing to fill in.
 * @param {Goal} goal
 * @returns {{ goal: Goal, pace: number, goalKg: number | null }}
 */
function readPaceForm(goal) {
  if (goal === 'keep') return { goal, pace: state.profile.pace, goalKg: null };
  return {
    goal,
    pace: Number(choiceValue('goalPace')),
    goalKg: fromShownWeight(parseNumber($('#goalWeight').value)),
  };
}

/**
 * Keeps the line that says what the choice means up to date.
 * @param {Goal} goal
 */
export function wirePaceForm(goal) {
  /** Says what the chosen pace comes to, and when the goal weight would be reached. */
  const showHint = () => {
    const { pace, goalKg } = readPaceForm(goal);
    const readableGoalKg = isWithinLimit(goalKg, 'kg') ? goalKg : null;
    $('#goalHint').textContent = describeGoal(goal, pace, readableGoalKg);
  };
  if (goal !== 'keep') {
    wireChoices('goalPace', showHint);
    $('#goalWeight').addEventListener('input', showHint);
  }
  showHint();
}

/**
 * Saves the goal with what the form says about pace and weight. Returns what is wrong, or `''`.
 * @param {Goal} goal
 * @returns {string} what needs fixing, or `''`
 */
export const savePaceForm = (goal) => saveGoal(readPaceForm(goal));

/* ---------- both together ---------- */

/** The goal, with room for the fields that follow from it. */
export const goalForm = () => goalChoices() + '<div id="goalDetails" class="stack"></div>';

/** Makes {@link goalForm} work: choosing a goal shows the fields that go with it. */
export function wireGoalForm() {
  /**
   * Shows the questions that belong to a goal, or none before one is chosen.
   * @param {Goal | ''} goal
   */
  const showPaceForm = (goal) => {
    const more = $('#goalDetails');
    more.innerHTML = goal ? paceForm(goal) : '';
    applyDataStyles(more);
    if (goal) wirePaceForm(goal);
  };
  wireChoices('goalChoice', () => showPaceForm(chosenGoal()));
  showPaceForm(chosenGoal());
}

/**
 * Saves the whole form. Returns what is wrong, or `''`.
 * @returns {string} what needs fixing, or `''`
 */
export function saveGoalForm() {
  const goal = chosenGoal();
  return goal ? savePaceForm(goal) : 'Choose one first';
}
