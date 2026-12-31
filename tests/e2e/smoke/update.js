// A new version of the app: it waits while a sheet is open, then applies on a tap, with the data kept.
import { waitForApp } from '../browser.js';

/** The app looks again every two seconds whether the banner can be shown. */
const BANNER_APPEARS = 2300;

/** A new version downloads, says so, waits for a tap, and leaves what was logged alone. */
export async function checkUpdate({ site, page, check }) {
  /** True while the app says that an update is ready. */
  const isBannerShown = () => page.isVisible('#updBanner');
  const entriesBefore = await page.evaluate(() => state.log.length);
  await page.click('#addBtn');
  site.versionSuffix = 'next';
  await page.evaluate(() => registration.update());
  await page.waitForFunction(() => registration?.waiting, null, { timeout: 15000 });
  await page.waitForTimeout(BANNER_APPEARS);
  check('update waits while a sheet is open', !(await isBannerShown()));
  await page.click('[data-close]');
  await page.waitForTimeout(BANNER_APPEARS);
  check('then the banner shows', await isBannerShown());
  const banner = await page.textContent('#updGo');
  check('the banner says so in plain words', /Update available/.test(banner), banner);

  await page.click('#updX');
  await page.evaluate(() => go('#you'));
  await page.waitForSelector('#yUpd');
  const row = await page.textContent('#yUpd');
  check(
    'put off, the update still waits on You',
    !(await isBannerShown()) && /Update available/.test(row),
    row,
  );
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.click('#yUpd')]);
  await waitForApp(page);
  const cacheNames = await page.evaluate(() => caches.keys());
  const versions = cacheNames.filter((name) => /-v\d+\./.test(name));
  const entriesAfter = await page.evaluate(() => state.log.length);
  check(
    'tapping it applies the update and keeps the data',
    versions.length === 1 && versions[0].endsWith('-next') && entriesAfter === entriesBefore,
    cacheNames.join(),
  );
}
