// A new version of the app: it is found when the app comes back to the front, waits while a sheet is open, then applies on
// a tap in the popup, with the data kept, and says what changed.
import { waitForApp } from '../browser.js';

/** The app looks again every two seconds whether the popup can be shown. */
const POPUP_APPEARS = 2300;

/** Runs inside the page: the person comes back to the app after two minutes. */
function comeBack() {
  const now = Date.now();
  Date.now = () => now + 2 * 60 * 1000;
  document.dispatchEvent(new Event('visibilitychange'));
}

/** A new version downloads, says so, waits for a tap, and leaves what was logged alone. */
export async function checkUpdate({ site, page, check, look }) {
  /** True while the app says that an update is ready. */
  const isPopupShown = () => page.isVisible('#updatePopup');
  const entriesBefore = await page.evaluate(() => state.log.length);
  await page.click('#logButton');
  site.versionSuffix = 'next';
  await page.evaluate(comeBack);
  await page.waitForFunction(() => registration?.waiting, null, { timeout: 15000 });
  await page.waitForTimeout(POPUP_APPEARS);
  check(
    'coming back finds the update, and it waits while a sheet is open',
    !(await isPopupShown()),
  );
  await page.click('[data-close]');
  await page.waitForTimeout(POPUP_APPEARS);
  check('then the popup shows', await isPopupShown());
  const words = await page.textContent('#updatePopup');
  check('the popup says so in plain words', /Update available/.test(words), words);
  await look('update popup');

  await page.click('#updateLater');
  await page.evaluate(() => go('#you'));
  await page.waitForSelector('#updateRow');
  const row = await page.textContent('#updateRow');
  check(
    'put off, the update still waits on You',
    !(await isPopupShown()) && /Update available/.test(row),
    row,
  );

  site.versionSuffix = 'after-next';
  await page.evaluate(() => registration.update());
  await page.waitForSelector('#updatePopup[open]', { timeout: 15000 });
  await page.evaluate(() => {
    changeSettings({ seen: '0.7.2' }); // as the version before leaves it
  });
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.click('#updateNow')]);
  await waitForApp(page);
  const cacheNames = await page.evaluate(() => caches.keys());
  const versions = cacheNames.filter((name) => /-v\d+\./.test(name));
  const entriesAfter = await page.evaluate(() => state.log.length);
  check(
    'tapping Update now applies the newest version and keeps the data',
    versions.length === 1 && versions[0].endsWith('-after-next') && entriesAfter === entriesBefore,
    cacheNames.join(),
  );
  const news = await page.textContent('#sheet[open]');
  check('then the app says what changed', /What’s new.*Version 0\.7\.3/s.test(news), news);
  await page.click('#newsDone');
}
