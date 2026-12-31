/**
 * How to put the app on the home screen, for iPhone and Android.
 * @module screens/setup/install-sheet
 */
import { askToInstall, installPrompt, isAppleMobile } from '../../app/install.js';
import { $ } from '../../core/dom.js';
import { hasOwnData } from '../../state/store.js';
import { choiceRow, choiceValue, wireChoices } from '../../ui/controls.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';

/** @typedef {'ios' | 'android'} Phone the kinds of phone with steps of their own */

const SHARE_ICON =
  '<svg viewBox="0 0 24 24" aria-label="the Share icon" role="img">' +
  '<path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';

const STEPS = {
  ios: [
    'Open this page in <b>Safari</b>.',
    `Tap ${SHARE_ICON} <b>Share</b>. If you don’t see it, tap <b>•••</b> next to the address first.`,
    'Scroll down and tap <b>Add to Home Screen</b>.',
    'If it asks, leave <b>Open as Web App</b> on. Tap <b>Add</b>.',
  ],
  android: [
    'Open this page in <b>Chrome</b>.',
    'Tap <b>⋮</b> at the top right.',
    'Tap <b>Add to Home screen</b>, then <b>Install</b>.',
  ],
};

const SAMSUNG_HINT =
  '<p class="muted">In Samsung Internet, tap <b>☰</b> at the bottom right, then <b>Add page to</b>, then <b>Home screen</b>.</p>';

const INSTALL_BUTTON =
  '<button type="button" class="btn primary" id="installNow">Install now</button><p class="muted center">Or do it yourself:</p>';

/** On an iPhone, Safari and the home screen app keep separate data. */
const separateLogNote = () =>
  '<p class="note"><span><b>Then always open it from the home screen</b><small>The app there keeps its own log, separate from Safari. ' +
  (hasOwnData()
    ? 'To bring over what you have here, save a backup under You and restore it in the app.'
    : 'So add it first, and set it up there.') +
  '</small></span></p>';

/**
 * The steps for one kind of phone.
 * @param {Phone} phone
 */
function stepsHtml(phone) {
  const isAndroid = phone === 'android';
  const steps = STEPS[phone].map((step) => `<li><span>${step}</span></li>`).join('');
  return (
    (isAndroid && installPrompt ? INSTALL_BUTTON : '') +
    `<ol class="how-steps">${steps}</ol>` +
    (isAndroid ? SAMSUNG_HINT : separateLogNote())
  );
}

/**
 * Opens the steps.
 * @param {() => void} [carryOn] during setup: goes on to the next step. Without it the sheet just closes.
 */
export function openInstallSteps(carryOn) {
  const phones = [
    ['ios', 'iPhone'],
    ['android', 'Android'],
  ];
  openSheet(
    'Add it to your home screen',
    `<p class="muted">It opens full screen, like any other app.</p>
    ${choiceRow('installPhone', phones, isAppleMobile() ? 'ios' : 'android', 'Your phone')}
    <div id="installSteps" class="stack"></div>
    ${carryOn ? '<button type="button" class="btn" id="installDone">Not now, carry on here</button>' : ''}`,
  );
  /**
   * Shows the steps for the chosen kind of phone.
   * @param {Phone} phone
   */
  const showSteps = (phone) => {
    $('#installSteps').innerHTML = stepsHtml(phone);
    $('#installNow')?.addEventListener('click', async () => {
      await askToInstall();
      closeSheet();
      carryOn?.();
    });
  };
  /** Shows the steps for the phone that is picked. */
  const showChosen = () => showSteps(/** @type {Phone} */ (choiceValue('installPhone')));
  wireChoices('installPhone', showChosen);
  showChosen();
  $('#installDone')?.addEventListener('click', () => {
    closeSheet();
    carryOn();
  });
}
