/**
 * Installing new versions. A new version downloads in the background and waits. A popup offers it once the
 * person isn't in the middle of something, and it is installed with a tap. `app/news.js` then says what changed.
 * @module app/updates
 */
import { APP_ID } from '../config.js';
import { $ } from '../core/dom.js';
import { flush } from '../state/store.js';
import {
  isBusy,
  isUpdateWaiting,
  putOffUpdate,
  setUpdateWaiting,
  shouldOfferUpdate,
  syncUpdatePopup,
} from '../ui/banners.js';
import { route } from '../ui/route.js';
import { render } from '../ui/router.js';
import { showToast } from '../ui/toast.js';

/**
 * How long the app waits before it looks for a new version again, when it comes back to the front. Phones keep an app
 * open in the background for days, so this is when most updates are found. Looking costs one small file.
 */
const CHECK_AGAIN_AFTER_MS = 60 * 1000;
/** How often to look whether the person has finished what they were doing. */
const POPUP_CHECK_MS = 2000;

/**
 * The registered service worker, or null while there is none.
 * @type {ServiceWorkerRegistration | null}
 */
export let registration = null;
let isUpdateAccepted = false;
let popupTimer = null;

/** Offers the version that has been downloaded. */
export function offerUpdate() {
  setUpdateWaiting();
  if (route.name === 'you' && !isBusy()) render();
  popupTimer ??= setInterval(syncUpdatePopup, POPUP_CHECK_MS);
}

/** Registers `sw.js` and watches for new versions. */
export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !/^https?:/.test(location.protocol)) return;
  const { serviceWorker } = navigator;
  try {
    registration = await serviceWorker.register('sw.js'); // relative, so its scope is this folder
    serviceWorker.ready.then(({ active }) => active?.postMessage('FILL')); // fetches the barcode list
    if (registration.waiting && serviceWorker.controller) offerUpdate();
    offerOnceInstalled(registration.installing); // the browser may have found it before this line ran
    registration.addEventListener('updatefound', () => offerOnceInstalled(registration.installing));
    checkWhenShown();
    serviceWorker.addEventListener('controllerchange', () => {
      if (!isUpdateAccepted) return; // the very first install also ends up here
      isUpdateAccepted = false;
      flush();
      location.reload();
    });
  } catch {
    // The app works without it, but only with a connection.
  }
}

/**
 * Offers a version as soon as it has been downloaded. The very first install isn't an update, and isn't offered.
 * @param {ServiceWorker | null} worker the version that is downloading, if any
 */
function offerOnceInstalled(worker) {
  worker?.addEventListener('statechange', () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate();
  });
}

/** Looks for a new version when the app comes back to the front. */
function checkWhenShown() {
  let lastCheck = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - lastCheck < CHECK_AGAIN_AFTER_MS) return;
    lastCheck = Date.now();
    registration.update().catch(() => {});
  });
}

/** Installs the version that waits, unless the person has started something since the popup appeared. */
export function applyUpdate() {
  if (isBusy()) {
    syncUpdatePopup();
    return;
  }
  flush();
  isUpdateAccepted = true;
  $('#updateNow').textContent = 'Updating…';
  if (registration?.waiting) registration.waiting.postMessage('SKIP_WAITING');
  else location.reload();
}

/** The row on You: installs a version that waits, or looks for one. */
export async function checkForUpdate() {
  if (isUpdateWaiting) {
    applyUpdate();
    return;
  }
  if (navigator.onLine === false) {
    showToast('No signal. Try again when you’re online.');
    return;
  }
  showToast('Looking for an update…');
  try {
    await registration.update();
  } catch {
    showToast('Couldn’t check just now. Try again later.');
    return;
  }
  if (isUpdateWaiting) return;
  const isDownloading = registration.installing || registration.waiting;
  showToast(
    isDownloading
      ? 'Getting the update. A message shows when it’s ready.'
      : 'You have the latest version',
  );
}

$('#updateNow').addEventListener('click', applyUpdate);
/** Closes the popup until the next version, and says where the update can still be found. */
function installLater() {
  putOffUpdate();
  showToast('You can install it any time from You.');
  if (route.name === 'you') render();
}
$('#updateLater').addEventListener('click', installLater);
$('#updatePopup').addEventListener('close', () => {
  // Closed with the phone's Back button. When the app closed it, to make way for something else, it isn't due now.
  if (shouldOfferUpdate()) installLater();
});

/* ---------- troubleshooting ---------- */

const RELOAD_DELAY_MS = 700; // time to read the message

/** Clears this app's files and service worker, and keeps the person's data. Other apps on the same origin keep theirs. */
export async function reloadAppFiles() {
  flush();
  try {
    const names = await caches.keys();
    const ours = names.filter((name) => name.startsWith(APP_ID + '-'));
    await Promise.all(ours.map((name) => caches.delete(name)));
  } catch {
    // no caches in this browser
  }
  try {
    const scope = new URL('./', location.href).href;
    const registrations = await navigator.serviceWorker.getRegistrations();
    const ours = registrations.filter((other) => other.scope === scope);
    await Promise.all(ours.map((other) => other.unregister()));
  } catch {
    // no service worker in this browser
  }
  showToast('App files cleared. Reloading…');
  setTimeout(() => location.reload(), RELOAD_DELAY_MS);
}
