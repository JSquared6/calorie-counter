// What is saved, restored, imported and erased.
import { describe, expect, test } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { screen, sleep } from './harness.js';
import { addEntries, addOwnFoods, profile, quick, ready, start } from './app-driver.js';

describe('saved data', () => {
  test('everything survives a reload', async () => {
    const idb = new IDBFactory();
    const a = await ready({ idb });
    await quick(a, 'first', 125);
    a.get(profile);
    a.run(() => {
      saveBodyRecord(today(), { kg: 76, waist: 80 });
      updateTarget();
      const looks = { sound: false, theme: 'light', show: 'eaten', units: 'metric' };
      const water = { water: false, waterGoal: 2500, glass: 300 };
      Object.assign(state.settings, looks, water, { checkin: today() });
      state.water.push({ date: today(), ml: 750 });
    });
    addOwnFoods(a, {
      id: 'z',
      name: 'Bar',
      serving: '1 bar',
      g: 40,
      n: [1, 2, 3, 4, 5, 6, 7, 8],
      code: '3017620422003',
      src: 'off',
    });
    await a.flush();
    const before = a.snapshot();
    const ls = a.lsDump();
    const b = await start({ idb, ls });
    expect(b.snapshot()).toEqual(before); // a field missing from hydrate() would vanish here
  });
  test('of the two saved copies, the app opens the one saved last', async () => {
    const key = 'calorie-counter-state';
    const idb = new IDBFactory();
    const first = await ready({ idb });
    await quick(first, 'in both copies', 100);
    await first.flush();
    const copy = JSON.parse(first.lsDump()[key]);
    /** Opens the app with a copy in localStorage that was saved `ms` after the one in the database. */
    const openWithCopy = async (ms) => {
      const log = [{ ...copy.log[0], name: 'only in localStorage' }];
      const changed = { ...copy, log, _saved: copy._saved + ms };
      const app = await start({ idb, ls: { [key]: JSON.stringify(changed) } });
      return app.get('state.log[0].name');
    };
    expect(await openWithCopy(-1000)).toBe('in both copies');
    expect(await openWithCopy(1000)).toBe('only in localStorage');
  });
  test('regression: hiding the app while it is still opening must not write the empty record over the real one', async () => {
    const app = await ready();
    await quick(app, 'precious', 125);
    await app.flush();
    const key = 'calorie-counter-state';
    const saved = app.lsDump()[key];
    const b = await start({
      ls: { [key]: saved },
      before: (w) => {
        w.__early = () => {
          w.dispatchEvent(new w.Event('pagehide'));
        };
        Object.defineProperty(w, 'indexedDB', {
          configurable: true,
          /** Runs the test's step when the app first asks for the database, while it is still opening. */
          get() {
            w.__early();
            return undefined;
          },
          /** Keeps the app from replacing it. */
          set() {},
        });
      },
    });
    expect(b.get('state.log.map(e => e.name)')).toEqual(['precious']);
    expect(JSON.parse(b.lsDump()[key]).log).toHaveLength(1);
  });
  test('backgrounding saves at once', async () => {
    const app = await ready();
    const scr = screen(app);
    await quick(app, 'typed then locked', 100);
    scr.lock();
    expect(JSON.parse(app.lsDump()['calorie-counter-state']).log[0].name).toBe('typed then locked');
  });
  test('storage full: plain-words warning, backup still works, clears when saving recovers', async () => {
    const app = await ready();
    const real = app.w.Storage.prototype.setItem;
    app.w.Storage.prototype.setItem = () => {
      throw new app.w.DOMException('full', 'QuotaExceededError');
    };
    app.get(
      "window.__connection = database.connection; database.connection = { transaction() { throw new DOMException('full', 'QuotaExceededError'); } }",
    );
    await quick(app, 'x', 1);
    await sleep(250);
    expect(app.$('#saveWarnText').textContent).toMatch(/out of space/);
    await app.tap('#saveWarnBackup');
    await sleep(50);
    expect(app.urls.clicks.at(-1).download).toMatch(/calorie-counter-backup-.*\.json$/);
    app.w.Storage.prototype.setItem = real;
    app.get('database.connection = __connection');
    await app.flush();
    expect(app.$('#saveWarn').hidden).toBe(true);
  });
  test('years of data leave the small shared store to the other apps on this address, and still reload', async () => {
    const idb = new IDBFactory();
    const a = await ready({ idb });
    await quick(a, 'small', 1);
    await a.flush();
    expect(a.lsDump()['calorie-counter-state']).toBeTruthy();
    a.run(() => {
      const entry = { meal: 'l', name: 'Something with a longer name', key: '', q: 1 };
      const amount = { unit: 'serving', ug: null, n: [100, 1, 2, 3, 4, 5, 6, 7] };
      for (let i = 0; i < 14000; i++) {
        state.log.push({ id: 'k' + i, date: addDays(today(), -(i % 900)), ...entry, ...amount });
      }
    });
    await a.flush();
    await sleep(200);
    expect(a.lsDump()['calorie-counter-state']).toBeUndefined();
    expect(a.$('#saveWarn').hidden).toBe(true);
    const b = await start({ idb, ls: a.lsDump() });
    expect(b.get('state.log.length')).toBe(14001);
  });
  test('backup → restore on a fresh device is exact, and can be undone', async () => {
    const a = await ready();
    await quick(a, 'one', 1);
    a.get(
      "state.foods.push({ id: 'z', kind: 'meal', name: 'M', serving: '1 serving', g: null, n: [1,2,3,4,5,6,7,8], items: ['a'], code: '', src: '' })",
    );
    await a.flush();
    const before = a.snapshot();
    a.get('exportBackup()');
    await sleep(30);
    const text = await a.exported();
    const b = await ready();
    await quick(b, 'mine', 2);
    expect(await b.importText(text)).toBe('Backup restored');
    expect(b.snapshot().log).toEqual(before.log);
    expect(b.snapshot().foods).toEqual(before.foods);
    await b.get('undoImport()');
    await sleep(100);
    expect(b.get('state.log.map(e => e.name)')).toEqual(['mine']);
  });
  test('regression (found by the deep fuzzing): a file whose version is not a number is read, not a crash', async () => {
    const app = await ready();
    await quick(app, 'keep me', 5);
    await app.flush();
    app.get('exportBackup()');
    await sleep(30);
    const j = JSON.parse(await app.exported());
    j.schemaVersion = { toString: 0 };
    j.data.schemaVersion = { toString: 0 };
    expect(app.get('hydrate({ schemaVersion: { toString: 0 } }).log')).toEqual([]);
    expect(await app.importText(JSON.stringify(j))).toBe('Backup restored');
    expect(app.errors).toEqual([]);
  });
  test('broken, foreign and newer files are refused, and nothing changes', async () => {
    const app = await ready();
    await quick(app, 'keep me', 5);
    await app.flush();
    app.get('exportBackup()');
    await sleep(30);
    const good = await app.exported();
    const j = JSON.parse(good);
    const before = app.snapshot().log;
    for (const c of [
      good.slice(0, good.length / 2),
      '',
      '\u0000garbage',
      '[]',
      JSON.stringify({ ...j, app: 'fmf-program' }),
      JSON.stringify({ ...j, data: 'nope' }),
      JSON.stringify({ ...j, schemaVersion: 999 }),
      JSON.stringify({ ...j, data: { ...j.data, schemaVersion: 999 } }),
    ]) {
      expect(await app.importText(c)).not.toBe('Backup restored');
      expect(app.snapshot().log).toEqual(before);
    }
  });
});

describe('start over', () => {
  test('clears everything on this device but other apps, opens setup, and can be undone at once', async () => {
    const app = await ready();
    app.w.localStorage.setItem('other-app-state', 'theirs');
    app.get(profile);
    app.get("state.settings.theme = 'dark'; applyTheme()");
    await quick(app, 'mine', 200);
    await app.flush();
    await app.importText(app.get('backupText()'));
    expect(app.get('importDate()')).toBeTruthy();
    const before = app.snapshot();
    await app.go('#you');
    await app.tap('#eraseAll');
    expect(app.get('state.log.length')).toBe(1); // one tap isn't enough
    await app.tap('#eraseAll');
    await sleep(80);
    expect(app.w.location.hash).toBe('#welcome');
    expect(app.get('state.log.length + state.foods.length + state.targets.length')).toBe(0);
    expect(app.w.document.documentElement.dataset.theme).toBe(undefined);
    expect(JSON.stringify(app.lsDump())).not.toMatch(/mine/);
    expect(await app.get("database.read('preimport')")).toBe(null);
    expect((await app.get("database.read('state')")).log).toEqual([]);
    expect(app.w.localStorage.getItem('other-app-state')).toBe('theirs');
    const again = await start({ idb: app.idb, ls: app.lsDump() });
    expect(again.w.location.hash).toBe('#welcome');
    const fresh = again.snapshot();
    fresh.settings.seen = '';
    expect(fresh).toEqual(app.snapshot());
    await app.tap('#undo');
    await sleep(80);
    expect(app.snapshot()).toEqual(before);
    expect(app.w.location.hash).toBe('#today');
    expect(app.errors).toEqual([]);
  });
  test('regression (found in review): a third tap keeps the Undo, a slow save or a late restore can’t bring the data back, and other tabs let go of theirs', async () => {
    const app = await ready();
    await quick(app, 'mine', 200);
    await app.flush();
    const text = app.get('backupText()');
    app.w.__write = app.get('database.write');
    app.w.__log = [];
    app.get(
      'database.write = async (k, v) => { const n = v.log.length; await new Promise(r => setTimeout(r, n ? 60 : 5)); __log.push(n); return __write.call(database, k, v); }',
    );
    const slow = app.importText(text);
    app.get(
      "startOver(createBlankState, 'x', '#welcome'); startOver(createBlankState, 'x', '#welcome')",
    );
    await slow;
    await sleep(150);
    expect(app.w.__log.at(-1)).toBe(0);
    expect(app.get('state.log.length')).toBe(0);
    expect(app.w.location.hash).toBe('#welcome');
    app.$('#undo').click();
    await sleep(150);
    expect(app.get('state.log.length')).toBe(1);
    const channels = [];
    const tab = await ready({
      before: (w) => {
        w.BroadcastChannel = class {
          constructor() {
            channels.push(this);
          }
          /** Nobody listens to this pretend service worker. */
          postMessage() {}
        };
      },
    });
    await quick(tab, 'old', 5);
    await tab.flush();
    channels[0].onmessage({ data: 'cleared' });
    expect(tab.get('state.log.length')).toBe(0);
    expect(await tab.get('flush()')).toBe(false);
    await tab.get('loadNewerRecord()');
    expect(tab.get('isLoaded')).toBe(true);
  });
  test('the reminder to back up comes with something to lose, and again after 30 days or 100 entries', async () => {
    const app = await ready();
    /** True when the app would remind of a backup. */
    const isDue = () => app.get('isBackupDue()');
    /** Pretends that the last backup was some days ago, with so many entries in it. */
    const backedUp = (daysAgo, entriesAtBackup) =>
      app.run(
        (days, entries) => {
          state.settings.lastBackup = addDays(today(), -days);
          state.settings.entriesAtBackup = entries;
        },
        daysAgo,
        entriesAtBackup,
      );
    addEntries(app, {}, {}, {}, {});
    expect(isDue()).toBe(false);
    addEntries(app, {});
    expect(isDue()).toBe(true); // five entries, and never a backup
    backedUp(28, 5);
    expect(isDue()).toBe(false);
    backedUp(32, 5);
    expect(isDue()).toBe(true);
    backedUp(1, 5);
    addEntries(app, ...Array(99).fill({}));
    expect(isDue()).toBe(false);
    addEntries(app, {});
    expect(isDue()).toBe(true);
  });
  test('Clear food log empties the days and keeps everything else, and can be undone', async () => {
    const app = await ready();
    app.get(profile);
    app.run(() => {
      saveBodyRecord(today(), { kg: 70 });
      setTarget({ kcal: 2000, p: 100, c: 200, f: 60 }, 'plan');
    });
    addOwnFoods(app, { name: 'Bar', serving: '1 bar', n: [200, ...Array(7).fill(null)] });
    await quick(app, 'mine', 200);
    await app.flush();
    const before = app.snapshot();
    await app.go('#you');
    await app.tap('#clearLog');
    expect(app.get('state.log.length')).toBe(1);
    await app.tap('#clearLog');
    await sleep(80);
    const now = app.snapshot();
    expect(now.log).toEqual([]);
    for (const k of ['body', 'foods', 'targets', 'profile']) expect(now[k]).toEqual(before[k]);
    expect(app.w.location.hash).toBe('#you');
    expect(JSON.stringify(app.lsDump())).not.toMatch(/mine/);
    await app.tap('#undo');
    await sleep(80);
    expect(app.snapshot()).toEqual(before);
    app.get('state.log = []; state.water = []; render()');
    await app.go('#you');
    await app.tap('#clearLog');
    await app.tap('#clearLog');
    expect(app.toast()).toMatch(/already empty/);
    expect(app.errors).toEqual([]);
  });
  test('when the device can’t save, nothing is cleared', async () => {
    const app = await ready();
    await quick(app, 'mine', 200);
    await app.flush();
    app.get('database.write = async () => false');
    await app.get("startOver(createBlankState, 'x', '#welcome')");
    expect(app.get('state.log.length')).toBe(1);
    expect(app.toast()).toMatch(/Nothing was changed/);
  });
});
