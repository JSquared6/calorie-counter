/**
 * Drinking water: one total a day in millilitres, whatever unit is shown. It is kept apart from the food log, because
 * it has no calories and no time.
 * @module domain/water
 */
import { byDate } from '../core/dates.js';
import { formatNumber, roundTo2 } from '../core/numbers.js';
import { ML_PER_FLUID_OUNCE } from '../core/serving-size.js';
import { changeRecord, state } from '../state/store.js';
import { usesUsUnits } from './units.js';

/* Until the person chooses their own, the glass and the goal are round numbers in the unit on show. */
const DEFAULT_GLASS = { us: 8 * ML_PER_FLUID_OUNCE, metric: 250 };
const DEFAULT_GOAL = { us: 64 * ML_PER_FLUID_OUNCE, metric: 2000 };

/** A glass, a can, a bottle and a big bottle, in the unit on show. */
const DRINK_SIZES = { us: [8, 12, 16.9, 24], metric: [250, 330, 500, 750] };

/**
 * Picks from a pair of values the one for the units the person uses.
 * @template T
 * @param {{ us: T, metric: T }} choices
 */
const inUnitsShown = (choices) => (usesUsUnits() ? choices.us : choices.metric);
/** Ounces are shown with one decimal, and millilitres with none. */
const decimalsShown = () => (usesUsUnits() ? 1 : 0);

/** The unit for water, as chosen: `oz` or `ml`. */
export const volumeUnit = () => (usesUsUnits() ? 'oz' : 'ml');
/**
 * Millilitres as the number to show in the chosen unit.
 * @param {number} ml
 */
export const toShownVolume = (ml) => (usesUsUnits() ? ml / ML_PER_FLUID_OUNCE : ml);
/**
 * A number in the chosen unit as millilitres.
 * @param {number} volume
 */
export const fromShownVolume = (volume) => (usesUsUnits() ? volume * ML_PER_FLUID_OUNCE : volume);

/**
 * `16.9` or `500`, without the unit.
 * @param {number} ml
 */
export const formatVolumeNumber = (ml) => formatNumber(toShownVolume(ml), decimalsShown());

/**
 * `16.9 oz` or `500 ml`
 * @param {number} ml
 */
export const formatVolume = (ml) => `${formatVolumeNumber(ml)} ${volumeUnit()}`;

/**
 * A volume for a text field: no unit and no thousands comma.
 * @param {number} ml
 */
export const editableVolume = (ml) => String(Number(toShownVolume(ml).toFixed(decimalsShown())));

/** One glass, in ml. */
export const glassMl = () => state.settings.glass ?? inUnitsShown(DEFAULT_GLASS);

/** The daily goal, in ml. */
export const waterGoalMl = () => state.settings.waterGoal ?? inUnitsShown(DEFAULT_GOAL);

/** The sizes offered beside the glass, in the unit on show. */
export const drinkSizes = () => inUnitsShown(DRINK_SIZES);

/**
 * What was drunk on a day, in ml.
 * @param {string} date
 */
export const waterOn = (date) => state.water.find((day) => day.date === date)?.ml ?? 0;

/**
 * Sets a day's total. Nothing drunk leaves no record.
 * @param {string} date
 * @param {number} ml
 */
export function setWater(date, ml) {
  const total = roundTo2(Math.max(0, ml));
  const others = state.water.filter((day) => day.date !== date);
  changeRecord((record) => {
    record.water = (total ? [...others, { date, ml: total }] : others).sort(byDate);
  });
}
