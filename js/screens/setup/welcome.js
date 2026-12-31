/**
 * Setup, on the first run: up to six short pages that can all be skipped. Each saves as it goes, so leaving half-way loses
 * nothing.
 *
 * The number in the address says which page: `#welcome/3`.
 * @module screens/setup/welcome
 */
import { isInstalled, isPhone } from '../../app/install.js';
import { today } from '../../core/dates.js';
import { $, escapeHtml } from '../../core/dom.js';
import { clamp, formatNumber } from '../../core/numbers.js';
import { saveBodyRecord, trendKg } from '../../domain/body.js';
import { chooseGoal, updateTarget } from '../../domain/goals.js';
import { GOALS, planFor, setTarget } from '../../domain/targets.js';
import { askForPersistentStorage, changeSettings, state } from '../../state/store.js';
import { choiceRow, wireChoices } from '../../ui/controls.js';
import { route } from '../../ui/route.js';
import { go, registerScreen } from '../../ui/router.js';
import { haptics, sounds } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { aboutForm, saveAboutForm, wireAboutForm } from '../forms/about-form.js';
import {
  chosenGoal,
  goalChoices,
  GOAL_QUESTION,
  paceForm,
  savePaceForm,
  wirePaceForm,
} from '../forms/goal-form.js';
import { readSizeFields, sizeFields } from '../forms/size-fields.js';
import { UNIT_CHOICES } from '../forms/unit-choices.js';
import { openInstallSteps } from './install-sheet.js';
import { progressDots } from './progress-dots.js';
import { openWalkthrough } from './walkthrough.js';

/** The pages, by the number in the address. */
const PAGE = { hello: 0, goal: 1, about: 2, pace: 3, sizes: 4, target: 5 };

const NO_TARGET_FAREWELL = 'Add your first food whenever you like';

/** The target worked out from the answers so far, or null when too few were given. */
const suggestedPlan = () => planFor(state.profile, trendKg());
/** True for someone who wants to stay at their weight, which needs no pace. */
const isMaintaining = () => state.profile.goal === 'keep';

/** The pages after the first one. Maintaining needs no pace. */
function pagesToAsk() {
  const pages = [PAGE.goal, PAGE.about, PAGE.pace, PAGE.sizes, PAGE.target];
  const skipsPace = state.profile.goalSet && isMaintaining();
  return skipsPace ? pages.filter((page) => page !== PAGE.pace) : pages;
}

/** The page in the address. */
const currentPage = () => clamp(Math.trunc(Number(route.args[0])) || 0, PAGE.hello, PAGE.target);

/**
 * Goes to a page, at its top.
 * @param {number} page
 */
function openPage(page) {
  scrollTo(0, 0);
  go(`#welcome/${page}`);
}

/** Goes to the next page there is something to ask on. */
function openNextPage() {
  const page = currentPage();
  openPage(pagesToAsk().find((other) => other > page) ?? page + 1);
}

/**
 * Notes that the setup is done, and shows how the app works.
 * @param {string} farewell
 */
function finishSetup(farewell) {
  changeSettings({ welcomed: true });
  askForPersistentStorage();
  openWalkthrough({ farewell });
}

/**
 * @typedef {object} SetupPage
 * One page of setup.
 * @property {string} title
 * @property {string} text
 * @property {string} [body] its fields
 * @property {string} [button] the main button
 * @property {string} [skipButton]
 * @property {() => void} [wire] adds the handlers of its fields
 * @property {() => string} [save] returns what needs fixing, or `''`
 * @property {boolean} [changesTarget] true when the daily target is worked out from its answers
 * @property {() => void} [next] where the main button leads, when that isn't simply the next page
 * @property {() => void} [skip] what the skip button does, when that isn't skipping all of setup
 */

/** @type {Record<number, () => SetupPage>} */
const PAGES = {
  [PAGE.hello]: () => ({
    title: 'Hello there',
    text: 'A quiet place to keep track of what you eat. No account, no ads, and your log stays on your phone.',
    body: `<div class="field"><span>I measure in</span>${choiceRow('setupUnits', UNIT_CHOICES, state.settings.units, 'Units')}</div>`,
    button: 'Get started',
    wire: () =>
      wireChoices('setupUnits', (/** @type {'us' | 'metric'} */ units) =>
        changeSettings({ units }),
      ),
    /** Goes on from the first page, by way of the home screen steps on a phone. */
    next() {
      // This comes first, because on an iPhone the home screen app starts with an empty log.
      if (isPhone() && !isInstalled()) openInstallSteps(openNextPage);
      else openNextPage();
    },
  }),

  [PAGE.goal]: () => ({
    title: GOAL_QUESTION,
    text: 'Your daily target is built on this. You can change it any time.',
    body: goalChoices(),
    wire: () => wireChoices('goalChoice'),
    changesTarget: true,
    /** Saves the chosen goal. Returns what is wrong, or `''`. */
    save() {
      const goal = chosenGoal();
      if (!goal) return 'Choose one to go on';
      chooseGoal(goal);
      return '';
    },
  }),

  [PAGE.about]: () => ({
    title: 'About you',
    text: 'This gives a first estimate of what your body burns in a day.',
    body: aboutForm(true),
    wire: wireAboutForm,
    save: () => saveAboutForm(true),
    changesTarget: true,
  }),

  [PAGE.pace]: () => {
    const { goal } = state.profile;
    return {
      title: GOALS[goal].label,
      text: isMaintaining()
        ? 'Nothing more to choose.'
        : 'Slower is easier to keep up. You can change this any time.',
      body: paceForm(goal),
      wire: () => wirePaceForm(goal),
      save: () => savePaceForm(goal),
      changesTarget: true,
    };
  },

  [PAGE.sizes]: () => ({
    title: 'Measurements',
    text: 'Optional. A tape often shows change before the scale does.',
    body: sizeFields(state.body.find(({ date }) => date === today())),
    skipButton: 'Not now',
    /** Saves the tape measurements, if any were typed. Returns what is wrong, or `''`. */
    save() {
      const { sizes, problem } = readSizeFields();
      if (problem) return problem;
      if (Object.keys(sizes).length) saveBodyRecord(today(), sizes);
      return '';
    },
    skip: () => openPage(PAGE.target),
  }),

  [PAGE.target]: () => {
    const plan = suggestedPlan();
    return plan ? targetPage(plan) : noTargetPage();
  },
};

/**
 * The last page for someone who left out what a target needs.
 * @returns {SetupPage}
 */
const noTargetPage = () => ({
  title: 'You’re ready',
  text: 'Without a birth year, height and weight there’s no target yet. You can still log food, and add them later under You.',
  button: 'Start',
  skipButton: 'Go back',
  next: () => finishSetup(NO_TARGET_FAREWELL),
  skip: () => openPage(PAGE.about),
});

/**
 * The last page, with the target and how it was worked out.
 * @param {import('../../domain/targets.js').Plan} plan
 * @returns {SetupPage}
 */
function targetPage({ kcal, p, c, f, burn, goal, note }) {
  const difference = `${formatNumber(Math.abs(burn - kcal))} ${kcal < burn ? 'under' : 'over'} that`;
  return {
    title: 'Your daily target',
    text: 'A starting point. After a couple of weeks your own logs make it more accurate.',
    body: `<div class="sum tall"><b>${formatNumber(kcal)}</b> calories a day<span>${formatNumber(p)} g protein · ${formatNumber(c)} g carbs · ${formatNumber(f)} g fat</span></div>
      <p class="muted">You burn about ${formatNumber(burn)} a day${goal === 'keep' ? '' : `, so this is ${difference}`}. ${escapeHtml(note)} These are estimates, not medical advice.</p>`,
    button: 'Looks good',
    skipButton: 'Go back',
    next: acceptPlan,
    skip: () => openPage(isMaintaining() ? PAGE.goal : PAGE.pace),
  };
}

/** Takes the suggested target and finishes. */
function acceptPlan() {
  const plan = suggestedPlan();
  if (!plan) {
    finishSetup(NO_TARGET_FAREWELL);
    return;
  }
  setTarget(plan, 'plan');
  sounds.triad();
  haptics.success();
  finishSetup(`${formatNumber(plan.kcal)} calories a day, to start`);
}

/** The present page of the setup. */
function welcomeHtml() {
  const page = currentPage();
  const pages = pagesToAsk();
  const step = pages.filter((other) => other <= page).length;
  const dots = page === PAGE.hello ? '' : progressDots('Step', step, pages.length);
  const { title, text, body = '', button = 'Next', skipButton = 'Skip setup' } = PAGES[page]();
  return `<form id="setupForm" class="welcome stack" autocomplete="off">
    ${dots}<h1 class="title">${title}</h1><p class="muted">${text}</p>
    ${body}
    <div class="setup-foot"><button class="btn primary">${button}</button><button type="button" class="linkbtn" id="setupSkip">${skipButton}</button></div>
  </form>`;
}

/** Makes the buttons and the form of the present page work. */
function wireWelcome() {
  const page = PAGES[currentPage()]();
  page.wire?.();
  $('#setupSkip').addEventListener('click', page.skip ?? (() => finishSetup(NO_TARGET_FAREWELL)));
  $('#setupForm').addEventListener('submit', (event) => {
    event.preventDefault();
    haptics.tap();
    const problem = page.save?.();
    if (problem) {
      showToast(problem);
      return;
    }
    // For someone who comes back to setup later: their target follows the answers.
    if (page.changesTarget && state.targets.length) updateTarget();
    const goOn = page.next ?? openNextPage;
    goOn();
  });
}

registerScreen('welcome', { html: welcomeHtml, wire: wireWelcome });
