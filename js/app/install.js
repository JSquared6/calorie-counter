/**
 * Putting the app on the home screen. Chrome and Android offer a real button; everyone else gets the steps
 * (`screens/setup/install-sheet.js`).
 * @module app/install
 */
import { render } from '../ui/router.js';
import { showToast } from '../ui/toast.js';

/**
 * The browser's own install prompt, kept until the person asks for it. Null when there is none.
 * @type {any}
 */
export let installPrompt = null;

/** True when the app was opened from the home screen. */
export const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches ||
  /** @type {any} */ (navigator).standalone === true;

/** An iPhone or iPad. An iPad says it is a Mac, but no Mac has a touch screen. */
export const isAppleMobile = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** True on a phone or tablet, where the app belongs on the home screen. */
export const isPhone = () => isAppleMobile() || /android/i.test(navigator.userAgent);

/** Shows the browser's install prompt, if there is one. */
export async function askToInstall() {
  const prompt = installPrompt;
  if (!prompt) return;
  prompt.prompt();
  try {
    await prompt.userChoice;
  } catch {
    // closed without a choice
  }
  installPrompt = null;
  render();
}

addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  render();
});

addEventListener('appinstalled', () => {
  installPrompt = null;
  showToast('Installed. Open it from your home screen.');
  render();
});
