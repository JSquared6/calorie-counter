/**
 * Weigh-ins and tape measurements, and the smoothed weight trend.
 * @module domain/body
 */
import { addDays, byDate, dayNumber, DAYS_PER_WEEK, daysBetween, today } from '../core/dates.js';
import { average, formatNumber } from '../core/numbers.js';
import { newId } from '../core/objects.js';
import { BODY_FIELDS } from '../state/model.js';
import { askForPersistentStorage, changeRecord, state } from '../state/store.js';
import { toShownWeight, weightUnit } from './units.js';

/** @typedef {import('../state/model.js').BodyRecord} BodyRecord */

/**
 * Every record that has a value for a field, oldest first.
 * @param {Exclude<keyof BodyRecord, 'id' | 'date'>} field
 */
export const recordsWith = (field) =>
  state.body.filter((record) => record[field] != null).sort(byDate);

/** Every weigh-in, oldest first. */
export const weighIns = () => recordsWith('kg');

/** The newest weigh-in, or undefined. */
export const latestWeighIn = () => weighIns().at(-1);

/**
 * Saves measurements for a day. A second weigh-in on a day updates that day.
 * @param {string} date
 * @param {Partial<BodyRecord>} values
 * @param {string} [id] the record being edited
 */
export function saveBodyRecord(date, values, id) {
  const sameDay = state.body.find((record) => record.date === date && record.id !== id);
  const blank = Object.fromEntries(
    BODY_FIELDS.map((field) => /** @type {[string, null]} */ ([field, null])),
  );
  const saved = { ...blank, ...sameDay, ...values, id: id || sameDay?.id || newId(), date };
  const others = state.body.filter((record) => record.id !== saved.id && record !== sameDay);
  changeRecord((record) => {
    record.body = [...others, saved].sort(byDate);
  });
  askForPersistentStorage();
}

/* ---------- the trend ---------- */

/** After this many days without a weigh-in, a new one pulls the trend about two thirds of the way to it. */
const TREND_DAYS = 7;
const SHORTEST_GAP_DAYS = 0.5;

/**
 * @typedef {object} TrendPoint
 * One point of a trend line.
 * @property {string} date
 * @property {number} value what was measured
 * @property {number} trend the smoothed value
 */

/**
 * The smoothed line. Each measurement pulls it part of the way, more after a gap, so one salty dinner barely shows.
 * @param {BodyRecord[]} [records] oldest first
 * @param {import('../state/model.js').BodyField} [field] a measurement that every one of the records has
 * @returns {TrendPoint[]}
 */
export function trendLine(records = weighIns(), field = 'kg') {
  /** @type {number | null} */
  let trend = null;
  let previousDate = '';
  return records.map((record) => {
    const { date } = record;
    const value = record[field];
    if (trend == null) {
      trend = value;
    } else {
      const gap = Math.max(SHORTEST_GAP_DAYS, daysBetween(previousDate, date));
      trend += (1 - Math.exp(-gap / TREND_DAYS)) * (value - trend);
    }
    previousDate = date;
    return { date, value, trend };
  });
}

/** Where the trend stands now, in kg, or null without a weigh-in. */
export const trendKg = () => trendLine().at(-1)?.trend ?? null;

/** The weigh-ins that the pace and the burn are worked out from: four weeks, today included. */
export const RECENT_WEIGH_IN_DAYS = 28;
const FEWEST_WEIGH_INS = 3;
const SHORTEST_SPAN_DAYS = 14;

/** The day the last four weeks started. */
export const recentWeighInsFrom = () => addDays(today(), 1 - RECENT_WEIGH_IN_DAYS);

/**
 * How fast weight is changing: the slope of a straight line through the recent weigh-ins.
 * @returns {number | null} kilograms a day, or null until three of them are spread over two weeks
 */
export function weightSlope() {
  const from = recentWeighInsFrom();
  const recent = weighIns().filter(({ date }) => date >= from && date <= today());
  if (recent.length < FEWEST_WEIGH_INS) return null;
  if (daysBetween(recent[0].date, recent.at(-1).date) < SHORTEST_SPAN_DAYS) return null;
  const days = recent.map(({ date }) => dayNumber(date));
  const meanDay = average(days);
  const meanKg = average(recent.map(({ kg }) => kg));
  let covariance = 0;
  let variance = 0;
  recent.forEach(({ kg }, index) => {
    const daysFromMean = days[index] - meanDay;
    covariance += daysFromMean * (kg - meanKg);
    variance += daysFromMean ** 2;
  });
  return variance ? covariance / variance : null;
}

/**
 * A pace in words: `Down 0.8 lb a week`, `Holding steady`, or `''` when it isn't known.
 * @param {number} kgPerDay
 */
export function describeSlope(kgPerDay) {
  if (kgPerDay == null) return '';
  const perWeek = Number(toShownWeight(kgPerDay * DAYS_PER_WEEK).toFixed(1));
  if (perWeek === 0) return 'Holding steady';
  const direction = perWeek < 0 ? 'Down' : 'Up';
  return `${direction} ${formatNumber(Math.abs(perWeek), 1)} ${weightUnit()} a week`;
}
