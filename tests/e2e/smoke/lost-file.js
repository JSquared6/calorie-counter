// A file of the app that gets lost while the page opens (start-guard.js). One missing module stops all the others.
import { PHONE, waitForApp } from '../browser.js';

/** Opens the app and loses one of its files the first `times` times. Returns how often the page was opened. */
async function openWithLostFile(browser, site, file, times) {
  // Without the service worker, because only then does the test see each request.
  const context = await browser.newContext({ ...PHONE, serviceWorkers: 'block' });
  const page = await context.newPage();
  let opened = 0;
  let lost = 0;
  page.on('request', (request) => {
    if (request.isNavigationRequest()) opened++;
  });
  await page.route(`**/${file}`, (route) => (lost++ < times ? route.abort() : route.continue()));
  await page.goto(site.base).catch(() => {}); // the page opens itself again before it has loaded
  const isOpen = await waitForApp(page, 4000).then(
    () => true,
    () => false,
  );
  await context.close();
  return { isOpen, opened };
}

/** A file that gets lost once is asked for again. One that stays lost doesn't make the page flicker. */
export async function checkLostFile({ site, browser, check }) {
  for (const file of ['js/core/dates.js', 'css/sheets.css']) {
    const { isOpen, opened } = await openWithLostFile(browser, site, file, 1);
    check(`${file} gets lost once: the app opens anyway`, isOpen && opened === 2, opened);
  }
  const { opened } = await openWithLostFile(browser, site, 'js/core/dates.js', Infinity);
  check('a file that stays lost: three more tries, then it stops', opened === 4, opened);
}
