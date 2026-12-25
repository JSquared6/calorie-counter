/* Progress: weight, eating, burn and tape measurements, with the weigh-in sheet and the weekly check-in. */
'use strict';

let range = 28;   // days shown; kept while the app is open
const RANGES = [[28, '4 weeks'], [84, '12 weeks'], [365, 'Year']];
const spanPts = (l, from) => { const d = Math.max(1, dayGap(from, today())); return l.map(p => ({ x: Math.max(0, dayGap(from, p.date)) / d, v: p.t, raw: p.v })); };
const spanLabels = from => [shortDay(from), 'Today'];
// a short history fills the chart instead of hugging its right edge
const chartFrom = l => { const from = addDays(today(), 1 - range); return l.length > 1 && l[0].date > from ? l[0].date : from; };

SCREENS.progress = () => {
  const from = addDays(today(), 1 - range), all = trendLine(), w = all.filter(p => p.date >= from && p.date <= today()), last = all[all.length - 1], slope = weightSlope(), goal = S.profile.goalKg;
  const cf = chartFrom(w), wChart = w.length > 1 ? lineChart(spanPts(w, cf).map(p => ({ ...p, v: toW(p.v), raw: toW(p.raw) })), { ref: goal ? toW(goal) : null, dp: 1, labels: spanLabels(cf), name: `Weight trend in ${wU()}` }) : '';
  const days = eatenDays(from, today()), full = fullDays(days.filter(d => d.date !== today())), mean = avg(full.map(d => d.kcal)), t = targetOn(today());
  const by = new Map(days.map(d => [d.date, d.kcal])), bars = range === 28 ? Array.from({ length: 28 }, (_, i) => by.get(addDays(from, i)) ?? null)
    : Array.from({ length: Math.floor(range / 7) }, (_, i, n = Math.floor(range / 7)) => { const end = addDays(today(), -7 * (n - 1 - i)), l = full.filter(d => d.date <= end && d.date > addDays(end, -7)); return avg(l.map(d => d.kcal)); });
  const seven = new Set(S.log.filter(e => e.date > addDays(today(), -7) && e.date <= today()).map(e => e.date)).size, l = learnBurn(), offer = checkinOffer();
  const sizes = Object.entries(SIZES).map(([k, name]) => { const h = S.body.filter(b => b[k] != null).sort((a, b) => a.date < b.date ? -1 : 1); if (!h.length) return ''; const d = toL(h[h.length - 1][k]) - toL(h[0][k]);
    return `<button class="tile" data-size="${k}"><span class="muted">${name}</span><b class="mid">${fmtL(h[h.length - 1][k])}</b><small>${h.length > 1 ? (Math.abs(d) < 0.05 ? 'No change' : `${d < 0 ? 'Down' : 'Up'} ${fmt(Math.abs(d), 1)} ${lU()}`) : 'First one saved'}</small></button>`; }).join('');
  return `<h1 class="title">Progress</h1>
    ${offer ? '<button class="note" id="ciGo"><span><b>Your weekly check-in is ready</b><small>See what the last few weeks say about your target.</small></span><i aria-hidden="true">›</i></button>' : ''}
    ${seg('rng', RANGES, range, 'Time shown')}
    <section class="tile wide"><div class="spread"><span class="muted">Weight trend</span>${last ? '<button class="linkbtn" id="hist">History</button>' : ''}</div>
      ${last ? `<b class="huge">${fmt(toW(last.t), 1)}<small> ${wU()}</small></b><p class="muted">${slope != null ? slopeWords(slope) : 'Weigh in for two weeks to see your pace'}${goal ? ` · goal ${fmtW(goal)}` : ''}</p>${wChart}` : '<p>Your weight goes up and down from day to day. The trend line shows where it’s really heading.</p>'}
      <button class="btn primary" id="weigh">${last ? 'Add weight or measurements' : 'Add your first weigh-in'}</button></section>
    <section class="tile wide"><span class="muted">Average day</span><b class="huge">${fmt(mean)}<small> cal</small></b>
      <p class="muted">${t ? `Target ${fmt(t.kcal)} · ` : ''}logged ${seven} of the last 7 days</p>${days.length ? barChart(bars, { ref: t && t.kcal, labels: spanLabels(from), name: 'Calories eaten' }) : '<p class="muted">Log a few days and they’ll show up here.</p>'}</section>
    <section class="tile wide"><span class="muted">What your body burns</span>
      ${l.ready ? `<b class="huge">${fmt(l.est)}<small> cal a day</small></b><p class="muted">Worked out from ${l.n} days of food and ${l.w} weigh-ins. It’s an estimate, and it gets steadier each week.${l.fresh ? '' : ' Your next check-in comes after a few more days of logging and a recent weigh-in.'}</p>`
      : `<p>${l.odd ? 'The last few weeks don’t add up yet. That usually means some food went unlogged.' : 'After about two weeks, your own logs show what you really burn.'}</p><p class="muted">So far: ${Math.min(l.n, 14)} of 14 full days, ${Math.min(l.w, 3)} of 3 weigh-ins.</p>`}</section>
    ${sizes ? `<h2 class="sec">Measurements</h2><div class="bento">${sizes}</div>` : ''}`;
};
AFTER.progress = v => {
  wireSeg('rng', r => { range = +r; render(); }); $('#weigh').addEventListener('click', () => bodySheet()); const h = $('#hist'), c = $('#ciGo');
  if (h) h.addEventListener('click', historySheet); if (c) c.addEventListener('click', checkinSheet);
  $$('[data-size]', v).forEach(b => b.addEventListener('click', () => sizeSheet(b.dataset.size)));
};
function sizeSheet(k) {
  const l = trendLine(S.body.filter(b => b[k] != null).sort((a, b) => a.date < b.date ? -1 : 1), k), from = l[0].date;
  sheet(SIZES[k], `${l.length > 1 && from !== l[l.length - 1].date ? lineChart(spanPts(l, from).map(p => ({ x: p.x, v: toL(p.raw), raw: null })), { dp: 1, labels: spanLabels(from), name: `${SIZES[k]} in ${lU()}` }) : ''}
    <dl class="rows">${l.slice().reverse().slice(0, 60).map(p => `<div><dt>${esc(shortDay(p.date))}</dt><dd>${fmtL(p.v)}</dd></div>`).join('')}</dl>`);
}

/* ---------- weigh-ins and tape measurements: any mix of fields, one record a day ---------- */
const sizeFields = b => `<div class="g2">${Object.entries(SIZES).map(([k, l]) => field('b_' + k, `${l} (${lU()})`, b && b[k] != null ? String(+toL(b[k]).toFixed(1)) : '')).join('')}</div>`;
// { waist: cm, … } of the filled fields, or a message
function readSizes() { const o = {}; for (const [k, l] of Object.entries(SIZES)) { const v = readNum($('#b_' + k).value); if (v == null) continue; const cm = fromL(v); if (!inLim(cm, 'size')) return `Check ${l.toLowerCase()}`; o[k] = cm; } return o; }
function putBody(date, o, id) {
  const same = S.body.find(b => b.date === date && b.id !== id), blank = Object.fromEntries(['kg', 'fat', ...Object.keys(SIZES)].map(k => [k, null]));
  const rec = { ...blank, ...(same || {}), ...o, id: id || (same ? same.id : uid()), date };   // a second weigh-in on a day updates that day
  S.body = [...S.body.filter(b => b.id !== rec.id && b !== same), rec].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); save(); askPersist();
}
function bodySheet(id) {
  const cur = id && S.body.find(b => b.id === id), last = weighIns().slice(-1)[0], shown = cur || {};
  sheet(cur ? 'Edit' : 'How are you today?', `<form id="bForm" class="stack" autocomplete="off"><label class="f">Date<input type="date" id="bDate" value="${cur ? cur.date : today()}" max="${today()}"></label>
    <div class="amt"><input id="bKg" class="lg" type="text" inputmode="decimal" autocomplete="off" aria-label="Weight (${wU()})" value="${shown.kg != null ? +toW(shown.kg).toFixed(1) : ''}" placeholder="${last && !cur ? fmt(toW(last.kg), 1) : '—'}"><span>${wU()}</span></div>${ruler('bR', 'Weight')}
    ${last && last.kg && !cur ? '<div class="chips"><button type="button" class="chip" id="bSame">Same as last time</button></div>' : ''}
    <details${cur && Object.keys(SIZES).some(k => cur[k] != null) ? ' open' : ''}><summary>Tape measurements and body fat</summary><p class="muted">Fill in what you like. Measure the waist at the belly button, relaxed. The same time of day each week works best.</p>${sizeFields(cur)}${field('bFat', 'Body fat (%)', shown.fat != null ? String(shown.fat) : '')}</details>
    <button class="btn primary" id="bSave">Save</button></form>${cur ? '<button class="btn plain" id="bDel">Delete</button>' : ''}`, { onClose: render });
  // The ruler covers 15 either side of the last weight. It moves the number only when touched, and nothing can be saved until
  // something is filled in, so last week's weight is never logged by accident.
  const kgIn = $('#bKg'), dial = wireRuler('bR', v => { kgIn.value = String(v); ready(); }), ready = () => { $('#bSave').disabled = !cur && !$$('#bForm input:not([type=date])').some(i => i.value.trim()); };
  const around = v => { const ok = inLim(fromW(v), 'kg'); if (!ok) return; if (!dial.has(v)) { const c = Math.round(v); dial.scale({ lo: Math.max(1, c - 15), hi: c + 15, step: 0.1, major: 10, unit: wU() }); } $('#bR').hidden = false; dial.to(v); };
  $('#bR').hidden = true; around(cur ? toW(cur.kg) : last ? toW(last.kg) : null); ready();
  kgIn.addEventListener('focus', () => kgIn.select()); $('#bForm').addEventListener('input', e => { if (e.target === kgIn) around(readNum(kgIn.value)); ready(); });
  const again = $('#bSame'); if (again) again.addEventListener('click', () => { kgIn.value = String(+toW(last.kg).toFixed(1)); Haptic.tap(); around(toW(last.kg)); ready(); });
  $('#bForm').addEventListener('submit', e => {
    e.preventDefault(); const date = $('#bDate').value, w = readNum($('#bKg').value), fat = readNum($('#bFat').value), sz = readSizes(), was = (cur || last || {}).kg, kg = was != null && w === +toW(was).toFixed(1) ? was : fromW(w);   // the same number shown means the same weight, to the gram
    if (!isDay(date) || date > today()) return toast('Pick a date up to today'); if (kg != null && !inLim(kg, 'kg')) return toast(`Check the weight in ${wU()}`); if (fat != null && !inLim(fat, 'fat')) return toast('Body fat should be between 2 and 70'); if (typeof sz === 'string') return toast(sz);
    if (kg == null && fat == null && !Object.keys(sz).length) return toast('Fill in at least one number');
    const o = { ...sz }; if (cur) { o.kg = kg; o.fat = fat; for (const k of Object.keys(SIZES)) o[k] = sz[k] ?? null; } else { if (kg != null) o.kg = kg; if (fat != null) o.fat = fat; }
    putBody(date, o, cur && cur.id); Sfx.click(); Haptic.tap(); closeSheet(); toast('Saved');
  });
  if (cur) $('#bDel').addEventListener('click', e => confirmTap(e.target, 'Tap again to delete', () => { const back = takeOut('body', cur.id); closeSheet(); toast('Deleted', back); }));
}
function historySheet() {
  const l = [...S.body].sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 400);
  const b = sheet('History', l.map(x => { const more = Object.keys(SIZES).filter(k => x[k] != null).length; return `<button class="food" data-b="${esc(x.id)}"><span class="t"><b>${esc(dayName(x.date))}</b>${more ? `<small>${more} measurement${more > 1 ? 's' : ''}</small>` : ''}</span><span class="num">${x.kg != null ? fmtW(x.kg) : ''}</span></button>`; }).join('') || '<p class="muted">Nothing here yet.</p>', { onClose: render });
  b.addEventListener('click', e => { const t = e.target.closest('[data-b]'); if (t) bodySheet(t.dataset.b); });
}

/* ---------- the weekly check-in ---------- */
// Why the target isn't simply what they burn: the gap between the two is what moves their weight.
function gapWords(burn, t) {
  const gap = burn - t.kcal, week = `about ${fmt(toW(Math.abs(gap) * 7 / KCAL_KG), 1)} ${wU()} a week`;
  if (t.goal === 'keep') return Math.abs(gap) <= 50 ? 'You want to stay where you are, so the target matches that.' : 'You want to stay where you are, so the target is moving toward that number.';
  if (t.goal === 'lose') return gap > 50 ? `The target is ${fmt(gap)} below that on purpose. Eating a little less than you burn is what brings your weight down, here by ${week}.` : 'To lose weight, a target sits a little below what you burn. This one is as low as it can sensibly go for now.';
  return gap < -50 ? `The target is ${fmt(-gap)} above that on purpose. Eating a little more than you burn is what brings your weight up, here by ${week}.` : 'To gain weight, a target sits a little above what you burn. This one is on its way there.';
}
function checkinSheet() {
  const o = checkinOffer(); if (!o) return toast('Nothing to change this week'); const { l, next, cur } = o, up = cur && next.kcal > cur.kcal;
  sheet('Weekly check-in', `<p>You ate about <b>${fmt(l.eaten)}</b> calories a day, and your weight is ${esc(slopeWords(l.slope).toLowerCase())}. That puts what you burn near <b>${fmt(l.est)}</b> a day.</p><p>${esc(gapWords(l.est, next))}${l.use !== l.est || Math.abs(next.kcal - (cur ? cur.kcal : next.kcal)) === STEP ? ' Targets move in small steps, so this is the first one.' : ''}</p>
    <div class="sum"><b>${fmt(next.kcal)}</b> cal a day<span>${cur ? `${fmt(Math.abs(next.kcal - cur.kcal))} ${up ? 'more' : 'less'} than now · ` : ''}${fmt(next.p)} g protein · ${fmt(next.c)} g carbs · ${fmt(next.f)} g fat</span></div>
    ${next.note ? `<p class="muted">${esc(next.note)}</p>` : ''}<button class="btn primary" id="ciYes">Use ${fmt(next.kcal)}</button><button class="btn plain" id="ciNo">Keep ${cur ? fmt(cur.kcal) : 'things as they are'}</button>
    <p class="muted center">Both are good answers. This comes back in a week.</p>`, { onClose: render });
  const done = () => { S.settings.checkin = today(); save(); closeSheet(); };
  $('#ciYes').addEventListener('click', () => { takeCheckin(o); Sfx.triad(); Haptic.win(); done(); moment('New target set', `${fmt(next.kcal)} calories a day`); });
  $('#ciNo').addEventListener('click', () => { done(); toast('Kept as it is'); });
}
