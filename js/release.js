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
const busy = () => !!(($('#sheet') && $('#sheet').open) || ['welcome', 'howto'].includes(route.name));
let swReg = null, updateRequested = false, updPending = false, updLater = false, updTick = null;
function updSync() {
  const b = $('#updBanner'); if (!b) return;
  const warn = $('#saveWarn');
  b.hidden = !(updPending && !updLater && !busy() && !(warn && !warn.hidden));
}
function showUpdate() { updPending = true; updSync(); if (route.name === 'you' && !busy()) render(); if (!updTick) updTick = setInterval(updSync, 2000); }   // catches the moment the task ends
async function registerSW() {
  if (!('serviceWorker' in navigator) || !/^https?:/.test(location.protocol)) return;
  try {
    swReg = await navigator.serviceWorker.register('sw.js');   // relative: the scope is this folder, whatever the repo is called
    const watch = w => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(); });
    navigator.serviceWorker.ready.then(r => r.active && r.active.postMessage('FILL'));   // the barcode list, or what is still missing of it
    if (swReg.waiting && navigator.serviceWorker.controller) showUpdate();
    swReg.addEventListener('updatefound', () => watch(swReg.installing));
    // look for a new version when the app comes back to the front, at most every 30 minutes
    let lastCheck = Date.now();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastCheck > 30 * 60e3) { lastCheck = Date.now(); swReg.update().catch(() => { }); } });
    // The very first install also fires controllerchange: only reload when the user asked for the update.
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!updateRequested) return; updateRequested = false; flush(); location.reload(); });
  } catch (e) { }
}
function applyUpdate() {
  if (busy()) { updSync(); return; }   // something started since the banner appeared: wait
  flush(); updateRequested = true;
  if (swReg && swReg.waiting) swReg.waiting.postMessage('SKIP_WAITING'); else location.reload();
}
$('#updGo').addEventListener('click', applyUpdate);
// The row on You: installs a version that is waiting, also after "Not now", or looks for one.
async function checkUpdate() {
  if (updPending) return applyUpdate();
  if (navigator.onLine === false) return toast('No signal. Try again when you’re online.');
  toast('Looking for an update…');
  try { await swReg.update(); } catch (e) { return toast('Couldn’t check just now. Try again later.'); }
  if (!updPending) toast(swReg.installing || swReg.waiting ? 'Getting the update. A button shows when it’s ready.' : 'You have the latest version');
}
$('#updX').addEventListener('click', () => { updLater = true; updSync(); toast('You can install it any time from You.'); if (route.name === 'you') render(); });

/* ---------- what's new: shown once after every update, and any time from You ---------- */
// Newest first, in plain words, for the person using the app. Every release adds one (a test checks).
const NEWS = [
  { v: '0.7.0', what: ['Cooked supper from a recipe? Tap + Log, then Recipe, and paste or type the ingredients. The app works out the calories in a serving. No nutrition facts needed.', 'It marks anything it isn’t sure of, so you can fix it with a tap. It remembers the foods you pick for next time.', 'Recipes are saved with your favorites, so having it again takes one tap.', 'Track your water: tap + on the new Water card on Today to add a glass. Tap the card for other sizes and your daily goal. You can turn it off under You.', 'Share the app with a friend, under You: send them the link, or let them scan a code from your screen.'] },
  { v: '0.6.0', what: ['Search and Scan now sit at the bottom of Today, one tap away.', 'About 144,000 products now come with the app, so a scan no longer asks another website. Anything else you type in once.', 'The app notices when a product’s serving size is missing or its numbers look wrong. Type the calories from the label and it works out the rest.', 'Log by the scoop, slice, bar or bottle, or switch to grams. Tap 0.5×, 1×, 1.5× or 2×, for new food and for food already in your log.', 'Change a scanned product once and your phone remembers it.', 'Tap the star on any food to make it a favorite.', 'Export and import a backup under You. It includes your scanned products.'] },
  { v: '0.5.1', what: ['The app no longer describes itself as working with no signal, because looking up a new barcode needs the internet.', 'Nothing else has changed. Products you’ve already scanned are still saved on your phone.'] },
  { v: '0.5.0', what: ['A calmer + Log button, with “Same as yesterday” in it: take one meal, or the whole day.', 'Foods start at a size you can picture, such as 6 pieces of sushi. Oat milk is in the list too.', 'Your calories in bigger, bolder type. They count to the new number when you log.', 'Tap a bar on Progress to see that day, and open it.', 'After a few weeks, Progress tells you something about how you eat.'] },
  { v: '0.4.3', what: ['There’s now a welcome page to share with a friend: jsquared6.github.io/calorie-counter/welcome/', 'Nothing else in the app has changed.'] },
  { v: '0.4.2', what: ['Cans scan faster: the app can now read a barcode that bends round one.', 'Scanned drinks and snacks more often show the numbers on the label. If they don’t match, one tap tries the other reading.', 'Start over, near the bottom of You: clear just the food log, or erase everything on this device.'] },
  { v: '0.4.0', what: ['The app now asks what you want to do: lose, maintain or gain weight. Change it any time under You, then Goal.', 'Choosing a pace shows the calories a day, the change to expect each week, and about when you’d reach your goal weight.', 'Maintaining needs no pace: your target matches what you burn.'] },
  { v: '0.3.1', what: ['A new app icon: the FMF crosshair, filling up like your calorie arc.', 'Android may take a few days to change it on your home screen. An iPhone keeps the old one. Don’t remove the app to change it: that can erase your log.'] },
  { v: '0.3.0', what: ['A calmer Today: an open arc, three small rings, and a card for each time you ate.', 'One + Log button. Tap +100 cal for a quick guess, or add a usual food with one tap.', 'Drag a ruler to set an amount, your weight or your target. Typing still works.', 'Swipe a food to the left to duplicate or delete it.', 'A short walkthrough, and steps for adding the app to your home screen, both in You.', 'A smaller download.'] },
  { v: '0.2.0', what: ['Scanning reads barcodes from the live camera, any way up.', 'Your day runs by the time you ate. Scroll to a time, then say which meal it was.', 'Favorites: save a meal you have often and add it with one tap.', 'It looks right with the phone turned sideways.', 'Fresh sage green colours.', 'A button for the FMF Fitness App, and one to check for updates, both in You.'] },
  { v: '0.1.0', what: ['The first version: your food, a daily target, barcodes, weight and progress.'] },
];
const verNum = v => v.split('.').reduce((a, x) => a * 1000 + +x, 0);
function newsSheet(list = NEWS, then = render) { sheet('What’s new', list.map(n => `<section class="stack"><p class="eyebrow">Version ${esc(n.v)}</p><ul class="news">${n.what.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>`).join('') + '<button class="btn primary" id="newsOk">OK</button>', { onClose: then }); $('#newsOk').addEventListener('click', closeSheet); }
// Someone who skipped versions sees them all. Someone new sees nothing: it's all new. 0.1.0 didn't keep a version.
function newsOnce(known) {
  const st = S.settings, from = st.seen || '0.1.0'; if (st.seen === APP_VERSION) return; st.seen = APP_VERSION; if (!known) return; save();
  const l = NEWS.filter(n => verNum(n.v) > verNum(from)); if (l.length) newsSheet(l, () => { render(); askGoalOnce(); });
}

/* ---------- install: Chrome/Android get a real prompt; everyone else gets the steps (js/guide.js) ---------- */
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
  if (deferredInstall) return `<div class="banner tile" id="instBanner"><div class="t"><b>Install the app</b><span>Full screen, one tap away.</span></div><button class="btn small primary" data-inst>Install</button>${x}</div>`;
  if (onPhone()) return `<div class="banner tile" id="instBanner"><div class="t"><b>Add it to your home screen</b><span>Full screen, one tap away.</span></div><button class="btn small primary" data-how>Show me</button>${x}</div>`;
  return '';
}
async function askInstall() { const d = deferredInstall; if (!d) return; d.prompt(); try { await d.userChoice; } catch (x) { } deferredInstall = null; render(); }
function wireInstallBanner() {
  const b = $('#instBanner'); if (!b) return;
  b.addEventListener('click', e => {
    if (e.target.closest('[data-dismiss]')) { S.settings.installDismissed = today(); save(); b.remove(); }
    else if (e.target.closest('[data-how]')) installSheet();
    else if (e.target.closest('[data-inst]')) askInstall();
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
