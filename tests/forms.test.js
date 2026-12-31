// The forms about the person and their target: what is accepted, and what is refused in words.
import { describe, expect, test } from 'vitest';
import { profile, ready } from './app-driver.js';

const THIS_YEAR = new Date().getFullYear();

/** An app with the form About you on the page, in setup's version when it asks for the weight. */
async function openAbout({ units = 'metric', weight = false, before = '' } = {}) {
  const app = await ready();
  app.run(
    (system, asksWeight, code) => {
      state.settings.units = system;
      (0, eval)(code);
      document.querySelector('#view').innerHTML = aboutForm(asksWeight);
      wireAboutForm();
    },
    units,
    weight,
    before,
  );
  /** Fills in fields by id, saves, and gives what is wrong. */
  const save = (values) => {
    for (const [id, value] of Object.entries(values)) app.fill(`#${id}`, String(value));
    return app.run((asksWeight) => saveAboutForm(asksWeight), weight);
  };
  return { app, save };
}

describe('About you', () => {
  test('a birth year is a whole year from 1900 on, of someone who is at least 13', async () => {
    const { app, save } = await openAbout();
    for (const birthYear of [1899, THIS_YEAR + 1, 1990.5]) {
      expect(save({ birthYear })).toBe('Check the year you were born');
    }
    expect(save({ birthYear: THIS_YEAR - 12 })).toBe('This app is for ages 13 and up');
    expect(app.get('state.profile.born')).toBe(null);
    for (const birthYear of [THIS_YEAR - 13, 1900]) {
      expect(save({ birthYear })).toBe('');
      expect(app.get('state.profile.born')).toBe(birthYear);
    }
    expect(save({ birthYear: '' })).toBe('');
    expect(app.get('state.profile.born')).toBe(null);
  });

  test('a height is 90 to 250 cm, in centimetres or in feet and inches', async () => {
    const metric = await openAbout();
    for (const heightCm of [89, 251]) expect(metric.save({ heightCm })).toBe('Check your height');
    expect(metric.save({ heightCm: 90 })).toBe('');
    expect(metric.save({ heightCm: 171.5 })).toBe('');
    expect(metric.app.get('state.profile.cm')).toBe(171.5);

    const { app, save } = await openAbout({ units: 'us' });
    /** The height in cm after typing feet and inches. */
    const cm = (heightFeet, heightInches) => {
      expect(save({ heightFeet, heightInches })).toBe('');
      return app.get('state.profile.cm');
    };
    expect(cm('5', '6')).toBeCloseTo(167.64, 5);
    expect(cm('5', '')).toBeCloseTo(152.4, 5);
    expect(cm('', '66')).toBeCloseTo(167.64, 5);
    expect(cm('', '')).toBe(null);
  });

  test('it shows what is known, to the half inch or the tenth of a centimetre', async () => {
    const before = 'state.profile.cm = 167.64';
    const us = await openAbout({ units: 'us', before });
    expect([us.app.$('#heightFeet').value, us.app.$('#heightInches').value]).toEqual(['5', '6']);
    const metric = await openAbout({ before });
    expect(metric.app.$('#heightCm').value).toBe('167.6');
    expect((await openAbout()).app.$('#heightCm').value).toBe('');
  });

  test('setup needs all three numbers, and a weight that can be right', async () => {
    const { app, save } = await openAbout({ weight: true });
    const all = { birthYear: 1990, heightCm: 170, weightNow: 80 };
    const missing = 'Your target needs your birth year, height and weight';
    for (const id of Object.keys(all)) expect(save({ ...all, [id]: '' })).toBe(missing);
    for (const weightNow of [19, 401]) {
      expect(save({ ...all, weightNow })).toBe('Check your weight in kg');
    }
    expect(app.get('state.body')).toEqual([]);
    expect(save(all)).toBe('');
    expect(app.get('state.body[0].kg')).toBe(80);
  });

  test('the weight that was already shown isn’t a new weigh-in', async () => {
    const before = 'saveBodyRecord(addDays(today(), -3), { kg: 80.02 })';
    const { app, save } = await openAbout({ weight: true, before });
    const all = { birthYear: 1990, heightCm: 170 };
    expect(save({ ...all, weightNow: 80 })).toBe('');
    expect(app.get('state.body')).toHaveLength(1);
    expect(save({ ...all, weightNow: 80.1 })).toBe('');
    expect(app.get('state.body')).toHaveLength(2);
  });
});

describe('the daily target', () => {
  /** An app with the sheet for the target open, after some code. */
  const openSheet = async (before = '') => {
    const app = await ready();
    app.get(`${before}; openTarget()`);
    return app;
  };
  /** Types a target, saves it and gives the message. */
  const save = async (app, values) => {
    for (const [id, value] of Object.entries(values)) app.fill(`#${id}`, String(value));
    await app.submit('#targetForm');
    return app.toast();
  };

  test('of one’s own is 1,200 to 10,000 calories, with at most 1,000 g of each', async () => {
    const app = await openSheet();
    for (const targetCalories of [1199, 10001, '']) {
      expect(await save(app, { targetCalories })).toMatch(/^Choose between 1,200 and 10,000/);
    }
    for (const grams of [1001, -1]) {
      const values = { targetCalories: 1200, targetProtein: grams };
      expect(await save(app, values)).toBe('Check the grams');
    }
    expect(app.get('targetOn(today())')).toBe(null);
    expect(await save(app, { targetCalories: 1200, targetProtein: 1000 })).toBe('Saved');
    expect(app.get('targetOn(today())')).toMatchObject({
      kcal: 1200,
      p: 1000,
      c: 0,
      f: 0,
      by: 'own',
    });
  });

  test('has a ruler from 1,200 to 10,000, that starts at the target, the suggestion, or 2,000', async () => {
    /** What the ruler says about its range and its place. */
    const ruler = (app) =>
      ['min', 'max', 'now'].map((name) =>
        Number(app.$('#targetRuler').getAttribute(`aria-value${name}`)),
      );
    expect(ruler(await openSheet())).toEqual([1200, 10000, 2000]);
    const own = "setTarget({ kcal: 2300, p: 0, c: 0, f: 0 }, 'own')";
    const app = await openSheet(own);
    expect(ruler(app)).toEqual([1200, 10000, 2300]);
    app.fill('#targetCalories', '1800');
    expect(ruler(app)[2]).toBe(1800);
    const suggested = await openSheet(`${profile}; saveBodyRecord(today(), { kg: 80 })`);
    const kcal = suggested.get('planFor(state.profile, trendKg()).kcal');
    expect(Math.abs(ruler(suggested)[2] - kcal)).toBeLessThanOrEqual(25);
  });

  test('the main button is the suggestion until that is in use, or there is none', async () => {
    /** The words on the button that stands out. */
    const main = (app) => app.$$('#sheet .btn.primary').map((button) => button.textContent);
    const known = `${profile}; saveBodyRecord(today(), { kg: 80 })`;
    const own = "setTarget({ kcal: 2300, p: 0, c: 0, f: 0 }, 'own')";
    expect(main(await openSheet())).toEqual(['Save my own']);
    expect(main(await openSheet(known))).toEqual(['Use the suggestion']);
    expect(main(await openSheet(`${known}; ${own}`))).toEqual(['Use the suggestion']);
    const app = await openSheet(known);
    await app.tap('#targetUsePlan');
    app.get('openTarget()');
    expect(main(app)).toEqual(['Save my own']);
  });
});
