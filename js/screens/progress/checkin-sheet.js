/**
 * The weekly check-in: what the last weeks say, and a new target to take or leave.
 * @module screens/progress/checkin-sheet
 */
import { today } from '../../core/dates.js';
import { $, escapeHtml } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import { describeSlope } from '../../domain/body.js';
import { acceptCheckin, checkinOffer } from '../../domain/checkin.js';
import { MAX_CHECKIN_STEP_KCAL, weightChangePerWeek } from '../../domain/targets.js';
import { toShownWeight, weightUnit } from '../../domain/units.js';
import { changeSettings } from '../../state/store.js';
import { render } from '../../ui/router.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { showMoment, showToast } from '../../ui/toast.js';

/** A target this close to the burn counts as the same. */
const SAME_KCAL = 50;

/**
 * Why the target isn't simply what they burn: the gap between the two is what moves their weight.
 * @param {number} burn
 * @param {import('../../domain/targets.js').Plan} plan
 */
export function explainGap(burn, { goal, kcal }) {
  const gap = burn - kcal;
  const kgPerWeek = weightChangePerWeek(gap);
  const pace = `about ${formatNumber(toShownWeight(kgPerWeek), 1)} ${weightUnit()} a week`;
  if (goal === 'keep') {
    return Math.abs(gap) <= SAME_KCAL
      ? 'You want to stay where you are, so the target matches that.'
      : 'You want to stay where you are, so the target is moving toward that number.';
  }
  if (goal === 'lose') {
    return gap > SAME_KCAL
      ? `The target is ${formatNumber(gap)} below that on purpose. Eating a little less than you burn is what brings your weight down, here by ${pace}.`
      : 'To lose weight, a target sits a little below what you burn. This one is as low as it can sensibly go for now.';
  }
  return gap < -SAME_KCAL
    ? `The target is ${formatNumber(-gap)} above that on purpose. Eating a little more than you burn is what brings your weight up, here by ${pace}.`
    : 'To gain weight, a target sits a little above what you burn. This one is on its way there.';
}

/**
 * What the last weeks showed, and the new target if there is one.
 * @param {import('../../domain/checkin.js').CheckinOffer} offer
 */
function checkinHtml({ learned, burn, next, current }) {
  const change = current ? next.kcal - current.kcal : 0;
  const isStep = burn !== learned.estimate || Math.abs(change) === MAX_CHECKIN_STEP_KCAL;
  const slope = escapeHtml(describeSlope(learned.slope).toLowerCase());
  const difference = `${formatNumber(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than now · `;
  return `<p>You ate about <b>${formatNumber(learned.eaten)}</b> calories a day, and your weight is ${slope}. That puts what you burn near <b>${formatNumber(learned.estimate)}</b> a day.</p>
    <p>${escapeHtml(explainGap(learned.estimate, next))}${isStep ? ' Targets move in small steps, so this is the first one.' : ''}</p>
    <div class="sum"><b>${formatNumber(next.kcal)}</b> cal a day<span>${current ? difference : ''}${formatNumber(next.p)} g protein · ${formatNumber(next.c)} g carbs · ${formatNumber(next.f)} g fat</span></div>
    ${next.note ? `<p class="muted">${escapeHtml(next.note)}</p>` : ''}
    <button class="btn primary" id="checkinAccept">Use ${formatNumber(next.kcal)}</button>
    <button class="btn plain" id="checkinKeep">Keep ${current ? formatNumber(current.kcal) : 'things as they are'}</button>
    <p class="muted center">Both are good answers. This comes back in a week.</p>`;
}

/** Opens the check-in, if there is one. */
export function openCheckin() {
  const offer = checkinOffer();
  if (!offer) {
    showToast('Nothing to change this week');
    return;
  }
  openSheet('Weekly check-in', checkinHtml(offer), { onClose: render });
  /** Notes that the check-in was done, whatever was chosen, so the next one waits a week. */
  const finish = () => {
    changeSettings({ checkin: today() });
    closeSheet();
  };
  $('#checkinAccept').addEventListener('click', () => {
    acceptCheckin(offer);
    sounds.triad();
    haptics.success();
    finish();
    showMoment('New target set', `${formatNumber(offer.next.kcal)} calories a day`);
  });
  $('#checkinKeep').addEventListener('click', () => {
    finish();
    showToast('Kept as it is');
  });
}
