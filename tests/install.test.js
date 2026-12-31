// The offer on Today to put the app on the home screen: who sees it, and for how long it stays away.
import { describe, expect, test } from 'vitest';
import { sleep } from './harness.js';
import { ready } from './app-driver.js';

/** An app on a device that calls itself this. */
const appOn = (userAgent, more = {}) =>
  ready({
    before(window) {
      for (const [name, value] of Object.entries({ userAgent, ...more })) {
        Object.defineProperty(window.navigator, name, { configurable: true, value });
      }
    },
  });
const IPHONE = 'Mozilla/5.0 (iPhone)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16)';
/** The words of the banner, or nothing. */
const banner = (app) => app.$('#installBanner')?.textContent ?? '';

describe('the install banner', () => {
  test('is for phones and tablets that have the app only in the browser', async () => {
    expect(banner(await appOn(IPHONE))).toMatch(/Add it to your home screen.*Show me/);
    expect(banner(await appOn(ANDROID))).toMatch(/Add it to your home screen/);
    expect(banner(await appOn('desktop'))).toBe('');
    expect(banner(await appOn(IPHONE, { standalone: true }))).toBe('');
    // an iPad says it is a Mac, but has a touch screen
    expect(banner(await appOn('Mac', { platform: 'MacIntel', maxTouchPoints: 5 }))).not.toBe('');
    expect(banner(await appOn('Mac', { platform: 'MacIntel', maxTouchPoints: 0 }))).toBe('');
  });

  test('when closed it stays away for 14 days', async () => {
    const app = await appOn(IPHONE);
    await app.tap('[data-dismiss]');
    expect(banner(app)).toBe('');
    expect(app.get('state.settings.installDismissed')).toBe(app.get('today()'));
    /** True when it shows this many days after it was closed. */
    const showsAfter = (days) => {
      app.run((daysAgo) => {
        state.settings.installDismissed = addDays(today(), -daysAgo);
        render();
      }, days);
      return banner(app) !== '';
    };
    expect([showsAfter(0), showsAfter(12), showsAfter(16)]).toEqual([false, false, true]);
  });

  test('where the browser can install the app itself, one tap asks it to', async () => {
    const app = await appOn('desktop');
    let asked = 0;
    const event = new app.w.Event('beforeinstallprompt', { cancelable: true });
    event.prompt = () => asked++;
    event.userChoice = Promise.resolve();
    app.w.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(banner(app)).toMatch(/Install the app/);
    await app.tap('[data-inst]');
    await sleep(10);
    expect(asked).toBe(1);
    expect(banner(app)).toBe(''); // a prompt can be used once
  });
});
