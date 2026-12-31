/**
 * The form about the person: name, sex, age, height, weight and activity. Setup and You use it.
 * @module screens/forms/about-form
 */
import { today } from '../../core/dates.js';
import { $ } from '../../core/dom.js';
import { isWithinLimit, TEXT_MAX } from '../../core/limits.js';
import { isNumberBetween, parseNumber } from '../../core/numbers.js';
import { latestWeighIn, saveBodyRecord } from '../../domain/body.js';
import { ACTIVITY_LEVELS } from '../../domain/targets.js';
import {
  CM_PER_INCH,
  editableWeight,
  fromShownWeight,
  INCHES_PER_FOOT,
  toHalfInches,
  usesUsUnits,
  weightUnit,
} from '../../domain/units.js';
import { changeProfile, state } from '../../state/store.js';
import { choiceList, choiceRow, choiceValue, textField, wireChoices } from '../../ui/controls.js';

const YOUNGEST_AGE = 13;
/** @typedef {import('../../state/model.js').Profile} Profile */

const EARLIEST_BIRTH_YEAR = 1900;

/** Two weights this close show as the same number, so it isn't a new weigh-in. */
const SAME_WEIGHT_KG = 0.03;

const SEXES = [
  ['F', 'Female'],
  ['M', 'Male'],
  ['', 'Rather not say'],
];

/**
 * The fields for height: feet and inches, or centimetres.
 * @param {number | null} cm
 */
function heightFields(cm) {
  if (!usesUsUnits()) return textField('heightCm', 'Height (cm)', cm ? Number(cm.toFixed(1)) : '');
  const inches = cm ? toHalfInches(cm) : null;
  const feetShown = inches ? Math.floor(inches / INCHES_PER_FOOT) : '';
  const inchesShown = inches ? Number((inches % INCHES_PER_FOOT).toFixed(1)) : '';
  return `<div class="field"><span>Height</span><div class="two-columns tight">
    <input id="heightFeet" type="text" inputmode="numeric" autocomplete="off" aria-label="Feet" placeholder="ft" value="${feetShown}">
    <input id="heightInches" type="text" inputmode="decimal" autocomplete="off" aria-label="Inches" placeholder="in" value="${inchesShown}">
  </div></div>`;
}

/**
 * The fields about the person: name, sex, birth year, height and a normal week.
 * @param {boolean} asksWeight setup also asks for the weight now
 */
export function aboutForm(asksWeight) {
  const { name, sex, born, cm, activity } = state.profile;
  const lastWeighIn = latestWeighIn();
  const nameField = textField('personName', 'What should we call you? (optional)', name, {
    keyboard: 'text',
    attributes: `maxlength="${TEXT_MAX.personName}"`,
  });
  const bornField = textField('birthYear', 'Year you were born', born, {
    keyboard: 'numeric',
    attributes: 'maxlength="4" placeholder="1990"',
  });
  const weightField = textField(
    'weightNow',
    `Weight now (${weightUnit()})`,
    lastWeighIn ? editableWeight(lastWeighIn.kg) : '',
  );
  return `${nameField}
    <div class="field"><span>Sex, for the calorie formula</span>${choiceRow('sexChoice', SEXES, sex, 'Sex')}</div>
    <div class="two-columns">${bornField}${heightFields(cm)}</div>
    ${asksWeight ? weightField : ''}
    <div class="field"><span>A normal week</span>${choiceList('activityChoice', ACTIVITY_LEVELS, activity, 'A normal week')}</div>`;
}

/** Makes the choices of {@link aboutForm} work, once it is on the page. */
export function wireAboutForm() {
  wireChoices('sexChoice');
  wireChoices('activityChoice');
}

/**
 * The height typed, in cm, or null when it is blank. It goes by the fields on screen, not by the setting: another tab may
 * have changed the units since the form opened.
 */
function readHeight() {
  const cmField = $('#heightCm');
  if (cmField) return parseNumber(cmField.value);
  const feet = parseNumber($('#heightFeet').value);
  const inches = parseNumber($('#heightInches').value);
  if (feet == null && inches == null) return null;
  return ((feet || 0) * INCHES_PER_FOOT + (inches || 0)) * CM_PER_INCH;
}

/**
 * What is wrong with a year of birth, or `''`.
 * @param {number | null} born
 */
function birthYearProblem(born) {
  const thisYear = new Date().getFullYear();
  if (!Number.isInteger(born) || !isNumberBetween(born, EARLIEST_BIRTH_YEAR, thisYear)) {
    return 'Check the year you were born';
  }
  if (thisYear - born < YOUNGEST_AGE) return `This app is for ages ${YOUNGEST_AGE} and up`;
  return '';
}

/**
 * Checks everything first, then saves.
 * @param {boolean} asksWeight as given to {@link aboutForm}
 * @returns {string} what needs fixing, or `''`
 */
export function saveAboutForm(asksWeight) {
  const born = parseNumber($('#birthYear').value);
  const cm = readHeight();
  const kg = asksWeight ? fromShownWeight(parseNumber($('#weightNow').value)) : null;

  const bornProblem = born == null ? '' : birthYearProblem(born);
  if (bornProblem) return bornProblem;
  if (cm != null && !isWithinLimit(cm, 'cm')) return 'Check your height';
  if (kg != null && !isWithinLimit(kg, 'kg')) return `Check your weight in ${weightUnit()}`;
  if (asksWeight && (born == null || cm == null || kg == null)) {
    return 'Your target needs your birth year, height and weight';
  }

  changeProfile({
    name: $('#personName').value.trim().slice(0, TEXT_MAX.personName),
    sex: /** @type {Profile['sex']} */ (choiceValue('sexChoice')),
    born,
    cm,
    activity: /** @type {Profile['activity']} */ (choiceValue('activityChoice') || 'light'),
  });
  const lastWeighIn = latestWeighIn();
  const isSameWeight = lastWeighIn && Math.abs(lastWeighIn.kg - kg) < SAME_WEIGHT_KG;
  if (kg != null && !isSameWeight) saveBodyRecord(today(), { kg });
  return '';
}
