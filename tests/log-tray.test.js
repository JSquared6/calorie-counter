// The Log tray, the ruler that sets an amount, and swiping between days.
import { describe, expect, test } from 'vitest';
import { sleep } from './harness.js';
import { add, profile, ready } from './app-driver.js';

describe('the tray, the ruler and the swipe', () => {
  const drag = async (app, id, i) => {
    const e = app.$(id);
    e.scrollLeft = i * 12;
    e.dispatchEvent(new app.w.Event('scroll'));
    await sleep(2);
  };
  const entry = (name, x = {}) =>
    `state.log.push({ id: ${JSON.stringify(name)}, date: today(), at: '08:00', meal: 'b', name: ${JSON.stringify(name)}, key: '', q: 1, unit: '', ug: null, n: [100, 5, null, null, null, null, null, null], ...${JSON.stringify(x)} });`;
  test('a wheel still turning, or a late tap, does nothing once its sheet is closed (found by the soak test)', async () => {
    const app = await ready();
    await app.tap('#addBtn');
    await app.tap('#tMealT');
    const w = app.$('.wheel');
    const b = app.$('#tMeal button');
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
    expect(app.$('#view').querySelectorAll('.sw.new').length).toBe(1);
    await sleep(700);
    expect(app.$('.hero b').textContent).toBe('143');
    app.get(add);
    expect(app.$('#view').querySelectorAll('.sw.new').length).toBe(1);
    app.get("go('#today/' + addDays(today(), -1))");
    await sleep(30);
    expect(app.$('.hero b').textContent).toBe('0');
    expect(app.$('#view').querySelectorAll('.sw.new').length).toBe(0);
  });
  test('no food starts with a "typical serving": a first portion can be pictured, and oat milk is oat milk', async () => {
    const app = await ready();
    expect(app.get('builtInFoods().some(f => /typical/.test(f.ports))')).toBe(false);
    expect(
      app.get(
        "['pizza', 'sushi', 'soup', 'oat milk'].map(q => { const f = findFood(searchFoods(q).hits[0].key), u = f.units[0]; return [f.name, formatAmount(startingQuantity(u), u.label), Math.round(f.nutrientsFor(startingQuantity(u), u)[0])]; })",
      ),
    ).toEqual([
      ['Cheese pizza, from a restaurant', '1 slice', 317],
      ['Sushi', '6 pieces', 167],
      ['Soup', '1.25 cups', 72],
      ['Oat milk', '1 cup', 118],
    ]);
    app.get("openAddFood({ date: today(), meal: '', at: '' })");
    app.fill('#aQ', 'sushi');
    await app.tap('[data-quick="0"]');
    expect(app.get('[state.log[0].q, state.log[0].unit]')).toEqual([6, 'piece']);
  });
  test('an entry logged as a "typical serving" by an older version still opens and keeps its numbers', async () => {
    const app = await ready();
    app.get(
      "(() => { const f = findFood('u:1101972'); logFood({ date: today(), meal: 'n', at: '18:00' }, f, 1, { label: 'typical serving', ug: 238 }); openEntry(state.log[0].id); })()",
    );
    expect(app.$('#pU').selectedOptions[0].textContent).toMatch(/typical serving/);
    await app.tap('#pSave');
    expect(app.get('Math.round(state.log[0].n[0])')).toBe(633);
  });
  test('"Same as yesterday" is in the tray: one meal or the whole day, at the times it was eaten, and each comes off again', async () => {
    const app = await ready();
    app.get(
      "(() => { const f = findFood('u:01123'), y = addDays(today(), -1); logFood({ date: y, meal: 'b', at: '07:30' }, f, 2, f.units[0]); logFood({ date: y, meal: 'n', at: '18:45' }, f, 1, f.units[0]); logFood({ date: y, meal: 'n', at: '18:50' }, f, 1, f.units[0]); render(); })()",
    );
    const got = () => app.get('entriesOn(today()).map(e => [e.at, e.meal, e.q])');
    await app.tap('#addBtn');
    expect(app.$('#tWhich').textContent).toBe('Which meal?');
    await app.tap('#tSame');
    expect(app.$('#sheet').querySelectorAll('[data-g]').length).toBe(2);
    await app.tap('[data-g="0"]');
    expect(got()).toEqual([['07:30', 'b', 2]]);
    await app.tap('[data-g="0"]');
    expect(got()).toEqual([]);
    await app.tap('[data-g="1"]');
    expect(got().length).toBe(2);
    await app.tap('#undo');
    expect(got()).toEqual([]);
    expect(app.$('[data-g="1"]').getAttribute('aria-pressed')).toBe('false');
    await app.tap('[data-g="0"]');
    await app.tap('#sAll');
    expect(got()).toEqual([
      ['07:30', 'b', 2],
      ['18:45', 'n', 1],
      ['18:50', 'n', 1],
    ]);
    await app.tap('#undo');
    expect(got()).toEqual([['07:30', 'b', 2]]);
    await app.tap('#addBtn');
    await app.tap('#tSame');
    await app.tap('[data-g="1"]');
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
    const key = (k) =>
      app.$('#bars').dispatchEvent(new app.w.KeyboardEvent('keydown', { key: k, bubbles: true }));
    key('ArrowLeft');
    expect(app.$('#barSay').textContent).toBe('Today: nothing logged');
    key('ArrowLeft');
    expect(app.$('#barSay').textContent).toBe('Yesterday: 143 cal');
    await app.tap('#barGo');
    await sleep(30);
    expect(app.w.location.hash).toBe('#today/' + app.get('addDays(today(), -1)'));
  });
  test('the sentence about habits is said only when the log bears it out', async () => {
    const app = await ready();
    const fill = (f) =>
      app.get(
        `(() => { state.log = []; for (let i = 1; i <= 42; i++) { const d = addDays(today(), -i), w = [0, 6].includes(toDate(d).getDay()); state.log.push({ id: newId(), date: d, at: '', meal: '', name: 'Dinner out', key: '', q: 1, unit: '', ug: null, n: [${f}, null, null, null, null, null, null, null] }); } return habitSentence(); })()`,
      );
    expect(app.get('habitSentence()')).toBe('');
    expect(fill('w ? 2300 : 1900 + i % 3 * 40')).toMatch(
      /about \d+ calories more a day on weekends|Your days are steady/,
    );
    expect(fill('1500 + (i * 577) % 1400')).toBe('');
    expect(fill('w ? 2600 : 1600 + i % 3 * 40')).toMatch(/more a day on weekends than on weekdays/);
    app.get(
      "state.log = state.log.flatMap((e, j) => [{ ...e, meal: 'n', n: [900, ...e.n.slice(1)] }, { ...e, id: newId(), meal: 'b', n: [200 + ((j + 1) * 7 % 10) * 80, ...e.n.slice(1)] }])",
    );
    expect(app.get('habitSentence()')).toMatch(/^Dinner is your biggest meal, with about 6\d%/);
    expect(fill('i % 4 ? 2000 + i % 3 * 20 : 500')).toBe(''); // someone who fasts often isn't told their days are steady
  });
  test('+ Log opens the tray with nothing chosen for the user', async () => {
    const app = await ready();
    await app.tap('#addBtn');
    expect(app.$('#sheet').classList.contains('tray')).toBe(true);
    expect(app.$('#tMeal [aria-pressed=true]')).toBe(null);
    expect(app.get("chosenTime('tMeal')")).toBe(app.get('clockTimeNow()'));
    await app.tap('#tMeal [data-v="l"]');
    await app.tap('#tFind');
    expect(app.get("choiceValue('aMeal')")).toBe('l');
    expect(app.w.document.activeElement.id).toBe('aQ');
    expect(app.$('#sheet').classList.contains('tray')).toBe(false);
    await app.tap('#aMeal [data-v="l"]');
    expect(app.$('#aMeal [aria-pressed=true]')).toBe(null); // a second tap clears it
  });
  test('the chips grow one entry, Undo takes back the last tap only, and a new meal starts a new entry', async () => {
    const app = await ready();
    const tap = (i) => app.tap(`#tBump [data-b="${i}"]`);
    await app.tap('#addBtn');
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
    await app.tap('#tMeal [data-v="s"]');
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
    await app.tap('#addBtn');
    await app.tap('#tList [data-open="0"]');
    await app.tap('#pMeal [data-v="l"]');
    await app.tap('#pSave');
    expect(app.get('state.log.length')).toBe(2);
    expect(app.$('#sheet').classList.contains('tray')).toBe(true);
    expect(app.get("choiceValue('tMeal')")).toBe('l');
  });
  test('regression (found in review): the ruler reaches every target the form accepts', async () => {
    const app = await ready();
    app.get("setTarget({ kcal: 8000, p: 1, c: 1, f: 1 }, 'own'); openTarget()");
    app
      .$('#tR')
      .dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(app.$('#tK').value).toBe('7975');
  });
  test('regression (found in review): installing during setup carries on; a reload in the walkthrough still ends on Today; a computer gets no phone steps', async () => {
    const app = await ready();
    let on = 0;
    app.w.__on = () => on++;
    app.get(
      'installPrompt = { prompt() { }, userChoice: Promise.resolve() }; openInstallSteps(__on)',
    );
    await app.tap('#hInst');
    await sleep(10);
    expect(on).toBe(1);
    await app.go('#howto/3');
    await app.tap('#gNext');
    await sleep(20);
    expect(app.w.location.hash).toBe('#today');
    await app.go('#you');
    expect(app.$('#yHome')).toBe(null);
  });
  test('a bare number is not offered as a usual food; a named one is', async () => {
    const app = await ready();
    app.get(entry('Quick calories') + entry('Dinner out'));
    expect(app.get("usualFoods('').map(e => e.name)")).toEqual(['Dinner out']);
  });
  test('the ruler sets the amount, a typed one is kept exactly, and the button says the total', async () => {
    const app = await ready();
    await add(app);
    app.get("openPortion('u:01123')");
    expect(app.$('#pQ').value).toBe('1');
    await drag(app, '#pR', 7);
    expect(app.$('#pQ').value).toBe('2');
    expect(app.$('#pSave').textContent).toBe('Add · 143 cal');
    app.fill('#pQ', '0.33');
    await sleep(5);
    app.$('#pR').dispatchEvent(new app.w.Event('scroll'));
    expect(app.$('#pQ').value).toBe('0.33');
    expect(app.$('#pSave').textContent).toMatch(/· 24 cal/);
    const u = app.$('#pU');
    u.value = [...u.options].find((o) => o.textContent === 'g').value;
    u.dispatchEvent(new app.w.Event('change', { bubbles: true }));
    app.fill('#pQ', '100');
    expect(app.$('#pQ').value).toBe('100');
    await drag(app, '#pR', 20);
    expect(app.$('#pQ').value).toBe('105');
    app
      .$('#pR')
      .dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(app.$('#pQ').value).toBe('100');
    expect(app.$('#pR').getAttribute('aria-valuetext')).toBe('100 g');
    await app.tap('#pSave');
    expect(app.get('state.log[0]')).toMatchObject({ q: 100, unit: 'g' });
  });
  test('behind a row: Duplicate adds the same again, Delete takes it out, and each can be undone', async () => {
    const app = await ready();
    app.get(entry('A') + entry('B', { meal: '' }) + 'render()');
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
    await app.tap('[data-e="A"]');
    await app.tap('#eDup');
    expect(app.get('state.log.length')).toBe(3);
  });
  test('scrolling a row open never deletes; a tap on an open row closes it instead of editing', async () => {
    const app = await ready();
    app.get(entry('A') + 'render()');
    const w = app.$('.sw');
    w.scrollLeft = 900;
    w.dispatchEvent(new app.w.Event('scroll'));
    await sleep(5);
    expect(app.get('state.log.length')).toBe(1);
    await app.tap('[data-e="A"]');
    expect(w.scrollLeft).toBe(0);
    expect(app.$('#sheet').open).toBe(false);
    await app.tap('[data-e="A"]');
    expect(app.$('#sheet').open).toBe(true);
  });
  test('"Add food here" keeps the card’s day, time and meal', async () => {
    const app = await ready();
    app.get(entry('A') + 'render()');
    await app.tap('[data-group="0"]');
    await app.tap('#mAdd');
    expect(app.get('({ ...adding.place })')).toEqual({
      date: app.get('today()'),
      meal: 'b',
      at: '08:00',
    });
  });
  test('weight: nothing is saved from an untouched ruler; "Same as last time" and a drag both count', async () => {
    const app = await ready();
    app.get('saveBodyRecord(addDays(today(), -1), { kg: 80 }); openBody()');
    expect(app.$('#bSave').disabled).toBe(true);
    await app.submit('#bForm');
    expect(app.get('state.body.length')).toBe(1);
    await app.tap('#bSame');
    expect(app.$('#bSave').disabled).toBe(false);
    await app.submit('#bForm');
    expect(app.get('state.body.map(b => b.kg)')).toEqual([80, 80]);
    app.get("state.settings.units = 'metric'; state.body.pop(); openBody()");
    app
      .$('#bR')
      .dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(app.$('#bKg').value).toBe('79.9');
    await app.submit('#bForm');
    expect(app.get('state.body.at(-1).kg')).toBe(79.9);
  });
  test('the calorie target turns in steps of 25, and the arc stops full when the day goes over', async () => {
    const app = await ready();
    app.get(
      `${profile} saveBodyRecord(today(), { kg: 76 }); setTarget({ kcal: 2000, p: 100, c: 200, f: 60 }, 'own'); openTarget()`,
    );
    app
      .$('#tR')
      .dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(app.$('#tK').value).toBe('2025');
    app.get(
      'closeSheet(); ' +
        entry('Feast', { n: [5000, 900, 1, 1, null, null, null, null] }) +
        'render()',
    );
    expect(app.$('#hero .arc .v').style.strokeDasharray).toMatch(/^100 /);
    for (const e of app.w.document.querySelectorAll('#view .v'))
      expect(parseFloat(e.style.strokeDasharray)).toBeLessThanOrEqual(100);
    expect(app.$('#hero').textContent).toMatch(/over target/);
  });
});
