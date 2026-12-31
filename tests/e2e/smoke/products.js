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
  await nextSheet('#addBtn');
  await page.evaluate(() => {
    const camera = navigator.mediaDevices;
    window.realGetUserMedia = camera.getUserMedia;
    camera.getUserMedia = () => Promise.reject(new Error('the camera is off'));
  });
  await page.click('#addBtn');
  await page.click('#tScan');
  await look('scan');
  await page.setInputFiles('#camF', path.join(FIXTURES, 'barcode.png'));
  await page.waitForSelector('#pSave,#fForm', { timeout: 15000 });
  const sheet = await page.textContent('#sheet');
  check(
    'offline: a photo of a barcode is read, and a product that isn’t in the list (a French jar) asks for its label',
    /isn’t in the list yet/.test(sheet),
    sheet,
  );
  await look('scanned');

  await page.fill('#fName', 'Hazelnut spread');
  await page.fill('#fG', '15 g');
  await page.fill('#n_kcal', '80');
  await page.fill('#n_c', '8.6');
  await page.click('#fForm .primary');
  await nextSheet('#pEdit');
  await page.click('#pEdit');
  await nextSheet('#fForm');
  await look('unit and nutrition');
  await page.fill('#fUnit', 'spoon');
  await page.click('#fForm .primary');
  await nextSheet('#pX');
  await page.click('#pX [data-x="1.5"]');
  await page.click('#pSave');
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
  await nextSheet('#pAsk');
  await look('ask the label');
  await page.click('#pSave');
  const isWaiting = await page.evaluate(
    () => $('#sheet').open && !state.log.some((entry) => /Tea/.test(entry.name)),
  );
  check('offline: it isn’t added before the label’s calories are in', isWaiting);
  await page.fill('#pAsk', '140');
  const amount = await page.textContent('#pSum');
  check(
    'offline: the tea bottle comes up as 1 bottle with the label’s numbers',
    /1 bottle · 500 g.*38 g carbs/.test(amount),
    amount,
  );
  await page.evaluate((code) => lookUpProduct(code), NOT_IN_THE_LIST);
  await nextSheet('#fForm');
  await look('new product');
  await page.evaluate(() => closeSheet());
  await page.waitForTimeout(100);
}
