// Soak test: a clumsy user hammers the app in a real browser for a while, over a year of data, with reloads, airplane
// mode, full app hides and the calendar moving on. It fails on any error, crash card, invalid record, lost entry or leak.
//   npm run soak [minutes=1] [seed=1]
// Start over is left to the other tests: here it would throw away the year of data.
import fs from 'node:fs';
import path from 'node:path';
import { seededRandom } from '../random.js';
import { collectErrors, openBrowser, PHONE, runScript, waitForApp } from './browser.js';
import { fillRecord } from './sample-data.js';

const [minutes = 1, firstSeed = 1] = process.argv.slice(2).map(Number);
const LOG_FILE = process.env.SOAK_LOG;
const MS_PER_MINUTE = 60_000;
const DURATION = minutes * MS_PER_MINUTE;
const REPORT_EVERY = Math.max(10_000, DURATION / 30);
const ONE_YEAR = { days: 365, entriesADay: 8, differentFoods: 180, daysBetweenWeighIns: 3 };

const STEPS_IN_BURST = 40;
const BURSTS_BETWEEN = { networkChanges: 25, days: 40, reloads: 150 };
/** A long unbroken session is where a leak shows. */
const UNBROKEN_BURSTS = 75;
/** The first searches after opening build lists that are kept, about 6 MB. They have to be there before measuring. */
const WARM_UP_BURSTS = 10;
const NOT_TAPPED = '#clearLog,#eraseAll';

/** The "tap again to delete" timers hold on to the screen they belong to for 3 seconds. */
const TIMERS_RUN_OUT = 3500;

/** Minutes since a moment, with one decimal. */
const minutesSince = (start) => ((Date.now() - start) / MS_PER_MINUTE).toFixed(1);
/** A count with commas, as in `12,345`. */
const inWords = (count) => count.toLocaleString('en-US');

/** Prints a line, and keeps it in the log file when there is one. */
function say(message) {
  console.log(message);
  if (LOG_FILE) fs.appendFileSync(LOG_FILE, message + '\n');
}

/** Makes the page's clock run some days ahead, as many as `sessionStorage` says. */
function useMovedClock() {
  const RealDate = Date;
  /** How far the page's clock runs ahead, in milliseconds. */
  const offset = () => Number(sessionStorage.getItem('soak-days') || 0) * 864e5;
  window.Date = class extends RealDate {
    constructor(...parts) {
      super(...(parts.length ? parts : [RealDate.now() + offset()]));
    }
    /** The time now, on the clock that runs ahead. */
    static now() {
      return RealDate.now() + offset();
    }
  };
}

/** One long visit: the browser, the page, what the monkey has done so far, and the measurements on the way. */
class SoakSession {
  isOffline = false;
  actions = 0;
  reloads = 0;
  daysPassed = 0;
  measurements = [];

  /** Opens the app on a pretend phone, with the monkey in it. */
  async open() {
    const { site, browser, close } = await openBrowser(['--js-flags=--expose-gc']);
    this.close = close;
    this.context = await browser.newContext({ ...PHONE, acceptDownloads: true });
    this.page = await this.context.newPage();
    this.errors = collectErrors(this.page);
    await this.page.addInitScript(useMovedClock);
    await this.page.addInitScript({ path: path.join(import.meta.dirname, '../monkey.js') });
    await this.page.addInitScript(`window.seededRandom = ${seededRandom}`);
    await this.page.goto(site.base);
    await waitForApp(this.page);
    await this.page.evaluate(() => navigator.serviceWorker.ready);
    await this.page.evaluate(fillRecord, ONE_YEAR);
    await this.seed(firstSeed);
    this.sampleRecord = await this.page.evaluate(() => JSON.stringify(state));
    this.devTools = await this.context.newCDPSession(this.page);
    await this.devTools.send('Performance.enable');
  }

  /** Makes the monkey's choices follow a seed, so a run can be repeated. */
  seed(seed) {
    return this.page.evaluate((value) => {
      window.random = window.seededRandom(value);
    }, seed);
  }

  /** Lets the monkey loose for a moment. Throws when anything is wrong afterwards. */
  async runBurst() {
    this.actions += await this.page.evaluate(
      ([steps, skipped]) => monkey(window.random, steps, skipped).length,
      [STEPS_IN_BURST, NOT_TAPPED],
    );
    const fault = await this.page.evaluate(() => stateFaults());
    if (fault) throw new Error(fault);
    if (this.errors.length) throw new Error(`errors: ${this.errors.slice(0, 3).join(' | ')}`);
  }

  /** Takes the connection away, or gives it back. */
  async changeNetwork() {
    this.isOffline = !this.isOffline;
    await this.context.setOffline(this.isOffline);
  }

  /** Moves the page's clock on by a day. */
  async passDay() {
    this.daysPassed++;
    await this.page.evaluate((days) => sessionStorage.setItem('soak-days', days), this.daysPassed);
  }

  /** Closes and reopens the app: everything must come back exactly. */
  async reopen() {
    if (!(await this.page.evaluate(() => flush()))) throw new Error('could not save');
    const before = await this.page.evaluate(() => recordText(state));
    await this.page.reload();
    await waitForApp(this.page);
    const after = await this.page.evaluate(() => recordText(state));
    if (after !== before) {
      throw new Error(`reopening changed the data (${before.length} → ${after.length} characters)`);
    }
    this.reloads++;
    await this.seed(firstSeed + this.reloads);
  }

  /** Measures memory. Always on the same data and the same screen, so only a leak can make it grow. */
  async measure() {
    const entries = await this.page.evaluate((sample) => {
      window.liveState = state;
      closeSheet();
      state = hydrate(JSON.parse(sample));
      location.hash = '#today';
      render();
      return window.liveState.log.length;
    }, this.sampleRecord);
    await this.page.waitForTimeout(TIMERS_RUN_OUT);
    for (let i = 0; i < 2; i++) await this.devTools.send('HeapProfiler.collectGarbage');
    const { metrics } = await this.devTools.send('Performance.getMetrics');
    /** One of the browser's measurements. */
    const valueOf = (name) => metrics.find((metric) => metric.name === name).value;
    await this.page.evaluate(() => {
      state = window.liveState;
      delete window.liveState;
      render();
    });
    return {
      entries,
      mb: valueOf('JSHeapUsedSize') / 1e6,
      nodes: valueOf('Nodes'),
      listeners: valueOf('JSEventListeners'),
    };
  }

  /** Measures, and prints how things stand. */
  async report(start) {
    const now = await this.measure();
    this.measurements.push(now);
    say(
      `${minutesSince(start)} min: ${inWords(this.actions)} actions, ${now.entries} log entries, ` +
        `${now.mb.toFixed(1)} MB, ${now.nodes} nodes, ${now.listeners} listeners, ` +
        `reopened ${this.reloads}, days passed ${this.daysPassed}`,
    );
  }

  /** Lets the monkey play until the time is up, with reloads, lost connections and new days in between. */
  async runForAWhile(start) {
    let nextReport = start;
    for (let burst = 1; Date.now() < start + DURATION; burst++) {
      await this.runBurst();
      if (burst % BURSTS_BETWEEN.networkChanges === 0) await this.changeNetwork();
      if (burst % BURSTS_BETWEEN.days === 0) await this.passDay();
      if (burst % BURSTS_BETWEEN.reloads === 0) await this.reopen();
      if (Date.now() < nextReport) continue;
      await this.report(start);
      nextReport = Date.now() + REPORT_EVERY;
    }
    const first = this.measurements[0];
    const last = this.measurements.at(-1);
    if (last.mb > first.mb * 1.4 + 5) throw new Error(`memory: ${first.mb} → ${last.mb} MB`);
  }

  /** Lets the monkey play on one page without a reload, which is where a leak would show. */
  async runUnbroken() {
    await this.context.setOffline(false);
    for (let burst = 0; burst < WARM_UP_BURSTS; burst++) await this.runBurst();
    const before = await this.measure();
    for (let burst = 0; burst < UNBROKEN_BURSTS; burst++) await this.runBurst();
    const after = await this.measure();
    say(
      `one unbroken session of ${inWords(UNBROKEN_BURSTS * STEPS_IN_BURST)} actions: ` +
        `${before.mb.toFixed(1)} → ${after.mb.toFixed(1)} MB, ${before.nodes} → ${after.nodes} nodes, ` +
        `${before.listeners} → ${after.listeners} listeners`,
    );
    const hasGrown =
      after.mb > before.mb * 1.3 + 3 ||
      after.nodes > before.nodes * 1.5 + 400 ||
      after.listeners > before.listeners * 1.5 + 60;
    if (hasGrown) throw new Error('memory grew');
  }
}

runScript(async () => {
  const session = new SoakSession();
  await session.open();
  const start = Date.now();
  try {
    await session.runForAWhile(start);
    await session.runUnbroken();
    say(
      `PASS soak: ${minutesSince(start)} minutes, ${inWords(session.actions)} actions, ` +
        `reopened ${session.reloads} times, no errors, no lost data, no leak`,
    );
    return true;
  } catch (error) {
    say(`FAIL ${error.message.slice(0, 1500)}`);
    return false;
  } finally {
    await session.close();
  }
});
