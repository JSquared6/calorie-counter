/**
 * Today: one big number under an arc, three small rings, and what was eaten through the day.
 * @module screens/today/today
 */
import { exportBackup, isBackupDue } from '../../app/backup.js';
import {
  addDays,
  DAYS_PER_WEEK,
  formatDayName,
  formatShortDate,
  isDateKey,
  toDate,
  today,
} from '../../core/dates.js';
import { $, escapeHtml } from '../../core/dom.js';
import { formatNumber } from '../../core/numbers.js';
import { CARBS, FAT, KCAL, PROTEIN } from '../../core/nutrients.js';
import { checkinOffer } from '../../domain/checkin.js';
import { mealGroupsOn, totalsOn } from '../../domain/food-log.js';
import { targetOn } from '../../domain/targets.js';
import { glassMl } from '../../domain/water.js';
import { save, state } from '../../state/store.js';
import { ICONS, icon, noteButton } from '../../ui/controls.js';
import { arcSvg, ringSvg } from '../../ui/dials.js';
import { closeSheet } from '../../ui/sheet.js';
import { registerScreen, render } from '../../ui/router.js';
import { haptics } from '../../ui/sound.js';
import { openAddFood } from '../log/add-food.js';
import { startAdding } from '../log/adding.js';
import { deleteEntry, duplicateEntry } from '../log/entry-actions.js';
import { openEntry } from '../log/entry.js';
import { openMeal } from '../log/meal.js';
import { openNutrients } from '../log/nutrient-rows.js';
import { openScanner } from '../log/scan.js';
import { openCheckin } from '../progress/checkin-sheet.js';
import { installBannerHtml, wireInstallBanner } from '../setup/install-banner.js';
import { addWater } from '../water/add-water.js';
import { waterCardHtml } from '../water/water-card.js';
import { openWater } from '../water/water-sheet.js';
import { animateChanges, sweepDials } from './animations.js';
import { goToDay, shownDay, startingTime } from './day.js';
import { isSwipedOpen, keepOneRowOpen, mealCards } from './meals.js';

/** From here on the number has five digits and needs smaller type. */
const LONG_NUMBER = 9999.5;

/* ---------- the pieces ---------- */

function dayHeader(date) {
  const now = today();
  const isRecent = date === now || date === addDays(now, -1);
  return `<div class="dayhead">
      <button class="ic" data-day="${addDays(date, -1)}" aria-label="Day before">‹</button>
      <label class="daypick"><h1>${escapeHtml(isRecent ? formatDayName(date) : formatShortDate(date))}</h1><input type="date" id="dayIn" value="${date}" max="${now}" aria-label="Pick a day"></label>
      <button class="ic" data-day="${addDays(date, 1)}" aria-label="Day after"${date >= now ? ' disabled' : ''}>›</button>
    </div>`;
}

/** Seven days with a dot under each logged one: the last week, or the week up to an older day. */
function weekStrip(date) {
  const now = today();
  const lastDay = date >= addDays(now, 1 - DAYS_PER_WEEK) ? now : date;
  const loggedDays = new Set(state.log.map((entry) => entry.date));
  const days = Array.from({ length: DAYS_PER_WEEK }, (_, index) => {
    const day = addDays(lastDay, index + 1 - DAYS_PER_WEEK);
    const isLogged = loggedDays.has(day);
    const letter = toDate(day).toLocaleDateString('en-US', { weekday: 'narrow' });
    return (
      `<button data-day="${day}"${day === date ? ' aria-current="date"' : ''} ` +
      `aria-label="${escapeHtml(formatDayName(day))}${isLogged ? ', logged' : ''}">` +
      `<span>${letter}</span><i class="${isLogged ? 'on' : ''}"></i></button>`
    );
  });
  return `<div class="week" role="group" aria-label="This week">${days.join('')}</div>`;
}

/** The big number: calories left, or calories eaten. A tap switches between them. */
function calorieDial(eaten, target) {
  const left = target ? target.kcal - eaten : 0;
  const showsLeft = target && state.settings.show === 'left';
  const number = showsLeft ? Math.abs(left) : eaten;
  let words = 'calories eaten';
  if (showsLeft) words = left < 0 ? 'calories over target' : 'calories left';

  let detail = '';
  if (target) {
    let other = `${formatNumber(left)} left`;
    if (showsLeft) other = `${formatNumber(eaten)} eaten`;
    else if (left < 0) other = `${formatNumber(-left)} over`;
    detail = `<small>${other} of ${formatNumber(target.kcal)}</small>`;
  }
  return (
    `<button class="hero" id="hero" aria-label="${formatNumber(number)} ${words}. Tap to switch between left and eaten."` +
    `${target ? '' : ' disabled'}>${target ? arcSvg(eaten, target.kcal) : ''}` +
    `<b${number >= LONG_NUMBER ? ' class="long"' : ''}>${formatNumber(number)}</b><span>${words}</span>${detail}</button>`
  );
}

function macroRing(label, grams, goal) {
  const eaten = grams ?? 0;
  const unit = goal ? ` / ${formatNumber(goal)} g` : ' g';
  return (
    `<div class="mac">${goal ? ringSvg(eaten, goal) : ''}<div><span>${label}</span>` +
    `<b>${formatNumber(eaten)}<small>${unit}</small></b></div></div>`
  );
}

const macroRings = (totals, target) =>
  '<button class="macs" id="macs" aria-label="Protein, carbs and fat. Tap for more.">' +
  macroRing('Protein', totals[PROTEIN], target?.p) +
  macroRing('Carbs', totals[CARBS], target?.c) +
  macroRing('Fat', totals[FAT], target?.f) +
  '</button>';

const CHECKIN_NOTE = noteButton(
  'ciGo',
  'Your weekly check-in is ready',
  'See what the last few weeks say about your target.',
);
const TARGET_NOTE =
  '<a class="note" href="#welcome/1"><span><b>Want a daily target?</b>' +
  '<small>Tell the app a little about you. It takes a minute.</small></span><i aria-hidden="true">›</i></a>';
const BACKUP_NOTE =
  '<button class="note quiet" id="bkGo"><span>' +
  '<small>Your log lives only on this device. Save a backup now and then.</small></span><i aria-hidden="true">›</i></button>';
const QUICK_BUTTONS =
  `<div class="quick"><button type="button" id="qFind">${icon(ICONS.search)}<span>Search<span class="more"> for a food</span></span></button>` +
  `<button type="button" id="qScan">${icon(ICONS.barcode)}<span>Scan</span></button></div>`;

/* ---------- the screen ---------- */

function html() {
  const date = shownDay();
  const totals = totalsOn(date);
  const target = targetOn(date);
  const hasCheckin = date === today() && checkinOffer();
  return [
    installBannerHtml(),
    dayHeader(date),
    weekStrip(date),
    calorieDial(totals[KCAL] || 0, target),
    macroRings(totals, target),
    state.settings.water ? waterCardHtml(date) : '',
    hasCheckin ? CHECKIN_NOTE : '',
    target ? '' : TARGET_NOTE,
    `<div class="meals">${mealCards(date)}</div>`,
    isBackupDue() ? BACKUP_NOTE : '',
    QUICK_BUTTONS,
  ].join('');
}

function toggleBigNumber() {
  state.settings.show = state.settings.show === 'left' ? 'eaten' : 'left';
  save();
  haptics.tap();
  render();
}

function addGlass(date, button) {
  const hadFocus = document.activeElement === button;
  if (!addWater(date, glassMl())) return;
  render();
  if (hadFocus) $('#wAdd').focus({ preventScroll: true });
}

function openMealCard(date, index) {
  const group = mealGroupsOn(date)[index];
  if (group) openMeal(date, group, { addFood: openAddFood });
}

function openRow(button) {
  const row = button.closest('.sw');
  if (isSwipedOpen(row)) row.scrollLeft = 0;
  else openEntry(button.dataset.e);
}

/** What each button with an id does. */
const buttonActions = {
  hero: toggleBigNumber,
  macs: (date) => openNutrients(formatDayName(date), totalsOn(date)),
  wAdd: addGlass,
  wOpen: openWater,
  ciGo: openCheckin,
  bkGo: exportBackup,
  qFind(date) {
    openAddFood({ date, meal: '', at: startingTime(date) });
    $('#aQ').focus();
  },
  qScan(date) {
    startAdding({ date, meal: '', at: startingTime(date) }, closeSheet);
    openScanner();
  },
};

function onTap(date, button) {
  const { day, dup, del, e: entryId, group, first } = button.dataset;
  if (day) goToDay(day);
  else if (dup) duplicateEntry(dup);
  else if (del) deleteEntry(del);
  else if (entryId) openRow(button);
  else if (group) openMealCard(date, Number(group));
  else if (first != null) $('#addBtn').click();
  else buttonActions[button.id]?.(date, button);
}

function wire(view) {
  const date = shownDay();
  wireInstallBanner();
  sweepDials(view);
  animateChanges(view, date);
  $('#dayIn').addEventListener('change', ({ target }) => {
    if (isDateKey(target.value)) goToDay(target.value);
  });
  view.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) onTap(date, button);
  });
  keepOneRowOpen(view);
}

registerScreen('today', { html, wire });
