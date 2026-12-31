// The weigh-in sheet: what can be saved, what is refused, and where its ruler stands.
import { describe, expect, test } from 'vitest';
import { ready } from './app-driver.js';

/** An app in kilograms with a weigh-in of 80 kg a week ago, and the sheet open for a new one. */
async function openSheetAfter80() {
  const app = await ready();
  app.get(
    "state.settings.units = 'metric'; saveBodyRecord(addDays(today(), -7), { kg: 80 }); openBody()",
  );
  return app;
}
/** Fills in fields by id, saves, and gives the message. */
async function save(app, values) {
  for (const [id, value] of Object.entries(values)) app.fill(`#${id}`, value);
  await app.submit('#bodyForm');
  return app.toast();
}
/** The lowest and highest weight on the ruler, and the one under the needle. */
const rulerOf = (app) =>
  ['aria-valuemin', 'aria-valuemax', 'aria-valuenow'].map((name) =>
    Number(app.$('#bodyRuler').getAttribute(name)),
  );

describe('the weigh-in sheet', () => {
  test('what can’t be right is refused in words, and nothing is saved', async () => {
    const app = await openSheetAfter80();
    const wrong = [
      [{ bodyWeight: '19' }, /Check the weight in kg/],
      [{ bodyWeight: '401' }, /Check the weight in kg/],
      [{ bodyWeight: 'heavy' }, /Check the weight in kg/],
      [{ bodyWeight: '79', bodyFat: '71' }, /Body fat should be between 2 and 70/],
      [{ bodyWeight: '79', bodyFat: '', size_waist: '9' }, /^Check waist/],
      [{ size_waist: '301' }, /^Check waist/],
      [{ bodyWeight: '', bodyFat: '', size_waist: '' }, /Fill in at least one number/],
      [{ bodyWeight: '79', bodyDate: app.get('addDays(today(), 1)') }, /Pick a date up to today/],
      [{ bodyDate: '' }, /Pick a date up to today/],
    ];
    for (const [values, message] of wrong) expect(await save(app, values)).toMatch(message);
    expect(app.get('state.body.length')).toBe(1);
    expect(await save(app, { bodyDate: app.get('today()'), bodyFat: '22' })).toBe('Saved');
    expect(app.get('state.body.at(-1)')).toMatchObject({ kg: 79, fat: 22 });
  });

  test('the ruler starts at the last weight with 15 on either side, and moves on when a weight is typed off it', async () => {
    const app = await openSheetAfter80();
    expect(rulerOf(app)).toEqual([65, 95, 80]);
    expect(app.$('#bodyWeight').value).toBe('');
    expect(app.$('#bodyRuler').querySelectorAll('.major b')).toHaveLength(31); // a number at every kilo
    app.fill('#bodyWeight', '95');
    expect(rulerOf(app)).toEqual([65, 95, 95]);
    app.fill('#bodyWeight', '95.1');
    expect(rulerOf(app)).toEqual([80, 110, 95.1]);
    app.fill('#bodyWeight', '9'); // on the way to 92
    expect(rulerOf(app)).toEqual([80, 110, 95.1]);
  });

  test('without a weight before, the ruler comes once one is typed', async () => {
    const app = await ready();
    app.get('openBody()');
    expect(app.$('#bodyRuler').hidden).toBe(true);
    expect(app.$('#bodySave').disabled).toBe(true);
    app.fill('#bodyWeight', '180');
    expect(app.$('#bodyRuler').hidden).toBe(false);
    expect(app.$('#bodySave').disabled).toBe(false);
  });

  test('the shown weight saved again stays the same to the gram', async () => {
    const app = await ready();
    app.get(
      "state.settings.units = 'us'; saveBodyRecord(today(), { kg: 80.123 }); openBody(state.body[0].id)",
    );
    expect(app.$('#bodyWeight').value).toBe('176.6');
    expect(await save(app, { bodyFat: '20' })).toBe('Saved');
    expect(app.get('state.body[0]')).toMatchObject({ kg: 80.123, fat: 20 });
  });

  test('a new record leaves what the day had; a changed one loses what was emptied', async () => {
    const app = await ready();
    app.get(
      "state.settings.units = 'metric'; saveBodyRecord(today(), { kg: 80, waist: 90 }); openBody()",
    );
    await save(app, { bodyFat: '25' });
    expect(app.get('state.body')).toHaveLength(1);
    expect(app.get('state.body[0]')).toMatchObject({ kg: 80, waist: 90, fat: 25 });
    app.get('openBody(state.body[0].id)');
    expect(app.$('#sheet details').open).toBe(true);
    await save(app, { bodyFat: '' });
    expect(app.get('state.body[0]')).toMatchObject({ kg: 80, waist: 90, fat: null });
  });
});
