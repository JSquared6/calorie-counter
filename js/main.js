/* Router and start-up. Loads last.
   - a fresh #view per render (handlers never stack up), wired by AFTER[screen]
   - every value from S goes through esc() in templates
   - a crash card instead of a blank screen */
'use strict';

function parseRoute() {
  let parts; try { parts = location.hash.replace(/^#/, '').split('/').map(decodeURIComponent); } catch (e) { parts = ['today']; }
  route = { name: parts[0] || 'today', args: parts.slice(1) };
  if (!own(SCREENS, route.name)) { history.replaceState(null, '', '#today'); route = { name: 'today', args: [] }; }   // unknown → today
}
function go(h) { if (location.hash === h) render(); else location.hash = h; }
let shown = '';
function render() {
  parseRoute(); if (!loaded) return;
  $$('.tabbar a').forEach(a => a.dataset.tab === route.name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('.tabbar').hidden = ['welcome', 'howto'].includes(route.name);
  const old = $('#view'), v = old.cloneNode(false); v.className = 's-' + route.name; old.replaceWith(v);
  try { v.innerHTML = SCREENS[route.name](); paint(v); if (AFTER[route.name]) AFTER[route.name](v); }
  catch (e) {
    console.error(e);
    v.innerHTML = `<section class="tile wide"><h2>Something went wrong</h2><p class="muted">Your data is safe. Try going back, or reload.</p><button class="btn primary" id="crashReload">Reload</button></section>`;
    $('#crashReload').addEventListener('click', () => location.reload());
  }
  if (shown !== route.name) { shown = route.name; scrollTo(0, 0); } updSync();
}
addEventListener('hashchange', () => { closeSheet(); render(); });
// Today starts at the time it is now. For another day that would be a guess, so it starts blank.
$('#addBtn').addEventListener('click', () => { const d = route.name === 'today' ? dayArg() : today(); traySheet(d, '', d === today() ? atNow() : ''); });
// System / Light / Dark. The phone's status bar follows the choice too.
const BAR = { light: '#F8F7F4', dark: '#0E1110' };
function applyTheme() {
  const t = S.settings.theme, r = document.documentElement; if (t === 'system') r.removeAttribute('data-theme'); else r.dataset.theme = t;
  $$('meta[name=theme-color]').forEach(m => { m.content = BAR[t === 'system' ? (/dark/.test(m.media) ? 'dark' : 'light') : t]; });
}
// The day changes at midnight while the app sits open: show the new day when it comes back to the front.
let seenDay = today();
document.addEventListener('visibilitychange', () => { if (document.hidden || seenDay === today()) return; seenDay = today(); if (loaded && !busy()) render(); });

/* ======================= START-UP ======================= */
// Two tabs of the app pick up each other's saves instead of overwriting them.
async function reloadFromDB() { const d = await DB.get('state'); if (d && (d._saved || 0) > (S._saved || 0)) { S = hydrate(d); loaded = true; applyTheme(); if (!busy()) render(); } }
(async () => {
  await DB.open();
  const d = await DB.get('state');
  S = d ? hydrate(d) : BLANK(); loaded = true;
  // 'cleared' comes from Start over in another tab: a save still waiting here would bring the data back.
  // Until the new record is read, this tab saves nothing.
  try { DB.bc = new BroadcastChannel(APP_ID); DB.bc.onmessage = e => { if (e.data === 'saved') reloadFromDB(); if (e.data === 'cleared') { clearTimeout(saveT); S = BLANK(); loaded = false; setTimeout(reloadFromDB, 2000); } }; } catch (e) { }
  addEventListener('storage', e => { if (e.key === `${APP_ID}-state`) reloadFromDB(); });
  const known = S.settings.welcomed || hasOwnWork(); applyTheme(); if (!known && !/^#welcome/.test(location.hash)) history.replaceState(null, '', '#welcome'); render(); newsOnce(known); if (known) askGoalOnce();   // after what's new, if that is showing
  registerSW();
})();
