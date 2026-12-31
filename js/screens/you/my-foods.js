/**
 * The person's own foods, favorites, recipes and scanned products, to change or delete.
 * @module screens/you/my-foods
 */
import { clockTimeNow, today } from '../../core/dates.js';
import { $, escapeHtml } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import { KCAL, scaleNutrients } from '../../core/nutrients.js';
import { formatAmount, savedProduct, saveProduct } from '../../domain/foods.js';
import { state } from '../../state/store.js';
import { render } from '../../ui/router.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';
import { showToast } from '../../ui/toast.js';
import { deleteWithUndo } from '../../ui/undo.js';
import { adding } from '../log/adding.js';
import { openOwnFood } from '../log/own-food.js';
import { openProductLabel } from '../log/product-label.js';

/** @typedef {import('../../state/model.js').OwnFood} OwnFood */
/** @typedef {import('../../state/model.js').Product} Product */

const PRODUCT_PREFIX = 'b:';

/**
 * What kind of food it is, or its serving.
 * @param {OwnFood} food
 */
function detailOf(food) {
  if (food.recipe) return 'Recipe';
  return food.kind === 'meal' ? 'Favorite' : food.serving;
}

/**
 * The person's foods and products in one list, by name.
 * @returns {{ id: string, name: string, detail: string, kcal: number | null }[]}
 */
function listFoods() {
  const foods = state.foods.map((food) => ({
    id: food.id,
    name: food.name,
    detail: detailOf(food),
    kcal: food.n[KCAL],
  }));
  const products = state.barcodes.map(({ code, name, unitName, gramsPerUnit, per100g }) => ({
    id: PRODUCT_PREFIX + code,
    name,
    detail: `${formatAmount(1, unitName)}, ${formatNumber(gramsPerUnit, 1)} g`,
    kcal: scaleNutrients(per100g, gramsPerUnit / 100)[KCAL],
  }));
  return [...foods, ...products].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * One food in the list, which opens to change it.
 * @param {{ id: string, name: string, detail: string, kcal: number | null }} food
 */
const foodRow = ({ id, name, detail, kcal }) =>
  `<button class="food" data-food="${escapeHtml(id)}"><span class="row-text"><b>${escapeHtml(name)}</b><small>${escapeHtml(detail)}</small></span><span class="row-number">${formatNumber(kcal)}</span></button>`;

/** Opens the list of the person’s own foods, favorites, recipes and scanned products. */
export function openMyFoods() {
  const rows = listFoods().map(foodRow).join('');
  const body = openSheet(
    'My foods and favorites',
    (rows || '<p class="muted">Foods you scan, type in or save as a meal live here.</p>') +
      '<button class="btn" id="addOwnFood">New food</button>',
    { onClose: render },
  );
  $('#addOwnFood').addEventListener('click', () => {
    adding.place = { date: today(), meal: '', at: clockTimeNow() };
    openOwnFood({});
  });
  body.addEventListener('click', (event) => {
    const row = event.target.closest('[data-food]');
    if (!row) return;
    const id = row.dataset.food;
    if (id.startsWith(PRODUCT_PREFIX)) openProduct(id.slice(PRODUCT_PREFIX.length));
    else openOwnFood({ id });
  });
}

/**
 * Opens the label of a scanned product to correct it.
 * @param {string} code
 */
function openProduct(code) {
  const product = savedProduct(code);
  if (!product) return;
  openProductLabel(product, {
    back: openMyFoods,
    /**
     * Saves the corrected label and returns to the list.
     * @param {Product} changed
     */
    onDone(changed) {
      saveProduct(changed);
      openMyFoods();
      showToast('Saved');
    },
    /** Deletes the product, with an Undo. */
    onDelete() {
      const undo = deleteWithUndo('barcodes', code);
      closeSheet();
      showToast('Deleted', undo);
    },
  });
}
