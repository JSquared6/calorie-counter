/**
 * System, light or dark.
 * @module app/theme
 */
import { $$ } from '../core/dom.js';
import { state } from '../state/store.js';

/** The colour of the phone's status bar: the page background in css/tokens.css. */
const STATUS_BAR_COLOURS = { light: '#F8F7F4', dark: '#0E1110' };

/** Applies the chosen look to the page and to the phone's status bar. */
export function applyTheme() {
  const { theme } = state.settings;
  const page = document.documentElement;
  if (theme === 'system') page.removeAttribute('data-theme');
  else page.dataset.theme = theme;
  for (const meta of $$('meta[name=theme-color]')) {
    const systemTheme = /dark/.test(meta.media) ? 'dark' : 'light';
    meta.content = STATUS_BAR_COLOURS[theme === 'system' ? systemTheme : theme];
  }
}
