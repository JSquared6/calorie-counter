/**
 * From a barcode to something to log.
 * @module screens/log/product-lookup
 */
import { findShippedProduct } from '../../domain/shipped-products.js';
import { savedProduct } from '../../domain/foods.js';
import { state } from '../../state/store.js';
import { render } from '../../ui/router.js';
import { isSheetOpen, openSheet } from '../../ui/sheet.js';
import { showToast } from '../../ui/toast.js';
import { adding } from './adding.js';
import { openPortion } from './portion.js';
import { openProductLabel } from './product-label.js';

/**
 * Opens a product: the person's own version first, then the list that ships with the app. A product in neither is typed in
 * once, from its label.
 * @param {string} code barcode digits
 */
export async function lookUpProduct(code) {
  const key = 'b:' + code;
  if (savedProduct(code)) {
    openPortion(key, { isScan: true });
    return;
  }
  const olderScan = state.foods.find((food) => food.code === code);
  if (olderScan) {
    openPortion('c:' + olderScan.id);
    return;
  }
  /** Returns to where the scan was started. */
  const back = () => adding.goBack();
  const waitingSheet = openSheet('Looking it up…', '', { back, onClose: render });
  const product = await findShippedProduct(code);
  if (!waitingSheet.isConnected || !isSheetOpen()) return; // the person moved on
  if (product) {
    openPortion(key, { product, isScan: true });
    return;
  }
  openProductLabel(
    { code },
    {
      back,
      onDone: (typed) => openPortion(key, { product: typed, isScan: true, isEdited: true }),
    },
  );
  if (product === undefined) {
    showToast(
      'The barcode list isn’t on this phone yet. It downloads by itself next time you’re online.',
    );
  }
}
