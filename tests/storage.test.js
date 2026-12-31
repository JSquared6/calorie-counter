// Saving when the phone doesn't play along: no database, no room, a write that fails, an old browser.
import { describe, expect, test } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { sleep } from './harness.js';
import { addEntries, addProduct, quick, ready, start } from './app-driver.js';

const RECORD_KEY = 'calorie-counter-state';

/** The names of what is logged. */
const loggedNames = (app) => app.get('state.log.map(({ name }) => name)');

/** Collects what the app is told about every save from here on. */
function watchSaves(app) {
  app.w.__statuses = [];
  app.get('setSaveStatusListener((status) => __statuses.push(status))');
  return app.w.__statuses;
}

/** Makes every write to localStorage fail this way. Returns a function that ends it. */
function breakMirror(app, error) {
  const storage = app.w.Storage.prototype;
  const { setItem } = storage;
  storage.setItem = () => {
    throw error;
  };
  return () => {
    storage.setItem = setItem;
  };
}

/** Makes every write to the database fail this way. */
const breakDatabase = (app, error) => {
  app.w.__error = error;
  app.get('database.connection = { transaction() { throw __error; } }');
};

describe('which message a save gives', () => {
  /** An error as a browser throws it. */
  const errorWith = (details) => Object.assign(new Error('storage'), details);
  const FULL_IN_EVERY_BROWSER = [
    { name: 'QuotaExceededError' },
    { name: 'NS_ERROR_DOM_QUOTA_REACHED' },
    { code: 22 },
    { code: 1014 },
  ];

  test('no room is told apart from other faults, as every browser names it, in either place', async () => {
    const app = await ready();
    const statuses = watchSaves(app);
    const other = errorWith({ name: 'UnknownError', code: 7 });
    for (const details of FULL_IN_EVERY_BROWSER) {
      const full = errorWith(details);
      for (const [mirrorError, databaseError] of [
        [full, other],
        [other, full],
      ]) {
        const mend = breakMirror(app, mirrorError);
        breakDatabase(app, databaseError);
        expect(await app.get('flush()'), JSON.stringify(details)).toBe(false);
        expect(statuses.pop(), JSON.stringify(details)).toBe('full');
        mend();
      }
    }
    const mend = breakMirror(app, other);
    breakDatabase(app, other);
    expect(await app.get('flush()')).toBe(false);
    expect(statuses.pop()).toBe('failed');
    mend();
  });

  test('a full database with room in the small copy is "low", and any other fault there is no reason to warn', async () => {
    const app = await ready();
    const statuses = watchSaves(app);
    breakDatabase(app, errorWith({ name: 'QuotaExceededError' }));
    expect(await app.get('flush()')).toBe(true);
    expect(statuses.pop()).toBe('low');
    breakDatabase(app, errorWith({ name: 'UnknownError' }));
    expect(await app.get('flush()')).toBe(true);
    expect(statuses.pop()).toBe('ok');
  });

  test('other tabs are told only about a save that worked', async () => {
    const told = [];
    const app = await ready({
      before: (window) => {
        window.BroadcastChannel = class {
          /** Keeps what the other tabs would hear. */
          postMessage(message) {
            told.push(message);
          }
        };
      },
    });
    await app.flush();
    told.length = 0;
    expect(await app.get('flush()')).toBe(true);
    await sleep(5);
    expect(told).toEqual(['saved']);
    const mend = breakMirror(app, errorWith({}));
    breakDatabase(app, errorWith({}));
    expect(await app.get('flush()')).toBe(false);
    await sleep(5);
    expect(told).toEqual(['saved']);
    mend();
  });
});

describe('without a database', () => {
  /** Takes the database away before the app starts, as private browsing does in some browsers. */
  const withoutDatabase = (window) => {
    delete window.indexedDB;
  };

  test('the app saves in localStorage, opens again from there, and keeps spare copies there', async () => {
    const app = await ready({ before: withoutDatabase });
    const statuses = watchSaves(app);
    await quick(app, 'only copy', 100);
    await app.flush();
    expect(statuses.at(-1)).toBe('ok');
    const again = await start({ before: withoutDatabase, ls: app.lsDump() });
    expect(loggedNames(again)).toEqual(['only copy']);
    expect(await again.get("database.keepCopy('spare', state)")).toBe(true);
    expect(JSON.parse(again.lsDump()['calorie-counter-spare']).log).toHaveLength(1);
    expect(await again.get("database.read('spare').then((copy) => copy.log.length)")).toBe(1);
    again.get("database.dropCopy('spare')");
    expect(again.lsDump()).not.toHaveProperty('calorie-counter-spare');
    expect(again.errors).toEqual([]);
  });

  test('a database that never answers holds the start up for a few seconds at most', async () => {
    const waits = [];
    const app = await start({
      before: (window) => {
        const setTimeoutBefore = window.setTimeout;
        // the test doesn't wait as long as a person would
        window.setTimeout = (action, ms) => {
          waits.push(ms);
          return setTimeoutBefore(action, ms / 100);
        };
        Object.defineProperty(window, 'indexedDB', { value: { open: () => ({}) } });
      },
    });
    expect(app.get('isLoaded')).toBe(true);
    expect(Math.max(...waits.filter((ms) => ms < 10000))).toBeLessThanOrEqual(3000);
  });
});

describe('the two copies', () => {
  test('when the database loses a write, the copy in localStorage has it', async () => {
    const idb = new IDBFactory();
    const app = await ready({ idb });
    await quick(app, 'first', 100);
    await app.flush();
    breakDatabase(app, new Error('write failed'));
    await quick(app, 'second', 100);
    await app.flush();
    const again = await start({ idb, ls: app.lsDump() });
    expect(loggedNames(again)).toEqual(['first', 'second']);
  });

  test('a record too long for localStorage goes there after all when the database fails', async () => {
    const app = await ready();
    app.w.__letters = 'x'.repeat(1_600_000);
    app.get("state.foods = [{ id: 'long', kind: 'food', name: __letters }]");
    expect(await app.get('flush()')).toBe(true);
    expect(app.lsDump()).not.toHaveProperty(RECORD_KEY);
    breakDatabase(app, new Error('write failed'));
    expect(await app.get('flush()')).toBe(true);
    expect(app.lsDump()).toHaveProperty(RECORD_KEY);
  });

  test('a write that the browser stops halfway counts as failed, and is kept in localStorage', async () => {
    const app = await ready();
    const statuses = watchSaves(app);
    addEntries(app, { name: 'kept' });
    const mend = breakMirror(app, new Error('blocked'));
    app.run(() => {
      const { connection } = database;
      const begin = connection.transaction.bind(connection);
      connection.transaction = (...given) => {
        const transaction = begin(...given);
        Promise.resolve().then(() => transaction.abort());
        return transaction;
      };
    });
    expect(await app.get('flush()')).toBe(false);
    expect(statuses).toEqual(['failed']);
    mend();
    expect(await app.get('flush()')).toBe(true);
    expect(JSON.parse(app.lsDump()[RECORD_KEY]).log[0].name).toBe('kept');
    expect(statuses).toEqual(['failed', 'ok']);
  });

  test('an old copy without a time never replaces one that has it', async () => {
    const idb = new IDBFactory();
    const app = await ready({ idb });
    await quick(app, 'in the database', 100);
    await app.flush();
    const { _saved, ...undated } = JSON.parse(app.lsDump()[RECORD_KEY]);
    expect(_saved).toBeGreaterThan(0);
    undated.log[0].name = 'undated';
    const again = await start({ idb, ls: { [RECORD_KEY]: JSON.stringify(undated) } });
    expect(loggedNames(again)).toEqual(['in the database']);
  });

  test('only scanned products that changed are written, and deleted ones are taken out', async () => {
    const idb = new IDBFactory();
    const app = await ready({ idb });
    const per100g = [100, 1, 2, 3, null, null, null, null];
    for (const code of ['0000000000017', '0000000000024', '0000000000031']) {
      addProduct(app, { code, name: code, unitName: 'bar', gramsPerUnit: 40, per100g });
    }
    await app.flush();
    app.run(() => {
      const store = database.connection.transaction('custom_barcodes', 'readwrite');
      const prototype = Object.getPrototypeOf(store.objectStore('custom_barcodes'));
      window.__writes = [];
      for (const action of ['put', 'delete']) {
        const before = prototype[action];
        prototype[action] = function (value, ...rest) {
          if (this.name === 'custom_barcodes')
            window.__writes.push(`${action} ${value.code ?? value}`);
          return before.call(this, value, ...rest);
        };
      }
      state.barcodes[1].name = 'changed';
      state.barcodes.shift();
    });
    await app.flush();
    const writes = [...app.w.__writes];
    expect(writes.sort()).toEqual(['delete 0000000000017', 'put 0000000000024']);
    const again = await start({ idb, ls: app.lsDump() });
    expect(again.get('state.barcodes.map(({ name }) => name)')).toEqual([
      'changed',
      '0000000000031',
    ]);
  });
});

describe('asking the browser to keep the data', () => {
  /** Gives the browser a storage manager that counts how often it is asked. */
  const withStorage = (details) => (window) => {
    window.__asked = 0;
    const storage = {
      persisted: async () => false,
      persist: async () => {
        window.__asked++;
        return true;
      },
      ...details,
    };
    Object.defineProperty(window.navigator, 'storage', { value: storage });
  };

  test('is done once, and not before anything is logged', async () => {
    const app = await ready({ before: withStorage() });
    await app.flush();
    expect(app.w.__asked).toBe(0);
    addEntries(app, {});
    await app.flush();
    await app.flush();
    expect(app.w.__asked).toBe(1);
  });

  test('a weigh-in or a glass of water counts as something logged', async () => {
    const app = await ready();
    expect(app.get('hasOwnData()')).toBe(false);
    app.get('state.water = [{ date: today(), ml: 200 }]');
    expect(app.get('hasOwnData()')).toBe(true);
    app.get("state.water = []; state.body = [{ id: 'a', date: today(), kg: 70 }]");
    expect(app.get('hasOwnData()')).toBe(true);
  });

  test('waits for a first tap, which browsers want before a question', async () => {
    const app = await ready({ before: withStorage() });
    addEntries(app, {});
    app.w.Object.defineProperty(app.w.navigator, 'userActivation', {
      configurable: true,
      value: { hasBeenActive: false },
    });
    await app.flush();
    expect(app.w.__asked).toBe(0);
  });

  test('is left out where it is granted already', async () => {
    const app = await ready({ before: withStorage({ persisted: async () => true }) });
    addEntries(app, {});
    await app.flush();
    expect(app.w.__asked).toBe(0);
  });

  test('You tells how much room is used, and says so when the browser doesn’t tell', async () => {
    const app = await ready({
      before: withStorage({ estimate: async () => ({ usage: 12_340_000, quota: 2_000_000_000 }) }),
    });
    expect(await app.get('describeStorage()')).toEqual({
      persisted: 'Not yet. Keep backing up.',
      use: '12.3 MB of 2000 MB',
    });
    const silent = await ready({ before: withStorage({ estimate: async () => ({ usage: 5 }) }) });
    expect((await silent.get('describeStorage()')).use).toBe('Unknown on this browser');
    const old = await ready();
    expect(await old.get('describeStorage()')).toEqual({
      persisted: 'Unknown on this browser',
      use: 'Unknown on this browser',
    });
  });
});
