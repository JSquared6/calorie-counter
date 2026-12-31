// The app lives in a folder of a shared site (username.github.io/calorie-counter/), so its paths must be relative.
import { files, read } from './project-files.js';
import { expectNone, fail, heading, pass } from './report.js';

/** The one page that needs full paths: GitHub shows it for any wrong address, at any depth. */
const NOT_FOUND_PAGE = '404.html';

const HOME_PATH = '/calorie-counter/';

/** The paths that begin with a slash, wherever the app names its own files. */
function pathsFromTheRoot() {
  const manifest = JSON.parse(read('manifest.json'));
  const manifestPaths = [
    manifest.start_url,
    manifest.scope,
    manifest.id,
    ...manifest.icons.map((/** @type {{ src: string }} */ icon) => icon.src),
  ];
  const pagePaths = files.pages
    .filter((page) => page !== NOT_FOUND_PAGE)
    .flatMap((page) => [...read(page).matchAll(/(?:src|href)="(\/[^"]*)"/g)])
    .map(([, target]) => target);
  const workerPaths = [
    ...read('js/app/updates.js').matchAll(/serviceWorker\.register\(\s*'([^']+)/g),
  ].map(([, target]) => target);
  return [...manifestPaths, ...pagePaths, ...workerPaths].filter((target) =>
    target?.startsWith('/'),
  );
}

/** The app lives in a folder of a shared site, so a path from the root would leave it. */
export function checkAddresses() {
  heading('Addresses: the app works from its own folder');
  expectNone(pathsFromTheRoot(), {
    good: 'pages, manifest and service worker use relative paths',
    bad: 'paths from the root of the site (they break in a folder)',
  });
  const [, target] = read(NOT_FOUND_PAGE).match(/url=(\/[^"';]*)/) || [];
  if (target === HOME_PATH) pass(`${NOT_FOUND_PAGE} sends wrong addresses to ${HOME_PATH}`);
  else fail(`${NOT_FOUND_PAGE} should send wrong addresses to ${HOME_PATH}, not ${target}`);
}
