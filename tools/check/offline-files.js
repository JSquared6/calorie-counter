// The app must open without a connection, so the service worker's list has to name every file, and no file that is gone.
import { exists, files, filesIn, read } from './project-files.js';
import { expectNone, fail, heading, pass } from './report.js';

/** The list `ASSETS` in `sw.js`. The app's own address, `./`, stands for `index.html`. */
function precachedFiles() {
  const [, list] = read('sw.js').match(/const ASSETS = \[([\s\S]*?)\];/);
  return [...list.matchAll(/'([^']+)'/g)].map(([, file]) => file).filter((file) => file !== './');
}

/** Files that `index.html` loads, not counting other sites (another check covers those). */
const loadedByIndex = () =>
  [...read('index.html').matchAll(/(?:src|href)="([^"#]+)"/g)]
    .map(([, target]) => target.replace(/^\.\//, ''))
    .filter((target) => !/^(data:|blob:|https?:|mailto:|tel:)/.test(target));

/** The app, the service worker and the folder agree on how many files the product list has. */
function checkBarcodeList() {
  const inApp = Number(read('js/core/barcode.js').match(/PRODUCT_LIST_PARTS = (\d+)/)[1]);
  const inWorker = Number(read('sw.js').match(/BARCODE_PARTS = (\d+)/)[1]);
  const onDisk = filesIn('barcodes').filter((file) => /\/\d+\.txt$/.test(file)).length;
  if (inApp === inWorker && onDisk === inApp) pass(`the barcode list is whole: ${onDisk} files`);
  else {
    fail(
      `the barcode list has ${onDisk} files, js/core/barcode.js expects ${inApp}, sw.js ${inWorker}`,
    );
  }
}

/** `ASSETS` in `sw.js` names every file of the app, and no file that isn't there. */
export function checkOfflineFiles() {
  heading('Offline: the service worker keeps every file of the app');
  const precached = precachedFiles();
  expectNone(
    files.app.filter((file) => !precached.includes(file)),
    {
      good: 'every app file is in ASSETS',
      bad: 'on disk but not in ASSETS in sw.js (would be missing offline)',
    },
  );
  expectNone(
    precached.filter((file) => !exists(file)),
    {
      good: 'every file in ASSETS exists',
      bad: 'in ASSETS in sw.js but not on disk (updates would fail to install)',
    },
  );
  expectNone(
    loadedByIndex().filter((file) => !precached.includes(file)),
    {
      good: 'everything index.html loads is in ASSETS',
      bad: 'index.html loads files not in ASSETS',
    },
  );
  checkBarcodeList();
}
