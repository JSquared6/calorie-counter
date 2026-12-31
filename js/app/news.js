/**
 * What's new: shown once after every update, and any time from You.
 * @module app/news
 */
import { APP_VERSION } from '../config.js';
import { $, escapeHtml } from '../core/dom.js';
import { NEWS } from '../data/news.js';
import { changeSettings, state } from '../state/store.js';
import { render } from '../ui/router.js';
import { closeSheet, openSheet } from '../ui/sheet.js';

/** Version 0.1.0 didn't write down which version the person had seen. */
const FIRST_VERSION = '0.1.0';

/**
 * A version as one number, to compare: 0.7.12 is 7012.
 * @param {string} version
 */
const toVersionNumber = (version) =>
  version.split('.').reduce((total, part) => total * 1000 + Number(part), 0);

/**
 * Shows what releases changed.
 * @param {typeof NEWS} [releases]
 * @param {() => void} [onClose]
 */
export function openNews(releases = NEWS, onClose = render) {
  const sections = releases.map(({ version, changes }) => {
    const items = changes.map((change) => `<li>${escapeHtml(change)}</li>`).join('');
    return (
      `<section class="stack"><p class="eyebrow">Version ${escapeHtml(version)}</p>` +
      `<ul class="news">${items}</ul></section>`
    );
  });
  const okButton = '<button class="btn primary" id="newsDone">OK</button>';
  openSheet('What’s new', sections.join('') + okButton, { onClose });
  $('#newsDone').addEventListener('click', closeSheet);
}

/**
 * Shows every release since the last one this person saw. Someone new sees nothing, because it is all new to them.
 * @param {boolean} hasUsedApp
 * @param {() => void} onClose runs after the news was read
 */
export function showNewsOnce(hasUsedApp, onClose) {
  const { settings } = state;
  const lastSeen = settings.seen || FIRST_VERSION;
  if (settings.seen === APP_VERSION) return;
  changeSettings({ seen: APP_VERSION });
  if (!hasUsedApp) return;
  const unseen = NEWS.filter(({ version }) => toVersionNumber(version) > toVersionNumber(lastSeen));
  if (!unseen.length) return;
  openNews(unseen, () => {
    render();
    onClose();
  });
}
