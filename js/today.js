/* Today: one big number, three quiet bars, and the day's meals. */
'use strict';

const mealNow = () => { const h = new Date().getHours() + new Date().getMinutes() / 60; return h < 10.5 ? 'b' : h < 15 ? 'l' : h >= 17 && h < 21.5 ? 'n' : 's'; };
const dayArg = () => { const d = route.args[0]; return isDay(d) && d <= today() ? d : today(); };
const goDay = d => go(d >= today() ? '#today' : '#today/' + d);

SCREENS.today = () => {
  const d = dayArg(), log = dayLog(d), n = sumN(log.map(e => e.n)), t = targetOn(d), eaten = n[0] || 0, left = t ? t.kcal - eaten : 0, showLeft = t && S.settings.show === 'left';
  const big = showLeft ? Math.abs(left) : eaten, words = showLeft ? (left < 0 ? 'calories over target' : 'calories left') : 'calories eaten';
  const wk = Array.from({ length: 7 }, (_, i) => addDays(d >= addDays(today(), -6) ? today() : d, i - 6)), logged = new Set(S.log.map(e => e.date));
  const macro = (l, v, goal) => `<div class="mac"><span>${l}</span><b>${fmt(v ?? 0)}${goal ? `<small> / ${fmt(goal)} g</small>` : '<small> g</small>'}</b>${goal ? `<i class="bar"><i data-pct="${((v || 0) / goal * 100).toFixed(1)}"></i></i>` : ''}</div>`;
  const meals = Object.entries(MEALS).map(([k, name]) => {
    const l = log.filter(e => e.meal === k), kc = sumN(l.map(e => e.n))[0];
    return `<section class="meal"><div class="meal-h">${l.length ? `<button class="meal-n" data-meal="${k}">${name}<span>${fmt(kc ?? 0)}</span></button>` : `<h2 class="meal-n quiet">${name}</h2>`}<button class="ic plus" data-add="${k}" aria-label="Add to ${name.toLowerCase()}">+</button></div>
      ${l.map(e => `<button class="food" data-e="${esc(e.id)}"><span class="t"><b>${esc(e.name)}</b>${e.unit ? `<small>${esc(amountText(e.q, e.unit))}</small>` : ''}</span><span class="num">${fmt(e.n[0])}</span></button>`).join('')}</section>`; }).join('');
  const offer = d === today() && checkinOffer();
  return `${installBanner()}
    <div class="dayhead"><button class="ic" data-day="${addDays(d, -1)}" aria-label="Day before">‹</button><label class="daypick"><h1>${esc(d === today() || d === addDays(today(), -1) ? dayName(d) : shortDay(d))}</h1><input type="date" id="dayIn" value="${d}" max="${today()}" aria-label="Pick a day"></label><button class="ic" data-day="${addDays(d, 1)}" aria-label="Day after"${d >= today() ? ' disabled' : ''}>›</button></div>
    <div class="week" role="group" aria-label="This week">${wk.map(x => `<button data-day="${x}"${x === d ? ' aria-current="date"' : ''} aria-label="${esc(dayName(x))}${logged.has(x) ? ', logged' : ''}"><span>${asDate(x).toLocaleDateString('en-US', { weekday: 'narrow' })}</span><i class="${logged.has(x) ? 'on' : ''}"></i></button>`).join('')}</div>
    <button class="hero" id="hero" aria-label="${fmt(big)} ${words}. Tap to switch between left and eaten."${t ? '' : ' disabled'}><b>${fmt(big)}</b><span>${words}</span>${t ? `<i class="bar"><i data-pct="${(eaten / t.kcal * 100).toFixed(1)}"></i></i><small>${showLeft ? `${fmt(eaten)} eaten` : left < 0 ? `${fmt(-left)} over` : `${fmt(left)} left`} of ${fmt(t.kcal)}</small>` : ''}</button>
    <button class="macs" id="macs" aria-label="Protein, carbs and fat. Tap for more.">${macro('Protein', n[1], t && t.p)}${macro('Carbs', n[2], t && t.c)}${macro('Fat', n[3], t && t.f)}</button>
    ${offer ? '<button class="note" id="ciGo"><span><b>Your weekly check-in is ready</b><small>See what the last few weeks say about your target.</small></span><i aria-hidden="true">›</i></button>' : ''}
    ${t ? '' : '<a class="note" href="#welcome/1"><span><b>Want a daily target?</b><small>Tell the app a little about you. It takes a minute.</small></span><i aria-hidden="true">›</i></a>'}
    <div class="meals">${meals}</div>
    ${backupDue() ? '<button class="note quiet" id="bkGo"><span><small>Your log lives only on this device. Save a backup now and then.</small></span><i aria-hidden="true">›</i></button>' : ''}`;
};
AFTER.today = v => {
  const d = dayArg(); wireInstallBanner();
  $('#dayIn').addEventListener('change', e => { if (isDay(e.target.value)) goDay(e.target.value); });
  v.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.day) goDay(b.dataset.day);
    else if (b.dataset.add) addSheet(d, b.dataset.add);
    else if (b.dataset.e) entrySheet(b.dataset.e);
    else if (b.dataset.meal) mealSheet(d, b.dataset.meal);
    else if (b.id === 'hero') { S.settings.show = S.settings.show === 'left' ? 'eaten' : 'left'; save(); Haptic.tap(); render(); }
    else if (b.id === 'macs') detailSheet(dayName(d), dayTotal(d));
    else if (b.id === 'ciGo') checkinSheet();
    else if (b.id === 'bkGo') exportData();
  });
};

const nutRows = n => `<dl class="rows">${[['Calories', 0, ''], ['Protein', 1, ' g'], ['Carbs', 2, ' g'], ['Fibre', 4, ' g'], ['Sugar', 5, ' g'], ['Fat', 3, ' g'], ['Saturated fat', 6, ' g'], ['Sodium', 7, ' mg']].map(([l, i, u]) => `<div><dt>${l}</dt><dd>${n[i] == null ? '—' : fmt(n[i], i && i < 7 ? 1 : 0) + u}</dd></div>`).join('')}</dl>`;
function detailSheet(title, n) { sheet(title, `${nutRows(n)}<p class="muted">Some foods don’t list every number, so fibre, sugar, saturated fat and sodium can read a little low.</p>`); }

// One meal: its totals, and the way to save it as a meal or bring it to today.
function mealSheet(d, k) {
  const l = dayLog(d).filter(e => e.meal === k); if (!l.length) return; const n = sumN(l.map(e => e.n)), past = d !== today();
  sheet(`${MEALS[k]}`, `${nutRows(n)}
    ${past ? `<button class="btn primary" id="mCopy">Copy to today</button>` : ''}
    <form id="mSave" class="stack" autocomplete="off"><p class="muted">Eat this often? Save it once and add it with one tap.</p><div class="g2">${field('mName', 'Name', '', 'text', 'maxlength="60" placeholder="Usual breakfast"')}${field('mServ', 'Servings it makes', '1')}</div><button class="btn">Save as a meal</button></form>`);
  if (past) $('#mCopy').addEventListener('click', () => { const ids = l.map(e => relog(e, today(), k).id); Sfx.click(); closeSheet(); go('#today'); toast(`${MEALS[k]} copied to today`, () => dropAgain(ids)); });
  $('#mSave').addEventListener('submit', e => {
    e.preventDefault(); const name = $('#mName').value.trim().slice(0, 60), q = readNum($('#mServ').value);
    if (!name) return toast('Give the meal a name'); if (!(q >= 0.1 && q <= 100)) return toast('Servings must be a number like 1 or 4'); if (!nutsFit(timesN(n, 1 / q))) return toast('Check how many servings it makes');
    S.foods.push({ id: uid(), kind: 'meal', name, serving: '1 serving', g: null, n: timesN(n, 1 / q), items: l.map(x => x.name).slice(0, 60), code: '', src: '' });
    save(); Sfx.triad(); Haptic.win(); closeSheet(); moment(`${name} saved`, 'It’s waiting when you add food');
  });
}
