/**
 * Start-up. Importing a screen registers it, so every screen has to be imported here.
 * @module main
 */
import { showNewsOnce } from './app/news.js';
import { followTextSize } from './app/text-room.js';
import { applyTheme } from './app/theme.js';
import { registerServiceWorker } from './app/updates.js';
import { APP_ID } from './config.js';
import { today } from './core/dates.js';
import { $ } from './core/dom.js';
import { openTray } from './screens/log/tray.js';
import './screens/progress/progress.js';
import './screens/setup/walkthrough.js';
import './screens/setup/welcome.js';
import { shownDay, startingTime } from './screens/today/day.js';
import './screens/today/today.js';
import { askGoalOnce } from './screens/you/profile-sheets.js';
import './screens/you/you.js';
import { database, STATE_KEY } from './state/database.js';
import { hydrate } from './state/hydrate.js';
import { createBlankState } from './state/model.js';
import {
  cancelSave,
  connectTabs,
  hasOwnData,
  isLoaded,
  replaceState,
  setLoaded,
  state,
} from './state/store.js';
import { isBusy } from './ui/banners.js';
import { route } from './ui/route.js';
import { render } from './ui/router.js';
import { closeSheet } from './ui/sheet.js';

/* ---------- the page around the screens ---------- */

followTextSize();

addEventListener('hashchange', () => {
  closeSheet();
  render();
});

$('#logButton').addEventListener('click', () => {
  const date = route.name === 'today' ? shownDay() : today();
  openTray({ date, meal: '', at: startingTime(date) });
});

// The day changes at midnight while the app sits open: show the new day when it comes back to the front.
let lastSeenDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || lastSeenDay === today()) return;
  lastSeenDay = today();
  if (isLoaded && !isBusy()) render();
});

/* ---------- two tabs of the app ---------- */

/** How long the other tab gets to write its new record. */
const CLEARED_WAIT_MS = 2000;

/** Picks up what another tab saved, so two tabs don't overwrite each other. */
export async function loadNewerRecord() {
  const saved = await database.read(STATE_KEY);
  const isNewer = saved && (saved._saved || 0) > (state._saved || 0);
  if (!isNewer) return;
  replaceState(hydrate(saved));
  setLoaded(true);
  applyTheme();
  if (!isBusy()) render();
}

/**
 * Keeps two open tabs from overwriting each other's data.
 * @param {unknown} message
 */
function onTabMessage(message) {
  if (message === 'saved') loadNewerRecord();
  if (message === 'cleared') {
    // Start over in another tab. A save still waiting here would bring the data back, so this tab saves nothing until
    // the new record is read.
    cancelSave();
    replaceState(createBlankState());
    setLoaded(false);
    setTimeout(loadNewerRecord, CLEARED_WAIT_MS);
  }
}

/* ---------- start-up ---------- */

/** Reads what was saved, then starts everything that needs it. Nothing may be saved before that. */
async function start() {
  await database.open();
  const saved = await database.read(STATE_KEY);
  replaceState(saved ? hydrate(saved) : createBlankState());
  setLoaded(true);

  connectTabs(onTabMessage);
  addEventListener('storage', (event) => {
    if (event.key === `${APP_ID}-state`) loadNewerRecord();
  });

  const hasUsedApp = state.settings.welcomed || hasOwnData();
  applyTheme();
  if (!hasUsedApp && !/^#welcome/.test(location.hash)) {
    history.replaceState(null, '', '#welcome');
  }
  render();
  showNewsOnce(hasUsedApp, askGoalOnce);
  if (hasUsedApp) askGoalOnce(); // does nothing while the news is showing
  registerServiceWorker();
}

start();
