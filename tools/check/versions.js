// Version numbers that must move together, and names that keep the app's data apart from its neighbours'.
import { files, read } from './project-files.js';
import { expectNone, fail, heading, pass } from './report.js';

/**
 * The value of a constant, read from the text of a file.
 * @param {string} file
 * @param {string} name
 */
const constantIn = (file, name) => read(file).match(new RegExp(`${name} = '?([^';]+)`))[1];

/** The app and its service worker carry the same version, and the changelog has an entry for it. */
function checkVersions() {
  const appVersion = constantIn('js/config.js', 'APP_VERSION');
  const [, workerVersion] = read('sw.js').match(/VERSION = APP_ID \+ '-v([^']+)'/);
  if (appVersion === workerVersion) pass(`version ${appVersion} in js/config.js and sw.js`);
  else {
    fail(`js/config.js says ${appVersion} and sw.js ${workerVersion}: phones would keep old files`);
  }
  if (read('CHANGELOG.md').includes(`## v${appVersion}`)) pass(`CHANGELOG.md has v${appVersion}`);
  else fail(`CHANGELOG.md has no entry "## v${appVersion}"`);
}

/** There is one step for each older version of the saved data. */
function checkMigrations() {
  const schemaVersion = Number(constantIn('js/config.js', 'SCHEMA_VERSION'));
  const [, steps] = read('js/state/migrations.js').match(/const MIGRATIONS = \{([\s\S]*?)\n\};/);
  const stepCount = [...steps.matchAll(/^\s*\d+:/gm)].length;
  if (stepCount === schemaVersion - 1) {
    pass(`saved-data version ${schemaVersion} has its ${stepCount} migration steps`);
  } else {
    fail(`saved-data version ${schemaVersion} needs ${schemaVersion - 1} steps, not ${stepCount}`);
  }
}

/** The app and its service worker have the same id, and everything kept in local storage starts with it. */
function checkStorageNames() {
  const appId = constantIn('js/config.js', 'APP_ID');
  const workerId = constantIn('sw.js', 'APP_ID');
  if (appId === workerId) pass(`APP_ID is "${appId}" in js/config.js and sw.js`);
  else fail(`APP_ID is "${appId}" in js/config.js but "${workerId}" in sw.js`);
  const unprefixed = files.modules.flatMap((file) =>
    [...read(file).matchAll(/localStorage\.\w+Item\(\s*'([^']+)'/g)]
      .map(([, key]) => key)
      .filter((key) => !key.startsWith(`${appId}-`))
      .map((key) => `${file}: ${key}`),
  );
  expectNone(unprefixed, {
    good: 'storage keys carry the prefix of the app',
    bad: `storage keys without the "${appId}-" prefix (every app on the site shares them)`,
  });
}

/** The checks on everything that has to change, or stay, together. */
export function checkVersionsAndNames() {
  heading('Versions, saved data and storage names');
  checkVersions();
  checkMigrations();
  checkStorageNames();
}
