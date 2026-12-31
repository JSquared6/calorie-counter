// Products by barcode, with the network off: a photo that is read, a label typed in, and products from the app's own list.
import path from 'node:path';
import { FIXTURES } from '../browser.js';

/** A bottle of tea whose label numbers in the list can't be right, so the app asks for them. */
const TEA = '0012000173196';
const NOT_IN_THE_LIST = '96385074';

/**
 * Without a connection: a product that isn't in the list is typed over from its label, and one whose numbers in the list
 * can't be right asks for the label's calories.
 */
export async function checkProductsOffline({ page, check, look }) {
  /** Waits until the sheet with this in it is open. */
  const nextSheet = (selector) => page.waitForSelector(selector);
  await page.evaluate(() => {
    location.hash = '#today';
  });
  await nextSheet('#logButton');
  await page.evaluate(() => {
    const camera = navigator.mediaDevices;
    window.realGetUserMedia = camera.getUserMedia;
    camera.getUserMedia = () => Promise.reject(new Error('the camera is off'));
  });
  await page.click('#logButton');
  await page.click('#trayScan');
  await look('scan');
  await page.setInputFiles('#photoFile', path.join(FIXTURES, 'barcode.png'));
  await page.waitForSelector('#portionSave,#foodForm', { timeout: 15000 });
  const sheet = await page.textContent('#sheet');
  check(
    'offline: a photo of a barcode is read, and a product that isn’t in the list (a French jar) asks for its label',
    /isn’t in the list yet/.test(sheet),
    sheet,
  );
  await look('scanned');

  await page.fill('#foodName', 'Hazelnut spread');
  await page.fill('#foodGrams', '15 g');
  await page.fill('#nutrient_kcal', '80');
  await page.fill('#nutrient_c', '8.6');
  await page.click('#foodForm .primary');
  await nextSheet('#portionEdit');
  await page.click('#portionEdit');
  await nextSheet('#foodForm');
  await look('unit and nutrition');
  await page.fill('#unitField', 'spoon');
  await page.click('#foodForm .primary');
  await nextSheet('#portionMultiples');
  await page.click('#portionMultiples [data-times="1.5"]');
  await page.click('#portionSave');
  await page.waitForTimeout(100);
  const saved = await page.evaluate(() => {
    const { q, n } = state.log.at(-1);
    return [state.barcodes.map((product) => product.unitName).join(), q, n[0]];
  });
  check(
    'offline: a typed and edited product is saved when it is logged',
    saved.join(' ') === 'spoon 1.5 120',
    saved.join(' '),
  );

  await page.evaluate((code) => lookUpProduct(code), TEA);
  await nextSheet('#labelCalories');
  await look('ask the label');
  await page.click('#portionSave');
  const isWaiting = await page.evaluate(
    () => $('#sheet').open && !state.log.some((entry) => /Tea/.test(entry.name)),
  );
  check('offline: it isn’t added before the label’s calories are in', isWaiting);
  await page.fill('#labelCalories', '140');
  const amount = await page.textContent('#portionSum');
  check(
    'offline: the tea bottle comes up as 1 bottle with the label’s numbers',
    /1 bottle · 500 g.*38 g carbs/.test(amount),
    amount,
  );
  await page.evaluate((code) => lookUpProduct(code), NOT_IN_THE_LIST);
  await nextSheet('#foodForm');
  await look('new product');
  await page.evaluate(() => closeSheet());
  await page.waitForTimeout(100);
}
