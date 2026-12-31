// The first opening: the setup steps, the goal, and the walkthrough.
import { describe, expect, test } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { sleep } from './harness.js';
import { profile, ready, start } from './app-driver.js';

describe('first run', () => {
  test('welcome steps build a profile, a first weigh-in, measurements and a target', async () => {
    const app = await start();
    expect(app.w.location.hash).toBe('#welcome');
    await app.submit('#setupForm');
    await sleep(20);
    expect(app.$('#goalChoice [aria-pressed=true]')).toBe(null);
    await app.submit('#setupForm');
    expect(app.toast()).toMatch(/Choose one/);
    await app.tap('#goalChoice [data-choice="lose"]');
    await app.submit('#setupForm');
    await sleep(20);
    app.fill('#personName', 'Sam');
    await app.tap('#sexChoice [data-choice="F"]');
    app.fill('#birthYear', String(new Date().getFullYear() - 36));
    app.fill('#heightFeet', '5');
    app.fill('#heightInches', '6');
    app.fill('#weightNow', '168');
    await app.submit('#setupForm');
    await sleep(20);
    app.fill('#goalWeight', '150');
    expect(app.$('#goalHint').textContent).toMatch(
      /calories a day, down around 0\.8 lb a week\. That’s 150 lb in about 2\d weeks/,
    );
    await app.submit('#setupForm');
    await sleep(20);
    app.fill('#size_waist', '34');
    await app.submit('#setupForm');
    await sleep(20);
    await app.submit('#setupForm');
    await sleep(20);
    expect(app.w.location.hash).toBe('#howto/1');
    for (let i = 0; i < 3; i++) {
      await app.tap('#guideNext');
      await sleep(20);
    }
    expect(app.w.location.hash).toBe('#today');
    const s = app.snapshot();
    expect(s.profile).toMatchObject({ name: 'Sam', sex: 'F', goal: 'lose' });
    expect(s.body).toHaveLength(1);
    expect(s.body[0].kg).toBeCloseTo(76.2, 1);
    expect(s.body[0].waist).toBeCloseTo(86.36, 2);
    expect(s.targets).toHaveLength(1);
    expect(s.targets[0].kcal).toBeGreaterThan(1400);
    expect(s.targets[0].kcal).toBeLessThan(1800);
    expect(app.errors).toEqual([]);
  });
  test('it can be skipped, and does not come back', async () => {
    const idb = new IDBFactory();
    const a = await start({ idb });
    await a.tap('#setupSkip');
    await sleep(20);
    await a.tap('#guideSkip');
    await sleep(20);
    await a.flush();
    expect(a.w.location.hash).toBe('#today');
    const b = await start({ idb, ls: a.lsDump() });
    expect(b.w.location.hash).toBe('#today');
  });
  /** Options that make the browser look like a certain phone. */
  const phone = (ua) => ({
    before: (w) =>
      Object.defineProperty(w.navigator, 'userAgent', { configurable: true, value: ua }),
  });
  test('on a phone the home screen steps come before setup, for the right phone, and can be passed', async () => {
    for (const [ua, re, not] of [
      [
        'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)',
        /Safari.*Share.*Add to Home Screen.*Open as Web App.*separate from Safari/,
        /Samsung/,
      ],
      [
        'Mozilla/5.0 (Linux; Android 16) Chrome/140',
        /Chrome.*Add to Home screen.*Install.*Samsung Internet/,
        /Safari/,
      ],
    ]) {
      const app = await start(phone(ua));
      await app.submit('#setupForm');
      expect(app.w.location.hash).toBe('#welcome');
      /** The words of the install steps. */
      const t = () => app.$('#installSteps').textContent;
      expect(t()).toMatch(re);
      expect(t()).not.toMatch(not);
      await app.tap('#installPhone [aria-pressed=false]');
      expect(t()).toMatch(not);
      await app.tap('#installDone');
      await sleep(20);
      expect(app.w.location.hash).toBe('#welcome/1');
      expect(app.errors).toEqual([]);
    }
  });
  test('opened from the home screen, setup starts at once; the steps and the walkthrough can be read again under You', async () => {
    const app = await start({
      before: (w) => {
        phone('iPhone').before(w);
        w.navigator.standalone = true;
      },
    });
    await app.submit('#setupForm');
    await sleep(20);
    expect(app.w.location.hash).toBe('#welcome/1');
    const b = await ready(phone('Android'));
    await b.go('#you');
    await b.tap('#openInstallSteps');
    expect(b.$('#installSteps').textContent).toMatch(/Install/);
    expect(b.$('#installDone')).toBe(null);
    b.get('closeSheet()');
    await b.tap('#openGuide');
    await sleep(20);
    expect(b.w.location.hash).toBe('#howto/1');
    await b.tap('#guideSkip');
    await sleep(20);
    expect(b.w.location.hash).toBe('#you');
    expect(b.$('#moment').hidden).toBe(true);
  });
  test('missing or impossible answers get a plain message and save nothing', async () => {
    const app = await start({ hash: '#welcome/2' });
    await app.submit('#setupForm');
    expect(app.toast()).toMatch(/birth year, height and weight/);
    app.fill('#birthYear', String(new Date().getFullYear() - 5));
    await app.submit('#setupForm');
    expect(app.toast()).toMatch(/13 and up/);
    app.fill('#birthYear', '1990');
    app.fill('#heightFeet', '50');
    app.fill('#weightNow', '168');
    await app.submit('#setupForm');
    expect(app.toast()).toMatch(/height/);
    expect(app.get('state.body.length')).toBe(0);
    expect(app.get('state.profile.born')).toBe(null);
  });
});

describe('lose, maintain or gain', () => {
  /** Goes through setup up to the pace, for a goal. */
  const upTo = async (app, goal) => {
    await app.submit('#setupForm');
    await sleep(20);
    await app.tap(`#goalChoice [data-choice="${goal}"]`);
    await app.submit('#setupForm');
    await sleep(20);
    app.fill('#birthYear', String(new Date().getFullYear() - 36));
    app.fill('#heightFeet', '5');
    app.fill('#heightInches', '6');
    app.fill('#weightNow', '168');
    await app.submit('#setupForm');
    await sleep(20);
  };
  /** Goes through the last two pages of setup. */
  const last = async (app) => {
    await app.submit('#setupForm');
    await sleep(20);
    await app.submit('#setupForm');
    await sleep(20);
  };
  test('maintaining has no pace step, and the target is what they burn', async () => {
    const app = await start();
    await upTo(app, 'keep');
    expect(app.w.location.hash).toBe('#welcome/4');
    expect(app.$('.dots').getAttribute('aria-label')).toBe('Step 3 of 4');
    await last(app);
    expect(app.get('state.profile')).toMatchObject({ goal: 'keep', goalSet: true, goalKg: null });
    expect(app.get('state.targets[0].kcal')).toBe(
      app.get('planFor(state.profile, trendKg()).burn'),
    );
    expect(app.errors).toEqual([]);
  });
  test('gaining starts gentle, offers no faster pace, and the target is above what they burn', async () => {
    const app = await start();
    await upTo(app, 'gain');
    expect(app.w.location.hash).toBe('#welcome/3');
    expect(app.$('#goalPace [data-choice="0.75"]')).toBe(null);
    expect(app.$('#goalPace [aria-pressed=true]').dataset.choice).toBe('0.25');
    expect(app.$('#goalHint').textContent).toMatch(/up around 0\.4 lb a week/);
    app.fill('#goalWeight', '150');
    await app.submit('#setupForm');
    expect(app.toast()).toMatch(/above your weight/);
    app.fill('#goalWeight', '');
    await app.submit('#setupForm');
    await sleep(20);
    await last(app);
    expect(app.get('state.targets[0].kcal')).toBeGreaterThan(
      app.get('planFor(state.profile, trendKg()).burn'),
    );
  });
  test('changing direction under You moves the target and drops the old goal weight; a typed target stays, and says so', async () => {
    const app = await ready();
    app.get(
      `${profile} state.profile.goalSet = true; state.profile.goalKg = 70; saveBodyRecord(today(), { kg: 76 }); updateTarget()`,
    );
    await app.go('#you');
    await app.tap('#openGoal');
    expect(app.$('#goalPace').style.getPropertyValue('--choice-count')).toBe('3');
    await app.tap('#goalChoice [data-choice="keep"]');
    expect(app.$('#goalPace')).toBe(null);
    expect(app.$('#goalHint').textContent).toMatch(/the same as you burn/);
    await app.submit('#profileForm');
    await sleep(10);
    expect(app.toast()).toMatch(/target is now/);
    expect(app.get('state.profile')).toMatchObject({ goal: 'keep', goalKg: null });
    expect(app.$('#openGoal').textContent).toMatch(/Maintain weight/);
    app.get("setTarget({ kcal: 1900, p: 100, c: 200, f: 60 }, 'own')");
    await app.tap('#openGoal');
    await app.tap('#goalChoice [data-choice="gain"]');
    await app.submit('#profileForm');
    expect(app.toast()).toMatch(/own target of 1,900 stays/);
  });
  test('someone who skipped setup is asked once About you is filled in, and is never put on a deficit unasked', async () => {
    const app = await ready();
    await app.go('#you');
    expect(app.$('#openGoal').textContent).toMatch(/Not set/);
    app.get('saveBodyRecord(today(), { kg: 76 })');
    await app.tap('#openAbout');
    app.fill('#birthYear', '1990');
    app.fill('#heightFeet', '5');
    app.fill('#heightInches', '6');
    await app.submit('#profileForm');
    await sleep(10);
    expect(app.$('#sheet').textContent).toMatch(/What would you like to do/);
    const p = app.get('planFor(state.profile, trendKg())');
    expect(p.kcal).toBe(p.burn);
    await app.tap('#goalChoice [data-choice="lose"]');
    await app.submit('#profileForm');
    expect(app.get('targetOn(today()).kcal')).toBeLessThan(p.burn);
  });
  test('regression (found in review): an old record that never chose starts at maintaining; one that chose keeps it', async () => {
    const app = await ready();
    /** The profile that version 2 of the data becomes. */
    const h = (p, t = []) =>
      app.get(`hydrate(${JSON.stringify({ schemaVersion: 2, profile: p, targets: t })}).profile`);
    expect(h({ goal: 'lose', pace: 0.5 })).toMatchObject({ goal: 'keep', goalSet: false });
    expect(h({ goal: 'gain' })).toMatchObject({ goal: 'gain', goalSet: true });
    expect(h({ goal: 'lose', goalKg: 70 })).toMatchObject({
      goal: 'lose',
      goalKg: 70,
      goalSet: true,
    });
    expect(h({ goal: 'lose' }, [{ date: '2026-12-01', kcal: 1600, by: 'plan' }])).toMatchObject({
      goal: 'lose',
      goalSet: false,
    });
    expect(app.get("hydrate({ schemaVersion: 2, profile: 'x' }).profile.goal")).toBe('keep');
  });
  test('regression (found in review): losing never promises a loss when the lowest target is what they burn', async () => {
    const app = await ready();
    app.get(
      "Object.assign(state.profile, { sex: 'M', born: new Date().getFullYear() - 75, cm: 160, activity: 'sit' }); saveBodyRecord(today(), { kg: 52 })",
    );
    expect(
      app.get(
        'planFor({ ...state.profile, goal: "lose" }, 52).kcal >= dailyBurn(state.profile, 52)',
      ),
    ).toBe(true);
    expect(app.get("describeGoal('lose', 0.5, 50)")).toMatch(/may not go down/);
  });
  test('regression (found in review): going back into setup moves the target with the answer', async () => {
    const app = await ready();
    app.get(
      `${profile} state.profile.goalSet = true; saveBodyRecord(today(), { kg: 76 }); updateTarget()`,
    );
    await app.go('#welcome/1');
    await app.tap('#goalChoice [data-choice="keep"]');
    await app.submit('#setupForm');
    expect(app.get('targetOn(today()).kcal')).toBe(
      app.get('planFor(state.profile, trendKg()).burn'),
    );
  });
  test('regression (found by the soak test): a sheet that has closed but is not yet emptied answers nothing, so it can’t read the next screen’s fields', async () => {
    const app = await ready();
    app.get("Object.assign(state.profile, { goal: 'lose', goalSet: true }); openGoal()");
    await app.tap('#sheet [data-choice="keep"]');
    const before = app.snapshot();
    app.$('#sheet').removeAttribute('open');
    app.get("location.hash = '#welcome/1'");
    await sleep(20);
    app.get('render()'); // a real browser says "closed" a moment after closing
    app.get(
      "$('#sheet form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))",
    );
    expect(app.errors).toEqual([]);
    expect(app.snapshot()).toEqual(before);
  });
  test('people set up on an earlier version are asked once, after what’s new; closing it keeps their plan', async () => {
    const idb = new IDBFactory();
    const a = await ready({ idb });
    a.get(
      `${profile} saveBodyRecord(today(), { kg: 76 }); updateTarget(); delete state.profile.goalSet; state.schemaVersion = 2; state.settings.seen = '0.2.0'`,
    );
    const was = a.get('targetOn(today()).kcal');
    await a.flush();
    const b = await start({ idb, ls: a.lsDump() });
    expect(b.$('#sheet').textContent).toMatch(/What’s new/);
    await b.tap('#newsDone');
    await sleep(10);
    expect(b.$('#sheet').textContent).toMatch(/What would you like to do/);
    expect(b.$('#goalChoice [aria-pressed=true]').dataset.choice).toBe('lose');
    await b.tap('[data-close]');
    await b.flush();
    expect(b.get('targetOn(today()).kcal')).toBe(was);
    expect(b.get('state.profile.goal')).toBe('lose');
    const c = await start({ idb, ls: b.lsDump() });
    expect(c.$('#sheet').open).toBeFalsy();
    expect(c.errors).toEqual([]);
  });
});
