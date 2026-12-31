/**
 * The amount on the portion sheet: how much of a food, and in which unit. It knows nothing of the page.
 * @module screens/log/portion-amount
 */
import { roundTo2 } from '../../core/numbers.js';
import { isWeightUnit, startingQuantity } from '../../domain/foods.js';

/** @typedef {import('../../domain/foods.js').Food} Food */
/** @typedef {import('../../domain/foods.js').Unit} Unit */
/** @typedef {import('../../ui/ruler.js').RulerScale} RulerScale */

const SHOWN_DECIMALS = 2;
/**
 * One decimal, as grams are shown.
 * @param {number} value
 */
const roundTo1 = (value) => Math.round(value * 10) / 10;

/** Grams go by 5, everything else by quarters. */
const RULER = {
  grams: { from: 5, to: 1000, step: 5, stepsPerLabel: 10 },
  others: { from: 0.25, step: 0.25, stepsPerLabel: 4 },
};
const RULER_END = { ounces: 32, others: 12 };
/** The ruler reaches this many times the usual amount, when people usually have two or more. */
const USUAL_AMOUNTS_ON_RULER = 3;

/**
 * True for a thing with a known weight: a cup of 240 g, but not a gram.
 * @param {Unit} unit
 */
export const isWeighedThing = (unit) => Boolean(unit.ug) && !isWeightUnit(unit.label);

/** The amount being chosen on the portion sheet: how many, and of what. */
export class PortionAmount {
  /** @type {Unit[]} */
  units = [];
  /** Which unit the amount is in. */
  unitIndex = 0;
  /** The food's own unit, which the Grams switch goes back to. */
  homeIndex = 0;
  quantity = 1;

  /**
   * @param {Food} food
   * @param {{ quantity: number, unit: string, ug?: number | null } | null} start the amount to begin with. Left out, it
   *   is what people usually have.
   */
  constructor(food, start) {
    this.units = [...food.units];
    // when the size isn't known, 100 g says more than "1 serving"
    const isSizeUnknown = food.product?.check === 'size';
    if (start) this.unitIndex = this.#findUnit(start);
    else if (isSizeUnknown) this.unitIndex = this.gramsIndex;

    const { unit } = this;
    const isStartUnit = start && (start.unit === unit.label || start.ug === unit.ug);
    const quantity = isStartUnit ? start.quantity : startingQuantity(unit);
    this.quantity = Number(quantity.toFixed(SHOWN_DECIMALS)); // what the field shows is what gets logged
    this.homeIndex = isWeightUnit(unit.label) ? this.#firstThing() : this.unitIndex;
  }

  /**
   * The unit an amount was logged in: by its name, else by its weight, else as it was in the log.
   * @param {{ unit: string, ug?: number | null }} entry
   */
  #findUnit({ unit: label, ug = null }) {
    const byName = this.units.findIndex((unit) => unit.label === label);
    if (byName >= 0) return byName;
    if (!ug) return 0;
    const byWeight = this.units.findIndex((unit) => isWeighedThing(unit) && unit.ug === ug);
    if (byWeight >= 0) return byWeight;
    this.units.unshift({ label, ug });
    return 0;
  }

  /** The first unit that is a thing and not a weight, or the first of all. */
  #firstThing() {
    return Math.max(
      0,
      this.units.findIndex(({ label }) => !isWeightUnit(label)),
    );
  }

  /** The unit the amount is in now. */
  get unit() {
    return this.units[this.unitIndex];
  }

  /** The unit to return to from grams. */
  get homeUnit() {
    return this.units[this.homeIndex];
  }

  /** Where grams are in the list, or -1. */
  get gramsIndex() {
    return this.units.findIndex(({ label }) => label === 'g');
  }

  /** True when the food can be logged both by its own unit and in grams. */
  get canSwitchToGrams() {
    return this.gramsIndex >= 0 && !isWeightUnit(this.homeUnit.label);
  }

  /**
   * Shows the same amount of food in another unit.
   * @param {number} index
   */
  convertTo(index) {
    const before = this.unit;
    const unit = this.units[index];
    const { quantity } = this;
    const canConvert = before.ug && unit.ug && quantity > 0;
    const converted = canConvert ? (quantity * before.ug) / unit.ug : 0;
    this.unitIndex = index;
    if (!isWeightUnit(unit.label)) this.homeIndex = index;
    const round = isWeightUnit(unit.label) ? roundTo1 : roundTo2;
    this.quantity = round(converted) || startingQuantity(unit);
  }

  /**
   * Picks a unit. Going to a weight keeps the amount of food; any other unit starts at its usual amount.
   * @param {number} index
   */
  chooseUnit(index) {
    if (isWeightUnit(this.units[index].label)) {
      this.convertTo(index);
      return;
    }
    this.unitIndex = index;
    this.homeIndex = index;
    this.quantity = startingQuantity(this.unit);
  }

  /**
   * So many times the usual amount: one scoop, two slices, six pieces. In grams it is the weight of that.
   * @param {number} times
   */
  timesUsual(times) {
    const { unit, homeUnit } = this;
    const countsHomeUnits =
      this.unitIndex !== this.homeIndex && homeUnit.ug && !isWeightUnit(homeUnit.label);
    const usual = countsHomeUnits
      ? (startingQuantity(homeUnit) * homeUnit.ug) / unit.ug
      : startingQuantity(unit);
    return unit.label === 'g' ? roundTo1(usual * times) : roundTo2(usual * times);
  }

  /**
   * What the ruler shows for this unit.
   * @returns {RulerScale}
   */
  get rulerScale() {
    const { label, usualQuantity = 0 } = this.unit;
    if (label === 'g') return { ...RULER.grams, unit: label };
    const usualMany = usualQuantity >= 2 ? usualQuantity : 0;
    const to =
      label === 'oz'
        ? RULER_END.ounces
        : Math.max(RULER_END.others, usualMany * USUAL_AMOUNTS_ON_RULER);
    return { ...RULER.others, to, unit: label };
  }
}
