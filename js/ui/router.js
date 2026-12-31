/**
 * Showing screens. Each screen registers itself under a name; the name in the address says which one is drawn.
 *
 * Every draw gets a fresh `#view` element, so the handlers of the last one go with it and never stack up.
 * @module ui/router
 */
import { $, $$, applyDataStyles } from '../core/dom.js';
import { isLoaded } from '../state/store.js';
import { syncUpdateBanner } from './banners.js';
import { isOnSetupScreen, readRoute, route } from './route.js';

/**
 * @typedef {object} Screen
 * A screen.
 * @property {() => string} html its HTML. Everything from saved data has to go through `escapeHtml()`.
 * @property {(view: HTMLElement) => void} [wire] adds its handlers, once the HTML is on the page
 */

/**
 * Every screen by the name in its address (`#progress`). Each screen file adds itself.
 * @type {Map<string, Screen>}
 */
export const screens = new Map();

/**
 * Makes a screen available as `#name`.
 * @param {string} name
 * @param {Screen} screen
 */
export function registerScreen(name, screen) {
  screens.set(name, screen);
}

const CRASH_CARD = `<section class="tile wide"><h2>Something went wrong</h2>
  <p class="muted">Your data is safe. Try going back, or reload.</p>
  <button class="btn primary" id="crashReload">Reload</button></section>`;

/** The screen drawn last, to know when to go back to the top of the page. */
let drawnScreen = '';

/** Marks the tab of the screen that is open, and hides the bar during the setup. */
function updateTabBar() {
  for (const tab of $$('.tabbar a')) {
    if (tab.dataset.tab === route.name) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  $('.tabbar').hidden = isOnSetupScreen();
}

/** Draws the screen in the address. Call it after changing something it shows. */
export function render() {
  readRoute((name) => screens.has(name));
  if (!isLoaded) return;
  updateTabBar();
  const oldView = $('#view');
  const view = oldView.cloneNode(false);
  view.className = 's-' + route.name;
  oldView.replaceWith(view);
  const screen = screens.get(route.name);
  try {
    view.innerHTML = screen.html();
    applyDataStyles(view);
    screen.wire?.(view);
  } catch (error) {
    console.error(error);
    view.innerHTML = CRASH_CARD;
    $('#crashReload').addEventListener('click', () => location.reload());
  }
  if (drawnScreen !== route.name) {
    drawnScreen = route.name;
    scrollTo(0, 0);
  }
  syncUpdateBanner();
}

/**
 * Goes to a screen.
 * @param {string} hash for example `#progress`
 */
export function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash; // the hashchange handler in main.js draws it
}
