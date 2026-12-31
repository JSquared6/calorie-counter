/**
 * The weekly check-in: what the body really burns, worked out from what was eaten and how weight moved.
 * @module domain/checkin
 */
import { addDays, DAYS_PER_WEEK, daysBetween, today } from '../core/dates.js';
import { average, clamp, isNumberBetween, roundToTen } from '../core/numbers.js';
import { state } from '../state/store.js';
import { recentWeighInsFrom, trendKg, weighIns, weightSlope } from './body.js';
import { eatenDays, fullDays } from './food-log.js';
import {
  dailyBurn,
  KCAL_PER_KG,
  MAX_CHECKIN_STEP_KCAL,
  planFor,
  setTarget,
  targetOn,
} from './targets.js';

/** What it takes to work out the burn. */
export const NEEDED = { fullDays: 14, weighIns: 3 };

const LEARNING_DAYS = 28;

/**
 * A burn outside this range means some food went unlogged.
 * @type {import('../core/limits.js').Range}
 */
const BELIEVABLE_BURN = [1000, 6500];

/** Full days of food needed in the last two weeks and in the last one, and how old the last weigh-in may be. */
const RECENT = { inTwoWeeks: 8, inOneWeek: 3, weighInDays: 10 };

const DAYS_BETWEEN_CHECKINS = DAYS_PER_WEEK;
const SMALLEST_CHANGE_KCAL = 50;

/** @typedef {import('./food-log.js').EatenDay} EatenDay */

/**
 * @typedef {object} LearnedBurn
 * What the logs say about the burn.
 * @property {boolean} isReady false until there is enough to go by; the fields after `isOdd` then don't exist
 * @property {number} dayCount full days of food
 * @property {number} weighInCount
 * @property {boolean} [isOdd] true when the numbers don't add up
 * @property {number} [eaten] average calories a day
 * @property {number} [slope] kilograms a day
 * @property {number} [estimate] calories burned a day
 * @property {boolean} [isFresh] true when enough of it is recent
 */

/**
 * Old numbers say little about now, so a check-in also needs recent days. After a break, that has to be logged past
 * first.
 * @param {EatenDay[]} days
 */
function isRecentEnough(days) {
  /**
   * How many of the full days are from the last `count` days.
   * @param {number} count
   */
  const daysSince = (count) => days.filter(({ date }) => date >= addDays(today(), -count)).length;
  const lastWeighIn = weighIns().findLast(({ date }) => date <= today());
  return (
    daysSince(2 * DAYS_PER_WEEK) >= RECENT.inTwoWeeks &&
    daysSince(DAYS_PER_WEEK) >= RECENT.inOneWeek &&
    daysBetween(lastWeighIn.date, today()) <= RECENT.weighInDays
  );
}

/**
 * What the body burns: the average eaten, corrected by the weight trend, over the last four weeks. It moves from the
 * present number only as far as the data supports.
 * @returns {LearnedBurn}
 */
export function learnBurn() {
  const days = fullDays(eatenDays(addDays(today(), -LEARNING_DAYS), addDays(today(), -1)));
  const slope = weightSlope();
  const dayCount = days.length;
  const weighInCount = weighIns().filter(({ date }) => date >= recentWeighInsFrom()).length;
  if (dayCount < NEEDED.fullDays || slope == null) {
    return { isReady: false, dayCount, weighInCount };
  }
  const eaten = average(days.map(({ kcal }) => kcal));
  const measured = eaten - slope * KCAL_PER_KG;
  if (!isNumberBetween(measured, ...BELIEVABLE_BURN)) {
    return { isReady: false, dayCount, weighInCount, isOdd: true };
  }
  const present = dailyBurn(state.profile, trendKg());
  const trust = Math.min(1, dayCount / LEARNING_DAYS);
  const estimate = roundToTen(present ? present + (measured - present) * trust : measured);
  return {
    isReady: true,
    dayCount,
    weighInCount,
    eaten,
    slope,
    estimate,
    isFresh: isRecentEnough(days),
  };
}

/**
 * @typedef {object} CheckinOffer
 * A new target to accept or turn down.
 * @property {LearnedBurn} learned
 * @property {number} burn the burn it is built on: the estimate, or one step toward it
 * @property {import('./targets.js').Plan} next
 * @property {import('../state/model.js').Target | null} current
 */

/**
 * The weekly check-in. Offered at most every seven days, only for a real change, and never applied without a tap.
 * @returns {CheckinOffer | null}
 */
export function checkinOffer() {
  const lastCheckin = state.settings.checkin;
  const current = targetOn(today());
  if (current?.by === 'own') return null; // their own number stays theirs
  if (lastCheckin && daysBetween(lastCheckin, today()) < DAYS_BETWEEN_CHECKINS) return null;
  const learned = learnBurn();
  if (!learned.isReady || !learned.isFresh) return null;

  // The target moves in steps: one odd fortnight can't swing it by hundreds of calories. If the change is real, the
  // next check-in goes further.
  const present = dailyBurn(state.profile, trendKg());
  const burn = present
    ? roundToTen(
        clamp(learned.estimate, present - MAX_CHECKIN_STEP_KCAL, present + MAX_CHECKIN_STEP_KCAL),
      )
    : learned.estimate;
  const next = planFor(state.profile, trendKg(), { burn, currentKcal: current?.kcal });
  if (!next) return null;
  if (current && Math.abs(next.kcal - current.kcal) < SMALLEST_CHANGE_KCAL) return null;
  return { learned, burn, next, current };
}

/**
 * Accepts an offer. Reaching the goal weight changes the goal itself to staying there. Otherwise a little water weight
 * would flip the plan between losing and keeping every other week.
 * @param {CheckinOffer} offer
 */
export function acceptCheckin({ burn, next }) {
  state.profile.burn = burn;
  if (next.reached) Object.assign(state.profile, { goal: 'keep', goalKg: null });
  setTarget(next, 'checkin');
}
