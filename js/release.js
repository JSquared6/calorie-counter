/* Release plumbing: the save-trouble warning, the non-disruptive update banner, the install prompt (iOS included),
   and a "reset app files" escape hatch. */
'use strict';

/* ---------- saving trouble: plain words and a backup button (core.js saveTrouble() picks the level) ---------- */
const SaveWarn = {
  level: '', later: '',
  MSG: {
    failed: "Your latest changes couldn't be saved on this device. Save a backup now so nothing is lost.",
    full: "This device is out of space, so your latest changes couldn't be saved. Save a backup now, then free up some space.",
    low: 'This device is almost out of space for app data. Save a backup to be safe.',
  },
  show(level) {
    const urgent = level !== 'low';
    if (SaveWarn.later === level || (SaveWarn.level && SaveWarn.level !== 'low' && !urgent)) return;   // dismissed, or showing something worse
    SaveWarn.level = level;
    const el = $('#saveWarn'); if (!el) return;
    $('#saveWarnT').textContent = SaveWarn.MSG[level]; el.classList.toggle('urgent', urgent); el.hidden = false; updSync();
  },
  ok() {
    if (!SaveWarn.level) return;
    const was = SaveWarn.level; SaveWarn.level = ''; SaveWarn.later = '';
    const el = $('#saveWarn'); if (el) el.hidden = true; updSync();
    if (was !== 'low') toast('Saving works again');
  },
};
$('#saveWarn').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'saveWarnX') { SaveWarn.later = SaveWarn.level; $('#saveWarn').hidden = true; updSync(); }
  else exportData();
});

/* ---------- updates: a new version waits, and never interrupts the user mid-task ---------- */
// busy(): true while the user is in the middle of something a reload would break. Extend it for your app
// (an open form, a running session...). The banner shows only when it's false; tapping it applies the update.
const busy = () => !!(($('#sheet') && $('#sheet').open) || route.name === 'welcome');
let swReg = null, updateRequested = false, updPending = false, updLater = false, updTick = null;
function updSync() {
  const b = $('#updBanner'); if (!b) return;
  const warn = $('#saveWarn');
  b.hidden = !(updPending && !updLater && !busy() && !(warn && !warn.hidden));
}
function showUpdate() { updPending = true; updSync(); if (!updTick) updTick = setInterval(updSync, 2000); }   // catches the moment the task ends
async function registerSW() {
  if (!('serviceWorker' in navigator) || !/^https?:/.test(location.protocol)) return;
  try {
    swReg = await navigator.serviceWorker.register('sw.js');   // relative: the scope is this folder, whatever the repo is called
    const watch = w => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(); });
    if (swReg.waiting && navigator.serviceWorker.controller) showUpdate();
    swReg.addEventListener('updatefound', () => watch(swReg.installing));
    // look for a new version when the app comes back to the front, at most every 30 minutes
    let lastCheck = Date.now();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastCheck > 30 * 60e3) { lastCheck = Date.now(); swReg.update().catch(() => { }); } });
    // The very first install also fires controllerchange: only reload when the user asked for the update.
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!updateRequested) return; updateRequested = false; flush(); location.reload(); });
  } catch (e) { }
}
$('#updGo').addEventListener('click', () => {
  if (busy()) { updSync(); return; }   // something started since the banner appeared: wait
  flush(); updateRequested = true;
  if (swReg && swReg.waiting) swReg.waiting.postMessage('SKIP_WAITING'); else location.reload();
});
$('#updX').addEventListener('click', () => { updLater = true; updSync(); toast('The update installs the next time the app is fully closed and reopened.'); });

/* ---------- install: Chrome/Android get a real prompt; iPhone Safari needs Share → Add to Home Screen ---------- */
let deferredInstall = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// iPadOS reports itself as a Mac: a "Mac" with a touch screen is an iPad.
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; if (typeof render === 'function') render(); });
addEventListener('appinstalled', () => { deferredInstall = null; toast('Installed. Open it from your home screen.'); if (typeof render === 'function') render(); });
// A dismissible banner, remembered in settings for 14 days. Not shown once installed.
function installBanner() {
  if (isStandalone()) return '';
  const d = S.settings.installDismissed; if (d && (Date.now() - new Date(d).getTime()) < 14 * 864e5) return '';
  const x = '<button class="x" data-dismiss aria-label="Dismiss">✕</button>';
  if (deferredInstall) return `<div class="banner tile" id="instBanner"><div class="t"><b>Install the app</b><span>Full screen, works with no signal.</span></div><button class="btn small primary" data-inst>Install</button>${x}</div>`;
  if (isIOS()) return `<div class="banner tile" id="instBanner"><div class="t"><b>Add it to your home screen</b>
    <span class="steps"><span>1. Tap <svg viewBox="0 0 24 24" aria-label="the Share icon" role="img"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg> Share in Safari</span><span>2. Tap <b>Add to Home Screen</b></span></span></div>${x}</div>`;
  return '';
}
function wireInstallBanner() {
  const b = $('#instBanner'); if (!b) return;
  b.addEventListener('click', async e => {
    if (e.target.closest('[data-dismiss]')) { S.settings.installDismissed = today(); save(); b.remove(); }
    else if (e.target.closest('[data-inst]') && deferredInstall) { deferredInstall.prompt(); try { await deferredInstall.userChoice; } catch (x) { } deferredInstall = null; render(); }
  });
}

/* ---------- troubleshooting: clear this app's files and service worker, keep the user's data ---------- */
async function resetCache() {
  flush();
  // only this app's caches and service worker: other apps on the same origin keep theirs
  try { const keys = await caches.keys(); await Promise.all(keys.filter(k => k.startsWith(APP_ID + '-')).map(k => caches.delete(k))); } catch (e) { }
  try { const here = new URL('./', location.href).href, regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.filter(r => r.scope === here).map(r => r.unregister())); } catch (e) { }
  toast('App files cleared. Reloading…'); setTimeout(() => location.reload(), 700);
}
