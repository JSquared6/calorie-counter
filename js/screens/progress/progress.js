/**
 * The Progress screen: weight, eating, water, burn and tape measurements.
 * @module screens/progress/progress
 */
import { $, escapeHtml } from '../../core/dom.js';
import { checkinOffer } from '../../domain/checkin.js';
import { habitSentence } from '../../domain/habits.js';
import { choiceRow, noteButton, wireChoices } from '../../ui/controls.js';
import { registerScreen, render } from '../../ui/router.js';
import { burnCardHtml } from './burn-card.js';
import { openCheckin } from './checkin-sheet.js';
import { eatingCardHtml, wireEatingCard } from './eating-card.js';
import { sizesHtml, wireSizes } from './sizes.js';
import { daysShown, setDaysShown, TIME_RANGES } from './time-range.js';
import { waterChartCardHtml, wireWaterChartCard } from './water-chart-card.js';
import { weightCardHtml, wireWeightCard } from './weight-card.js';

/** A card with one thing that stands out in the log, when something does. */
function habitCardHtml() {
  const sentence = habitSentence();
  if (!sentence) return '';
  return `<section class="tile wide"><span class="muted">Something about you</span><p class="lead-in">${escapeHtml(sentence)}</p></section>`;
}

/** The offer to do the weekly check-in. */
const checkinNote = () =>
  noteButton(
    'openCheckin',
    'Your weekly check-in is ready',
    'See what the last few weeks say about your target.',
  );

/** The whole Progress screen. */
const progressHtml = () => `<h1 class="title">Progress</h1>
  ${checkinOffer() ? checkinNote() : ''}
  ${choiceRow('timeRange', TIME_RANGES, daysShown, 'Time shown')}
  ${weightCardHtml()}
  ${eatingCardHtml()}
  ${waterChartCardHtml()}
  ${habitCardHtml()}
  ${burnCardHtml()}
  ${sizesHtml()}`;

/**
 * Makes the cards that were just drawn work.
 * @param {HTMLElement} view
 */
function wireProgress(view) {
  $('#openCheckin')?.addEventListener('click', openCheckin);
  wireChoices('timeRange', (days) => {
    setDaysShown(Number(days));
    render();
  });
  wireWeightCard();
  wireEatingCard();
  wireWaterChartCard();
  wireSizes(view);
}

registerScreen('progress', { html: progressHtml, wire: wireProgress });
