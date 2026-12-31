// Targets, the learned burn and the weekly check-in.
import { describe, expect, test } from 'vitest';
import { sleep } from './harness.js';
import { logMonth, profile, ready } from './app-driver.js';

describe('the plan', () => {
  const THIS_YEAR = new Date().getFullYear();
  const person = { born: THIS_YEAR - 36, cm: 170, activity: 'light', goal: 'lose', pace: 0.5 };
  /** The plan for someone like `person`, apart from what `details` says. */
  const plan = (app, details, kg, options) =>
    app.run(
      (given, weight, more) => planFor({ ...state.profile, ...given }, weight, more),
      { ...person, ...details },
      kg,
      options ?? {},
    );
  test('regression (found by the Monte Carlo): someone at a low healthy weight, or under 18, is never held below what they burn, whatever the goal', async () => {
    const app = await ready();
    /** The calories of the plan for a person who burns 2,050 a day. */
    const at = (details, kg, currentKcal) =>
      plan(app, { burn: 2050, ...details }, kg, { burn: 2050, currentKcal }).kcal;
    for (const goal of ['keep', 'gain', 'lose']) {
      expect(at({ goal }, 52, 1500)).toBeGreaterThanOrEqual(2050);
      expect(at({ goal, born: THIS_YEAR - 16 }, 70, 1500)).toBeGreaterThanOrEqual(2050);
    }
    expect(at({ goal: 'keep' }, 70, 1500)).toBe(1750); // everyone else still moves in steps
  });
  test('Mifflin-St Jeor by hand: 80 kg, 170 cm, 36, male, light = 2,320', async () => {
    const app = await ready();
    expect(plan(app, { sex: 'M', goal: 'keep' }, 80).kcal).toBe(2320); // (800 + 1062.5 − 180 + 5) × 1.375 = 2320.3
  });
  test('without a sex the burn is the midpoint of the two', async () => {
    const app = await ready();
    expect(plan(app, { sex: '', goal: 'keep' }, 80).burn).toBe(2210); // (800 + 1062.5 − 180 − 78) × 1.375 = 2206.2
  });
  test('no burn is guessed while the weight, the height or the birth year is unknown', async () => {
    const app = await ready();
    /** The burn of someone about whom one thing isn’t known. */
    const burn = (details, kg = 80) =>
      app.run(
        (given, weight) => dailyBurn({ ...state.profile, ...given }, weight),
        { ...person, ...details },
        kg,
      );
    expect(burn({})).toBeGreaterThan(2000);
    expect([burn({}, null), burn({ cm: null }), burn({ born: null })]).toEqual([null, null, null]);
    expect(burn({ cm: null, born: null, burn: 2345 }, null)).toBe(2345); // learned from the log, so it needs none of them
  });
  test('protein is never more than 35% of the calories', async () => {
    const app = await ready();
    const { kcal, p } = plan(
      app,
      { sex: 'F', cm: 175, born: THIS_YEAR - 60, activity: 'sit', pace: 1 },
      80,
    );
    expect(80 * 1.8).toBeGreaterThan((kcal * 0.35) / 4);
    expect(p).toBe(Math.round((kcal * 0.35) / 4 / 5) * 5);
  });
  test('at the goal weight or past it, the plan keeps it there', async () => {
    const app = await ready();
    /** The goal that is planned for, with 80 kg as the goal weight. */
    const goalAt = (goal, kg) => plan(app, { sex: 'M', goal, goalKg: 80 }, kg).goal;
    expect([81, 80, 79].map((kg) => goalAt('lose', kg))).toEqual(['lose', 'keep', 'keep']);
    expect([79, 80, 81].map((kg) => goalAt('gain', kg))).toEqual(['gain', 'keep', 'keep']);
  });
  test('how active a week is moves the burn by the usual factors', async () => {
    const app = await ready();
    /** The burn of someone whose body burns 1,687.5 a day at rest. */
    const burn = (activity) => plan(app, { sex: 'M', activity }, 80).burn;
    expect(['sit', 'light', 'mod', 'very'].map(burn)).toEqual([2030, 2320, 2620, 2910]);
  });
  test('the safety for under 18s ends in the year someone turns 18', async () => {
    const app = await ready();
    /** The goal that is planned for at an age. */
    const goalAt = (age) => plan(app, { sex: 'M', born: THIS_YEAR - age }, 80).goal;
    expect([17, 18].map(goalAt)).toEqual(['keep', 'lose']);
  });
  test('the macros: 1.8 g of protein for each kg, 30% of the calories from fat, carbs for the rest', async () => {
    const app = await ready();
    const { kcal, p, c, f } = plan(app, { sex: 'M', goal: 'keep' }, 70);
    expect(kcal).toBe(2180); // (700 + 1062.5 − 180 + 5) × 1.375 = 2182.8
    expect(p).toBe(125); // 70 × 1.8 = 126, in steps of 5
    expect(f).toBe(73); // 2180 × 0.3 ÷ 9 = 72.7
    expect(Math.abs(p * 4 + c * 4 + f * 9 - kcal)).toBeLessThanOrEqual(20);
  });
  test('protein goes by a frame-sized weight, so it stays sensible at higher weights', async () => {
    const app = await ready();
    const { p } = plan(app, { sex: 'M', goal: 'keep' }, 150);
    expect(p).toBe(140); // a BMI of 27 at 170 cm is 78 kg, and 78 × 1.8 = 140. By full weight it would be 270
  });
  test('gaining is never planned at more than 400 above the burn', async () => {
    const app = await ready();
    const fast = plan(app, { sex: 'M', goal: 'gain', pace: 1 }, 80);
    expect(fast.kcal - fast.burn).toBe(400);
  });
  test('never below the floor, never a deficit under 18 or at a low weight, never more than 750 off', async () => {
    const app = await ready();
    expect(
      plan(app, { sex: 'F', cm: 150, pace: 0.75, activity: 'sit' }, 48).kcal,
    ).toBeGreaterThanOrEqual(1200);
    const teen = plan(app, { sex: 'M', born: THIS_YEAR - 15 }, 80);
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
    await app.tap('#openGoal');
    await app.tap('#goalChoice [data-choice="lose"]');
    app.fill('#goalWeight', '100');
    await app.submit('#profileForm');
    expect(app.toast()).toMatch(/below the healthy range/);
    expect(app.get('state.profile.goalKg')).toBe(null);
  });
  test('a goal starts at its usual pace, can’t go faster than its fastest, and keeps a pace of its own', async () => {
    const app = await ready();
    const paces = app.run(() =>
      ['lose', 'gain'].map((goal) => pacesFor(goal).map(([pace]) => pace)),
    );
    expect(paces).toEqual([
      [0.25, 0.5, 0.75],
      [0.25, 0.5],
    ]);
    /** The pace that is shown for a goal to someone who has this one. */
    const shown = (own, goal) =>
      app.run(
        (given, asked) => {
          Object.assign(state.profile, given);
          return paceToShow(asked);
        },
        own,
        goal,
      );
    expect(shown({ goal: 'lose', pace: 0.75 }, 'lose')).toBe(0.75);
    expect(shown({ goal: 'lose', pace: 0.75 }, 'gain')).toBe(0.25);
    expect(shown({ goal: 'gain', pace: 0.25 }, 'lose')).toBe(0.5);
    expect(shown({ goal: 'gain', pace: 0.75 }, 'gain')).toBe(0.5);
  });
  test('a goal weight lies on the side of the goal, and within what a body can weigh', async () => {
    const app = await ready();
    app.get(`${profile} saveBodyRecord(today(), { kg: 76 })`);
    /** What is wrong with a goal weight, or `''`. */
    const problem = (goal, goalKg) =>
      app.run((given) => saveGoal({ pace: 0.5, ...given }), { goal, goalKg });
    expect(problem('lose', 75)).toBe('');
    expect(problem('lose', 76)).toMatch(/below your weight now/);
    expect(problem('gain', 77)).toBe('');
    expect(problem('gain', 76)).toMatch(/above your weight now/);
    expect(problem('gain', 401)).toMatch(/Check your goal weight/);
    expect(problem('lose', null)).toBe('');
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
  test('burn from the log: eating 2,000 and losing 0.5 kg a week means about 2,550', async () => {
    const app = await ready();
    logMonth(app, { kcal: 2000, kgPerWeek: -0.5 });
    expect(app.get('learnBurn()')).toMatchObject({ isReady: true });
    expect(Math.abs(app.get('learnBurn().estimate') - 2550)).toBeLessThanOrEqual(10);
  });
  test('two weeks of food count for half as much as four', async () => {
    const app = await ready();
    logMonth(app, { kcal: 2000, kgPerWeek: -0.5 });
    const before = app.get('dailyBurn(state.profile, trendKg())');
    app.get('state.log = state.log.filter((entry) => entry.date >= addDays(today(), -14))');
    const { dayCount, estimate } = app.get('learnBurn()');
    expect(dayCount).toBe(14);
    expect(Math.abs(estimate - (before + 2550) / 2)).toBeLessThanOrEqual(10);
  });
  test('nothing is learned from under 14 full days, from too few weigh-ins, or from numbers that can’t be right', async () => {
    const app = await ready();
    logMonth(app, { kcal: 2000, kgPerWeek: -0.5 });
    /** What is learned from only the last so many days of food and weigh-ins. */
    const learned = (days, weighIns) =>
      app.run(
        (foodDays, bodyDays) => {
          const { log, body } = state;
          state.log = log.filter((entry) => entry.date >= addDays(today(), -foodDays));
          state.body = body.slice(-bodyDays);
          const burn = learnBurn();
          Object.assign(state, { log, body });
          return burn;
        },
        days,
        weighIns,
      );
    expect(learned(13, 28)).toEqual({ isReady: false, dayCount: 13, weighInCount: 28 });
    expect(learned(14, 28)).toMatchObject({ isReady: true, dayCount: 14, weighInCount: 28 });
    expect(learned(28, 2)).toEqual({ isReady: false, dayCount: 28, weighInCount: 2 });
    app.get('for (const entry of state.log) entry.n[0] = 300');
    expect(app.get('learnBurn()')).toMatchObject({ isReady: false, isOdd: true });
    expect(app.get('checkinOffer()')).toBe(null);
  });
  test('check-in: offered, declined, quiet for a week; accepted, it changes the target', async () => {
    const app = await ready();
    logMonth(app, { kcal: 2000, kgPerWeek: -0.5 });
    app.get('render()');
    expect(app.$('#openCheckin')).toBeTruthy();
    await app.tap('#openCheckin');
    await app.tap('#checkinKeep');
    expect(app.get('targetOn(today()).kcal')).toBe(1600);
    expect(app.get('checkinOffer()')).toBe(null);
    app.get('state.settings.checkin = addDays(today(), -7); openCheckin()');
    await app.tap('#checkinAccept');
    expect(app.$('#moment').hidden).toBe(false);
    expect(app.$('#moment').textContent).toMatch(/New target/);
    expect(app.get('targetOn(today())')).toMatchObject({ by: 'checkin' });
    expect(app.get('state.profile.burn')).toBeLessThan(2550);
    expect(app.get('targetOn(today()).kcal - 1600')).toBeLessThanOrEqual(300);
    expect(app.get('targetOn(addDays(today(), -1)).kcal')).toBe(1600);
  });
  test('regression (found by the Monte Carlo): reaching the goal weight settles on keeping it, in steps', async () => {
    const app = await ready();
    logMonth(app, { kcal: 1500, kgPerWeek: -0.5 });
    app.get('state.profile.goalKg = 79;');
    const o = app.get('checkinOffer()');
    expect(o.next).toMatchObject({ reached: true, goal: 'keep' });
    expect(o.next.kcal - o.current.kcal).toBeLessThanOrEqual(250);
    app.get('acceptCheckin(checkinOffer())');
    expect(app.get('state.profile')).toMatchObject({ goal: 'keep', goalKg: null });
  });
  test('the check-in says why the target sits below what they burn', async () => {
    const app = await ready();
    logMonth(app, { kcal: 2000, kgPerWeek: -0.5 });
    app.get('openCheckin()');
    const t = app.$('#sheet').textContent;
    expect(t).toMatch(/below that on purpose/);
    expect(t).toMatch(/brings your weight down/);
    /** How the app explains the gap between a target and the burn. */
    const w = (burn, kcal, goal) =>
      app.get(`explainGap(${burn}, { kcal: ${kcal}, goal: '${goal}' })`);
    expect(w(2500, 2000, 'lose')).toMatch(/500 below.* 1 lb a week/);
    expect(w(2500, 2800, 'gain')).toMatch(/300 above/);
    expect(w(2000, 2000, 'keep')).toMatch(/matches/);
    expect(w(1500, 1500, 'lose')).toMatch(/as low as/);
  });
  test('regression (found by the first score): no check-in from old numbers after days without logging', async () => {
    const app = await ready();
    logMonth(app, { kcal: 2000, kgPerWeek: -0.5 });
    expect(app.get('!!checkinOffer()')).toBe(true);
    app.get('state.log = state.log.filter(e => e.date < addDays(today(), -9))');
    expect(app.get('learnBurn().isReady')).toBe(true);
    expect(app.get('checkinOffer()')).toBe(null);
    await app.go('#progress');
    expect(app.$('#view').textContent).toMatch(/few more days of logging/);
    app.get('state.log = []; state.body = []; state.targets = []');
    logMonth(app, { kcal: 2000, kgPerWeek: -0.5 });
    app.get('state.body = state.body.filter(b => b.date < addDays(today(), -12))');
    expect(app.get('checkinOffer()')).toBe(null);
  });
  test('a check-in needs 8 full days in the last two weeks, 3 in the last one, and a weigh-in within 10 days', async () => {
    const app = await ready();
    logMonth(app, { kcal: 2000, kgPerWeek: -0.5 });
    /** True when it still counts as recent after the food of these days, or the last weigh-ins, were never logged. */
    const isFresh = (daysWithoutFood, daysWithoutWeighIn = 0) =>
      app.run(
        (missing, noWeighIn) => {
          const { log, body } = state;
          const gone = new Set(missing.map((daysAgo) => addDays(today(), -daysAgo)));
          state.log = log.filter(({ date }) => !gone.has(date));
          state.body = body.filter(({ date }) => date <= addDays(today(), -noWeighIn));
          const burn = learnBurn();
          Object.assign(state, { log, body });
          return burn.isFresh;
        },
        daysWithoutFood,
        daysWithoutWeighIn,
      );
    expect(isFresh([])).toBe(true);
    expect(isFresh([1, 2, 3, 4])).toBe(true); // 3 left in the last week, 10 in two
    expect(isFresh([1, 2, 3, 4, 5])).toBe(false);
    expect(isFresh([1, 2, 3, 4, 8, 9])).toBe(true); // 8 left in two weeks
    expect(isFresh([1, 2, 3, 4, 8, 9, 10])).toBe(false);
    expect(isFresh([], 10)).toBe(true);
    expect(isFresh([], 11)).toBe(false);
  });
  test('no check-in for a change too small to matter: under 50 calories', async () => {
    const app = await ready();
    logMonth(app, { kcal: 2000, kgPerWeek: -0.5 });
    // where the month points, however far the present target is from it
    const next = app.run(() => {
      const burn = dailyBurn(state.profile, trendKg()) + MAX_CHECKIN_STEP_KCAL;
      return planFor(state.profile, trendKg(), { burn: Math.min(burn, learnBurn().estimate) }).kcal;
    });
    /** True when the app offers a check-in to someone with this target. */
    const offerAt = (kcal) => {
      app.run((value) => {
        state.targets[0].kcal = value;
      }, kcal);
      return app.get('Boolean(checkinOffer())');
    };
    expect(offerAt(next - 40)).toBe(false);
    expect(offerAt(next + 40)).toBe(false);
    expect(offerAt(next - 50)).toBe(true);
  });
  test('half-logged days are left out of the average', async () => {
    const app = await ready();
    logMonth(app, { kcal: 2000, kgPerWeek: 0 });
    app.get('state.log.find(e => e.date === addDays(today(), -3)).n[0] = 300;');
    expect(app.get('learnBurn().eaten')).toBe(2000);
  });
});
