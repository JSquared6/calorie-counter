// The pieces that every screen uses: the sheet, the ruler, messages, warnings and buttons that ask twice.
import { describe, expect, test } from 'vitest';
import { ready } from './app-driver.js';

/** Keeps the app's timers from running by themselves. Each is there with its delay, to run at will. */
function holdTimers(app) {
  const timers = [];
  app.w.setTimeout = (run, delay) => timers.push({ run, delay });
  app.w.clearTimeout = (id) => {
    if (id) timers[id - 1] = null;
  };
  /** Runs the timers with this delay that weren't stopped. */
  const pass = (delay) => {
    const due = timers.filter((timer) => timer?.delay === delay);
    for (const { run } of due) run();
    return due.length;
  };
  return { timers, pass };
}
/** Sends a finger or mouse event at a height on the screen. */
const point = (app, element, type, clientY) =>
  element.dispatchEvent(new app.w.MouseEvent(type, { bubbles: true, clientY }));
/** Presses a key on an element. */
const press = (app, element, key) =>
  element.dispatchEvent(new app.w.KeyboardEvent('keydown', { key, bubbles: true }));

describe('the sheet', () => {
  test('pulled down by its top more than 90 px it closes; less, and it goes back', async () => {
    const app = await ready();
    /** Pulls the sheet down by something in it. Returns whether it is still open. */
    const pull = (selector, distance) => {
      app.get("openSheet('Title', '<p id=\"words\">Words</p>')");
      point(app, app.$(selector), 'pointerdown', 100);
      point(app, app.$('#sheet'), 'pointermove', 100 + distance);
      const moved = app.$('#sheet').style.transform;
      point(app, app.$('#sheet'), 'pointerup', 100 + distance);
      expect(app.$('#sheet').style.transform).toBe('');
      return [app.get('isSheetOpen()'), moved];
    };
    expect(pull('.sheet-heading h2', 90)).toEqual([true, 'translateY(90px)']);
    expect(pull('.sheet-heading h2', 91)).toEqual([false, 'translateY(91px)']);
    expect(pull('.sheet-heading h2', -50)).toEqual([true, 'translateY(0px)']);
    expect(pull('[data-close]', 200)).toEqual([true, '']); // a button is for tapping
    expect(pull('#words', 200)).toEqual([true, '']); // and the rest for scrolling
  });

  test('a tap beside the sheet closes it, a tap in it doesn’t', async () => {
    const app = await ready();
    app.get("openSheet('Title', '<p id=\"words\">Words</p>')");
    await app.tap('#words');
    expect(app.get('isSheetOpen()')).toBe(true);
    await app.tap('#sheet');
    expect(app.get('isSheetOpen()')).toBe(false);
  });

  test('with a time in the heading, Back takes the place of the cross', async () => {
    const app = await ready();
    /** Which of the two buttons a sheet has. */
    const buttons = (options) =>
      app.run((given) => {
        openSheet('Title', '', { ...given, back: given.back && (() => {}) });
        return [Boolean($('[data-back]')), Boolean($('[data-close]'))];
      }, options);
    const time = { id: 'x', at: '' };
    expect(buttons({})).toEqual([false, true]);
    expect(buttons({ back: true })).toEqual([true, true]);
    expect(buttons({ time })).toEqual([false, true]);
    expect(buttons({ back: true, time })).toEqual([true, false]);
  });
});

describe('messages', () => {
  test('a message leaves by itself, later when it can be undone, and a new one starts over', async () => {
    const app = await ready();
    const { pass } = holdTimers(app);
    /** True while the message is on screen. */
    const isShown = () => app.$('#toast').classList.contains('on');
    app.get("showToast('Plain')");
    expect([isShown(), pass(2600), isShown()]).toEqual([true, 1, false]);
    app.get("showToast('First'); showToast('Deleted', () => {})");
    expect(pass(2600)).toBe(0); // the first one's time doesn't end the second
    expect(app.$('#undo')).toBeTruthy();
    expect([isShown(), pass(7000), isShown()]).toEqual([true, 1, false]);
    expect(app.$('#undo')).toBe(null);
  });

  test('a worse warning about saving replaces a lighter one, not the other way round', async () => {
    const app = await ready();
    /** The warning on screen: its first words and whether it is urgent, or nothing. */
    const shown = () => {
      const warning = app.$('#saveWarn');
      if (warning.hidden) return null;
      return [
        app.$('#saveWarnText').textContent.slice(0, 25),
        warning.classList.contains('urgent'),
      ];
    };
    app.get("showSaveWarning('low')");
    expect(shown()).toEqual(['This device is almost out', false]);
    app.get("showSaveWarning('full')");
    expect(shown()).toEqual(['This device is out of spa', true]);
    app.get("showSaveWarning('low')");
    expect(shown()).toEqual(['This device is out of spa', true]);
    app.get("showSaveWarning('failed')");
    expect(shown()).toEqual(['Your latest changes could', true]);
  });

  test('a warning that was closed stays away until something else goes wrong or saving works again', async () => {
    const app = await ready();
    /** True while the warning is on screen. */
    const isShown = () => !app.$('#saveWarn').hidden;
    app.get("showSaveWarning('full')");
    await app.tap('#saveWarnClose');
    app.get("showSaveWarning('full')");
    expect(isShown()).toBe(false);
    app.get("showSaveWarning('failed')");
    expect(isShown()).toBe(true);
    app.get('clearSaveWarning()');
    expect([isShown(), app.toast()]).toEqual([false, 'Saving works again']);
    app.get("showSaveWarning('full')");
    expect(isShown()).toBe(true);
  });

  test('the end of a light warning is not worth a message', async () => {
    const app = await ready();
    app.get("showToast('Before'); showSaveWarning('low'); clearSaveWarning(); clearSaveWarning()");
    expect(app.toast()).toBe('Before');
    expect(app.$('#saveWarn').hidden).toBe(true);
  });
});

describe('controls', () => {
  test('a button that asks first acts on the second tap, and forgets the first after 3 seconds', async () => {
    const app = await ready();
    const { pass } = holdTimers(app);
    app.run(() => {
      window.done = 0;
      openSheet('Title', '<button id="wipe">Delete</button>');
      $('#wipe').onclick = (event) =>
        confirmOnSecondTap(event.target, 'Sure?', () => window.done++);
    });
    await app.w.document.querySelector('#wipe').click();
    expect([app.$('#wipe').textContent, app.w.done]).toEqual(['Sure?', 0]);
    expect(pass(3000)).toBe(1);
    expect(app.$('#wipe').textContent).toBe('Delete');
    app.$('#wipe').click();
    expect(app.w.done).toBe(0);
    app.$('#wipe').click();
    expect(app.w.done).toBe(1);
  });

  test('the ruler turns by tick, by label and by tap, and stops at its ends', async () => {
    const app = await ready();
    app.run(() => {
      openSheet('Title', rulerHtml('test', 'Weight'));
      window.turns = [];
      window.ruler = wireRuler('test', (value) => window.turns.push(value));
    });
    const element = app.$('#test');
    press(app, element, 'ArrowRight'); // before it has a scale
    expect(app.errors).toEqual([]);
    app.get("ruler.setScale({ from: 40, to: 42, step: 0.1, stepsPerLabel: 5, unit: 'kg' })");
    expect(element.querySelectorAll('i')).toHaveLength(21);
    const labels = [...element.querySelectorAll('b')].map(({ textContent }) => textContent);
    expect(labels).toEqual(['40', '40.5', '41', '41.5', '42']);
    expect([element.getAttribute('aria-valuemin'), element.getAttribute('aria-valuemax')]).toEqual([
      '40',
      '42',
    ]);
    expect(app.run(() => [39.9, 40, 42, 42.1].map((value) => window.ruler.covers(value)))).toEqual([
      false,
      true,
      true,
      false,
    ]);

    for (const key of ['ArrowRight', 'ArrowUp', 'PageUp', 'ArrowLeft', 'ArrowDown', 'PageDown'])
      press(app, element, key);
    expect(app.w.turns).toEqual([40.1, 40.2, 40.7, 40.6, 40.5, 40]);
    press(app, element, 'ArrowLeft'); // already at the end
    press(app, element, 'a');
    expect(app.w.turns).toHaveLength(6);
    await app.tap('#test [data-tick="20"]');
    press(app, element, 'PageUp');
    expect(app.w.turns.slice(6)).toEqual([42]);
    expect(element.scrollLeft).toBe(20 * 12);
    expect(element.getAttribute('aria-valuetext')).toBe('42 kg');
  });
});
