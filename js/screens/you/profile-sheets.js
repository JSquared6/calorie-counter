/**
 * The sheets under You for the profile and the goal. Both can change the daily target.
 * @module screens/you/profile-sheets
 */
import { today } from '../../core/dates.js';
import { $ } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import { updateTarget } from '../../domain/goals.js';
import { targetOn } from '../../domain/targets.js';
import { changeProfile, state } from '../../state/store.js';
import { isBusy } from '../../ui/banners.js';
import { render } from '../../ui/router.js';
import { closeSheet, openSheet, setOnSheetClose } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { aboutForm, saveAboutForm, wireAboutForm } from '../forms/about-form.js';
import { goalForm, GOAL_QUESTION, saveGoalForm, wireGoalForm } from '../forms/goal-form.js';

/**
 * Opens a form that changes the profile. Saving it also brings the daily target up to date.
 * @param {string} title
 * @param {string} fields its HTML
 * @param {object} options
 * @param {() => void} options.wire
 * @param {() => string} options.saveForm returns what needs fixing, or `''`
 * @param {() => void} [options.onSaved] what to open next
 */
function openProfileForm(title, fields, { wire, saveForm, onSaved }) {
  openSheet(
    title,
    `<form id="profileForm" class="stack" autocomplete="off">${fields}<button class="btn primary">Save</button></form>`,
    { onClose: render },
  );
  wire();
  $('#profileForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const problem = saveForm();
    if (problem) {
      showToast(problem);
      return;
    }
    const news = updateTarget();
    sounds.click();
    haptics.tap();
    if (onSaved) {
      setOnSheetClose(() => {
        render();
        onSaved();
      });
    }
    closeSheet();
    showToast(news || savedMessage());
  });
}

/** Says that it was saved, and that a target the person set themselves doesn't move with it. */
function savedMessage() {
  const target = targetOn(today());
  if (target?.by !== 'own') return 'Saved';
  return `Saved. Your own target of ${formatNumber(target.kcal)} stays.`;
}

/** Opens the sheet to change what the app knows about the person. */
export function openAbout() {
  openProfileForm('About you', aboutForm(false), {
    wire: wireAboutForm,
    saveForm: () => saveAboutForm(false),
    onSaved: () => {
      if (!state.profile.goalSet) openGoal();
    },
  });
}

/**
 * Opens the sheet to choose another goal.
 * @param {string} [introduction] HTML above the question
 */
export function openGoal(introduction = '') {
  openProfileForm(GOAL_QUESTION, introduction + goalForm(), {
    wire: wireGoalForm,
    saveForm: saveGoalForm,
  });
}

/**
 * Asks for the goal once, for people who set the app up when it chose losing for them. Closing the question keeps what they
 * have.
 */
export function askGoalOnce() {
  if (state.profile.goalSet || !state.targets.length || isBusy()) return;
  openGoal(
    '<p class="muted">Your daily target is built on this, so check it’s right. You can change it any time under You.</p>',
  );
  setOnSheetClose(() => {
    changeProfile({ goalSet: true });
    render();
  });
}
