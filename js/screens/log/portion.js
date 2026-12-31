/**
 * How much of a food: the sheet that opens for every food, new or already in the log.
 * @module screens/log/portion
 */
import { $, $$, applyDataStyles, escapeHtml } from '../../core/dom.js';
import { isWithinLimit } from '../../core/limits.js';
import { formatNumber, parseNumber, roundTo2 } from '../../core/numbers.js';
import { areNutrientsWithinLimits, KCAL } from '../../core/nutrients.js';
import { correctFromLabel } from '../../core/product-facts.js';
import {
  foodOfEntry,
  lastEntryOf,
  logFood,
  nutrientsFromEntry,
  updateEntries,
} from '../../domain/food-log.js';
import {
  findFood,
  formatAmount,
  isSavedMeal,
  isStarred,
  isWeightUnit,
  productAsFood,
  saveProduct,
  setStarred,
} from '../../domain/foods.js';
import { askForPersistentStorage } from '../../state/store.js';
import { bigNumberInput, selectOnFocus, setPressed, wireChoices } from '../../ui/controls.js';
import { render } from '../../ui/router.js';
import { rulerHtml, wireRuler } from '../../ui/ruler.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { chosenMeal, chosenTime, mealChoices, wireMealAndTime } from '../../ui/time-picker.js';
import { showToast } from '../../ui/toast.js';
import { addedMessage, adding } from './adding.js';
import { CREDIT_LINE } from './credit.js';
import { entryButtons, wireEntryButtons } from './entry-actions.js';
import { markMultiples, multipleChips, wireMultiples } from './multiples.js';
import { kindName, openOwnFood } from './own-food.js';
import { isWeighedThing, PortionAmount } from './portion-amount.js';
import {
  caloriesOnButton,
  editableNumber,
  gramsSwitch,
  labelQuestion,
  nutrientLines,
  productNote,
  unitOptions,
} from './portion-html.js';
import { openProductLabel } from './product-label.js';

/** @typedef {import('../../state/model.js').LogEntry} LogEntry */
/** @typedef {import('../../state/model.js').OwnFood} OwnFood */
/** @typedef {import('../../state/model.js').Product} Product */
/** @typedef {import('../../domain/foods.js').Unit} Unit */

/** What drinks are called, to ask for the calories in a bottle and not in a serving. */
const DRINK = /\b(tea|water|soda|cola|juice|drink|lemonade|coffee|kombucha)\b/i;

/**
 * What one of a product is probably called: a drink with no unit of its own comes in bottles.
 * @param {Product} product
 */
const likelyUnitName = ({ unitName, name }) =>
  unitName === 'serving' && DRINK.test(name) ? 'bottle' : unitName;

/**
 * @typedef {object} PortionOptions
 * What the portion sheet opens with.
 * @property {LogEntry} [entry] an entry to change. Left out, the sheet adds a new one.
 * @property {Product} [product] a product just scanned, which isn't saved yet
 * @property {boolean} [isScan] starts from the usual amount instead of the last one
 * @property {boolean} [isEdited] the person has changed the product's numbers
 * @property {{ quantity: number, unit: string }} [start] the amount to come back to
 */

/**
 * Opens the sheet for a food.
 * @param {string} key
 * @param {PortionOptions} [options]
 */
export function openPortion(key, options = {}) {
  const { entry, product } = options;
  let food = entry ? foodOfEntry(entry) : findFood(key);
  if (product) food = productAsFood(product);
  if (food) new PortionSheet(key, food, options).open();
}

/** One open sheet: the food, the amount and unit picked so far, and what its buttons do with them. */
class PortionSheet {
  /**
   * @param {string} key
   * @param {import('../../domain/foods.js').Food} food
   * @param {PortionOptions} options
   */
  constructor(key, food, { entry, product, isScan = false, isEdited = false, start }) {
    this.key = key;
    this.food = food;
    this.entry = entry;
    this.unsavedProduct = product;
    this.isScan = isScan;
    this.isEdited = isEdited;
    this.amount = new PortionAmount(food, start ?? this.lastAmount());
    /** True once the person has set the amount, so it isn't a guess any more. */
    this.isOwnAmount = false;
  }

  /** What was logged last, or what the entry holds. A scan starts from the usual amount instead. */
  lastAmount() {
    const last = this.entry || (this.isScan ? null : lastEntryOf(this.key));
    return last?.unit ? { quantity: last.q, unit: last.unit, ug: last.ug } : null;
  }

  /**
   * An entry keeps its own numbers when the food has changed since, until the person changes them here.
   * @param {number} quantity
   * @param {Unit} unit
   */
  nutrientsFor(quantity, unit) {
    const { entry, food, isEdited } = this;
    const calculate = entry && !isEdited ? nutrientsFromEntry(entry, food) : food.nutrientsFor;
    return calculate(quantity, unit);
  }

  /** The nutrients of what is typed now, or null when that isn't an amount. */
  nutrients() {
    const { quantity, unit } = this.amount;
    return isWithinLimit(quantity, 'q') ? this.nutrientsFor(quantity, unit) : null;
  }

  /**
   * True while a product's label has to settle what is on screen, which is only a guess until then. When just its size is
   * missing, grams or ounces that the person sets are right too. An entry in the log can always be changed.
   */
  get isGuess() {
    const check = !this.entry && this.food.product?.check;
    if (check !== 'size') return Boolean(check);
    return !(this.isOwnAmount && isWeightUnit(this.amount.unit.label));
  }

  /* ---------- opening ---------- */

  /** Shows the sheet and makes it work. */
  open() {
    const { entry, food } = this;
    const { at } = entry || adding.place;
    openSheet(food.name, this.html(), {
      back: entry ? null : () => adding.goBack(),
      onClose: render,
      time: { id: 'portionMeal', at },
    });
    this.ruler = wireRuler('portionRuler', (quantity) => this.setQuantity(quantity));
    this.wireAmount();
    wireMealAndTime('portionMeal');
    if (food.product?.check) this.wireLabelQuestion();
    if (food.key && !isSavedMeal(food)) this.addStar();
    $('#portionSave').addEventListener('click', () => this.save());
    if (entry) wireEntryButtons('portionDelete', entry.id);
    $('#portionEdit')?.addEventListener('click', () => this.editFood());
    this.showUnit();
  }

  /** What the sheet shows, from the name to the buttons. */
  html() {
    const { food, entry, amount, isEdited, unsavedProduct } = this;
    const { own, product } = food;
    const editWords = product
      ? 'Edit unit or nutrition'
      : own && `Edit this ${kindName(/** @type {OwnFood} */ (own))}`;
    const isSaved = !unsavedProduct;
    const kcalInOne = product && this.nutrientsFor(1, amount.units[0])[KCAL];
    return `${product ? productNote(product, { isSaved, isEdited, kcalInOne }) : ''}
      ${product?.check ? labelQuestion(product.check, likelyUnitName(product)) : ''}
      <div class="amount-row">${bigNumberInput('portionQuantity', 'Amount', editableNumber(amount.quantity))}<select id="portionUnit" aria-label="Portion"></select></div>
      <div id="portionNutrients"></div>
      ${rulerHtml('portionRuler', 'Amount')}${multipleChips('portionMultiples')}
      <div class="nutrient" id="portionSum" aria-live="polite"></div>
      ${mealChoices('portionMeal', (entry || adding.place).meal)}
      <button class="btn primary" id="portionSave"></button>
      ${entry ? entryButtons('portionDelete') : ''}
      <div class="links">${own ? `<button type="button" class="linkbtn" id="portionEdit">${editWords}</button>` : ''}</div>
      ${own?.src === 'off' ? CREDIT_LINE : ''}`;
  }

  /* ---------- the amount ---------- */

  /** Keeps the field, the ruler, the units and the multiples in step with one amount. */
  wireAmount() {
    const input = $('#portionQuantity');
    input.addEventListener('input', () => {
      this.amount.quantity = parseNumber(input.value);
      this.isOwnAmount = true;
      this.showSummary();
      this.ruler.moveTo(this.amount.quantity);
    });
    selectOnFocus(input);
    $('#portionUnit').addEventListener('change', (event) => {
      this.amount.chooseUnit(Number(event.target.value));
      this.showQuantity();
      this.showUnit();
    });
    wireMultiples('portionMultiples', (times) => {
      this.setQuantity(this.amount.timesUsual(times));
      this.ruler.moveTo(this.amount.quantity);
    });
  }

  /**
   * Sets the amount the person picked on the ruler or the chips.
   * @param {number} quantity
   */
  setQuantity(quantity) {
    this.amount.quantity = roundTo2(quantity);
    this.isOwnAmount = true;
    this.showQuantity();
    this.showSummary();
  }

  /** Puts the amount in the field. */
  showQuantity() {
    $('#portionQuantity').value = String(this.amount.quantity);
  }

  /** Draws the list of units and the Grams switch, and shows the unit on the ruler and in the summary. */
  showUnit() {
    const { amount } = this;
    $('#portionUnit').innerHTML = unitOptions(amount);
    $('#portionNutrients').innerHTML = gramsSwitch(amount);
    applyDataStyles($('#portionNutrients'));
    if (amount.canSwitchToGrams) wireChoices('portionMode', (mode) => this.switchMode(mode));
    this.showScale();
  }

  /** Gives the ruler the scale of the present unit. */
  showScale() {
    this.ruler.setScale(this.amount.rulerScale);
    this.ruler.moveTo(this.amount.quantity);
    this.showSummary();
  }

  /**
   * The Grams switch. It isn't drawn again, so its highlight can slide.
   * @param {string} mode
   */
  switchMode(mode) {
    const { amount } = this;
    const index = mode === 'g' ? amount.gramsIndex : amount.homeIndex;
    if (index === amount.unitIndex) return;
    amount.convertTo(index);
    $('#portionUnit').value = String(index);
    this.showQuantity();
    this.showScale();
  }

  /** Shows what the amount comes to, in the sum and on the button. */
  showSummary() {
    const { amount, entry } = this;
    const nutrients = this.nutrients();
    $('#portionSave').textContent =
      (entry ? 'Save' : 'Add') + caloriesOnButton(this.isGuess ? null : nutrients);
    markMultiples('portionMultiples', (times) => amount.timesUsual(times) === amount.quantity);
    $('#portionSum').innerHTML = nutrients
      ? `<span>${this.amountInWords()}</span>${nutrientLines(nutrients)}`
      : '<span>Type an amount</span>';
  }

  /** `2 cups · 480 g`, or `480 g · 2 cups`. */
  amountInWords() {
    const { quantity, unit, homeUnit } = this.amount;
    const words = escapeHtml(formatAmount(quantity, unit.label));
    if (isWeighedThing(unit)) return `${words} · ${formatNumber(quantity * unit.ug, 1)} g`;
    if (!unit.ug || !isWeighedThing(homeUnit)) return words;
    const inHomeUnits = roundTo2((quantity * unit.ug) / homeUnit.ug);
    return `${words} · ${escapeHtml(formatAmount(inHomeUnits, homeUnit.label))}`;
  }

  /* ---------- a product that needs its label ---------- */

  /** The label's calories turn into the size of one, or into the right numbers, as they are typed. */
  wireLabelQuestion() {
    const doubtful = this.food.product;
    let unitName = likelyUnitName(doubtful);
    /** Works out the product again from the calories that the person read on the label. */
    const settle = () => {
      const kcal = parseNumber($('#labelCalories').value);
      const corrected = correctFromLabel(doubtful, kcal, unitName);
      this.unsavedProduct = corrected ?? doubtful;
      this.isEdited ||= Boolean(corrected);
      this.food = productAsFood(this.unsavedProduct);
      this.amount = new PortionAmount(this.food, null);
      this.amount.homeIndex = 0;
      this.isOwnAmount = false;
      this.showQuantity();
      this.showUnit();
    };
    $('#labelCalories').addEventListener('input', settle);
    $('#labelUnits').addEventListener('click', (event) => {
      const chip = event.target.closest('[data-unit]');
      if (!chip) return;
      haptics.tap();
      unitName = chip.dataset.unit;
      setPressed($$('#labelUnits button'), (other) => other === chip);
      settle();
    });
  }

  /** Asks for what is missing instead of adding a guess. */
  askForLabel() {
    const answer = $('#labelCalories');
    if (answer.value.trim()) {
      this.editFood();
      showToast('That doesn’t settle it. Check the numbers against the label.');
      return;
    }
    answer.focus();
    showToast(
      this.food.product.check === 'size'
        ? 'First copy the calories from the label, or set the grams you had'
        : 'First copy the calories from the label',
    );
  }

  /* ---------- the star ---------- */

  /** Beside the name: one tap makes a food a favorite, another takes it out. */
  addStar() {
    $('#sheetBody h2').insertAdjacentHTML(
      'afterend',
      '<button type="button" class="icon-button star" id="portionStar" aria-label="Favorite"></button>',
    );
    const star = $('#portionStar');
    const { key } = this.food;
    /** Fills the star in or empties it. */
    const showStar = () => {
      star.textContent = isStarred(key) ? '★' : '☆';
      star.setAttribute('aria-pressed', String(isStarred(key)));
    };
    showStar();
    star.addEventListener('click', () => {
      const isOn = !isStarred(key);
      if (this.unsavedProduct && isOn) saveProduct(this.unsavedProduct);
      setStarred(key, isOn);
      showStar();
      haptics.tap();
      sounds.click();
      showToast(isOn ? 'In your favorites' : 'Taken out of favorites');
    });
  }

  /* ---------- saving ---------- */

  /** Logs the food or saves the changed entry. A product the app isn't sure of goes to its label first. */
  save() {
    if (this.isGuess) {
      this.askForLabel();
      return;
    }
    const { amount, entry, food, unsavedProduct } = this;
    const nutrients = this.nutrients();
    if (!nutrients) {
      showToast('Enter an amount, like 1 or 1.5');
      return;
    }
    if (!areNutrientsWithinLimits(nutrients)) {
      showToast('That’s a lot of food. Check the amount.');
      return;
    }
    const { quantity, unit } = amount;
    const meal = chosenMeal('portionMeal');
    const at = chosenTime('portionMeal');
    if (unsavedProduct) saveProduct(unsavedProduct); // as it was logged, for the next scan

    if (entry) {
      const name = unsavedProduct?.name ?? entry.name;
      const changes = { name, meal, at, q: quantity, unit: unit.label, ug: unit.ug, n: nutrients };
      updateEntries([entry.id], changes);
    } else {
      logFood({ date: adding.place.date, meal, at }, food, quantity, unit);
      askForPersistentStorage();
    }
    sounds.click();
    haptics.tap();
    if (entry) {
      closeSheet();
      showToast('Saved');
      return;
    }
    adding.searchText = '';
    adding.place = { ...adding.place, meal, at };
    adding.goBack();
    showToast(addedMessage({ meal, at }));
  }

  /* ---------- changing the food itself ---------- */

  /** Opens the food itself to change it, a product or one of the person's own. */
  editFood() {
    if (this.food.product) this.editProduct();
    else openOwnFood({ id: /** @type {OwnFood} */ (this.food.own).id });
  }

  /** Opens the product's label. Coming back, the amount, the meal and the time are as they were. */
  editProduct() {
    const { key, isScan, isEdited, unsavedProduct } = this;
    const { product } = this.food;
    const place = { meal: chosenMeal('portionMeal'), at: chosenTime('portionMeal') };
    if (!this.entry) adding.place = { ...adding.place, ...place };
    const entry = this.entry && { ...this.entry, ...place };
    const quantity = this.amount.quantity || 1;
    const { label } = this.amount.unit;
    const isInProductUnit = label === product.unitName;

    openProductLabel(product, {
      back: () =>
        openPortion(key, {
          entry,
          product: unsavedProduct,
          isScan,
          isEdited,
          start: { quantity, unit: label },
        }),
      /**
       * Comes back with the label that was typed. A new usual amount replaces the one chosen here.
       * @param {Product} changed
       */
      onDone(changed) {
        const hasNewUsualAmount = changed.defaultUnits !== product.defaultUnits;
        const isNowSettled = changed.check !== product.check;
        openPortion(key, {
          entry,
          product: changed,
          isEdited: true,
          start: {
            quantity: hasNewUsualAmount && isInProductUnit ? changed.defaultUnits : quantity,
            unit: isNowSettled || isInProductUnit ? changed.unitName : label,
          },
        });
      },
    });
  }
}
