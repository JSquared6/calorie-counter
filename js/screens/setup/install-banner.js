/**
 * The banner on Today that offers to install the app. Closing it keeps it away for two weeks.
 * @module screens/setup/install-banner
 */
import { askToInstall, installPrompt, isInstalled, isPhone } from '../../app/install.js';
import { today } from '../../core/dates.js';
import { $ } from '../../core/dom.js';
import { save, state } from '../../state/store.js';
import { openInstallSteps } from './install-sheet.js';

const STAYS_AWAY_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * The banner with one of the two offers in it.
 * @param {string} title
 * @param {string} button
 */
const bannerHtml = (title, button) =>
  `<div class="banner tile" id="instBanner"><div class="t"><b>${title}</b><span>Full screen, one tap away.</span></div>` +
  `${button}<button class="x" data-dismiss aria-label="Dismiss">✕</button></div>`;

/** The banner, or nothing when the app is installed, can't be, or the banner was closed not long ago. */
export function installBannerHtml() {
  if (isInstalled()) return '';
  const { installDismissed } = state.settings;
  const isDismissed =
    installDismissed && Date.now() - new Date(installDismissed).getTime() < STAYS_AWAY_MS;
  if (isDismissed) return '';
  if (installPrompt) {
    return bannerHtml(
      'Install the app',
      '<button class="btn small primary" data-inst>Install</button>',
    );
  }
  if (isPhone()) {
    return bannerHtml(
      'Add it to your home screen',
      '<button class="btn small primary" data-how>Show me</button>',
    );
  }
  return '';
}

/** Makes its buttons work, if it is on the page. */
export function wireInstallBanner() {
  const banner = $('#instBanner');
  if (!banner) return;
  banner.addEventListener('click', (event) => {
    if (event.target.closest('[data-dismiss]')) {
      state.settings.installDismissed = today();
      save();
      banner.remove();
    } else if (event.target.closest('[data-how]')) {
      openInstallSteps();
    } else if (event.target.closest('[data-inst]')) {
      askToInstall();
    }
  });
}
