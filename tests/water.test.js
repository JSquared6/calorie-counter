// Water: the card on Today, its sheet, the chart on Progress, and what is saved.
import { describe, test, expect } from 'vitest';
import { sleep } from './harness.js';
import { ready } from './app-driver.js';

/** The words on the water card. */
const card = (a) => a.$('#waterOpen').textContent;
/** Code for the day so many days from today. */
const day = (n) => `addDays(today(), ${n})`;

describe('water', () => {
  test('one tap adds a glass, and Undo takes back only that one', async () => {
    const app = await ready();
    expect(card(app)).toMatch(/0 \/ 64 oz/);
    expect(app.$('#waterAdd').textContent).toBe('+ 8 oz');
    for (let i = 0; i < 3; i++) await app.tap('#waterAdd');
    expect(card(app)).toMatch(/24 \/ 64 oz/);
    expect(app.get('state.water.length')).toBe(1);
    expect(app.toast()).toMatch(/8 oz of water added/);
    await app.tap('#undo');
    expect(card(app)).toMatch(/16 \/ 64 oz/);
    expect(app.get('state.log.length')).toBe(0);
    expect(app.errors).toEqual([]);
  });
  test('eight glasses fill the ring', async () => {
    const app = await ready();
    for (let i = 0; i < 8; i++) await app.tap('#waterAdd');
    expect(card(app)).toMatch(/64 \/ 64 oz/);
    expect(app.$('.water-card .arc-value').dataset.dash).toBe('100.0');
  });
  test('metric starts at round metric numbers, and a changed unit keeps what was drunk', async () => {
    const app = await ready();
    await app.tap('#waterAdd');
    app.get("state.settings.units = 'metric'; render()");
    expect(card(app)).toMatch(/237 \/ 2,000 ml/);
    expect(app.$('#waterAdd').textContent).toBe('+ 250 ml');
  });
  test('the sheet: other sizes, the day’s total, the goal and the glass', async () => {
    const app = await ready();
    await app.tap('#waterOpen');
    await app.tap('[data-sip="16.9"]');
    expect(app.$('#sheet').open).toBe(false);
    expect(card(app)).toMatch(/16\.9 \/ 64 oz/);
    const exact = app.get('state.water[0].ml');
    await app.tap('#waterOpen');
    app.fill('#waterGoal', '80');
    app.fill('#glassSize', '10');
    await app.submit('#waterForm');
    expect(card(app)).toMatch(/16\.9 \/ 80 oz/);
    expect(app.$('#waterAdd').textContent).toBe('+ 10 oz');
    expect(app.get('state.water[0].ml')).toBe(exact);
    await app.tap('#waterOpen');
    app.fill('#waterTotal', '40');
    await app.submit('#waterForm');
    expect(card(app)).toMatch(/40 \/ 80 oz/);
    await app.tap('#waterOpen');
    app.fill('#waterTotal', '0');
    await app.submit('#waterForm');
    expect(app.get('state.water')).toEqual([]);
    expect(app.errors).toEqual([]);
  });
  test('a goal and a glass that weren’t touched stay unset, so they keep following the units', async () => {
    const app = await ready();
    await app.tap('#waterOpen');
    app.fill('#waterTotal', '40');
    await app.submit('#waterForm');
    expect(app.get('state.settings')).toMatchObject({ waterGoal: null, glass: null });
  });
  test('numbers that can’t be right are refused, and nothing changes', async () => {
    const app = await ready();
    await app.tap('#waterAdd');
    const before = app.snapshot();
    for (const [id, v, said] of [
      ['#waterTotal', '99999', /total/],
      ['#waterTotal', 'x', /total/],
      ['#waterGoal', '900', /goal between/],
      ['#waterGoal', '', /goal between/],
      ['#glassSize', '0', /glass can be/],
    ]) {
      await app.tap('#waterOpen');
      app.fill(id, v);
      await app.submit('#waterForm');
      expect(app.toast()).toMatch(said);
      expect(app.$('#sheet').open).toBe(true);
      app.get('closeSheet()');
    }
    expect(app.snapshot()).toEqual(before);
    app.get('setWater(today(), 19990); render()');
    await app.tap('#waterAdd');
    expect(app.toast()).toMatch(/a lot of water/);
    expect(app.get('waterOn(today())')).toBe(19990);
  });
  test('a past day has its own water', async () => {
    const app = await ready();
    await app.tap('#waterAdd');
    await app.go('#today/' + app.get(day(-1)));
    expect(card(app)).toMatch(/0 \/ 64 oz/);
    await app.tap('#waterAdd');
    await app.tap('#waterAdd');
    expect(app.get(`state.water.map(w => [w.date, formatVolume(w.ml)])`)).toEqual([
      [app.get(day(-1)), '16 oz'],
      [app.get('today()'), '8 oz'],
    ]);
  });
  test('searching for water offers a glass; the food list still answers', async () => {
    const app = await ready();
    await app.tap('#logButton');
    await app.tap('#trayFind');
    app.fill('#foodSearch', 'Water');
    expect(app.$('#foodList .pick-row')).toBeTruthy();
    await app.tap('#openWater');
    expect(app.get('formatVolume(waterOn(today()))')).toBe('8 oz');
    expect(app.get('state.log.length')).toBe(0);
    app.fill('#foodSearch', 'watermelon');
    expect(app.$('#openWater')).toBe(null);
    app.get('closeSheet()');
    expect(card(app)).toMatch(/8 \/ 64 oz/);
  });
  test('Progress shows it once there is some, by day and by week', async () => {
    const app = await ready();
    await app.go('#progress');
    expect(app.$('#waterBars')).toBe(null);
    app.get(`for (let i = 0; i < 20; i++) setWater(addDays(today(), -i), 1000 + i * 10)`);
    await app.go('#today');
    await app.go('#progress');
    expect(app.$('#waterBars').querySelectorAll('[data-bar]').length).toBe(20);
    expect(app.$('#view').textContent).toMatch(/Water, average day.*Goal 64 oz · 20 days logged/s);
    app
      .$('#waterBars')
      .dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(app.$('#waterBarText').textContent).toMatch(/^Today: 33\.8 oz/);
    await app.tap('#timeRange [data-choice="365"]');
    expect(app.$('#waterBars').querySelectorAll('[data-bar]').length).toBeGreaterThan(1);
    expect(app.errors).toEqual([]);
  });
  test('it can be turned off, and comes back with everything in it', async () => {
    const app = await ready();
    await app.tap('#waterAdd');
    await app.go('#you');
    const box = app.$('#waterSwitch');
    box.checked = false;
    box.dispatchEvent(new app.w.Event('change'));
    await app.go('#today');
    expect(app.$('.water-card')).toBe(null);
    await app.go('#progress');
    expect(app.$('#waterBars')).toBe(null);
    app.get('state.settings.water = true');
    await app.go('#today');
    expect(card(app)).toMatch(/8 \/ 64 oz/);
  });
  test('a backup carries it to another phone, and one from before water still restores', async () => {
    const a = await ready();
    await a.tap('#waterAdd');
    a.get('Object.assign(state.settings, { waterGoal: 2500, glass: 300 })');
    await a.go('#you');
    await a.tap('#exportData');
    await sleep(50);
    const text = await a.exported();
    const b = await ready();
    expect(await b.importText(text)).toBe('Backup restored');
    expect(b.get('state.water')).toEqual(a.get('state.water'));
    expect(b.get('[state.settings.waterGoal, state.settings.glass]')).toEqual([2500, 300]);
    const old = JSON.parse(text);
    old.schemaVersion = old.data.schemaVersion = 4;
    delete old.data.water;
    for (const k of ['water', 'waterGoalMl', 'glass']) delete old.data.settings[k];
    expect(await b.importText(JSON.stringify(old))).toBe('Backup restored');
    expect(b.get('state.water')).toEqual([]);
    expect(b.get('state.settings.water')).toBe(true);
    expect(b.$('#waterAdd')).toBeTruthy();
  });
  test('Clear food and water log clears both, also when there is only water, and Undo brings them back', async () => {
    const app = await ready();
    await app.tap('#waterAdd');
    await app.flush();
    const before = app.snapshot();
    await app.go('#you');
    await app.tap('#clearLog');
    await app.tap('#clearLog');
    await sleep(80);
    expect(app.get('state.water')).toEqual([]);
    await app.tap('#undo');
    await sleep(80);
    expect(app.snapshot()).toEqual(before);
  });
  test('damaged records are dropped, one total a day', async () => {
    const app = await ready();
    expect(
      app.run(() =>
        hydrate({
          schemaVersion: 5,
          water: [
            { date: '2026-02-01', ml: 500 },
            { date: '2026-01-01', ml: 1 },
            { date: '2026-02-01', ml: 700 },
            { date: 'x', ml: 5 },
            { date: '2026-03-01', ml: -5 },
            { date: '2026-03-02', ml: '9' },
            { date: '2026-03-03', ml: 0 },
            null,
          ],
          settings: { glass: 1e9, waterGoal: 'a', water: 'no' },
        }),
      ),
    ).toMatchObject({
      water: [
        { date: '2026-01-01', ml: 1 },
        { date: '2026-02-01', ml: 700 },
      ],
      settings: { glass: null, waterGoal: null, water: true },
    });
  });
});
