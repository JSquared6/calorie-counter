/**
 * The card on Progress that says what the body burns, or what is still needed to know it.
 * @module screens/progress/burn-card
 */
import { formatNumber } from '../../core/numbers.js';
import { learnBurn, NEEDED } from '../../domain/checkin.js';

/**
 * The burn that was learned, and what it was learned from.
 * @param {import('../../domain/checkin.js').LearnedBurn} learned
 */
function knownHtml({ estimate, dayCount, weighInCount, isFresh }) {
  const nextCheckin = isFresh
    ? ''
    : ' Your next check-in comes after a few more days of logging and a recent weigh-in.';
  return `<b class="huge-number">${formatNumber(estimate)}<small> cal a day</small></b>
    <p class="muted">Worked out from ${dayCount} days of food and ${weighInCount} weigh-ins. It’s an estimate, and it gets steadier each week.${nextCheckin}</p>`;
}

/**
 * What is still missing before the burn can be learned.
 * @param {import('../../domain/checkin.js').LearnedBurn} learned
 */
function unknownHtml({ dayCount, weighInCount, isOdd }) {
  const reason = isOdd
    ? 'The last few weeks don’t add up yet. That usually means some food went unlogged.'
    : 'After about two weeks, your own logs show what you really burn.';
  const days = `${Math.min(dayCount, NEEDED.fullDays)} of ${NEEDED.fullDays} full days`;
  const weighIns = `${Math.min(weighInCount, NEEDED.weighIns)} of ${NEEDED.weighIns} weigh-ins`;
  return `<p>${reason}</p><p class="muted">So far: ${days}, ${weighIns}.</p>`;
}

/** The card with what the body burns, learned from the logs. */
export function burnCardHtml() {
  const learned = learnBurn();
  return `<section class="tile wide"><span class="muted">What your body burns</span>
    ${learned.isReady ? knownHtml(learned) : unknownHtml(learned)}</section>`;
}
