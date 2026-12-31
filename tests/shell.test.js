// Everything around the screens: messages, updates, installing, sharing.
import { describe, expect, test } from 'vitest';
import { sleep } from './harness.js';
import { profile, quick, ready } from './app-driver.js';

describe('calm moments', () => {
  test('setup and a saved meal each get one, with the name escaped', async () => {
    const app = await ready();
    /** The words of the moment on screen, or `''`. */
    const m = () => (app.$('#moment').hidden ? '' : app.$('#moment').textContent);
    expect(m()).toBe('');
    app.get(`${profile} saveBodyRecord(today(), { kg: 76 }); state.settings.welcomed = false`);
    await app.go('#welcome/5');
    await app.submit('#setupForm');
    await sleep(20);
    expect(m()).toBe('');
    await app.tap('#guideSkip');
    expect(m()).toMatch(/all set.*calories a day/);
    await quick(app, 'Oats', 300);
    await app.tap('[data-group="0"]');
    await app.tap('#mealFavorite');
    app.fill('#favoriteName', '<b>Usual</b>');
    await app.submit('#favoriteForm');
    expect(m()).toMatch(/<b>Usual<\/b> saved/);
  });
});

describe('the shell', () => {
  test('unknown routes go to today; the theme choice sets the page and the status bar', async () => {
    const app = await ready();
    await app.go('#nope/at/all');
    expect(app.w.location.hash).toBe('#today');
    await app.go('#you');
    await app.tap('#themeChoice [data-choice="dark"]');
    expect(app.w.document.documentElement.dataset.theme).toBe('dark');
    expect(
      [...app.w.document.querySelectorAll('meta[name=theme-color]')].map((m) => m.content),
    ).toEqual(['#0E1110', '#0E1110']);
  });
  test('what one sheet does when it closes is not done for the next one', async () => {
    const app = await ready();
    app.run(() => {
      window.closed = [];
      openSheet('First', '', { onClose: () => window.closed.push('first') });
      openSheet('Second', '');
      closeSheet();
      openSheet('Third', '', { onClose: () => window.closed.push('third') });
      closeSheet();
    });
    await sleep(20);
    expect(app.w.closed).toEqual(['third']);
  });
  test('a screen that fails to draw shows a card with a way out, and the others still work', async () => {
    const app = await ready();
    app.run(() => {
      screens.get('progress').html = () => {
        throw new Error('made up by the test');
      };
    });
    app.w.console.error = () => {}; // the app reports it there, as it should
    await app.go('#progress');
    expect(app.$('#view').textContent).toMatch(/Something went wrong.*Your data is safe/s);
    expect(app.$('#crashReload')).toBeTruthy();
    await app.go('#today');
    expect(app.$('#hero')).toBeTruthy();
  });
  test('storage names never touch the FMF Program, which shares the origin', async () => {
    const app = await ready();
    await quick(app, 'x', 1);
    await app.flush();
    expect(Object.keys(app.lsDump()).every((k) => k.startsWith('calorie-counter-'))).toBe(true);
    expect(app.get('APP_ID').startsWith('fmf-')).toBe(false);
  });
  test('sound and vibration are safe no-ops when the device has none', async () => {
    const app = await ready();
    app.w.dispatchEvent(new app.w.Event('pointerdown'));
    app.w.AudioContext = class {
      constructor() {
        throw new Error('no');
      }
    };
    app.get('sounds.context = null');
    app.w.dispatchEvent(new app.w.Event('pointerdown'));
    expect(() =>
      app.get('sounds.click(); sounds.triad(); haptics.tap(); haptics.success()'),
    ).not.toThrow();
  });
});

describe('sharing the app', () => {
  const LINK = 'https://jsquared6.github.io/calorie-counter/welcome/';
  /** Opens the sheet to share the app. */
  const open = async (before) => {
    const app = await ready({ before });
    await app.go('#you');
    await app.tap('#openShare');
    return app;
  };
  test('Send the link hands the phone the welcome page and nothing about the person', async () => {
    const sent = [];
    const app = await open((w) => {
      w.navigator.share = async (x) => {
        sent.push(x);
      };
    });
    expect(app.$('.code').getAttribute('src')).toBe('icons/welcome-code.png');
    expect(app.$('#shareAddress').textContent).toBe(LINK);
    await app.tap('#shareSend');
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe(LINK);
    expect(Object.keys(sent[0]).sort()).toEqual(['text', 'title', 'url']);
    expect(app.errors).toEqual([]);
  });
  test('changing your mind says nothing; a phone that refuses gets the link copied instead', async () => {
    let why = 'AbortError';
    const copied = [];
    const app = await open((w) => {
      w.navigator.share = async () => {
        throw new w.DOMException('no', why);
      };
      Object.defineProperty(w.navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (x) => {
            copied.push(x);
          },
        },
      });
    });
    await app.tap('#shareSend');
    await sleep(10);
    expect(copied).toEqual([]);
    expect(app.$('#toast').classList.contains('on')).toBe(false);
    why = 'NotAllowedError';
    await app.tap('#shareSend');
    await sleep(10);
    expect(copied).toEqual([LINK]);
    expect(app.toast()).toMatch(/Link copied/);
    expect(app.errors).toEqual([]);
  });
  test('without a share menu there is only Copy; when copying fails too, the link is selected and the app says so', async () => {
    const app = await open();
    expect(app.$('#shareSend')).toBe(null);
    app.w.document.execCommand = () => false;
    await app.tap('#shareCopy');
    await sleep(10);
    expect(app.toast()).toMatch(/Press and hold/);
    expect(String(app.w.getSelection())).toBe(LINK);
    expect(app.errors).toEqual([]);
  });
});

describe('the update popup', () => {
  /** The app with a made-up service worker, which counts how often the app looks for a new version. */
  const readyWithServiceWorker = async (installing = null) => {
    const app = await ready();
    const worker = Object.assign(new app.w.EventTarget(), { state: 'installing' });
    const registration = Object.assign(new app.w.EventTarget(), {
      installing: installing && worker,
      waiting: null,
      looked: 0,
      async update() {
        this.looked++;
      },
    });
    const serviceWorker = Object.assign(new app.w.EventTarget(), {
      controller: {},
      ready: new Promise(() => {}),
      register: async () => registration,
    });
    Object.defineProperty(app.w.navigator, 'serviceWorker', { value: serviceWorker });
    await app.get('registerServiceWorker()');
    return { app, registration, worker };
  };
  /** The person puts the app away and opens it again so many minutes later. */
  const comeBack = (app, minutesLater) =>
    app.run((minutes) => {
      const now = Date.now();
      Date.now = () => now + minutes * 60 * 1000;
      document.dispatchEvent(new Event('visibilitychange'));
    }, minutesLater);
  /** The message that offers a new version. */
  const popup = (app) => app.$('#updatePopup');

  test('regression: coming back to the app looks for a new version, without waiting half an hour', async () => {
    const { app, registration } = await readyWithServiceWorker();
    comeBack(app, 0);
    expect(registration.looked).toBe(0); // it has only just opened
    comeBack(app, 2);
    expect(registration.looked).toBe(1);
  });
  test('regression: a version that was already downloading when the app opened is offered too', async () => {
    const { app, worker } = await readyWithServiceWorker(true);
    expect(popup(app).open).toBe(false);
    worker.state = 'installed';
    worker.dispatchEvent(new app.w.Event('statechange'));
    expect(popup(app).open).toBe(true);
  });
  test('Update now installs it', async () => {
    const app = await ready();
    app.run(() => {
      window.sent = [];
      registration = { waiting: { postMessage: (message) => window.sent.push(message) } };
      offerUpdate();
    });
    expect(popup(app).textContent).toMatch(/Update available.*Update now.*Later/s);
    await app.tap('#updateNow');
    expect(app.get('window.sent')).toEqual(['SKIP_WAITING']);
    expect(app.$('#updateNow').textContent).toBe('Updating…');
  });
  test('Later closes it until the next version, and You still offers the update', async () => {
    const app = await ready();
    app.get('offerUpdate()');
    await app.tap('#updateLater');
    app.get('syncUpdatePopup()');
    expect(popup(app).open).toBe(false);
    expect(app.toast()).toMatch(/from You/);
    await app.go('#you');
    expect(app.$('#updateRow').textContent).toMatch(/Update available/);
    app.get('offerUpdate()');
    expect(popup(app).open).toBe(true);
  });
  test('it waits while someone types, can still undo, or has to be warned about saving', async () => {
    const app = await ready();
    app.run(() => {
      const field = document.createElement('input');
      field.id = 'typing';
      document.body.append(field);
      field.focus();
      offerUpdate();
    });
    expect(popup(app).open).toBe(false);
    app.get("$('#typing').remove(); showToast('Deleted', () => {}); syncUpdatePopup()");
    expect(popup(app).open).toBe(false);
    app.get("showToast('Hello'); syncUpdatePopup()");
    expect(popup(app).open).toBe(true);
    app.get("showSaveWarning('failed')");
    expect(popup(app).open).toBe(false);
    app.get('clearSaveWarning(); syncUpdatePopup()');
    expect(popup(app).open).toBe(true); // the warning closed it, not the person
  });
});
