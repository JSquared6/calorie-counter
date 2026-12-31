// The Log tray, the ruler that sets an amount, and swiping between days.
import { describe, expect, test } from 'vitest';
import { sleep } from './harness.js';
import { add, addEntries, profile, ready } from './app-driver.js';

describe('the tray, the ruler and the swipe', () => {
  /** Turns a ruler until a tick stands under its middle line. */
  const turnRulerTo = async (app, id, tick) => {
    const ruler = app.$(id);
    ruler.scrollLeft = tick * app.get('TICK_WIDTH');
    ruler.dispatchEvent(new app.w.Event('scroll'));
    await sleep(2);
  };
  /** An entry of breakfast at eight. */
  const breakfast = (name, details) => ({
    id: name,
    name,
    at: '08:00',
    meal: 'b',
    n: [100, 5],
    ...details,
  });
  test('a wheel still turning, or a late tap, does nothing once its sheet is closed (found by the soak test)', async () => {
    const app = await ready();
    await app.tap('#logButton');
    await app.tap('#trayMealTime');
    const w = app.$('.wheel');
    const b = app.$('#trayMeal button');
    expect(app.get('(() => { closeSheet(); return state.log.length; })()')).toBe(0);
    await sleep(20);
    w.scrollTop = 300;
    w.dispatchEvent(new app.w.Event('scroll'));
    expect(b.isConnected).toBe(false);
    expect(app.$('#sheetBody').querySelector('form,[id]')).toBe(null);
  });
  test('with motion on, the big number counts to its new value and only the new row lights up; another day just shows its own', async () => {
    const app = await ready();
    app.get('matchMedia = () => ({ matches: true, addEventListener() { } }); CSS = undefined');
    const add =
      "logFood({ date: today(), meal: '', at: '08:00' }, findFood('u:01123'), 2, findFood('u:01123').units[0]); render()";
    app.get("state.settings.show = 'eaten'; render(); " + add);
    expect(app.$('.hero b').textContent).toBe('0');
    expect(app.$('#hero').getAttribute('aria-label')).toMatch(/^143 /);
    expect(app.$('#view').querySelectorAll('.swipe-row.new').length).toBe(1);
    await sleep(700);
    expect(app.$('.hero b').textContent).toBe('143');
    app.get(add);
    expect(app.$('#view').querySelectorAll('.swipe-row.new').length).toBe(1);
    app.get("go('#today/' + addDays(today(), -1))");
    await sleep(30);
    expect(app.$('.hero b').textContent).toBe('0');
    expect(app.$('#view').querySelectorAll('.swipe-row.new').length).toBe(0);
  });
  test('no food starts with a "typical serving": a first portion can be pictured, and oat milk is oat milk', async () => {
    const app = await ready();
    expect(app.get('builtInFoods().some(f => /typical/.test(f.ports))')).toBe(false);
    expect(
      app.run(() =>
        ['pizza', 'sushi', 'soup', 'oat milk'].map((query) => {
          const food = findFood(searchFoods(query).hits[0].key);
          const [unit] = food.units;
          const quantity = startingQuantity(unit);
          const [kcal] = food.nutrientsFor(quantity, unit);
          return [food.name, formatAmount(quantity, unit.label), Math.round(kcal)];
        }),
      ),
    ).toEqual([
      ['Cheese pizza, from a restaurant', '1 slice', 317],
      ['Sushi', '6 pieces', 167],
      ['Soup', '1.25 cups', 72],
      ['Oat milk', '1 cup', 118],
    ]);
    app.get("openAddFood({ date: today(), meal: '', at: '' })");
    app.fill('#foodSearch', 'sushi');
    await app.tap('[data-quick="0"]');
    expect(app.get('[state.log[0].q, state.log[0].unit]')).toEqual([6, 'piece']);
  });
  test('an entry logged as a "typical serving" by an older version still opens and keeps its numbers', async () => {
    const app = await ready();
    app.run(() => {
      const oldUnit = { label: 'typical serving', ug: 238 };
      logFood({ date: today(), meal: 'n', at: '18:00' }, findFood('u:1101972'), 1, oldUnit);
      openEntry(state.log[0].id);
    });
    expect(app.$('#portionUnit').selectedOptions[0].textContent).toMatch(/typical serving/);
    await app.tap('#portionSave');
    expect(app.get('Math.round(state.log[0].n[0])')).toBe(633);
  });
  test('"Same as yesterday" is in the tray: one meal or the whole day, at the times it was eaten, and each comes off again', async () => {
    const app = await ready();
    app.run(() => {
      const egg = findFood('u:01123');
      const [unit] = egg.units;
      const date = addDays(today(), -1);
      logFood({ date, meal: 'b', at: '07:30' }, egg, 2, unit);
      logFood({ date, meal: 'n', at: '18:45' }, egg, 1, unit);
      logFood({ date, meal: 'n', at: '18:50' }, egg, 1, unit);
      render();
    });
    /** Today's foods: when, at which meal, and how much. */
    const got = () => app.get('entriesOn(today()).map(e => [e.at, e.meal, e.q])');
    await app.tap('#logButton');
    expect(app.$('#trayDay').textContent).toBe('Which meal?');
    await app.tap('#trayDayBefore');
    expect(app.$('#sheet').querySelectorAll('[data-meal]').length).toBe(2);
    await app.tap('[data-meal="0"]');
    expect(got()).toEqual([['07:30', 'b', 2]]);
    await app.tap('[data-meal="0"]');
    expect(got()).toEqual([]);
    await app.tap('[data-meal="1"]');
    expect(got().length).toBe(2);
    await app.tap('#undo');
    expect(got()).toEqual([]);
    expect(app.$('[data-meal="1"]').getAttribute('aria-pressed')).toBe('false');
    await app.tap('[data-meal="0"]');
    await app.tap('#copyWholeDay');
    expect(got()).toEqual([
      ['07:30', 'b', 2],
      ['18:45', 'n', 1],
      ['18:50', 'n', 1],
    ]);
    await app.tap('#undo');
    expect(got()).toEqual([['07:30', 'b', 2]]);
    await app.tap('#logButton');
    await app.tap('#trayDayBefore');
    await app.tap('[data-meal="1"]');
    app.get('closeSheet()');
    await sleep(20);
    await app.tap('#undo');
    expect(got()).toEqual([['07:30', 'b', 2]]); // Undo still works once the sheet is closed
  });
  test('a bar on Progress tells its day by tap or arrow key, and opens it', async () => {
    const app = await ready();
    app.get(
      "(() => { const f = findFood('u:01123'); for (let i = 1; i < 5; i++) logFood({ date: addDays(today(), -i), meal: '', at: '08:00' }, f, 2, f.units[0]); go('#progress'); })()",
    );
    await sleep(30);
    /** Presses a key on the bars. */
    const key = (k) =>
      app
        .$('#eatingBars')
        .dispatchEvent(new app.w.KeyboardEvent('keydown', { key: k, bubbles: true }));
    key('ArrowLeft');
    expect(app.$('#eatingBarText').textContent).toBe('Today: nothing logged');
    key('ArrowLeft');
    expect(app.$('#eatingBarText').textContent).toBe('Yesterday: 143 cal');
    await app.tap('#eatingBarOpen');
    await sleep(30);
    expect(app.w.location.hash).toBe('#today/' + app.get('addDays(today(), -1)'));
  });
  test('the sentence about habits is said only when the log bears it out', async () => {
    const app = await ready();
    /** Logs six weeks of days, each with the calories `kcalOf` says, and gives the sentence that follows. */
    const fill = (kcalOf) => {
      const days = Array.from({ length: 42 }, (_, index) => {
        const day = index + 1;
        const date = app.get(`addDays(today(), -${day})`);
        const isWeekend = [0, 6].includes(new Date(date + 'T12:00').getDay());
        return { name: 'Dinner out', date, n: [kcalOf({ day, isWeekend })] };
      });
      app.get('state.log = []');
      addEntries(app, ...days);
      return app.get('habitSentence()');
    };
    expect(app.get('habitSentence()')).toBe('');
    expect(fill(({ isWeekend, day }) => (isWeekend ? 2300 : 1900 + (day % 3) * 40))).toMatch(
      /about \d+ calories more a day on weekends|Your days are steady/,
    );
    expect(fill(({ day }) => 1500 + ((day * 577) % 1400))).toBe('');
    expect(fill(({ isWeekend, day }) => (isWeekend ? 2600 : 1600 + (day % 3) * 40))).toMatch(
      /more a day on weekends than on weekdays/,
    );
    app.run(() => {
      /** A copy of an entry at a meal, with other calories. Runs in the page. */
      const withKcal = (entry, meal, kcal) => ({
        ...entry,
        id: newId(),
        meal,
        n: [kcal, ...entry.n.slice(1)],
      });
      state.log = state.log.flatMap((entry, index) => [
        withKcal(entry, 'n', 900),
        withKcal(entry, 'b', 200 + (((index + 1) * 7) % 10) * 80),
      ]);
    });
    expect(app.get('habitSentence()')).toMatch(/^Dinner is your biggest meal, with about 6\d%/);
    // someone who fasts often isn't told their days are steady
    expect(fill(({ day }) => (day % 4 ? 2000 + (day % 3) * 20 : 500))).toBe('');
  });
  test('nothing is said about days or weekends when more than one day in ten was left unfinished', async () => {
    /** The sentence after eight weeks of more food on weekends, with some workdays unfinished. */
    const sentence = async (unfinished) => {
      const app = await ready();
      app.run((count) => {
        let left = count;
        for (let daysAgo = 1; daysAgo <= 56; daysAgo++) {
          const date = addDays(today(), -daysAgo);
          const isWeekend = [0, 6].includes(toDate(date).getDay());
          const isUnfinished = !isWeekend && left-- > 0;
          const kcal = isUnfinished ? 100 : isWeekend ? 2600 : 1600;
          const empty = { at: '', meal: '', key: '', q: 1, unit: '', ug: null };
          addEntry({ ...empty, date, name: 'Food', n: [kcal, ...Array(7).fill(null)] });
        }
      }, unfinished);
      return app.get('habitSentence()');
    };
    expect(await sentence(5)).toMatch(/more a day on weekends/);
    expect(await sentence(6)).toBe('');
  });
  test('+ Log opens the tray with nothing chosen for the user', async () => {
    const app = await ready();
    await app.tap('#logButton');
    expect(app.$('#sheet').classList.contains('tray')).toBe(true);
    expect(app.$('#trayMeal [aria-pressed=true]')).toBe(null);
    expect(app.get("chosenTime('trayMeal')")).toBe(app.get('clockTimeNow()'));
    await app.tap('#trayMeal [data-choice="l"]');
    await app.tap('#trayFind');
    expect(app.get("choiceValue('addMeal')")).toBe('l');
    expect(app.w.document.activeElement.id).toBe('foodSearch');
    expect(app.$('#sheet').classList.contains('tray')).toBe(false);
    await app.tap('#addMeal [data-choice="l"]');
    expect(app.$('#addMeal [aria-pressed=true]')).toBe(null); // a second tap clears it
  });
  test('the chips grow one entry, Undo takes back the last tap only, and a new meal starts a new entry', async () => {
    const app = await ready();
    /** Taps one of the quick chips. */
    const tap = (i) => app.tap(`#trayChips [data-chip="${i}"]`);
    await app.tap('#logButton');
    await tap(0);
    await tap(1);
    await tap(2);
    expect(app.get('state.log.length')).toBe(1);
    expect(app.get('state.log[0]')).toMatchObject({
      name: 'Quick calories',
      meal: '',
      key: '',
      q: 1,
    });
    expect(app.get('state.log[0].n.slice(0, 2)')).toEqual([390, 10]);
    await app.tap('#undo');
    expect(app.get('state.log[0].n.slice(0, 2)')).toEqual([350, null]);
    await app.tap('#trayMeal [data-choice="s"]');
    await tap(0);
    expect(app.get('state.log.map(e => [e.meal, e.n[0]])')).toEqual([
      ['', 350],
      ['s', 100],
    ]);
    await app.tap('#undo');
    expect(app.get('state.log.length')).toBe(1);
    expect(app.get('hydrate(state).log[0].n')).toEqual(app.get('state.log[0].n'));
  });
  test('regression (found in review): an amount chosen from the tray leads back to the tray', async () => {
    const app = await ready();
    app.get(
      "logFood({ date: today(), meal: '', at: '08:00' }, findFood('u:01123'), 1, findFood('u:01123').units[0])",
    );
    await app.tap('#logButton');
    await app.tap('#trayList [data-open="0"]');
    await app.tap('#portionMeal [data-choice="l"]');
    await app.tap('#portionSave');
    expect(app.get('state.log.length')).toBe(2);
    expect(app.$('#sheet').classList.contains('tray')).toBe(true);
    expect(app.get("choiceValue('trayMeal')")).toBe('l');
  });
  test('regression (found in review): the ruler reaches every target the form accepts', async () => {
    const app = await ready();
    app.get("setTarget({ kcal: 8000, p: 1, c: 1, f: 1 }, 'own'); openTarget()");
    app
      .$('#targetRuler')
      .dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(app.$('#targetCalories').value).toBe('7975');
  });
  test('regression (found in review): installing during setup carries on; a reload in the walkthrough still ends on Today; a computer gets no phone steps', async () => {
    const app = await ready();
    let on = 0;
    app.w.__on = () => on++;
    app.get(
      'installPrompt = { prompt() { }, userChoice: Promise.resolve() }; openInstallSteps(__on)',
    );
    await app.tap('#installNow');
    await sleep(10);
    expect(on).toBe(1);
    await app.go('#howto/3');
    await app.tap('#guideNext');
    await sleep(20);
    expect(app.w.location.hash).toBe('#today');
    await app.go('#you');
    expect(app.$('#openInstallSteps')).toBe(null);
  });
  test('a bare number is not offered as a usual food; a named one is', async () => {
    const app = await ready();
    addEntries(app, breakfast('Quick calories'), breakfast('Dinner out'));
    expect(app.get("usualFoods('').map(e => e.name)")).toEqual(['Dinner out']);
  });
  test('the ruler sets the amount, a typed one is kept exactly, and the button says the total', async () => {
    const app = await ready();
    await add(app);
    app.get("openPortion('u:01123')");
    expect(app.$('#portionQuantity').value).toBe('1');
    await turnRulerTo(app, '#portionRuler', 7);
    expect(app.$('#portionQuantity').value).toBe('2');
    expect(app.$('#portionSave').textContent).toBe('Add · 143 cal');
    app.fill('#portionQuantity', '0.33');
    await sleep(5);
    app.$('#portionRuler').dispatchEvent(new app.w.Event('scroll'));
    expect(app.$('#portionQuantity').value).toBe('0.33');
    expect(app.$('#portionSave').textContent).toMatch(/· 24 cal/);
    const u = app.$('#portionUnit');
    u.value = [...u.options].find((o) => o.textContent === 'g').value;
    u.dispatchEvent(new app.w.Event('change', { bubbles: true }));
    app.fill('#portionQuantity', '100');
    expect(app.$('#portionQuantity').value).toBe('100');
    await turnRulerTo(app, '#portionRuler', 20);
    expect(app.$('#portionQuantity').value).toBe('105');
    app
      .$('#portionRuler')
      .dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(app.$('#portionQuantity').value).toBe('100');
    expect(app.$('#portionRuler').getAttribute('aria-valuetext')).toBe('100 g');
    await app.tap('#portionSave');
    expect(app.get('state.log[0]')).toMatchObject({ q: 100, unit: 'g' });
  });
  test('behind a row: Duplicate adds the same again, Delete takes it out, and each can be undone', async () => {
    const app = await ready();
    addEntries(app, breakfast('A'), breakfast('B', { meal: '' }));
    app.get('render()');
    const before = app.snapshot().log;
    await app.tap('[data-dup="B"]');
    expect(
      app
        .get('state.log.map(e => [e.name, e.date === today(), e.meal])')
        .filter((x) => x[0] === 'B'),
    ).toEqual([
      ['B', true, ''],
      ['B', true, ''],
    ]);
    {
      const [a, b] = app.snapshot().log.filter((e) => e.name === 'B');
      expect(b).toEqual({ ...a, id: b.id });
      expect(b.id).not.toBe(a.id);
    }
    await app.tap('#undo');
    expect(app.snapshot().log).toEqual(before);
    await app.tap('[data-del="A"]');
    expect(app.get('state.log.map(e => e.name)')).toEqual(['B']);
    await app.tap('#undo');
    expect(app.snapshot().log).toEqual(before);
    // the same two are in the edit sheet, for anyone who never swipes
    await app.tap('[data-entry="A"]');
    await app.tap('#entryDuplicate');
    expect(app.get('state.log.length')).toBe(3);
  });
  test('scrolling a row open never deletes; a tap on an open row closes it instead of editing', async () => {
    const app = await ready();
    addEntries(app, breakfast('A'));
    app.get('render()');
    const w = app.$('.swipe-row');
    w.scrollLeft = 900;
    w.dispatchEvent(new app.w.Event('scroll'));
    await sleep(5);
    expect(app.get('state.log.length')).toBe(1);
    await app.tap('[data-entry="A"]');
    expect(w.scrollLeft).toBe(0);
    expect(app.$('#sheet').open).toBe(false);
    await app.tap('[data-entry="A"]');
    expect(app.$('#sheet').open).toBe(true);
  });
  test('"Add food here" keeps the card’s day, time and meal', async () => {
    const app = await ready();
    addEntries(app, breakfast('A'));
    app.get('render()');
    await app.tap('[data-group="0"]');
    await app.tap('#mealAddFood');
    expect(app.get('({ ...adding.place })')).toEqual({
      date: app.get('today()'),
      meal: 'b',
      at: '08:00',
    });
  });
  test('weight: nothing is saved from an untouched ruler; "Same as last time" and a drag both count', async () => {
    const app = await ready();
    app.get('saveBodyRecord(addDays(today(), -1), { kg: 80 }); openBody()');
    expect(app.$('#bodySave').disabled).toBe(true);
    await app.submit('#bodyForm');
    expect(app.get('state.body.length')).toBe(1);
    await app.tap('#bodySameDay');
    expect(app.$('#bodySave').disabled).toBe(false);
    await app.submit('#bodyForm');
    expect(app.get('state.body.map(b => b.kg)')).toEqual([80, 80]);
    app.get("state.settings.units = 'metric'; state.body.pop(); openBody()");
    app
      .$('#bodyRuler')
      .dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(app.$('#bodyWeight').value).toBe('79.9');
    await app.submit('#bodyForm');
    expect(app.get('state.body.at(-1).kg')).toBe(79.9);
  });
  test('the calorie target turns in steps of 25, and the arc stops full when the day goes over', async () => {
    const app = await ready();
    app.get(
      `${profile} saveBodyRecord(today(), { kg: 76 }); setTarget({ kcal: 2000, p: 100, c: 200, f: 60 }, 'own'); openTarget()`,
    );
    app
      .$('#targetRuler')
      .dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(app.$('#targetCalories').value).toBe('2025');
    app.get('closeSheet()');
    addEntries(app, breakfast('Feast', { n: [5000, 900, 1, 1] }));
    app.get('render()');
    expect(app.$('#hero .arc .arc-value').style.strokeDasharray).toMatch(/^100 /);
    for (const e of app.w.document.querySelectorAll('#view .arc-value'))
      expect(parseFloat(e.style.strokeDasharray)).toBeLessThanOrEqual(100);
    expect(app.$('#hero').textContent).toMatch(/over target/);
  });
});
