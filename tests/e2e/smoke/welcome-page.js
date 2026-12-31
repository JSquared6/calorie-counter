// The welcome page (welcome/). It stands alone, so an installed app must still show it, and its button must open the app
// with the data kept.
import { collectErrors, waitForApp } from '../browser.js';

const SIZES = [
  [320, 640],
  [390, 844],
  [844, 390],
  [1440, 900],
];

/** The page to share works by itself and touches nothing of the app. */
export async function checkWelcomePage({ site, context, page: appPage, check }) {
  const page = await context.newPage();
  const errors = collectErrors(page);
  const entriesBefore = await appPage.evaluate(() => state.log.length);
  await page.goto(`${site.base}welcome/`);
  await page.waitForSelector('#foods button');

  const tooWide = [];
  for (const [width, height] of SIZES) {
    for (const colorScheme of ['light', 'dark']) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(80);
      const isWide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      if (isWide) tooWide.push(`${width} ${colorScheme}`);
    }
  }
  const isLoaded = await page.evaluate(async () => {
    const images = [...document.images];
    for (const image of images) {
      image.loading = 'eager';
      await image.decode().catch(() => {});
    }
    const hasFont = document.fonts.check('800 20px Nun');
    return hasFont && images.every((image) => image.naturalWidth > 0);
  });
  check(
    'welcome page: opens with the app installed, fits every screen, every picture loads',
    !tooWide.length && page.url().endsWith('/welcome/') && isLoaded,
    tooWide.join(),
  );

  await page.click('#foods button:nth-child(3)');
  await page.focus('#ruler');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  const shown = [await page.textContent('#left'), await page.textContent('#q')].join();
  check('welcome page: the dial and the ruler move', shown === '813,1.25', shown);

  await page.click('.pitch .btn');
  await waitForApp(page);
  const entriesAfter = await page.evaluate(() => state.log.length);
  check(
    'welcome page: its button opens the app, data kept',
    page.url().startsWith(site.base) &&
      !page.url().includes('welcome') &&
      entriesAfter === entriesBefore &&
      !errors.length,
    page.url() + errors,
  );
  await page.close();
}
