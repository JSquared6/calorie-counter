// What the app does around the log: backup files, updates, the text size and fetching the product list.
import { describe, expect, test } from 'vitest';
import { ready } from './app-driver.js';

/** Gives the phone a share menu that answers so. */
const shareMenu = (app, share, canShare = true) => {
  Object.assign(app.w.navigator, { canShare: () => canShare, share });
};
/** Makes a backup and gives the message. */
const backUp = async (app) => {
  await app.get('exportBackup()');
  return app.toast();
};

describe('a backup', () => {
  test('goes to the share menu of a phone', async () => {
    const app = await ready();
    const shared = [];
    shareMenu(app, async (what) => shared.push(what));
    expect(await backUp(app)).toBe('Backup saved');
    expect(shared[0].files[0].name).toMatch(/^calorie-counter-backup-\d{4}-\d\d-\d\d\.json$/);
    expect(app.urls.clicks).toEqual([]);
    expect(app.get('state.settings.lastBackup')).toBe(app.get('today()'));
  });

  test('is not noted as made when the menu was closed, and is downloaded when it fails', async () => {
    const app = await ready();
    /** A share menu that ends in this fault. */
    const failWith = (name) => async () => {
      throw Object.assign(new Error(name), { name });
    };
    shareMenu(app, failWith('AbortError'));
    app.get("showToast('')");
    expect(await backUp(app)).toBe('');
    expect(app.get('state.settings.lastBackup')).toBe('');
    shareMenu(app, failWith('NotAllowedError'));
    expect(await backUp(app)).toBe('Backup saved to your downloads');
    expect(app.get('state.settings.lastBackup')).not.toBe('');
  });

  test('is downloaded where files can’t be shared', async () => {
    const app = await ready();
    let shares = 0;
    shareMenu(app, async () => shares++, false);
    expect(await backUp(app)).toBe('Backup saved to your downloads');
    expect(shares).toBe(0);
  });

  test('of more than 80 MB is refused unread', async () => {
    const app = await ready();
    /** The message after picking a file of this size. */
    const pick = (size) => {
      app.get("showToast('')");
      const file = new app.w.File(['{}'], 'backup.json');
      Object.defineProperty(file, 'size', { value: size });
      app.w.eval('importBackup')({ target: { files: [file], value: '' } });
      return app.toast();
    };
    expect(pick(80e6 + 1)).toBe('That file is too big to be a backup');
    expect(pick(80e6)).toBe('');
    app.w.eval('importBackup')({ target: { files: [], value: '' } }); // the picker was closed
  });

  test('that can’t be saved leaves everything as it was', async () => {
    const app = await ready();
    app.get("state.profile.name = 'Before'");
    const file = app.run(() => {
      const other = JSON.parse(backupText());
      other.data.profile.name = 'After';
      database.write = async () => false;
      return JSON.stringify(other);
    });
    expect(await app.importText(file)).toMatch(/Nothing was changed/);
    expect(app.get('state.profile.name')).toBe('Before');
    expect(app.get('importDate()')).toBe('');
  });

  test('an import with nothing left to undo says so', async () => {
    const app = await ready();
    await app.get('undoImport()');
    expect(app.toast()).toBe('Nothing to undo');
  });
});

describe('looking for an update', () => {
  /** The message after looking for one, with a registration like this. */
  const look = async (app, details) => {
    app.w.found = details;
    await app.get(
      'registration = { update: async () => {}, installing: null, waiting: null, ...window.found }, checkForUpdate()',
    );
    return app.toast();
  };

  test('says what came of it', async () => {
    const app = await ready();
    expect(await look(app, {})).toBe('You have the latest version');
    expect(await look(app, { installing: {} })).toMatch(/^Getting the update/);
    expect(await look(app, { waiting: {} })).toMatch(/^Getting the update/);
    /** Looking that gets no answer. */
    const update = () => Promise.reject(new Error('no answer'));
    expect(await look(app, { update })).toMatch(/^Couldn’t check just now/);
    Object.defineProperty(app.w.navigator, 'onLine', { value: false, configurable: true });
    expect(await look(app, {})).toMatch(/^No signal/);
  });
});

describe('Reload app files', () => {
  test('clears the files and the service worker of this app, and leaves those of others alone', async () => {
    const app = await ready();
    const own = app.get('APP_ID') + '-v1';
    const files = new Set([own, 'fmf-v9', 'calorie-counters']);
    app.w.caches = { keys: async () => [...files], delete: async (name) => files.delete(name) };
    const gone = [];
    /** The service worker of the app at this address. */
    const worker = (path) => {
      const scope = new URL(path, app.w.location.href).href;
      return { scope, unregister: async () => gone.push(path) };
    };
    Object.defineProperty(app.w.navigator, 'serviceWorker', {
      value: { getRegistrations: async () => [worker('./'), worker('../fmf-program/')] },
    });
    await app.get('reloadAppFiles()');
    expect([...files]).toEqual(['fmf-v9', 'calorie-counters']);
    expect(gone).toEqual(['./']);
    expect(app.toast()).toMatch(/^App files cleared/);
  });
});

describe('the text size', () => {
  test('a page up to 22.5 letters wide is narrow, and up to 18.75 tiny', async () => {
    const app = await ready();
    const page = app.w.document.documentElement;
    page.style.fontSize = '20px';
    /** The classes of a page this wide, with letters of 20 px. */
    const classes = (width) => {
      Object.defineProperty(page, 'clientWidth', { value: width, configurable: true });
      app.w.dispatchEvent(new app.w.Event('resize'));
      return ['narrow', 'tiny'].filter((name) => page.classList.contains(name));
    };
    expect(classes(451)).toEqual([]);
    expect(classes(450)).toEqual(['narrow']);
    expect(classes(376)).toEqual(['narrow']);
    expect(classes(375)).toEqual(['narrow', 'tiny']);
    expect(classes(0)).toEqual([]); // not laid out yet
  });
});

describe('the water ruler', () => {
  test('goes to 160 ounces, or 5 litres by 50 ml', async () => {
    const app = await ready();
    /** The most on the ruler, and how many numbers are on it. */
    const ruler = (units) => {
      app.get(`state.settings.units = '${units}'; openWater(today())`);
      const most = Number(app.$('#waterRuler').getAttribute('aria-valuemax'));
      return [most, app.$$('#waterRuler .major b').length];
    };
    expect(ruler('us')).toEqual([160, 21]);
    expect(ruler('metric')).toEqual([5000, 21]);
  });
});
