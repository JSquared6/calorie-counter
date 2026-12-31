// The rest of the screens, still with the network off: swiping, the ruler, water, Progress, You and sharing.
import { waitForApp } from '../browser.js';

const TICK_WIDTH = 12;

/** How many foods are logged. */
const countEntries = (page) => page.evaluate(() => state.log.length);

/** Everything after the first day: changing the log, water, the other screens, and sharing. */
export async function walkOtherScreens(phone) {
  await swipeRow(phone);
  await turnRuler(phone);
  await openMealAndDetail(phone);
  await drinkWater(phone);
  await openEveryScreen(phone);
  await shareApp(phone);
}

/** Closes the open sheet and waits until it is gone. */
async function closeSheetAndSettle(page) {
  await page.click('[data-close]');
  await page.waitForTimeout(100);
}

/** Moves a row the way a finger does: by scrolling. */
async function swipeRow({ page, check, look }) {
  await page.evaluate(() => {
    $('.swipe-row').scrollLeft = 400;
  });
  await page.waitForTimeout(400);
  await look('swiped');
  const isShown = await page.evaluate(() => {
    const row = $('.swipe-row');
    const box = row.querySelector('.danger').getBoundingClientRect();
    const onTop = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return row.scrollLeft > 90 && Boolean(onTop.closest('.danger')) && state.log.length === 2;
  });
  check('a swiped row shows Duplicate and Delete, and deletes nothing by itself', isShown);

  await page.click('.swipe-row .danger');
  await page.waitForTimeout(100);
  const left = await countEntries(page);
  await page.click('#undo');
  check(
    'Delete behind the row works, and Undo puts it back',
    left === 1 && (await countEntries(page)) === 2,
  );
}

/** Drags the ruler and sees the amount follow. */
async function turnRuler({ page, check }) {
  await page.evaluate(() => openPortion('u:01123'));
  await page.waitForTimeout(300);
  const before = Number(await page.inputValue('#portionQuantity'));
  await page.evaluate(
    (distance) => {
      $('#portionRuler').scrollLeft += distance;
    },
    TICK_WIDTH * 3 + 4,
  );
  await page.waitForTimeout(500);
  const after = Number(await page.inputValue('#portionQuantity'));
  const offTick = await page.evaluate((width) => $('#portionRuler').scrollLeft % width, TICK_WIDTH);
  check(
    'the ruler stops on a tick and sets the amount',
    after === before + 0.75 && offTick < 1,
    `${before} → ${after}`,
  );
  await page.evaluate(() => closeSheet());
  await page.waitForTimeout(100);
}

/** Opens a meal and the day's nutrients. */
async function openMealAndDetail({ page, look }) {
  await page.click('.meal-heading[data-group]');
  await page.click('#mealFavorite');
  await look('meal');
  await closeSheetAndSettle(page);
  await page.click('#macroRings');
  await look('detail');
  await closeSheetAndSettle(page);
}

/** Adds two glasses, takes one back, and adds a bottle on the water sheet. */
async function drinkWater({ page, check, look }) {
  await page.click('#waterAdd');
  await page.click('#waterAdd');
  await page.click('#undo');
  const drunk = await page.evaluate(() => state.water.map(({ ml }) => formatVolume(ml)).join());
  check(
    'water: a tap adds a glass, and Undo takes back only the last one',
    drunk === '8 oz',
    drunk,
  );
  await page.click('#waterOpen');
  await page.click('#waterForm summary');
  await look('water');
  await page.click('[data-sip="16.9"]');
  await page.waitForTimeout(400);
  const card = await page.textContent('#waterOpen');
  check(
    'water: a bottle is two taps, and the card shows the total',
    /24\.9 \/ 64 oz/.test(card),
    card,
  );
}

/** Opens each screen, and the sheets of Progress and You, to look at their layout. */
async function openEveryScreen({ page, look }) {
  /** Changes the address, as a link does. */
  const goTo = (address) =>
    page.evaluate((hash) => {
      location.hash = hash;
    }, address);
  for (const address of ['#progress', '#you', '#nope', '#today']) {
    await goTo(address);
    await look(address);
  }
  await goTo('#progress');
  await page.waitForSelector('#weigh');
  await page.click('#weigh');
  await page.click('#bodyForm summary');
  await look('weigh');
  await page.click('[data-close]');

  await goTo('#you');
  await page.waitForSelector('#openTarget');
  await page.evaluate(() => openInstallSteps());
  await look('home screen');
  await closeSheetAndSettle(page);
  for (const row of ['#openAbout', '#openGoal', '#openTarget', '#openMyFoods']) {
    await page.click(row);
    await look(row);
    await closeSheetAndSettle(page);
  }
}

/** In the dark look: the code on the screen, read back from a screenshot, is the link under it. */
async function shareApp({ page, check, look }) {
  await page.evaluate(() => {
    state.settings.theme = 'dark';
    applyTheme();
  });
  await page.click('#openShare');
  await look('share');
  const screenshot = (await page.locator('.code').screenshot()).toString('base64');
  const read = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const reader = await loadZxing();
    const picture = new Blob([bytes], { type: 'image/png' });
    const [hit] = await reader.readBarcodes(picture, { formats: ['QRCode'] });
    return { code: hit?.text, link: $('#shareAddress').textContent, wanted: WELCOME_URL };
  }, screenshot);
  check(
    'offline: the code to share reads as the welcome page',
    read.code === read.wanted && read.link === read.wanted,
    JSON.stringify(read),
  );
  await page.evaluate(() => {
    state.settings.theme = 'system';
    applyTheme();
    closeSheet();
  });
  await page.waitForTimeout(100);
}

/** Without a connection, a reload opens the app at every address. */
export async function checkReloadsOffline({ site, page, check }) {
  const addresses = ['#today', '#you', 'index.html', 'index.html?x=1#progress', 'some/deep/path'];
  for (const address of addresses) {
    await page.goto(site.base + address);
    await page.reload();
    await waitForApp(page);
  }
  const entries = await countEntries(page);
  check('offline: every address reloads from the device, data intact', entries === 2, entries);
}
