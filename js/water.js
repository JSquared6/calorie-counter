/* Water: one tap on Today adds a glass. The sheet behind it has other sizes, the day's total, the goal and the size of a glass.
   Stored in millilitres, one total a day, whatever unit is shown. It is kept apart from the food log: it has no calories and no time. */
'use strict';

// FLOZ (js/barcodes.js) is the ml in a US fluid ounce.
const vU = () => isUS() ? 'oz' : 'ml', toV = ml => isUS() ? ml / FLOZ : ml, fromV = v => isUS() ? v * FLOZ : v;
const showV = ml => fmt(toV(ml), isUS() ? 1 : 0), fmtV = ml => `${showV(ml)} ${vU()}`, typedV = ml => String(+toV(ml).toFixed(isUS() ? 1 : 0));
// Until they choose their own, the glass and the goal are round numbers in the unit on show.
const glassMl = () => S.settings.glass ?? (isUS() ? 8 * FLOZ : 250), waterGoal = () => S.settings.waterGoal ?? (isUS() ? 64 * FLOZ : 2000);
const SIPS = () => isUS() ? [8, 12, 16.9, 24] : [250, 330, 500, 750];   // a glass, a can, a bottle, a big bottle
const waterOn = d => { const w = S.water.find(x => x.date === d); return w ? w.ml : 0; };
function setWater(date, ml) {
  ml = r2(Math.max(0, ml)); S.water = [...S.water.filter(w => w.date !== date), ...(ml ? [{ date, ml }] : [])].sort((a, b) => a.date < b.date ? -1 : 1); save();
}
// False when the day would hold more than a reload keeps. Undo takes back this one, not what was added since.
function addWater(date, ml) {
  if (!inLim(waterOn(date) + ml, 'ml')) { toast('That’s a lot of water. Check the amount.'); return false; }
  setWater(date, waterOn(date) + ml); askPersist(); Sfx.click(); Haptic.tap(); toast(`${fmtV(ml)} of water added`, () => { setWater(date, waterOn(date) - ml); afterUndo('Taken back'); }); return true;
}

const waterCard = d => { const ml = waterOn(d), goal = waterGoal(); return `<section class="wat"><button type="button" class="wat-t" id="wOpen" aria-label="Water: ${showV(ml)} of ${fmtV(goal)}. Tap for more.">${ringSvg((ml / goal * 100).toFixed(1))}<span><b>Water</b><small>${showV(ml)} / ${fmtV(goal)}</small></span></button><button type="button" class="btn" id="wAdd" aria-label="Add ${fmtV(glassMl())} of water">+ ${fmtV(glassMl())}</button></section>`; };

function waterSheet(d) {
  const was = waterOn(d), shown = typedV(was), goal = typedV(waterGoal()), glass = typedV(glassMl()), us = isUS();
  const b = sheet(d === today() ? 'Water' : `Water, ${shortDay(d)}`, `<div class="chips wrap even">${SIPS().map(v => `<button type="button" class="chip" data-sip="${v}" aria-label="Add ${v} ${vU()}">+ ${v} ${vU()}</button>`).join('')}</div>
    <form id="wtForm" class="stack" autocomplete="off"><p class="eyebrow">Or set the day’s total</p><div class="amt"><input id="wQ" class="lg" type="text" inputmode="decimal" autocomplete="off" aria-label="Water this day (${vU()})" value="${shown}"><span>${vU()}</span></div>${ruler('wR', 'Water this day')}
    <details><summary>Daily goal and glass size</summary><div class="g2">${field('wGoal', `Goal (${vU()})`, goal)}${field('wGlass', `One glass (${vU()})`, glass)}</div><p class="muted">The + button on Today adds one glass. How much water people need differs, so pick a goal that suits you.</p></details>
    <button class="btn primary">Save</button></form>`, { onClose: render });
  const q = $('#wQ'), dial = wireRuler('wR', v => { q.value = String(v); }); dial.scale(us ? { lo: 0, hi: 160, step: 1, major: 8, unit: 'ounces' } : { lo: 0, hi: 5000, step: 50, major: 5, unit: 'millilitres' }); dial.to(toV(was));
  q.addEventListener('input', () => dial.to(readNum(q.value))); q.addEventListener('focus', () => q.select());
  b.addEventListener('click', e => { const c = e.target.closest('[data-sip]'); if (!c) return; if (inLim(waterOn(d) + fromV(+c.dataset.sip), 'ml')) closeSheet(); if (addWater(d, fromV(+c.dataset.sip))) render(); });
  $('#wtForm').addEventListener('submit', e => {
    e.preventDefault(); const [t, g, s] = ['wQ', 'wGoal', 'wGlass'].map(i => $('#' + i).value.trim()), ml = v => fromV(readNum(v));
    if (t && !inLim(ml(t), 'ml')) return toast('Check the day’s total');
    if (g !== goal && !(readNum(g) != null && inLim(ml(g), 'wGoal'))) return toast(`Choose a goal between ${fmtV(LIMITS.wGoal[0])} and ${fmtV(LIMITS.wGoal[1])}`);
    if (s !== glass && !(readNum(s) != null && inLim(ml(s), 'glass'))) return toast(`A glass can be ${fmtV(LIMITS.glass[0])} to ${fmtV(LIMITS.glass[1])}`);
    // a number left as it was keeps its exact amount, so opening and saving never drifts
    if (g !== goal) S.settings.waterGoal = r2(ml(g)); if (s !== glass) S.settings.glass = r2(ml(s)); if (t !== shown) setWater(d, t ? ml(t) : 0); else save();
    Sfx.click(); Haptic.tap(); closeSheet(); toast('Saved');
  });
}

/* ---------- on Progress: once something has been logged ---------- */
const waterDays = from => S.water.filter(w => w.date >= from && w.date <= today()).map(w => ({ date: w.date, kcal: toV(w.ml) }));   // shaped for barsOf()
const waterBars = l => barsOf(l, l.filter(w => w.date !== today()));
function waterTile(from) {
  if (!S.settings.water || !S.water.length) return ''; const l = waterDays(from), past = l.filter(w => w.date !== today()), chart = barChart(waterBars(l), { ref: toV(waterGoal()), labels: spanLabels(from), name: `Water in ${vU()}` });
  return `<section class="tile wide"><span class="muted">Water, average day</span><b class="huge">${fmt(avg((past.length ? past : l).map(w => w.kcal)))}<small> ${vU()}</small></b><p class="muted">Goal ${fmtV(waterGoal())}${l.length ? ` · ${l.length} day${l.length > 1 ? 's' : ''} logged` : ''}</p>${chart ? `<div class="pickline"><span id="wSay" aria-live="polite">${range === 28 ? 'Tap a bar to see its day' : 'Tap a bar to see its week'}</span></div><div id="wBars">${chart}</div>` : ''}</section>`;
}
function wireWaterTile(from) {
  const box = $('#wBars'); if (!box) return; const bars = waterBars(waterDays(from)), say = i => `${range === 28 ? dayName(barDay(i)) : `Week to ${shortDay(barDay(i))}`}: ${bars[i] == null ? 'nothing logged' : `${fmt(bars[i], isUS() ? 1 : 0)} ${vU()}${range === 28 ? '' : ' a day'}`}`;
  wireBars(box, bars.length, i => { $('#wSay').textContent = say(i); }, say);
}
