// Start over: two taps, setup opens, and Undo brings it all back.

/** How many foods are logged. */
const countEntries = (page) => page.evaluate(() => state.log.length);

/** Erasing takes two taps, and Undo brings everything back. */
export async function checkStartOver({ page, check }) {
  await page.evaluate(() => go('#you'));
  await page.waitForSelector('#eraseAll');
  const before = await countEntries(page);
  await page.click('#eraseAll');
  const afterOneTap = await countEntries(page);
  await page.click('#eraseAll');
  await page.waitForSelector('#setupForm');
  const left = await page.evaluate(
    () => state.log.length + state.foods.length + state.targets.length,
  );
  check(
    'Erase everything clears the data and opens setup, on the second tap',
    before > 0 && afterOneTap === before && left === 0,
  );
  await page.click('#undo');
  await page.waitForSelector('#logButton', { state: 'visible' });
  check(
    'and Undo brings it back',
    (await countEntries(page)) === before && page.url().endsWith('#today'),
  );
}
