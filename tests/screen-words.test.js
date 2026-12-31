// What the screens say in words about the goal, the target and the data: each sentence only when it is true.
import { describe, expect, test } from 'vitest';
import { addOwnFoods, logMonth, profile, ready } from './app-driver.js';

/** The words of an element, with single spaces. */
const words = (app, selector) => app.$(selector).textContent.replace(/\s+/g, ' ').trim();

describe('You', () => {
  test('a new person has nothing set yet', async () => {
    const app = await ready();
    await app.go('#you');
    for (const row of ['openAbout', 'openGoal', 'openTarget']) {
      expect(words(app, `#${row}`)).toContain('Not set');
    }
    expect(words(app, '#openMyFoods')).toContain('None yet');
    expect(words(app, '#view')).not.toContain('Last backup');
    expect(app.$('#undoImport')).toBe(null);
  });

  test('what is known is in the rows: age, height, goal weight, target, foods and the last backup', async () => {
    const app = await ready();
    app.get(profile);
    app.run(() => {
      state.settings.units = 'metric';
      Object.assign(state.profile, { goalSet: true, goalKg: 65 });
      state.settings.lastBackup = today();
      setTarget({ kcal: 1600, p: 130, c: 150, f: 50 }, 'own');
    });
    addOwnFoods(app, { name: 'Bar', n: [100] }, { name: 'Bun', n: [100] });
    await app.go('#you');
    expect(words(app, '#openAbout')).toMatch(/3[56] · 168 cm/);
    expect(words(app, '#openGoal')).toMatch(/ · 65 kg/);
    expect(words(app, '#openTarget')).toContain('1,600 cal');
    expect(words(app, '#openMyFoods')).toContain('2');
    expect(words(app, '#view')).toContain('Last backup: ');
  });

  test('the switches stand as they were set', async () => {
    const app = await ready();
    app.run(() => Object.assign(state.settings, { sound: false, water: true }));
    await app.go('#you');
    expect([app.$('#soundSwitch').checked, app.$('#waterSwitch').checked]).toEqual([false, true]);
    app.run(() => {
      Object.assign(state.settings, { sound: true, water: false });
      render();
    });
    expect([app.$('#soundSwitch').checked, app.$('#waterSwitch').checked]).toEqual([true, false]);
  });
});

describe('what a goal means in numbers', () => {
  test('says when the goal weight is reached, only if it lies ahead', async () => {
    const app = await ready();
    app.get(profile);
    app.run(() => {
      state.settings.units = 'metric';
      saveBodyRecord(today(), { kg: 80 });
    });
    /** The sentence for a goal and a goal weight. */
    const describeGoal = (goal, goalKg) =>
      app.run((...values) => describeGoal(...values), goal, 0.5, goalKg);
    expect(describeGoal('lose', 70)).toMatch(
      /down around 0\.\d kg a week\. That’s 70 kg in about /,
    );
    expect(describeGoal('lose', 90)).not.toContain('in about');
    expect(describeGoal('lose', null)).not.toContain('in about');
    expect(describeGoal('gain', 90)).toMatch(/up around 0\.\d kg a week\. That’s 90 kg in about /);
    expect(describeGoal('gain', 70)).not.toContain('in about');
    expect(describeGoal('keep', null)).toContain('the same as you burn');
  });
});

describe('the weekly check-in', () => {
  test('compares the new target with the one now, and names both on its buttons', async () => {
    const app = await ready();
    logMonth(app, { kcal: 1500, kgPerWeek: -0.9 });
    const { next, current } = app.get('checkinOffer()');
    app.get('openCheckin()');
    const change = next.kcal - current.kcal;
    expect(words(app, '.sum')).toContain(
      `${Math.abs(change)} ${change > 0 ? 'more' : 'less'} than now · `,
    );
    /** A number as the screen shows it. */
    const number = (kcal) => kcal.toLocaleString('en-US');
    expect(words(app, '#checkinAccept')).toBe(`Use ${number(next.kcal)}`);
    expect(words(app, '#checkinKeep')).toBe(`Keep ${number(current.kcal)}`);
  });

  test('without a target there is nothing to compare', async () => {
    const app = await ready();
    logMonth(app, { kcal: 1500, kgPerWeek: -0.9 });
    app.get('state.targets = []');
    if (!app.get('Boolean(checkinOffer())')) throw new Error('no check-in to look at');
    app.get('openCheckin()');
    expect(words(app, '.sum')).not.toContain('than now');
    expect(words(app, '#checkinKeep')).toBe('Keep things as they are');
  });
});
