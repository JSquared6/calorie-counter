/**
 * The short walkthrough after setup. It can be opened again under You.
 * @module screens/setup/walkthrough
 */
import { formatClockTime } from '../../core/dates.js';
import { $, escapeHtml } from '../../core/dom.js';
import { clamp } from '../../core/numbers.js';
import { route } from '../../ui/route.js';
import { go, registerScreen } from '../../ui/router.js';
import { haptics } from '../../ui/sound.js';
import { showMoment } from '../../ui/toast.js';
import { progressDots } from './progress-dots.js';

/** A small ruler: a tick every 12 units, with the longer ones where a number would stand. */
function rulerPicture() {
  const ticks = Array.from({ length: 21 }, (_, index) => {
    const isLong = index % 4 === 2;
    return `<path d="M${index * 12} 6v${isLong ? 24 : 14}"/>`;
  });
  return `<svg class="g-rule" viewBox="0 0 240 44">${ticks.join('')}<path class="v" d="M120 0v40"/></svg>`;
}

/** The pages. Each picture is made of the app's own parts, and nothing in it can be tapped. */
const PAGES = [
  {
    title: 'Log what you eat',
    text: 'Tap <b>+ Log</b> at the bottom. Pick a food you have often, search, or scan a barcode. In a hurry? Tap <b>+100 cal</b> and move on.',
    picture:
      '<div class="chips"><span class="chip">+100 cal</span><span class="chip">+250 cal</span></div><span class="logpill">+ Log</span>',
  },
  {
    title: 'Say how much, and when',
    text: 'Drag the ruler, or tap the number to type it. Tap the time to change it, then pick the meal. You can leave either one blank.',
    picture: `<div class="g-amt"><b>1.5</b><span>cups</span><span class="at"><b>${escapeHtml(formatClockTime('08:15'))}</b></span></div>${rulerPicture()}`,
  },
  {
    title: 'Change anything',
    text: 'Tap a food to edit it. Swipe it to the left to duplicate or delete it, and Undo brings it back. Your log stays on this phone, so save a backup now and then, under <b>You</b>.',
    picture:
      '<div class="g-row"><span>Banana</span><span class="num">105</span><b>Duplicate</b><b class="del">Delete</b></div>',
  },
];

const AFTER_SETUP = { nextScreen: '#today', farewell: '' };

/** Where the last page leads, and the words of the calm moment there, if any. */
let ending = AFTER_SETUP;

/**
 * Opens the first page.
 * @param {object} options
 * @param {string} [options.nextScreen] where the last page leads
 * @param {string} [options.farewell] at the end of a first run: what to say then
 */
export function openWalkthrough({ nextScreen = '#today', farewell = '' }) {
  ending = { nextScreen, farewell };
  go('#howto/1');
}

/** The page in the address, from 1. */
const pageNumber = () => clamp(Math.trunc(Number(route.args[0])) || 1, 1, PAGES.length);

/** The present page of the walkthrough. */
function walkthroughHtml() {
  const number = pageNumber();
  const { title, text, picture } = PAGES[number - 1];
  const isLast = number === PAGES.length;
  const lastWord = ending.nextScreen === '#you' ? 'Done' : 'Start';
  return `<div class="welcome stack">
    ${progressDots('Page', number, PAGES.length)}
    <div class="demo tile" aria-hidden="true">${picture}</div>
    <h1 class="title">${title}</h1><p class="lead">${text}</p>
    <div class="wfoot"><button class="btn primary" id="gNext">${isLast ? lastWord : 'Next'}</button>${isLast ? '' : '<button type="button" class="linkbtn" id="gSkip">Skip</button>'}</div>
  </div>`;
}

/** Goes on to the screen that comes after it. The next walkthrough ends the usual way again. */
function finish() {
  const { nextScreen, farewell } = ending;
  ending = AFTER_SETUP;
  go(nextScreen);
  if (farewell) showMoment('You’re all set', farewell);
}

/** Makes the buttons of the present page work. */
function wireWalkthrough() {
  const number = pageNumber();
  $('#gNext').addEventListener('click', () => {
    haptics.tap();
    if (number < PAGES.length) go(`#howto/${number + 1}`);
    else finish();
  });
  $('#gSkip')?.addEventListener('click', finish);
}

registerScreen('howto', { html: walkthroughHtml, wire: wireWalkthrough });
