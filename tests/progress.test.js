// Weigh-ins, measurements and charts.
import { describe, expect, test } from 'vitest';
import { profile, ready } from './app-driver.js';

describe('weigh-ins and progress', () => {
  test('two weigh-ins on one day stay one record, and a tape measurement keeps the weight', async () => {
    const app = await ready();
    await app.go('#progress');
    await app.tap('#weigh');
    app.fill('#bodyWeight', '170');
    await app.submit('#bodyForm');
    app.get('openBody()');
    app.fill('#size_waist', '34');
    await app.submit('#bodyForm');
    expect(app.get('state.body.length')).toBe(1);
    expect(app.get('state.body[0].kg')).toBeCloseTo(77.11, 2);
    expect(app.get('state.body[0].waist')).toBeCloseTo(86.36, 2);
    app.get('openBody(state.body[0].id)');
    app.fill('#bodyWeight', '');
    await app.submit('#bodyForm');
    expect(app.get('state.body[0].kg')).toBe(null);
  });
  test('the average day leaves out today, which is not over yet', async () => {
    const app = await ready();
    app.run(() => {
      /** Logs calories some days ago. Runs in the page. */
      const log = (daysAgo, kcal) => {
        const date = addDays(today(), -daysAgo);
        const n = [kcal, 0, 0, 0, null, null, null, null];
        const entry = { at: '', meal: '', name: 'x', key: '', q: 1, unit: '', ug: null, n };
        state.log.push({ id: newId(), date, ...entry });
      };
      log(2, 2000);
      log(1, 2000);
      log(0, 1400);
    });
    await app.go('#progress');
    expect(app.$('#view').textContent).toMatch(/Average day\s*2,000 cal/);
  });
  test('switching units changes what shows, never what is stored', async () => {
    const app = await ready();
    app.get('saveBodyRecord(today(), { kg: 80 })');
    await app.go('#progress');
    expect(app.$('.huge-number').textContent).toMatch(/176\.4 lb/);
    app.get("state.settings.units = 'metric'; render()");
    expect(app.$('.huge-number').textContent).toMatch(/80 kg/);
    expect(app.get('state.body[0].kg')).toBe(80);
  });
  test('every screen renders empty and full, in every range, with no NaN', async () => {
    const app = await ready();
    /** Opens every screen in every time range and looks for broken numbers. */
    const look = async () => {
      for (const r of [28, 84, 365]) {
        app.get(`daysShown = ${r}`);
        for (const h of [
          '#today',
          '#progress',
          '#you',
          '#welcome/0',
          '#welcome/1',
          '#welcome/2',
          '#welcome/3',
          '#welcome/4',
          '#howto/1',
          '#howto/2',
          '#howto/3',
        ]) {
          await app.go(h);
          app.get('render()');
          expect(app.$('#crashReload')).toBe(null);
          expect(app.$('#view').innerHTML).not.toMatch(/NaN|Infinity|undefined|\[object/);
        }
      }
    };
    await look();
    app.get(profile);
    app.run(() => {
      const entry = { meal: 'l', name: 'x', key: '', q: 1, unit: '', ug: null };
      const n = [1800, 90, null, 50, null, null, null, null];
      for (let daysAgo = 400; daysAgo >= 0; daysAgo -= 2) {
        const date = addDays(today(), -daysAgo);
        saveBodyRecord(date, { kg: 80 + Math.sin(daysAgo), waist: 90 });
        state.log.push({ id: newId(), date, ...entry, n });
      }
      updateTarget();
    });
    await look();
    expect(app.errors).toEqual([]);
  });
});
