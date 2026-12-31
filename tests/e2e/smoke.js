// Smoke test: a walk through the whole app in a real browser, against the real service worker. Every line should say PASS.
//   npm run e2e
// Each file in smoke/ is one part of the walk. The parts share one phone and run in this order.
import path from 'node:path';
import { collectErrors, FIXTURES, openBrowser, PHONE, runScript, waitForApp } from './browser.js';
import { checkCamera } from './smoke/camera.js';
import { walkFirstDay } from './smoke/first-day.js';
import { LayoutChecks } from './smoke/layout.js';
import { checkContrast, checkReducedMotion } from './smoke/looks.js';
import { checkLostFile } from './smoke/lost-file.js';
import { checkReloadsOffline, walkOtherScreens } from './smoke/other-screens.js';
import { checkProductsOffline } from './smoke/products.js';
import { checkStartOver } from './smoke/start-over.js';
import { checkUpdate } from './smoke/update.js';
import { checkWelcomePage } from './smoke/welcome-page.js';

/** The camera shows a film of a barcode, and never asks for permission. */
const CAMERA_ARGS = [
  '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream',
  `--use-file-for-fake-video-capture=${path.join(FIXTURES, 'barcode.mjpeg')}`,
];

runScript(async () => {
  let allPassed = true;
  /** Prints one line. `detail` says what was seen when it failed. */
  const check = (name, passed, detail = '') => {
    console.log(passed ? `PASS ${name}` : `FAIL ${name} ${detail}`);
    if (!passed) allPassed = false;
  };

  const { site, browser, close } = await openBrowser(CAMERA_ARGS);
  await checkWrongAddress(browser, site, check);
  await checkLostFile({ browser, site, check });

  const context = await browser.newContext({ ...PHONE, permissions: ['camera'] });
  const page = await context.newPage();
  const errors = collectErrors(page);
  const outsideRequests = [];
  page.on('request', (request) => {
    const isOurs = request.url().startsWith(new URL(site.base).origin);
    if (!isOurs && !/^(data|blob):/.test(request.url())) outsideRequests.push(request.url());
  });
  const layout = new LayoutChecks(page);
  const phone = { site, context, page, check, look: (name) => layout.look(name) };

  await openAndGoOffline(phone);
  const requestsBefore = site.requests;
  await walkFirstDay(phone);
  await layout.checkTextSize(check);
  await walkOtherScreens(phone);
  await checkReloadsOffline(phone);
  const requestsMade = site.requests - requestsBefore;
  check('offline: 0 requests reached the server', requestsMade === 0, requestsMade);
  await checkProductsOffline(phone);
  await context.setOffline(false);
  await checkCamera(phone);
  layout.report(check);

  await checkInstalledWrongAddress(phone);
  await checkWelcomePage(phone);
  await checkStartOver(phone);
  await checkUpdate(phone);
  check('no requests to any other site', !outsideRequests.length, outsideRequests.join());
  check('no console or page errors', !errors.length, errors.slice(0, 4).join(' | '));
  await checkReducedMotion(phone);
  await checkContrast(phone);

  await close();
  return allPassed;
});

/** Someone's first visit is to an address that doesn't exist: they are sent to the app. */
async function checkWrongAddress(browser, site, check) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = collectErrors(page);
  await page.goto(`${site.base}old/link`);
  /** True once the page has left the wrong address for one inside the app. */
  const isMoved = (url) => String(url).startsWith(site.base) && !String(url).includes('old');
  await page.waitForURL(isMoved, { timeout: 10000 }).catch(() => {});
  await waitForApp(page).catch(() => {});
  check(
    'first visit to a wrong address opens the app',
    page.url().startsWith(`${site.base}#`) && !errors.length,
    page.url() + errors,
  );
  await context.close();
}

/** With the app installed, an address that doesn't exist opens the app as well. */
async function checkInstalledWrongAddress({ site, page, check }) {
  const response = await page.goto(`${site.base}typo/here`);
  await waitForApp(page).catch(() => {});
  check(
    'installed, wrong address: the app opens',
    !page.url().includes('typo') && response.status() !== 404,
  );
}

/** Opens the app, waits until all of it is on the phone, and turns the network off. */
async function openAndGoOffline({ site, context, page, check, look }) {
  const BARCODE_FILES = 64;
  /** How many parts of the product list the phone has kept. Runs in the page. */
  const countBarcodeFiles = async () => {
    const name = (await caches.keys()).find((key) => key.includes('-barcodes-'));
    return name ? (await (await caches.open(name)).keys()).length : 0;
  };
  await page.goto(site.base);
  await waitForApp(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await look('welcome');
  let count = 0;
  for (let second = 0; second < 30 && count < BARCODE_FILES; second++) {
    count = await page.evaluate(countBarcodeFiles);
    if (count < BARCODE_FILES) await page.waitForTimeout(1000);
  }
  check(
    'the whole barcode list is on the phone after the first visit',
    count === BARCODE_FILES,
    count,
  );
  await context.setOffline(true);
}
