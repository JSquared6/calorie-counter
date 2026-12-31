// Today: the day at the top, the week, the big number and the rings, and the rows of food.
import { describe, expect, test } from 'vitest';
import { sleep } from './harness.js';
import { addEntries, ready } from './app-driver.js';

/** The day so many days ago. */
const daysAgo = (app, days) => app.run((count) => addDays(today(), -count), days);
/** Sets a target from today on. */
const aimFor = (app, kcal) =>
  app.run((amount) => setTarget({ kcal: amount, p: 120, c: 200, f: 0 }, 'own'), kcal);
/** Eats so many calories today, and shows Today. */
const eat = (app, kcal) => {
  addEntries(app, { name: 'Food', n: [kcal, 30] });
  app.get('render()');
};
/** The big number, the words under it and the line below. */
const bigNumber = (app) =>
  ['b', 'span', 'small'].map((part) => app.$(`#hero ${part}`)?.textContent ?? '');

describe('the big number', () => {
  test('without a target is what was eaten, and has nothing to switch to', async () => {
    const app = await ready();
    eat(app, 500);
    expect(bigNumber(app)).toEqual(['500', 'calories eaten', '']);
    expect(app.$('#hero').disabled).toBe(true);
    expect(app.$('#hero svg')).toBe(null);
  });

  test('a tap switches between left and eaten, also over the target', async () => {
    const app = await ready();
    app.get("state.settings.show = 'left'");
    aimFor(app, 2000);
    eat(app, 500);
    expect(bigNumber(app)).toEqual(['1,500', 'calories left', '500 eaten of 2,000']);
    await app.tap('#hero');
    expect(bigNumber(app)).toEqual(['500', 'calories eaten', '1,500 left of 2,000']);
    eat(app, 1500);
    expect(bigNumber(app)).toEqual(['2,000', 'calories eaten', '0 left of 2,000']);
    eat(app, 100);
    expect(bigNumber(app)).toEqual(['2,100', 'calories eaten', '100 over of 2,000']);
    await app.tap('#hero');
    expect(bigNumber(app)).toEqual(['100', 'calories over target', '2,100 eaten of 2,000']);
    expect(app.$('#hero').getAttribute('aria-label')).toMatch(/^100 calories over target\. Tap/);
  });

  test('gets smaller type from 10,000 on, rounding included', async () => {
    const app = await ready();
    eat(app, 9999.4);
    expect(app.$('#hero b.long')).toBe(null);
    eat(app, 0.1);
    expect(app.$('#hero b.long').textContent).toBe('10,000');
  });
});

describe('the day and the week', () => {
  test('today and yesterday have a name, older days a date, and nobody goes past today', async () => {
    const app = await ready();
    /** The heading of the day so many days ago, and whether there is a day after it. */
    const heading = (days) => {
      app.get(`go('#today/${daysAgo(app, days)}'); render()`);
      return [app.$('.day-heading h1').textContent, !app.$('.day-heading > :last-child').disabled];
    };
    expect(heading(0)).toEqual(['Today', false]);
    expect(heading(1)).toEqual(['Yesterday', true]);
    const short = app.run((day) => formatShortDate(day), daysAgo(app, 2));
    expect(heading(2)).toEqual([short, true]);
    expect(app.$('#dayPicker').max).toBe(daysAgo(app, 0));
  });

  test('the arrows go one day back and one day on', async () => {
    const app = await ready();
    /** The day shown after a tap on an arrow, as days ago. */
    const after = async (label) => {
      await app.tap(`.day-heading [aria-label="${label}"]`);
      return app.get('daysBetween(shownDay(), today())');
    };
    expect(await after('Day before')).toBe(1);
    expect(await after('Day before')).toBe(2);
    expect(await after('Day after')).toBe(1);
  });

  test('the strip is the last seven days, or the week up to an older day, with a dot where something is logged', async () => {
    const app = await ready();
    addEntries(app, { date: daysAgo(app, 6), n: [100] }, { date: daysAgo(app, 9), n: [100] });
    /** How many days ago each button is, which one is chosen, and which have a dot. */
    const week = (days) => {
      app.get(`go('#today/${daysAgo(app, days)}'); render()`);
      const buttons = app.$$('.week button');
      const ago = buttons.map((button) =>
        app.run((day) => daysBetween(day, today()), button.dataset.day),
      );
      /** The days of the buttons that something is true for. */
      const where = (isTrue) => ago.filter((_, index) => isTrue(buttons[index]));
      return {
        ago,
        chosen: where((button) => button.getAttribute('aria-current') === 'date'),
        dots: where((button) => button.querySelector('i.on')),
        said: where((button) => /, logged$/.test(button.getAttribute('aria-label'))),
      };
    };
    const lastWeek = { ago: [6, 5, 4, 3, 2, 1, 0], dots: [6], said: [6] };
    expect(week(0)).toEqual({ ...lastWeek, chosen: [0] });
    expect(week(6)).toEqual({ ...lastWeek, chosen: [6] });
    expect(week(7)).toEqual({
      ago: [13, 12, 11, 10, 9, 8, 7],
      chosen: [7],
      dots: [9],
      said: [9],
    });
  });
});

describe('what a tap does', () => {
  test('a glass added with the keyboard leaves the focus on the button', async () => {
    const app = await ready();
    app.$('#waterAdd').focus();
    await app.tap('#waterAdd');
    expect(app.w.document.activeElement).toBe(app.$('#waterAdd'));
    app.w.document.activeElement.blur();
    await app.tap('#waterAdd');
    expect(app.w.document.activeElement).not.toBe(app.$('#waterAdd'));
  });

  test('a day picked in the calendar opens, and an emptied field changes nothing', async () => {
    const app = await ready();
    /** The day shown after this was picked. */
    const pick = async (day) => {
      const field = app.$('#dayPicker');
      field.value = day;
      field.dispatchEvent(new app.w.Event('change', { bubbles: true }));
      await sleep(10);
      return app.get('shownDay()');
    };
    const picked = daysAgo(app, 5);
    expect(await pick(picked)).toBe(picked);
    expect(await pick('')).toBe(picked);
  });
});

describe('the rings and the rows', () => {
  test('a ring needs a goal; without one it is only a number', async () => {
    const app = await ready();
    aimFor(app, 2000);
    eat(app, 500);
    const macros = app.$$('#macroRings .macro');
    expect(macros.map((macro) => macro.querySelector('b').textContent)).toEqual([
      '30 / 120 g',
      '0 / 200 g',
      '0 g',
    ]);
    expect(macros.map((macro) => Boolean(macro.querySelector('svg')))).toEqual([true, true, false]);
  });

  test('a row tells its amount, with grams for a thing with a known weight', async () => {
    const app = await ready();
    const row = { at: '08:00', n: [100] };
    addEntries(
      app,
      { ...row, q: 2, unit: 'cup', ug: 140 },
      { ...row, q: 50, unit: 'g', ug: 1 },
      { ...row, q: 1, unit: 'serving', ug: null },
      { ...row, q: 1, unit: '' },
    );
    app.get('render()');
    const amounts = app.$$('.swipe-row .row-text').map((text) => {
      return text.querySelector('small')?.textContent ?? '';
    });
    expect(amounts).toEqual(['2 cups · 280 g', '50 g', '1 serving', '']);
  });

  test('a card is headed by its time and meal, and asks which meal when that is unknown', async () => {
    const app = await ready();
    addEntries(
      app,
      { at: '08:00', meal: 'b', n: [100] },
      { at: '08:10', meal: 'b', n: [50] },
      { at: '12:00', meal: '', n: [null] },
    );
    app.get('render()');
    const headings = app.$$('.meal-heading').map((heading) => heading.textContent);
    expect(headings).toEqual(['8:00 AMBreakfast150', '12:00 PMWhich meal?0']);
  });

  test('a day with nothing in it has a card to start with', async () => {
    const app = await ready();
    expect(app.$('.meals').textContent).toMatch(/Nothing logged yet/);
    app.get(`go('#today/${daysAgo(app, 3)}'); render()`);
    expect(app.$('.meals').textContent).toMatch(/Nothing logged this day/);
  });
});

test('the address can open a day before, but a day to come opens today', async () => {
  const app = await ready();
  const [yesterday, tomorrow] = app.get('[addDays(today(), -1), addDays(today(), 1)]');
  await app.go(`#today/${yesterday}`);
  expect(app.get('shownDay()')).toBe(yesterday);
  for (const address of [`#today/${tomorrow}`, '#today/nonsense', '#today']) {
    await app.go(address);
    expect(app.get('shownDay()')).toBe(app.get('today()'));
  }
});
