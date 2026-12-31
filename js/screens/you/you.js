/**
 * The You screen: the profile and target, preferences, the data on this device, and the app itself.
 * @module screens/you/you
 */
import { exportBackup } from '../../app/backup.js';
import { isInstalled, isPhone } from '../../app/install.js';
import { openNews } from '../../app/news.js';
import {
  importBackup,
  importDate,
  startOver,
  undoImport,
  withoutLog,
} from '../../app/replace-record.js';
import { applyTheme } from '../../app/theme.js';
import { checkForUpdate, reloadAppFiles } from '../../app/updates.js';
import { APP_NAME, APP_VERSION } from '../../config.js';
import { formatShortDate, today } from '../../core/dates.js';
import { $, escapeHtml } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import { hasGoal } from '../../domain/goals.js';
import { ageOf, GOALS, targetOn } from '../../domain/targets.js';
import { formatHeight, formatWeight } from '../../domain/units.js';
import { createBlankState } from '../../state/model.js';
import { changeSettings, describeStorage, state } from '../../state/store.js';
import { isUpdateWaiting } from '../../ui/banners.js';
import { choiceRow, confirmOnSecondTap, noteButton, wireChoices } from '../../ui/controls.js';
import { registerScreen, render } from '../../ui/router.js';
import { haptics, sounds } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { UNIT_CHOICES } from '../forms/unit-choices.js';
import { OPEN_FOOD_FACTS_CREDIT } from '../log/credit.js';
import { openInstallSteps } from '../setup/install-sheet.js';
import { openWalkthrough } from '../setup/walkthrough.js';
import { openMyFoods } from './my-foods.js';
import { openAbout, openGoal } from './profile-sheets.js';
import { openShare } from './share-sheet.js';
import { openTarget } from './target-sheet.js';

const THEMES = [
  ['system', 'System'],
  ['light', 'Light'],
  ['dark', 'Dark'],
];

/**
 * One line of a list that opens something.
 * @param {string} id
 * @param {string} name
 * @param {string} [value]
 */
const listRow = (id, name, value = '') =>
  `<button class="line" id="${id}"><span>${name}</span><span class="muted">${value}</span><i aria-hidden="true">›</i></button>`;

/* ---------- the parts of the screen ---------- */

/** The rows about the person, their goal and their target. */
function profileSection() {
  const { profile } = state;
  const { cm, goal, goalKg } = profile;
  const age = ageOf(profile);
  const about = cm ? (age == null ? '' : `${age} · `) + formatHeight(cm) : 'Not set';
  const goalWeight = goalKg ? ` · ${formatWeight(goalKg)}` : '';
  const target = targetOn(today());
  const foodCount = state.foods.length + state.barcodes.length;
  return `<section class="tile wide list">
    ${listRow('openAbout', 'About you', about)}
    ${listRow('openGoal', 'Goal', hasGoal() ? GOALS[goal].label + goalWeight : 'Not set')}
    ${listRow('openTarget', 'Daily target', target ? `${formatNumber(target.kcal)} cal` : 'Not set')}
    ${listRow('openMyFoods', 'My foods and favorites', foodCount ? formatNumber(foodCount) : 'None yet')}
  </section>`;
}

/** The sister app. A web page can't install another app, so this opens its page, where it can be installed. */
const FITNESS_APP_LINK =
  '<a class="note" id="fitnessAppLink" href="https://jsquared6.github.io/fmf-program/" target="_blank" rel="noopener">' + // check:allow (a plain link)
  '<span><b>Get the FMF Fitness App</b><small>Workouts to go with your food. Opens its page, where you can install it.</small></span>' +
  '<i aria-hidden="true">›</i></a>';

/** The button that opens the sharing sheet. */
const shareButton = () =>
  noteButton('openShare', 'Share with a friend', 'A link to send, or a code they can scan.');

/** Units, theme, sound and water. */
function preferencesSection() {
  const { units, theme, sound, water } = state.settings;
  /**
   * A switch with its name.
   * @param {string} id
   * @param {string} name
   * @param {boolean} isOn
   */
  const toggle = (id, name, isOn) =>
    `<label class="toggle-row"><span>${name}</span><input type="checkbox" id="${id}"${isOn ? ' checked' : ''}></label>`;
  return `<h2 class="section-title">Preferences</h2><section class="tile wide stack">
    <div class="field"><span>Units</span>${choiceRow('unitsChoice', UNIT_CHOICES, units, 'Units')}</div>
    <div class="field"><span>Look</span>${choiceRow('themeChoice', THEMES, theme, 'Look')}</div>
    ${toggle('soundSwitch', 'Soft sounds', sound)}
    ${toggle('waterSwitch', 'Water on Today', water)}
  </section>`;
}

/** Backup, import and what the browser says about storage. */
function dataSection() {
  const { lastBackup } = state.settings;
  const lastBackupText = lastBackup
    ? ` Last backup: ${escapeHtml(formatShortDate(lastBackup))}.`
    : '';
  const importedOn = importDate();
  const undoText = importedOn
    ? `<p class="muted">Restored on ${escapeHtml(formatShortDate(importedOn))}. <button class="linkbtn" id="undoImport">Undo that</button></p>`
    : '';
  return `<h2 class="section-title">Your data</h2><section class="tile wide stack">
    <p class="muted">Everything stays on this device. There’s no account, so a backup file (JSON) is your only other copy. It holds your food and water log, favorites, foods, scanned products, weight, target and settings. Importing one replaces what’s here.${lastBackupText}</p>
    <div class="two-columns"><button class="btn" id="exportData">Export backup</button><label class="btn">Import backup<input type="file" id="importData" accept=".json,application/json" class="visually-hidden"></label></div>
    ${undoText}
  </section>`;
}

const START_OVER_SECTION = `<h2 class="section-title">Start over</h2><section class="tile wide stack">
  <p class="muted">Clear food and water log empties every day you’ve logged. Your profile, target, weight, favorites and saved foods stay. Erase everything also removes those, then opens setup. Save a backup first if you may want it back.</p>
  <button class="btn" id="clearLog">Clear food and water log</button>
  <button class="btn danger" id="eraseAll">Erase everything on this device</button>
</section>`;

/** Help, the home screen steps and the version. */
function appSection() {
  const canAddToHomeScreen = isPhone() && !isInstalled();
  return `<h2 class="section-title">App</h2><section class="tile wide list">
    ${listRow('openGuide', 'How to use the app')}
    ${canAddToHomeScreen ? listRow('openInstallSteps', 'Add it to your home screen') : ''}
    ${listRow('openNews', `Version ${escapeHtml(APP_VERSION)}`, 'What’s new')}
    ${isUpdateWaiting ? listRow('updateRow', '<b>Update available</b>', 'Tap to install') : listRow('updateRow', 'Check for updates')}
  </section>`;
}

const ABOUT_THE_APP = `<details class="tile wide"><summary>About this app</summary>
  <p class="muted">${escapeHtml(APP_NAME)} ${escapeHtml(APP_VERSION)}. Targets are estimates for healthy adults, not medical advice. If you’re pregnant, have a health condition, or counting starts to feel bad, talk to a doctor or dietitian.</p>
  <p class="muted">Food values: USDA National Nutrient Database SR28 and FNDDS 2017–2018, public domain. ${OPEN_FOOD_FACTS_CREDIT} The barcode list is on your phone, so scanning sends nothing anywhere. Barcode reader: zxing-wasm, MIT licence.</p>
  <p class="muted">Protected from clean-up: <span id="storageKept">…</span><br>Space used: <span id="storageUsed">…</span></p>
  <button class="linkbtn" id="reloadFiles">Reload app files (keeps your data)</button>
</details>`;

/** The whole You screen. */
const youHtml = () => `<h1 class="title">${escapeHtml(state.profile.name || 'You')}</h1>
  ${profileSection()}
  ${FITNESS_APP_LINK}${shareButton()}
  ${preferencesSection()}
  ${dataSection()}
  ${START_OVER_SECTION}
  ${appSection()}
  ${ABOUT_THE_APP}`;

/* ---------- what it does ---------- */

/** Makes the choices and switches work. */
function wirePreferences() {
  wireChoices('unitsChoice', (units) => {
    changeSettings({ units: /** @type {'us' | 'metric'} */ (units) });
    render();
  });
  wireChoices('themeChoice', (theme) => {
    changeSettings({ theme: /** @type {'system' | 'light' | 'dark'} */ (theme) });
    applyTheme();
  });
  $('#soundSwitch').addEventListener('change', (event) => {
    changeSettings({ sound: event.target.checked });
    sounds.click();
  });
  $('#waterSwitch').addEventListener('change', (event) => {
    changeSettings({ water: event.target.checked });
    haptics.tap();
  });
}

/** Clears the food and water, and keeps the foods, weigh-ins and settings. */
function clearLog() {
  if (state.log.length || state.water.length) startOver(withoutLog, 'Food and water log cleared');
  else showToast('The log is already empty');
}

/** Erases it all and starts the setup again. */
const eraseEverything = () => startOver(createBlankState, 'Everything erased', '#welcome');

/**
 * Fills in what the browser says about storage. The answer can come after the screen was left.
 * @param {HTMLElement} view
 */
async function showStorage(view) {
  const { persisted, use } = await describeStorage();
  if (!view.isConnected) return;
  $('#storageKept', view).textContent = persisted;
  $('#storageUsed', view).textContent = use;
}

/**
 * Makes the screen that was just drawn work.
 * @param {HTMLElement} view
 */
function wireYou(view) {
  /**
   * Runs an action at a tap, if the button is there: some rows show only on a phone.
   * @param {string} id
   * @param {(event: { currentTarget: any }) => void} action
   */
  const onClick = (id, action) => $('#' + id)?.addEventListener('click', action);
  onClick('openAbout', openAbout);
  onClick('openGoal', () => openGoal());
  onClick('openTarget', openTarget);
  onClick('openMyFoods', openMyFoods);
  onClick('openShare', openShare);
  wirePreferences();

  onClick('exportData', exportBackup);
  $('#importData').addEventListener('change', importBackup);
  onClick('undoImport', undoImport);
  onClick('clearLog', (event) =>
    confirmOnSecondTap(event.currentTarget, 'Tap again to clear the log', clearLog),
  );
  onClick('eraseAll', (event) =>
    confirmOnSecondTap(event.currentTarget, 'Tap again: this deletes everything', eraseEverything),
  );

  onClick('openGuide', () => openWalkthrough({ nextScreen: '#you' }));
  onClick('openInstallSteps', () => openInstallSteps());
  onClick('openNews', () => openNews());
  onClick('updateRow', checkForUpdate);
  onClick('reloadFiles', reloadAppFiles);
  showStorage(view);
}

registerScreen('you', { html: youHtml, wire: wireYou });
