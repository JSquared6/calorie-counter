// What a phone needs before it can put the app on the home screen.
import { read } from './project-files.js';
import { expectNone, heading } from './report.js';

/**
 * What the head of the page must hold.
 * @type {Record<string, RegExp>}
 */
const PAGE_TAGS = {
  'viewport with viewport-fit=cover': /name="viewport"[^>]*viewport-fit=cover/,
  'manifest link': /rel="manifest"/,
  'apple-touch-icon': /rel="apple-touch-icon"/,
  'apple-mobile-web-app-capable': /name="apple-mobile-web-app-capable"/,
  'theme-color': /name="theme-color"/,
};

/**
 * The icons in the manifest. Without a maskable one, Android crops the plain one.
 * @type {Record<string, (icon: Record<string, string>) => boolean>}
 */
const ICONS = {
  '192x192 icon': (icon) => icon.sizes === '192x192',
  '512x512 icon': (icon) => icon.sizes === '512x512',
  'maskable icon': (icon) => icon.purpose?.includes('maskable'),
};

/** What Android and iPhone need before the app can go on the home screen. */
export function checkInstall() {
  heading('Install: ready for the home screen');
  const page = read('index.html');
  const { icons } = JSON.parse(read('manifest.json'));
  const missing = [
    ...Object.keys(PAGE_TAGS).filter((name) => !PAGE_TAGS[name].test(page)),
    ...Object.keys(ICONS).filter((name) => !icons.some(ICONS[name])),
  ];
  expectNone(missing, {
    good: 'index.html and the manifest have all that phones ask for',
    bad: 'missing from index.html or manifest.json',
  });
}
