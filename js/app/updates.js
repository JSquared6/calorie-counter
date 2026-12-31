/**
 * Installing new versions. A new version downloads in the background and waits. It never interrupts: a banner offers it,
 * and it is installed with a tap.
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
  syncUpdateBanner,
} from '../ui/banners.js';
import { route } from '../ui/route.js';
import { render } from '../ui/router.js';
import { showToast } from '../ui/toast.js';

/** How often the app looks for a new version when it comes back to the front. */
const CHECK_EVERY_MS = 30 * 60 * 1000;
/** How often to look whether the person has finished what they were doing. */
const BANNER_CHECK_MS = 2000;

/**
 * The registered service worker, or null while there is none.
 * @type {ServiceWorkerRegistration | null}
 */
export let registration = null;
let isUpdateAccepted = false;
let bannerTimer = null;

/** Offers the version that has been downloaded. */
export function offerUpdate() {
  setUpdateWaiting();
  if (route.name === 'you' && !isBusy()) render();
  bannerTimer ??= setInterval(syncUpdateBanner, BANNER_CHECK_MS);
}

/** Registers `sw.js` and watches for new versions. */
export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !/^https?:/.test(location.protocol)) return;
  const { serviceWorker } = navigator;
  try {
    registration = await serviceWorker.register('sw.js'); // relative, so its scope is this folder
    serviceWorker.ready.then(({ active }) => active?.postMessage('FILL')); // fetches the barcode list
    if (registration.waiting && serviceWorker.controller) offerUpdate();
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && serviceWorker.controller) offerUpdate();
      });
    });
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

/** Looks for a new version when the app comes back into view, but not more often than `CHECK_EVERY_MS`. */
function checkWhenShown() {
  let lastCheck = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - lastCheck <= CHECK_EVERY_MS) return;
    lastCheck = Date.now();
    registration.update().catch(() => {});
  });
}

/** Installs the version that waits, unless the person has started something since the banner appeared. */
export function applyUpdate() {
  if (isBusy()) {
    syncUpdateBanner();
    return;
  }
  flush();
  isUpdateAccepted = true;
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
      ? 'Getting the update. A button shows when it’s ready.'
      : 'You have the latest version',
  );
}

$('#updGo').addEventListener('click', applyUpdate);
$('#updX').addEventListener('click', () => {
  putOffUpdate();
  showToast('You can install it any time from You.');
  if (route.name === 'you') render();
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
