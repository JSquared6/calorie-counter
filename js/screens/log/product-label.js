/**
 * What one unit of a scanned product is, and what is in it. The numbers are for one unit, as on a label.
 * @module screens/log/product-label
 */
import { $, $$ } from '../../core/dom.js';
import { isWithinLimit, TEXT_MAX } from '../../core/limits.js';
import { isNumberBetween, parseNumber, roundTo2, roundTo4 } from '../../core/numbers.js';
import { areNutrientsWithinLimits, KCAL, NUTRIENTS, scaleNutrients } from '../../core/nutrients.js';
import { cleanUnitName, COMMON_UNITS, parseWeight } from '../../core/serving-size.js';
import { confirmOnSecondTap, setPressed, textField } from '../../ui/controls.js';
import { render } from '../../ui/router.js';
import { openSheet } from '../../ui/sheet.js';
import { haptics } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { CREDIT_LINE } from './credit.js';
import { ALL_FIELDS, nutrientField, nutrientFields, readNutrientFields } from './label-fields.js';

/** @typedef {import('../../state/model.js').Product} Product */
/** @typedef {import('../../core/nutrients.js').Nutrients} Nutrients */

/** @type {import('../../core/limits.js').Range} */
const GRAMS_IN_ONE = [0.1, 5000];

/** Labels round calories to whole numbers from here on. */
const WHOLE_CALORIES_FROM = 5;
const ROUNDING_TOLERANCE = 0.02;

/**
 * A number the way a label prints it. Going through 100 g and back turns a label's 3 g into 3.01. What is stored isn't
 * touched.
 * @param {number | null} value
 * @param {number} index its place in a nutrient list
 */
export function asOnLabel(value, index) {
  if (value == null) return null;
  const isWhole = index === KCAL && value >= WHOLE_CALORIES_FROM;
  const rounded = isWhole ? Math.round(value) : Math.round(value * 10) / 10;
  const isClose = Math.abs(rounded - value) <= ROUNDING_TOLERANCE * value;
  return isClose || index === KCAL ? rounded : roundTo2(value);
}

/**
 * Opens the form.
 * @param {Product | { code: string }} product a product, or only its barcode when nobody has typed it in yet
 * @param {object} options
 * @param {() => void} options.back
 * @param {(product: Product) => void} options.onDone gets the result
 * @param {() => void} [options.onDelete] adds a Delete button that does this
 */
export function openProductLabel(product, { back, onDone, onDelete }) {
  const known = 'per100g' in product ? product : null;
  const inOneUnit = known
    ? scaleNutrients(known.per100g, known.gramsPerUnit / 100).map(asOnLabel)
    : null;
  openSheet(
    known ? 'Unit and nutrition' : 'New product',
    formHtml(known, inOneUnit, Boolean(onDelete)),
    {
      back,
      onClose: render,
    },
  );

  /** What one unit is called, as typed now. */
  const unitName = () => cleanUnitName($('#unitField').value.slice(0, TEXT_MAX.productUnit));
  /** Shows the name of the unit above the numbers, and marks its chip. */
  const showUnit = () => {
    $('#perUnitHeading').textContent = `In one ${unitName()}`;
    setPressed($$('#unitChips button'), (chip) => chip.dataset.unit === unitName());
  };
  showUnit();
  $('#unitChips').addEventListener('click', (event) => {
    const chip = event.target.closest('[data-unit]');
    if (!chip) return;
    $('#unitField').value = chip.dataset.unit;
    haptics.tap();
    showUnit();
  });
  $('#unitField').addEventListener('input', showUnit);

  /** Which nutrients the person has typed. */
  const touched = new Set();
  NUTRIENTS.forEach((_, index) => {
    nutrientField(index).addEventListener('input', () => touched.add(index));
  });
  // when the weight changes, each number nobody touched follows it
  /**
   * True for a number that was known and hasn't been typed over, so rounding doesn't change it.
   * @param {number} index
   */
  const isUntouched = (index) => known?.per100g[index] != null && !touched.has(index);
  $('#foodGrams').addEventListener('input', () => {
    const grams = readGrams();
    if (!grams) return;
    NUTRIENTS.forEach((_, index) => {
      if (!isUntouched(index)) return;
      const value = asOnLabel((known.per100g[index] * grams) / 100, index);
      nutrientField(index).value = String(value);
    });
  });

  $('#foodForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const { product: result, problem } = readForm(product, unitName(), isUntouched);
    if (problem) {
      showToast(problem);
      return;
    }
    haptics.tap();
    onDone(result);
  });
  $('#foodDelete')?.addEventListener('click', (event) =>
    confirmOnSecondTap(event.target, 'Tap again to delete', onDelete),
  );
}

/** The weight of one unit in grams, as typed now. */
const readGrams = () => parseWeight($('#foodGrams').value, true);

/**
 * The form that copies a label.
 * @param {Product | null} known
 * @param {Nutrients | null} inOneUnit
 * @param {boolean} hasDelete
 */
function formHtml(known, inOneUnit, hasDelete) {
  /**
   * Options for a field that takes words, where the others take numbers.
   * @param {string} attributes
   */
  const text = (attributes) => ({ keyboard: 'text', attributes });
  const unitChips = COMMON_UNITS.map(
    (unit) => `<button type="button" class="chip" data-unit="${unit}">${unit}</button>`,
  );
  let saveWords = known ? 'Use these' : 'Next';
  if (hasDelete) saveWords = 'Save';
  return `<form id="foodForm" class="stack" autocomplete="off">
      ${known ? '' : '<p class="muted">This one isn’t in the list yet. Copy the label once, and it’s saved under this barcode.</p>'}
      ${textField('foodName', 'Name', known?.name, text(`maxlength="${TEXT_MAX.productName}" placeholder="Iced tea"`))}
      <div class="stack tightest">
        ${textField('unitField', 'You have it by the', known?.unitName || 'serving', text(`maxlength="${TEXT_MAX.productUnit}" autocapitalize="none" placeholder="scoop"`))}
        <div class="chips wrap" id="unitChips">${unitChips.join('')}</div>
      </div>
      <div class="two-columns">
        ${textField('foodGrams', 'Grams or mL in one', known?.gramsPerUnit || '', text('maxlength="20" placeholder="16.9 fl oz"'))}
        ${textField('fDef', 'Usual amount', known?.defaultUnits || 1)}
      </div>
      <p class="eyebrow" id="perUnitHeading"></p>
      ${nutrientFields(inOneUnit, ALL_FIELDS)}
      <button class="btn primary">${saveWords}</button>
    </form>
    ${hasDelete ? '<button class="btn plain" id="foodDelete">Delete this product</button><p class="muted center">Days you already logged keep their numbers.</p>' : ''}
    ${known?.src === 'off' ? CREDIT_LINE : ''}`;
}

/**
 * Reads the form.
 * @param {Partial<Product> & { code: string }} product
 * @param {string} unitName
 * @param {(index: number) => boolean} isUntouched
 * @returns {{ product?: Product, problem?: string }}
 */
function readForm(product, unitName, isUntouched) {
  const name = $('#foodName').value.trim().slice(0, TEXT_MAX.productName);
  const grams = readGrams();
  const { nutrients, problem } = readNutrientFields(ALL_FIELDS);
  const usualUnits = parseNumber($('#fDef').value) ?? 1;
  if (!name) return { problem: 'Give it a name' };
  if (!isNumberBetween(grams, ...GRAMS_IN_ONE)) {
    return {
      problem: 'Enter the grams or mL in one. It’s beside the serving size on the label.',
    };
  }
  if (problem) return { problem };
  if (!isWithinLimit(usualUnits, 'q')) return { problem: 'Check how many you usually have' };

  const per100g = nutrients.map((value, index) => {
    if (value == null) return null;
    // a number nobody touched keeps its full precision
    return isUntouched(index) ? product.per100g[index] : roundTo4((value * 100) / grams);
  });
  if (!areNutrientsWithinLimits(per100g)) {
    return { problem: 'Check the grams. That’s too much for their weight.' };
  }
  return {
    product: {
      code: product.code,
      name,
      unitName,
      gramsPerUnit: grams,
      defaultUnits: usualUnits,
      per100g,
      src: product.src || '',
      check: '',
    },
  };
}
