/**
 * Daily targets: what the body burns, and what to eat for the goal. Everything here is an estimate, shown for the
 * person to accept.
 *
 * The safety rules live here. A simulation of thousands of people (`npm run montecarlo`) checks them.
 * @module domain/targets
 */
import { byDate, DAYS_PER_WEEK, today } from '../core/dates.js';
import { clamp, formatNumber, roundToTen } from '../core/numbers.js';
import { KCAL_PER_GRAM } from '../core/nutrients.js';
import { changeRecord, state } from '../state/store.js';

/** @typedef {import('../state/model.js').Profile} Profile */
/** @typedef {import('../state/model.js').Target} Target */
/** @typedef {Profile['goal']} Goal what the person wants, or `''` before they chose */

/** The most calories a weekly check-in moves the burn or the target. */
export const MAX_CHECKIN_STEP_KCAL = 250;

/** Energy in a kilogram of body weight: the usual 3,500 kcal per pound. */
export const KCAL_PER_KG = 7700;

/**
 * Kilograms gained or lost in a week by eating so many calories a day more or less than the body burns.
 * @param {number} kcalADay
 */
export const weightChangePerWeek = (kcalADay) => (Math.abs(kcalADay) * DAYS_PER_WEEK) / KCAL_PER_KG;

/** A normal week: how many times the resting burn it takes, and how it is described. */
export const ACTIVITY_LEVELS = {
  sit: { factor: 1.2, label: 'Mostly sitting', detail: 'Desk job, little exercise' },
  light: {
    factor: 1.375,
    label: 'Lightly active',
    detail: 'On your feet some, or 1–3 workouts a week',
  },
  mod: { factor: 1.55, label: 'Active', detail: '3–5 workouts a week' },
  very: {
    factor: 1.725,
    label: 'Very active',
    detail: 'Hard training most days, or a physical job',
  },
};

/** What a person can ask of the app. */
export const GOALS = {
  lose: { label: 'Lose weight', detail: 'Eat a little less than you burn' },
  keep: { label: 'Maintain weight', detail: 'Eat about what you burn' },
  gain: { label: 'Gain weight', detail: 'Eat a little more than you burn' },
};

/* ---------- safety limits ---------- */

const ADULT_AGE = 18;
const LOWEST_HEALTHY_BMI = 18.5;
const MAX_DEFICIT_KCAL = 750;
const MAX_SURPLUS_KCAL = 400;

/** The low end of the usual clinical ranges, and the same floors as the FMF Program. */
const LOWEST_TARGET_KCAL = { women: 1200, others: 1500 };

/**
 * The lowest target the app will ever suggest to this person.
 * @param {Profile} profile
 */
export const lowestSafeTarget = (profile) =>
  profile.sex === 'F' ? LOWEST_TARGET_KCAL.women : LOWEST_TARGET_KCAL.others;

/**
 * Age in years, or null without a birth year.
 * @param {Profile} profile
 */
export const ageOf = (profile) => (profile.born ? new Date().getFullYear() - profile.born : null);

/**
 * The weight in kg that gives a body mass index at a height.
 * @param {number} bmi
 * @param {number} cm
 */
const weightAtBmi = (bmi, cm) => bmi * (cm / 100) ** 2;

/**
 * The bottom of the healthy weight range for a height, in kg.
 * @param {number} cm
 */
export const lowestHealthyWeight = (cm) => weightAtBmi(LOWEST_HEALTHY_BMI, cm);

/* ---------- what the body burns ---------- */

/**
 * The Mifflin-St Jeor formula, in calories: so many for each kg, each cm and each year, and a fixed number for sex.
 * Without a sex it uses the midpoint of the two.
 */
const RESTING_KCAL = { perKg: 10, perCm: 6.25, perYear: -5, sex: { M: 5, F: -161, '': -78 } };

/**
 * Calories burned in a day of rest, by the Mifflin-St Jeor formula.
 * @param {Profile} profile
 * @param {number} kg
 */
const restingBurn = (profile, kg) =>
  RESTING_KCAL.perKg * kg +
  RESTING_KCAL.perCm * profile.cm +
  RESTING_KCAL.perYear * ageOf(profile) +
  (RESTING_KCAL.sex[profile.sex] ?? RESTING_KCAL.sex['']);

/**
 * Calories burned a day: the number learned from their own logs once there is one, else the formula.
 * @param {Profile} profile
 * @param {number | null} kg
 * @returns {number | null} null when the profile is too empty
 */
export function dailyBurn(profile, kg) {
  if (profile.burn) return profile.burn;
  if (!kg || !profile.cm || !ageOf(profile)) return null;
  return restingBurn(profile, kg) * ACTIVITY_LEVELS[profile.activity].factor;
}

/* ---------- the plan ---------- */

/** Protein in grams for each kg of body weight. The FMF book gives 1.6 to 2.2. */
const PROTEIN_G_PER_KG = 1.8;
const MAX_PROTEIN_SHARE = 0.35;
const FAT_SHARE = 0.3;
const PROTEIN_STEP_G = 5; // targets are round numbers

/** Protein goes by a frame-sized weight, at most this BMI, so it stays sensible at higher weights. */
const FRAME_BMI = 27;

/**
 * Splits calories into protein, carbs and fat, in grams.
 * @param {Profile} profile
 * @param {number} kg
 * @param {number} kcal
 */
function splitMacros(profile, kg, kcal) {
  const frameKg = profile.cm ? Math.min(kg, weightAtBmi(FRAME_BMI, profile.cm)) : kg;
  const mostProtein = (kcal * MAX_PROTEIN_SHARE) / KCAL_PER_GRAM.protein;
  const idealProtein = Math.min(PROTEIN_G_PER_KG * frameKg, mostProtein);
  const protein = Math.round(idealProtein / PROTEIN_STEP_G) * PROTEIN_STEP_G;
  const fat = Math.round((kcal * FAT_SHARE) / KCAL_PER_GRAM.fat);
  const kcalLeft = kcal - protein * KCAL_PER_GRAM.protein - fat * KCAL_PER_GRAM.fat;
  return { p: protein, c: Math.max(0, Math.round(kcalLeft / KCAL_PER_GRAM.carbs)), f: fat };
}

/**
 * The goal to plan for. It is maintaining instead of the chosen one when anything else would be unsafe, or when the
 * goal weight has been reached.
 * @param {Profile} profile
 * @param {number} kg
 * @param {boolean} isYoung
 * @param {boolean} isLowWeight
 * @returns {{ goal: Goal, note: string, isForSafety?: boolean, reached?: boolean }}
 */
function goalToPlanFor(profile, kg, isYoung, isLowWeight) {
  const { goal, goalKg } = profile;
  if (goal !== 'keep' && isYoung) {
    return {
      goal: 'keep',
      isForSafety: true,
      note: 'Under 18, this app only plans for staying steady. A doctor or dietitian can help with more.',
    };
  }
  if (goal === 'lose' && isLowWeight) {
    return {
      goal: 'keep',
      isForSafety: true,
      note: 'You are already at the low end of the healthy range for your height, so this plan keeps you steady.',
    };
  }
  const hasReachedGoal =
    goalKg && ((goal === 'lose' && kg <= goalKg) || (goal === 'gain' && kg >= goalKg));
  if (hasReachedGoal) {
    return {
      goal: 'keep',
      reached: true,
      note: 'You’ve reached your goal weight, so this plan keeps you there.',
    };
  }
  return { goal, note: '' };
}

/**
 * Calories to eat above what is burned (below it when negative) for a goal and a pace.
 * @param {Goal} goal
 * @param {number} pace
 * @param {number} kg
 */
function kcalFromBurn(goal, pace, kg) {
  if (goal === 'keep') return 0;
  const kcalPerDay = ((pace / 100) * kg * KCAL_PER_KG) / DAYS_PER_WEEK;
  return goal === 'lose'
    ? -Math.min(kcalPerDay, MAX_DEFICIT_KCAL)
    : Math.min(kcalPerDay, MAX_SURPLUS_KCAL);
}

/**
 * @typedef {object} Plan
 * A suggested daily target.
 * @property {number} kcal
 * @property {number} p protein in grams
 * @property {number} c carbs in grams
 * @property {number} f fat in grams
 * @property {number} burn calories burned a day
 * @property {'lose' | 'keep' | 'gain'} goal what it plans for, which can be `keep` for safety
 * @property {string} note why it isn't what was asked for, or `''`
 * @property {boolean} reached true when the goal weight has been reached
 */

/**
 * Works out a daily target.
 * @param {Profile} profile
 * @param {number | null} kg weight now
 * @param {object} [options]
 * @param {number | null} [options.burn] calories burned a day
 * @param {number | null} [options.currentKcal] at a check-in, the present target: a new one moves away from it only in
 *   steps, except when safety asks for more
 * @returns {Plan | null} null when too little is known
 */
export function planFor(profile, kg, { burn = dailyBurn(profile, kg), currentKcal = null } = {}) {
  if (!burn || !kg) return null;
  const age = ageOf(profile);
  const isYoung = age != null && age < ADULT_AGE;
  const isLowWeight = Boolean(profile.cm) && kg <= lowestHealthyWeight(profile.cm);
  const planned = goalToPlanFor(profile, kg, isYoung, isLowWeight);
  const { goal, isForSafety = false, reached = false } = planned;
  let { note } = planned;

  let kcal = burn + kcalFromBurn(goal, profile.pace, kg);
  if (currentKcal && !isForSafety) {
    kcal = clamp(kcal, currentKcal - MAX_CHECKIN_STEP_KCAL, currentKcal + MAX_CHECKIN_STEP_KCAL);
  }
  // Moving in steps can't hold these people below what they burn, whatever the goal.
  if (isYoung || isLowWeight) kcal = Math.max(kcal, burn);
  const lowest = lowestSafeTarget(profile);
  if (kcal < lowest) {
    kcal = lowest;
    note ||= `Set to ${formatNumber(lowest)}, the lowest target this app suggests. Expect a gentler pace.`;
  }
  kcal = roundToTen(kcal);
  return {
    kcal,
    ...splitMacros(profile, kg, kcal),
    burn: roundToTen(burn),
    goal,
    note,
    reached,
  };
}

/* ---------- the targets that were set ---------- */

/**
 * The target that held on a day: the newest one set on or before it, else the first ever set.
 * @param {string} date
 * @returns {Target | null}
 */
export const targetOn = (date) =>
  state.targets.findLast((target) => target.date <= date) ?? state.targets[0] ?? null;

/**
 * Sets the target from today on.
 * @param {{ kcal: number, p: number, c: number, f: number }} target
 * @param {Target['by']} by who set it
 */
export function setTarget({ kcal, p, c, f }, by) {
  const target = { date: today(), kcal, p, c, f, by };
  const others = state.targets.filter(({ date }) => date !== target.date);
  changeRecord((record) => {
    record.targets = [...others, target].sort(byDate);
  });
}
