/**
 * Which screen is on, as written in the address: `#today/2026-12-30` is the screen `today` with one argument.
 * @module ui/route
 */

/**
 * @typedef {{ name: string, args: string[] }} Route
 * An address: `#recipe/new` is the name `recipe` with one argument, `new`.
 */

/**
 * The screen that shows.
 * @type {Route}
 */
export let route = { name: 'today', args: [] };

/**
 * Reads the address. An unknown screen becomes Today.
 * @param {(name: string) => boolean} isKnownScreen
 */
export function readRoute(isKnownScreen) {
  let parts;
  try {
    parts = location.hash.replace(/^#/, '').split('/').map(decodeURIComponent);
  } catch {
    parts = ['today']; // a broken % code in a link
  }
  route = { name: parts[0] || 'today', args: parts.slice(1) };
  if (isKnownScreen(route.name)) return;
  history.replaceState(null, '', '#today');
  route = { name: 'today', args: [] };
}

/** True on the screens of setup and the walkthrough, which have no tab bar. */
export const isOnSetupScreen = () => ['welcome', 'howto'].includes(route.name);
