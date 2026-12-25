/* The short walkthrough after setup, and how to put the app on the home screen. Both can be opened again under You. */
'use strict';

const SHARE = '<svg viewBox="0 0 24 24" aria-label="the Share icon" role="img"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
// [title, words, a small picture made of the app's own parts (nothing in it can be tapped)]
const GUIDE = [
  ['Log what you eat', 'Tap <b>+ Log</b> at the bottom. Pick a food you have often, search, or scan a barcode. In a hurry? Tap <b>+100 cal</b> and move on.',
    '<div class="chips"><span class="chip">+100 cal</span><span class="chip">+250 cal</span></div><span class="logpill">+ Log</span>'],
  ['Say how much, and when', 'Drag the ruler, or tap the number to type it. Tap the time to change it, then pick the meal. You can leave either one blank.',
    `<div class="g-amt"><b>1.5</b><span>cups</span><span class="at"><b>${esc(fmtAt('08:15'))}</b></span></div><svg class="g-rule" viewBox="0 0 240 44">${Array.from({ length: 21 }, (_, i) => `<path d="M${i * 12} 6v${i % 4 === 2 ? 24 : 14}"/>`).join('')}<path class="v" d="M120 0v40"/></svg>`],
  ['Change anything', 'Tap a food to edit it. Swipe it to the left to duplicate or delete it, and Undo brings it back. Your log stays on this phone, so save a backup now and then, under <b>You</b>.',
    '<div class="g-row"><span>Banana</span><span class="num">105</span><b>Duplicate</b><b class="del">Delete</b></div>'],
];
let afterSetup = null, guideFrom = '#today';   // the words for the calm moment at the end of a first run, and where the last page leads
SCREENS.howto = () => {
  const i = Math.max(1, Math.min(GUIDE.length, +route.args[0] || 1)), [title, words, pic] = GUIDE[i - 1], last = i === GUIDE.length;
  return `<div class="welcome stack"><div class="dots" role="img" aria-label="Page ${i} of ${GUIDE.length}">${GUIDE.map((_, k) => `<i class="${k < i ? 'on' : ''}"></i>`).join('')}</div><div class="demo tile" aria-hidden="true">${pic}</div><h1 class="title">${title}</h1><p class="lead">${words}</p>
    <div class="wfoot"><button class="btn primary" id="gNext">${last ? (guideFrom === '#you' ? 'Done' : 'Start') : 'Next'}</button>${last ? '' : '<button type="button" class="linkbtn" id="gSkip">Skip</button>'}</div></div>`;
};
AFTER.howto = () => {
  const i = Math.max(1, Math.min(GUIDE.length, +route.args[0] || 1)), done = () => { const m = afterSetup, to = guideFrom; afterSetup = null; guideFrom = '#today'; go(to); if (m != null) moment('You’re all set', m); };
  $('#gNext').addEventListener('click', () => { Haptic.tap(); if (i < GUIDE.length) go('#howto/' + (i + 1)); else done(); }); const s = $('#gSkip'); if (s) s.addEventListener('click', done);
};

/* ---------- the home screen ---------- */
const onPhone = () => isIOS() || /android/i.test(navigator.userAgent);
const HOME = {
  ios: () => [`Open this page in <b>Safari</b>.`, `Tap ${SHARE} <b>Share</b>. If you don’t see it, tap <b>•••</b> next to the address first.`, 'Scroll down and tap <b>Add to Home Screen</b>.', 'If it asks, leave <b>Open as Web App</b> on. Tap <b>Add</b>.'],
  android: () => ['Open this page in <b>Chrome</b>.', 'Tap <b>⋮</b> at the top right.', 'Tap <b>Add to Home screen</b>, then <b>Install</b>.'],
};
// carryOn: what the button at the bottom does during setup. Without it the sheet just closes.
function installSheet(carryOn) {
  sheet('Add it to your home screen', `<p class="muted">It opens like any other app, full screen, and works with no signal.</p>${seg('hOs', [['ios', 'iPhone'], ['android', 'Android']], isIOS() ? 'ios' : 'android', 'Your phone')}<div id="hSteps" class="stack"></div>${carryOn ? '<button type="button" class="btn" id="hGo">Not now, carry on here</button>' : ''}`);
  const draw = os => {
    $('#hSteps').innerHTML = `${os === 'android' && deferredInstall ? '<button type="button" class="btn primary" id="hInst">Install now</button><p class="muted center">Or do it yourself:</p>' : ''}<ol class="how">${HOME[os]().map(x => `<li><span>${x}</span></li>`).join('')}</ol>${os === 'ios' ? `<p class="note"><span><b>Then always open it from the home screen</b><small>The app there keeps its own log, separate from Safari. ${hasOwnWork() ? 'To bring over what you have here, save a backup under You and restore it in the app.' : 'So add it first, and set it up there.'}</small></span></p>` : '<p class="muted">In Samsung Internet, tap <b>☰</b> at the bottom right, then <b>Add page to</b>, then <b>Home screen</b>.</p>'}`;
    const b = $('#hInst'); if (b) b.addEventListener('click', async () => { await askInstall(); closeSheet(); if (carryOn) carryOn(); });
  };
  wireSeg('hOs', draw); draw(segVal('hOs')); if (carryOn) $('#hGo').addEventListener('click', () => { closeSheet(); carryOn(); });
}
