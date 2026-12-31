// A browser to open the app in, on a server that shows the exports of each module to the tests (`modules.js`).
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { startServer } from '../../tools/server.js';
import { exposeExports } from '../modules.js';

export const FIXTURES = path.join(import.meta.dirname, 'fixtures');

const CHROME_PLACES = [
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/opt/pw-browsers/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

/** A phone, the way Playwright describes one. */
export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

/** True for the app's own modules. The workers are plain scripts and export nothing. */
const isModule = (name) =>
  name.startsWith('js/') && name.endsWith('.js') && !name.startsWith('js/workers/');

/** The app as the tests see it: each module shows its exports, and `sw.js` can pose as a newer version. */
function prepareForTests(name, contents, { versionSuffix }) {
  if (isModule(name)) return contents + exposeExports(String(contents));
  if (name === 'sw.js' && versionSuffix) {
    return String(contents).replace(/(const VERSION = [^;]*?)'([^']*)'/, `$1'$2-${versionSuffix}'`);
  }
  return contents;
}

/**
 * Starts the server and a browser.
 * @param {string[]} [args] for the browser
 */
export async function openBrowser(args = []) {
  const executablePath = process.env.CHROME || CHROME_PLACES.find((place) => fs.existsSync(place));
  if (!executablePath) throw new Error('No Chrome found: set CHROME=/path/to/chrome');
  const site = {
    base: '',
    /** How many requests reached it. */
    requests: 0,
    /** When set, `sw.js` is served as a newer version of the app. */
    versionSuffix: '',
  };
  const server = await startServer({
    onRequest: () => site.requests++,
    prepare: (name, contents) => prepareForTests(name, contents, site),
  });
  site.base = server.address;
  const browser = await chromium.launch({ executablePath, headless: true, args });
  /** Closes the browser and stops the server. */
  const close = async () => {
    await browser.close();
    server.close();
  };
  return { site, browser, close };
}

/** Waits until the app has opened. */
export const waitForApp = (page, timeout = 15000) =>
  page.waitForFunction(
    () =>
      typeof isLoaded !== 'undefined' &&
      isLoaded &&
      document.querySelector('#view').children.length > 0,
    null,
    { timeout },
  );

/** Collects everything that goes wrong on a page, in the list it returns. */
export function collectErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.stack.split('\n').slice(0, 5).join(' < ')));
  page.on('console', (message) => {
    const isExpected = /404 \(Not Found\)|ERR_FAILED/.test(message.text());
    if (message.type() === 'error' && !isExpected) errors.push(message.text().slice(0, 200));
  });
  return errors;
}

/** Runs a check script, and ends the program with a failure when it throws or returns false. */
export async function runScript(script) {
  try {
    process.exit((await script()) ? 0 : 1);
  } catch (error) {
    console.log('FAIL', error);
    process.exit(1);
  }
}
