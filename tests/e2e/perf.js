// Speed on a slow phone (processor slowed 4×) with five years of heavy logging. The budgets are what still feels instant.
//   npm run perf
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { APP } from '../../tools/server.js';
import { modulesInOrder } from '../modules.js';
import { openBrowser, PHONE, runScript, waitForApp } from './browser.js';
import { fillRecord } from './sample-data.js';

const SLOWDOWN = 4;
const FIVE_YEARS = { days: 1825, entriesADay: 15, differentFoods: 300, daysBetweenWeighIns: 2 };
const TIMES_MEASURED = 5;

/** What a phone downloads before the app can be used, in KB. */
function firstDownload() {
  const styles = fs.readdirSync(path.join(APP, 'css')).map((name) => path.join(APP, 'css', name));
  const files = [
    path.join(APP, 'index.html'),
    ...styles,
    ...modulesInOrder(path.join(APP, 'js/main.js')),
  ];
  const sizes = files.map((file) => zlib.gzipSync(fs.readFileSync(file)).length);
  return sizes.reduce((sum, size) => sum + size, 0) / 1024;
}

/** The middle of a few measurements of an action inside the page, in ms. */
const timeOf = (page, action) =>
  page.evaluate(
    async ([code, times]) => {
      const run = new Function(code);
      const results = [];
      for (let count = 0; count < times; count++) {
        const start = performance.now();
        run();
        results.push(performance.now() - start);
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
      return results.sort((a, b) => a - b)[Math.floor(times / 2)];
    },
    [action, TIMES_MEASURED],
  );

runScript(async () => {
  let isFast = true;
  /** Prints a measurement next to its budget. One over budget fails the run. */
  const check = (name, value, budget, unit = 'ms') => {
    const passed = value <= budget;
    console.log(
      `${passed ? 'PASS' : 'FAIL'} ${name}: ${Math.round(value)} ${unit} (budget ${budget})`,
    );
    isFast &&= passed;
  };

  const { site, browser, close } = await openBrowser();
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await page.goto(site.base);
  await waitForApp(page);
  check('first download before use, compressed', firstDownload(), 600, 'KB');

  await page.evaluate(() => navigator.serviceWorker.ready);
  const isSaved = await page.evaluate(fillRecord, FIVE_YEARS);
  const hasWarning = await page.isVisible('#saveWarn');
  if (!isSaved || hasWarning) throw new Error('five years of data cannot be saved');

  const devTools = await context.newCDPSession(page);
  await devTools.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
  const start = Date.now();
  await page.reload();
  await waitForApp(page);
  check('open the app', Date.now() - start, 3000);
  console.log(`     entries: ${await page.evaluate(() => state.log.length)}`);

  check('draw Today', await timeOf(page, "location.hash = '#today'; render()"), 250);
  const openFood = "openAddFood({ date: today(), meal: 'b', at: '' })";
  check('open Add food', await timeOf(page, openFood), 300);
  const typeInSearch =
    "const field = $('#foodSearch'); field.value = 'chi'; field.dispatchEvent(new Event('input'))";
  check('one search keystroke', await timeOf(page, typeInSearch), 200);
  await page.evaluate(() => closeSheet());
  const drawProgress = "setDaysShown(365); location.hash = '#progress'; render()";
  check('draw Progress, one year', await timeOf(page, drawProgress), 400);
  check('save', await timeOf(page, 'flush()'), 400);

  await close();
  return isFast;
});
