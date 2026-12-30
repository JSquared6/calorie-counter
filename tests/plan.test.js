// Targets, the learned burn and the weekly check-in.
import { describe, expect, test } from 'vitest';
import { sleep } from './harness.js';
import { profile, ready } from './app-driver.js';

describe('the plan', () => {
  const plan = (app, p, kg) =>
    app.get(
      `planFor(Object.assign({}, state.profile, ${JSON.stringify({ born: new Date().getFullYear() - 36, cm: 170, activity: 'light', goal: 'lose', pace: 0.5, ...p })}), ${kg})`,
    );
  test('regression (found by the Monte Carlo): someone at a low healthy weight, or under 18, is never held below what they burn, whatever the goal', async () => {
    const app = await ready();
    const at = (p, kg, near) =>
      app.get(
        `planFor(Object.assign({}, state.profile, ${JSON.stringify({ born: new Date().getFullYear() - 36, cm: 170, activity: 'light', pace: 0.5, burn: 2050, ...p })}), ${kg}, { burn: 2050, currentKcal: ${near} })`,
      ).kcal;
    for (const goal of ['keep', 'gain', 'lose']) {
      expect(at({ goal }, 52, 1500)).toBeGreaterThanOrEqual(2050);
      expect(at({ goal, born: new Date().getFullYear() - 16 }, 70, 1500)).toBeGreaterThanOrEqual(
        2050,
      );
    }
    expect(at({ goal: 'keep' }, 70, 1500)).toBe(1750); // everyone else still moves in steps
  });
  test('Mifflin-St Jeor by hand: 80 kg, 170 cm, 36, male, light = 2,320', async () => {
    const app = await ready();
    expect(plan(app, { sex: 'M', goal: 'keep' }, 80).kcal).toBe(2320); // (800 + 1062.5 − 180 + 5) × 1.375 = 2320.3
  });
  test('never below the floor, never a deficit under 18 or at a low weight, never more than 750 off', async () => {
    const app = await ready();
    expect(
      plan(app, { sex: 'F', cm: 150, pace: 0.75, activity: 'sit' }, 48).kcal,
    ).toBeGreaterThanOrEqual(1200);
    const teen = plan(app, { sex: 'M', born: new Date().getFullYear() - 15 }, 80);
    expect(teen.goal).toBe('keep');
    expect(teen.kcal).toBe(teen.burn);
    expect(plan(app, { sex: 'F' }, 52).goal).toBe('keep');
    const big = plan(app, { sex: 'M', pace: 0.75 }, 200);
    expect(big.burn - big.kcal).toBeLessThanOrEqual(760);
  });
  test('a goal weight below the healthy range is refused', async () => {
    const app = await ready();
    app.get(`${profile} saveBodyRecord(today(), { kg: 70 }); go('#you')`);
    await sleep(20);
    await app.tap('#yGoal');
    await app.tap('#gGoal [data-v="lose"]');
    app.fill('#gKg', '100');
    await app.submit('#ySheet');
    expect(app.toast()).toMatch(/below the healthy range/);
    expect(app.get('state.profile.goalKg')).toBe(null);
  });
  test('your own target stays when the profile changes; a suggested one moves', async () => {
    const app = await ready();
    app.get(`${profile} saveBodyRecord(today(), { kg: 76 }); updateTarget()`);
    const a = app.get('targetOn(today()).kcal');
    app.get("state.profile.activity = 'very'; updateTarget()");
    expect(app.get('targetOn(today()).kcal')).toBeGreaterThan(a);
    app.get(
      "setTarget({ kcal: 1900, p: 100, c: 200, f: 60 }, 'own'); state.profile.activity = 'sit'; updateTarget()",
    );
    expect(app.get('targetOn(today()).kcal')).toBe(1900);
    expect(app.get('checkinOffer()')).toBe(null);
  });
  const month = (eat, perWeek) =>
    `${profile} setTarget({ kcal: 1600, p: 130, c: 150, f: 50 }, 'plan'); state.targets[0].date = addDays(today(), -40); for (let i = 28; i >= 0; i--) { const d = addDays(today(), -i); if (i) state.log.push({ id: newId(), date: d, meal: 'b', name: 'x', key: '', q: 1, unit: '', ug: null, n: [${eat}, 0, 0, 0, 0, 0, 0, 0] }); state.body.push({ ...Object.fromEntries(['fat', ...Object.keys(BODY_SIZES)].map(k => [k, null])), id: newId(), date: d, kg: 80 + ${perWeek} / 7 * (28 - i) }); }`;
  test('burn from the log: eating 2,000 and losing 0.5 kg a week means about 2,550', async () => {
    const app = await ready();
    app.get(month(2000, -0.5));
    expect(app.get('learnBurn()')).toMatchObject({ isReady: true });
    expect(Math.abs(app.get('learnBurn().estimate') - 2550)).toBeLessThanOrEqual(10);
  });
  test('check-in: offered, declined, quiet for a week; accepted, it changes the target', async () => {
    const app = await ready();
    app.get(month(2000, -0.5) + 'render()');
    expect(app.$('#ciGo')).toBeTruthy();
    await app.tap('#ciGo');
    await app.tap('#ciNo');
    expect(app.get('targetOn(today()).kcal')).toBe(1600);
    expect(app.get('checkinOffer()')).toBe(null);
    app.get('state.settings.checkin = addDays(today(), -7); openCheckin()');
    await app.tap('#ciYes');
    expect(app.$('#moment').hidden).toBe(false);
    expect(app.$('#moment').textContent).toMatch(/New target/);
    expect(app.get('targetOn(today())')).toMatchObject({ by: 'checkin' });
    expect(app.get('state.profile.burn')).toBeLessThan(2550);
    expect(app.get('targetOn(today()).kcal - 1600')).toBeLessThanOrEqual(300);
    expect(app.get('targetOn(addDays(today(), -1)).kcal')).toBe(1600);
  });
  test('regression (found by the Monte Carlo): reaching the goal weight settles on keeping it, in steps', async () => {
    const app = await ready();
    app.get(month(1500, -0.5) + 'state.profile.goalKg = 79;');
    const o = app.get('checkinOffer()');
    expect(o.next).toMatchObject({ reached: true, goal: 'keep' });
    expect(o.next.kcal - o.current.kcal).toBeLessThanOrEqual(250);
    app.get('acceptCheckin(checkinOffer())');
    expect(app.get('state.profile')).toMatchObject({ goal: 'keep', goalKg: null });
  });
  test('the check-in says why the target sits below what they burn', async () => {
    const app = await ready();
    app.get(month(2000, -0.5) + 'openCheckin()');
    const t = app.$('#sheet').textContent;
    expect(t).toMatch(/below that on purpose/);
    expect(t).toMatch(/brings your weight down/);
    const w = (burn, kcal, goal) =>
      app.get(`explainGap(${burn}, { kcal: ${kcal}, goal: '${goal}' })`);
    expect(w(2500, 2000, 'lose')).toMatch(/500 below.* 1 lb a week/);
    expect(w(2500, 2800, 'gain')).toMatch(/300 above/);
    expect(w(2000, 2000, 'keep')).toMatch(/matches/);
    expect(w(1500, 1500, 'lose')).toMatch(/as low as/);
  });
  test('regression (found by the first score): no check-in from old numbers after days without logging', async () => {
    const app = await ready();
    app.get(month(2000, -0.5));
    expect(app.get('!!checkinOffer()')).toBe(true);
    app.get('state.log = state.log.filter(e => e.date < addDays(today(), -9))');
    expect(app.get('learnBurn().isReady')).toBe(true);
    expect(app.get('checkinOffer()')).toBe(null);
    await app.go('#progress');
    expect(app.$('#view').textContent).toMatch(/few more days of logging/);
    app.get('state.log = []; state.body = []; state.targets = [];' + month(2000, -0.5));
    app.get('state.body = state.body.filter(b => b.date < addDays(today(), -12))');
    expect(app.get('checkinOffer()')).toBe(null);
  });
  test('half-logged days are left out of the average', async () => {
    const app = await ready();
    app.get(month(2000, 0) + 'state.log.find(e => e.date === addDays(today(), -3)).n[0] = 300;');
    expect(app.get('learnBurn().eaten')).toBe(2000);
  });
});
