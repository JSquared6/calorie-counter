/**
 * The person's goal: lose, maintain or gain, at what pace, and up or down to which weight.
 * @module domain/goals
 */
import { today } from '../core/dates.js';
import { isWithinLimit } from '../core/limits.js';
import { formatNumber } from '../core/numbers.js';
import { save, state } from '../state/store.js';
import { trendKg } from './body.js';
import {
  lowestHealthyWeight,
  planFor,
  setTarget,
  targetOn,
  weightChangePerWeek,
} from './targets.js';
import { formatWeight, toShownWeight, weightUnit } from './units.js';

/** @typedef {import('../state/model.js').Profile['goal']} Goal what the person wants, or `''` before they chose */

/** How fast, as the percentage of body weight to lose or gain in a week. */
const GENTLE = 0.25;
const STEADY = 0.5;
const FASTER = 0.75;

/** @type {[number, string][]} */
const PACES = [
  [GENTLE, 'Gentle'],
  [STEADY, 'Steady'],
  [FASTER, 'Faster'],
];

/**
 * The paces to choose from. Gaining stops at Steady: `planFor()` caps what it adds, so for most people a faster choice
 * would change nothing.
 * @param {Goal} goal
 */
export const pacesFor = (goal) => (goal === 'gain' ? PACES.slice(0, 2) : PACES);

/**
 * The pace a new goal starts with.
 * @param {Goal} goal
 */
const usualPace = (goal) => (goal === 'gain' ? GENTLE : STEADY);

/**
 * The pace to show as chosen: their own when the goal stays the same.
 * @param {Goal} goal
 */
export function paceToShow(goal) {
  const { profile } = state;
  if (goal !== profile.goal) return usualPace(goal);
  const [fastest] = pacesFor(goal).at(-1);
  return Math.min(profile.pace, fastest);
}

/** True when the goal was chosen, or a target is already built on it. */
export const hasGoal = () => state.profile.goalSet || state.targets.length > 0;

/**
 * Sets the goal alone. A new direction starts at its usual pace, and drops a goal weight that lies the other way.
 * @param {Goal} goal
 */
export function chooseGoal(goal) {
  const { profile } = state;
  if (goal !== profile.goal) Object.assign(profile, { goal, pace: usualPace(goal), goalKg: null });
  profile.goalSet = true;
  save();
}

/**
 * What is wrong with a goal weight, or `''`.
 * @param {Goal} goal
 * @param {number} goalKg
 */
function goalWeightProblem(goal, goalKg) {
  const { cm } = state.profile;
  const kg = trendKg();
  if (!isWithinLimit(goalKg, 'kg')) return 'Check your goal weight';
  if (cm && goal === 'lose' && goalKg < lowestHealthyWeight(cm)) {
    const lowestShown = Math.ceil(lowestHealthyWeight(cm) * 10) / 10;
    return `That’s below the healthy range for your height. The lowest this app plans for is ${formatWeight(lowestShown)}.`;
  }
  if (kg && goal === 'lose' && goalKg >= kg) {
    return 'A goal weight for losing should be below your weight now';
  }
  if (kg && goal === 'gain' && goalKg <= kg) {
    return 'A goal weight for gaining should be above your weight now';
  }
  return '';
}

/**
 * Saves the whole goal.
 * @param {{ goal: Goal, pace: number, goalKg: number | null }} choice
 * @returns {string} what needs fixing, or `''`
 */
export function saveGoal({ goal, pace, goalKg }) {
  const problem = goalKg == null ? '' : goalWeightProblem(goal, goalKg);
  if (problem) return problem;
  Object.assign(state.profile, { goal, goalSet: true, pace, goalKg });
  save();
  return '';
}

/**
 * After the profile or goal changed: a fresh target, unless the person typed their own.
 * @returns {string} the news to show, or `''`
 */
export function updateTarget() {
  const current = targetOn(today());
  const next = planFor(state.profile, trendKg());
  if (!next || current?.by === 'own') return '';
  if (current && current.kcal === next.kcal && current.p === next.p) return '';
  setTarget(next, 'plan');
  return `Your target is now ${formatNumber(next.kcal)}`;
}

/* ---------- a goal in words ---------- */

const WEEKS_PER_MONTH = 4.345;
const FOUR_YEARS_IN_WEEKS = 208;
const HALF_A_YEAR_IN_WEEKS = 26;

/** A target this close to the burn hardly moves the weight. */
const HARDLY_A_DEFICIT_KCAL = 20;

/**
 * `a week`, `9 weeks` or `8 months`. Nothing past four years: too far away to say.
 * @param {number} weeks
 */
function formatWeeks(weeks) {
  if (weeks > FOUR_YEARS_IN_WEEKS) return '';
  if (weeks > HALF_A_YEAR_IN_WEEKS) return `${Math.round(weeks / WEEKS_PER_MONTH)} months`;
  const wholeWeeks = Math.round(weeks);
  return wholeWeeks <= 1 ? 'a week' : `${wholeWeeks} weeks`;
}

/**
 * What a choice means in numbers, from the same `planFor()` that sets the target.
 * @param {Goal} goal
 * @param {number} pace
 * @param {number | null} goalKg
 */
export function describeGoal(goal, pace, goalKg) {
  const kg = trendKg();
  const plan = planFor({ ...state.profile, goal, pace, goalKg: null }, kg);
  if (!plan) {
    return goal === 'keep' ? 'No pace to pick. Your target will match what you burn.' : '';
  }
  const start = `About ${formatNumber(plan.kcal)} calories a day`;
  if (plan.goal === 'keep') {
    return (
      plan.note ||
      `${start}, the same as you burn. Your weight can still move a little from day to day.`
    );
  }
  if (goal === 'lose' && plan.kcal >= plan.burn - HARDLY_A_DEFICIT_KCAL) {
    return `${start}. That’s the lowest target this app suggests, and about what you burn, so your weight may not go down.`;
  }

  const isLosing = goal === 'lose';
  const kgPerWeek = weightChangePerWeek(plan.burn - plan.kcal);
  const perWeek = `${formatNumber(toShownWeight(kgPerWeek), 1)} ${weightUnit()}`;
  const isAhead = isLosing ? goalKg < kg : goalKg > kg;
  const time = formatWeeks(Math.abs(kg - goalKg) / kgPerWeek);
  const arrival =
    goalKg && isAhead && time ? ` That’s ${formatWeight(goalKg)} in about ${time}.` : '';
  const note = plan.note ? ` ${plan.note}` : '';
  return `${start}, ${isLosing ? 'down' : 'up'} around ${perWeek} a week.${arrival}${note}`;
}
