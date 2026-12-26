/* You: the profile, the goal, daily targets, own foods, preferences, backup. The forms are shared with the welcome steps. */
'use strict';

/* ---------- shared forms ---------- */
const aboutForm = (weight) => { const p = S.profile, i = p.cm ? Math.round(p.cm / IN * 2) / 2 : null, w = weighIns().slice(-1)[0];
  return `${field('yName', 'What should we call you? (optional)', p.name, 'text', 'maxlength="40"')}
    <div class="f"><span>Sex, for the calorie formula</span>${seg('ySex', [['F', 'Female'], ['M', 'Male'], ['', 'Rather not say']], p.sex, 'Sex')}</div>
    <div class="g2">${field('yBorn', 'Year you were born', p.born ?? '', 'numeric', 'maxlength="4" placeholder="1990"')}${isUS() ? `<div class="f"><span>Height</span><div class="g2 tight"><input id="yFt" type="text" inputmode="numeric" autocomplete="off" aria-label="Feet" placeholder="ft" value="${i ? Math.floor(i / 12) : ''}"><input id="yIn" type="text" inputmode="decimal" autocomplete="off" aria-label="Inches" placeholder="in" value="${i ? +(i % 12).toFixed(1) : ''}"></div></div>` : field('yCm', 'Height (cm)', p.cm ? +p.cm.toFixed(1) : '')}</div>
    ${weight ? field('yKg', `Weight now (${wU()})`, w ? +toW(w.kg).toFixed(1) : '') : ''}
    <div class="f"><span>A normal week</span><div class="opts" id="yAct" role="group" aria-label="A normal week">${Object.entries(ACTIVITY).map(([k, [, l, s]]) => `<button type="button" data-v="${k}" aria-pressed="${k === p.activity}"><b>${l}</b><small>${s}</small></button>`).join('')}</div></div>`; };
// Checks everything first, then saves. Returns a message when something needs fixing, else ''.
function saveAbout(weight, need) {
  const born = readNum($('#yBorn').value), yr = new Date().getFullYear(); let cm;
  if ($('#yFt')) { const f = readNum($('#yFt').value), i = readNum($('#yIn').value); cm = f == null && i == null ? null : ((f || 0) * 12 + (i || 0)) * IN; } else cm = readNum($('#yCm').value);
  const kg = weight ? fromW(readNum($('#yKg').value)) : null;
  if (born != null && !(Number.isInteger(born) && born >= 1900 && born <= yr - 13)) return Number.isInteger(born) && born > yr - 13 && born <= yr ? 'This app is for ages 13 and up' : 'Check the year you were born';
  if (cm != null && !inLim(cm, 'cm')) return 'Check your height'; if (kg != null && !inLim(kg, 'kg')) return `Check your weight in ${wU()}`;
  if (need && (born == null || cm == null || kg == null)) return 'Your target needs your birth year, height and weight';
  Object.assign(S.profile, { name: $('#yName').value.trim().slice(0, 40), sex: segVal('ySex'), born, cm, activity: segVal('yAct') || 'light' });
  const w = weighIns().slice(-1)[0]; if (kg != null && !(w && Math.abs(w.kg - kg) < 0.03)) putBody(today(), { kg }); save(); return '';
}
const PACES = [[0.25, 'Gentle'], [0.5, 'Steady'], [0.75, 'Faster']];
const goalForm = () => { const p = S.profile; return `<div class="f"><span>I’d like to</span><div class="opts" id="gGoal" role="group" aria-label="Goal">${Object.entries(GOALS).map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${k === p.goal}"><b>${l}</b></button>`).join('')}</div></div>
    <div id="gMore"><div class="f"><span>At what pace?</span>${seg('gPace', PACES, p.pace, 'Pace')}<small id="gHint"></small></div>${field('gKg', `Goal weight in ${wU()} (optional)`, p.goalKg ? +toW(p.goalKg).toFixed(1) : '')}</div>`; };
function wireGoal() {
  const hint = () => { const g = segVal('gGoal'), kg = trendKg(); $('#gMore').hidden = g === 'keep'; $('#gHint').textContent = kg ? `About ${fmt(toW(kg * +segVal('gPace') / 100), 1)} ${wU()} a week` : ''; };
  wireSeg('gGoal', hint); wireSeg('gPace', hint); hint();
}
function saveGoal() {
  const goal = segVal('gGoal'), kg = trendKg(), p = S.profile; let gk = goal === 'keep' ? null : fromW(readNum($('#gKg').value));
  if (gk != null) {
    if (!inLim(gk, 'kg')) return 'Check your goal weight';
    if (p.cm && goal === 'lose' && gk < healthyLow(p.cm)) return `That’s below the healthy range for your height. The lowest this app plans for is ${fmtW(Math.ceil(healthyLow(p.cm) * 10) / 10)}.`;
    if (kg && goal === 'lose' && gk >= kg) return 'A goal weight for losing should be below your weight now'; if (kg && goal === 'gain' && gk <= kg) return 'A goal weight for gaining should be above your weight now';
  }
  Object.assign(p, { goal, pace: +segVal('gPace'), goalKg: gk }); save(); return '';
}
// After the profile or goal changes: a fresh target, unless the user typed their own.
function replan() { const cur = targetOn(today()), next = planFor(S.profile, trendKg()); if (!next || (cur && cur.by === 'own')) return ''; if (cur && cur.kcal === next.kcal && cur.p === next.p) return ''; setTarget(next, 'plan'); return `Your target is now ${fmt(next.kcal)}`; }

/* ---------- the screen ---------- */
// The sister app. A web page can't install another app, so this opens its page, where it can be installed.
const FITNESS = '<a class="note" id="fmf" href="https://jsquared6.github.io/fmf-program/" target="_blank" rel="noopener"><span><b>Get the FMF Fitness App</b><small>Workouts to go with your food. Opens its page, where you can install it.</small></span><i aria-hidden="true">›</i></a>';   // check:allow (a plain link)
SCREENS.you = () => {
  const p = S.profile, t = targetOn(today()), st = S.settings, u = undoDate(), mine = S.foods.length, row = (id, l, v) => `<button class="line" id="${id}"><span>${l}</span><span class="muted">${v}</span><i aria-hidden="true">›</i></button>`;
  return `<h1 class="title">${p.name ? esc(p.name) : 'You'}</h1>
    <section class="tile wide list">${row('yAbout', 'About you', p.cm ? `${ageOf(p) != null ? ageOf(p) + ' · ' : ''}${fmtH(p.cm)}` : 'Not set')}${row('yGoal', 'Goal', GOALS[p.goal] + (p.goalKg ? ` · ${fmtW(p.goalKg)}` : ''))}${row('yTarget', 'Daily target', t ? `${fmt(t.kcal)} cal` : 'Not set')}${row('yFoods', 'My foods and favorites', mine ? fmt(mine) : 'None yet')}</section>
    ${FITNESS}
    <h2 class="sec">Preferences</h2><section class="tile wide stack"><div class="f"><span>Units</span>${seg('pUnits', [['us', 'Pounds, inches'], ['metric', 'Kilos, cm']], st.units, 'Units')}</div><div class="f"><span>Look</span>${seg('pTheme', [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']], st.theme, 'Look')}</div>
      <label class="tgl"><span>Soft sounds</span><input type="checkbox" id="pSound"${st.sound ? ' checked' : ''}></label></section>
    <h2 class="sec">Your data</h2><section class="tile wide stack"><p class="muted">Everything stays on this device. There’s no account, so a backup file is your only other copy.${st.lastBackup ? ` Last backup: ${esc(shortDay(st.lastBackup))}.` : ''}</p>
      <div class="g2"><button class="btn" id="exp">Save backup</button><label class="btn">Restore<input type="file" id="imp" accept=".json,application/json" class="vh"></label></div>
      ${u ? `<p class="muted">Restored on ${esc(shortDay(u))}. <button class="linkbtn" id="undoImp">Undo that</button></p>` : ''}</section>
    <h2 class="sec">Start over</h2><section class="tile wide stack"><p class="muted">Clear food log empties every day you’ve logged. Your profile, target, weight, favorites and saved foods stay. Erase everything also removes those, then opens setup. Save a backup first if you may want it back.</p>
      <button class="btn" id="clrLog">Clear food log</button><button class="btn del" id="wipe">Erase everything on this device</button></section>
    <h2 class="sec">App</h2><section class="tile wide list">${row('yHow', 'How to use the app', '')}${isStandalone() || !onPhone() ? '' : row('yHome', 'Add it to your home screen', '')}${row('yNews', `Version ${esc(APP_VERSION)}`, 'What’s new')}${updPending ? row('yUpd', '<b>Update available</b>', 'Tap to install') : row('yUpd', 'Check for updates', '')}</section>
    <details class="tile wide"><summary>About this app</summary><p class="muted">${esc(APP_NAME)} ${esc(APP_VERSION)}. Targets are estimates for healthy adults, not medical advice. If you’re pregnant, have a health condition, or counting starts to feel bad, talk to a doctor or dietitian.</p>
      <p class="muted">Food values: USDA National Nutrient Database SR28 and FNDDS 2017–2018, public domain. ${OFF_CREDIT} Scanning a new barcode sends only that number to Open Food Facts. Barcode reader: zxing-wasm, MIT licence.</p>
      <p class="muted">Protected from clean-up: <span id="stPersist">…</span><br>Space used: <span id="stUse">…</span></p><button class="linkbtn" id="reset">Reload app files (keeps your data)</button></details>`;
};
AFTER.you = v => {
  const set = (k, x) => { S.settings[k] = x; save(); };
  $('#yAbout').addEventListener('click', () => formSheet('About you', aboutForm(false), () => wireAbout(), () => saveAbout(false)));
  $('#yGoal').addEventListener('click', () => formSheet('Goal', goalForm(), wireGoal, saveGoal));
  $('#yTarget').addEventListener('click', targetSheet); $('#yFoods').addEventListener('click', foodsSheet); $('#yHow').addEventListener('click', () => { guideFrom = '#you'; go('#howto/1'); }); const h = $('#yHome'); if (h) h.addEventListener('click', () => installSheet());
  wireSeg('pUnits', x => { set('units', x); render(); }); wireSeg('pTheme', x => { set('theme', x); applyTheme(); }); $('#pSound').addEventListener('change', e => { set('sound', e.target.checked); Sfx.click(); });
  $('#exp').addEventListener('click', exportData); $('#imp').addEventListener('change', importData); const u = $('#undoImp'); if (u) u.addEventListener('click', undoImport); $('#reset').addEventListener('click', resetCache); $('#clrLog').addEventListener('click', e => confirmTap(e.currentTarget, 'Tap again to clear the food log', () => S.log.length ? replaceAll(clearedLog, 'Food log cleared') : toast('The food log is already empty'))); $('#wipe').addEventListener('click', e => confirmTap(e.currentTarget, 'Tap again: this deletes everything', () => replaceAll(BLANK, 'Everything erased', '#welcome'))); $('#yUpd').addEventListener('click', checkUpdate); $('#yNews').addEventListener('click', () => newsSheet());
  storageStatus().then(s => { if (!v.isConnected) return; $('#stPersist', v).textContent = s.persisted; $('#stUse', v).textContent = s.use; });
};
const wireAbout = () => { wireSeg('ySex'); wireSeg('yAct'); };
function formSheet(title, body, wire, fn) {
  sheet(title, `<form id="ySheet" class="stack" autocomplete="off">${body}<button class="btn primary">Save</button></form>`, { onClose: render }); wire();
  $('#ySheet').addEventListener('submit', e => { e.preventDefault(); const m = fn(); if (m) return toast(m); const n = replan(); Sfx.click(); Haptic.tap(); closeSheet(); toast(n || 'Saved'); });
}
function targetSheet() {
  const t = targetOn(today()), plan = planFor(S.profile, trendKg()), v = k => t ? String(Math.round(t[k])) : '';
  sheet('Daily target', `${plan ? `<div class="sum"><b>${fmt(plan.kcal)}</b> cal suggested<span>You burn about ${fmt(plan.burn)} · ${fmt(plan.p)} g protein · ${fmt(plan.c)} g carbs · ${fmt(plan.f)} g fat</span></div>${plan.note ? `<p class="muted">${esc(plan.note)}</p>` : ''}<button class="btn${t && t.by !== 'own' ? '' : ' primary'}" id="tPlan">Use the suggestion</button>` : '<p class="muted">Add your birth year, height and weight under About you to get a suggestion.</p>'}
    <form id="tForm" class="stack" autocomplete="off"><p class="eyebrow">Or set your own</p><div class="amt"><input id="tK" class="lg" type="text" inputmode="numeric" autocomplete="off" aria-label="Calories a day" placeholder="—" value="${v('kcal')}"><span>cal a day</span></div>${ruler('tR', 'Calories a day')}<div class="g2 g3">${field('tP', 'Protein (g)', v('p'), 'numeric')}${field('tC', 'Carbs (g)', v('c'), 'numeric')}${field('tF', 'Fat (g)', v('f'), 'numeric')}</div><button class="btn${plan && !(t && t.by !== 'own') ? '' : ' primary'}">Save my own</button></form>`, { onClose: render });
  const dial = wireRuler('tR', x => { $('#tK').value = String(x); }); dial.scale({ lo: 1200, hi: 10000, step: 25, major: 4, unit: 'calories' }); dial.to(t ? t.kcal : plan ? plan.kcal : 2000); $('#tK').addEventListener('input', () => dial.to(readNum($('#tK').value))); $('#tK').addEventListener('focus', e => e.target.select());
  if (plan) $('#tPlan').addEventListener('click', () => { setTarget(plan, 'plan'); Sfx.click(); closeSheet(); toast(`Your target is now ${fmt(plan.kcal)}`); });
  $('#tForm').addEventListener('submit', e => { e.preventDefault(); const k = readNum($('#tK').value), g = ['tP', 'tC', 'tF'].map(i => readNum($('#' + i).value));
    if (!(k >= 1200 && k <= 10000)) return toast('Choose between 1,200 and 10,000 calories. Going lower needs a doctor’s help.'); if (g.some(x => x != null && !(x >= 0 && x <= 1000))) return toast('Check the grams');
    const [pr, c, f] = g; setTarget({ kcal: Math.round(k), p: pr ?? 0, c: c ?? 0, f: f ?? 0 }, 'own'); Sfx.click(); closeSheet(); toast('Saved'); });
}
function foodsSheet() {
  const l = [...S.foods].sort((a, b) => a.name.localeCompare(b.name));
  const b = sheet('My foods and favorites', (l.map(f => `<button class="food" data-f="${esc(f.id)}"><span class="t"><b>${esc(f.name)}</b><small>${f.kind === 'meal' ? 'Favorite' : esc(f.serving)}</small></span><span class="num">${fmt(f.n[0])}</span></button>`).join('') || '<p class="muted">Foods you scan, type in or save as a meal live here.</p>') + '<button class="btn" id="fNew">New food</button>', { onClose: render });
  $('#fNew').addEventListener('click', () => { addTo = { date: today(), meal: '', at: atNow() }; foodSheet(null); }); b.addEventListener('click', e => { const t = e.target.closest('[data-f]'); if (t) foodSheet(t.dataset.f); });
}
