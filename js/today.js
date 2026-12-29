/* Today: one big number under an arc, three small rings, and what was eaten through the day, by time. */
'use strict';

const dayArg = () => { const d = route.args[0]; return isDay(d) && d <= today() ? d : today(); };
const goDay = d => go(d >= today() ? '#today' : '#today/' + d);

SCREENS.today = () => {
  const d = dayArg(), log = dayLog(d), n = sumN(log.map(e => e.n)), t = targetOn(d), eaten = n[0] || 0, left = t ? t.kcal - eaten : 0, showLeft = t && S.settings.show === 'left';
  const big = showLeft ? Math.abs(left) : eaten, words = showLeft ? (left < 0 ? 'calories over target' : 'calories left') : 'calories eaten';
  const wk = Array.from({ length: 7 }, (_, i) => addDays(d >= addDays(today(), -6) ? today() : d, i - 6)), logged = new Set(S.log.map(e => e.date));
  const macro = (l, v, goal) => `<div class="mac">${goal ? ringSvg(((v || 0) / goal * 100).toFixed(1)) : ''}<div><span>${l}</span><b>${fmt(v ?? 0)}<small>${goal ? ` / ${fmt(goal)} g` : ' g'}</small></b></div></div>`;
  // Each time something was eaten is a card. A row scrolls sideways to its two actions, so a swipe works like any other scroll.
  const row = e => `<div class="sw"><button class="food" data-e="${esc(e.id)}"><span class="t"><b>${esc(e.name)}</b>${e.unit ? `<small>${esc(amountText(e.q, e.unit))}${e.ug && !WEIGHED.includes(e.unit) ? ` · ${fmt(e.q * e.ug)} g` : ''}</small>` : ''}</span><span class="num">${fmt(e.n[0])}</span></button><button class="act" data-dup="${esc(e.id)}" aria-label="Duplicate ${esc(e.name)}">Duplicate</button><button class="act del" data-del="${esc(e.id)}" aria-label="Delete ${esc(e.name)}">Delete</button></div>`;
  const meals = dayGroups(d).map((g, i) => `<section class="meal"><button class="meal-n" data-group="${i}">${g.at ? `<b>${esc(fmtAt(g.at))}</b><i>${MEALS[g.meal] || 'Which meal?'}</i>` : `<b>${esc(groupName(g))}</b><i></i>`}<span>${fmt(sumN(g.list.map(e => e.n))[0] ?? 0)}</span></button>${g.list.map(row).join('')}</section>`).join('') || `<section class="meal"><button class="food first" data-first><span class="t"><b>Nothing logged ${d === today() ? 'yet' : 'this day'}</b><small>Add what you ate and when.</small></span><i class="plus" aria-hidden="true">+</i></button></section>`;
  const offer = d === today() && checkinOffer();
  return `${installBanner()}
    <div class="dayhead"><button class="ic" data-day="${addDays(d, -1)}" aria-label="Day before">‹</button><label class="daypick"><h1>${esc(d === today() || d === addDays(today(), -1) ? dayName(d) : shortDay(d))}</h1><input type="date" id="dayIn" value="${d}" max="${today()}" aria-label="Pick a day"></label><button class="ic" data-day="${addDays(d, 1)}" aria-label="Day after"${d >= today() ? ' disabled' : ''}>›</button></div>
    <div class="week" role="group" aria-label="This week">${wk.map(x => `<button data-day="${x}"${x === d ? ' aria-current="date"' : ''} aria-label="${esc(dayName(x))}${logged.has(x) ? ', logged' : ''}"><span>${asDate(x).toLocaleDateString('en-US', { weekday: 'narrow' })}</span><i class="${logged.has(x) ? 'on' : ''}"></i></button>`).join('')}</div>
    <button class="hero" id="hero" aria-label="${fmt(big)} ${words}. Tap to switch between left and eaten."${t ? '' : ' disabled'}>${t ? arcSvg((eaten / t.kcal * 100).toFixed(1)) : ''}<b${big >= 9999.5 ? ' class="long"' : ''}>${fmt(big)}</b><span>${words}</span>${t ? `<small>${showLeft ? `${fmt(eaten)} eaten` : left < 0 ? `${fmt(-left)} over` : `${fmt(left)} left`} of ${fmt(t.kcal)}</small>` : ''}</button>
    <button class="macs" id="macs" aria-label="Protein, carbs and fat. Tap for more.">${macro('Protein', n[1], t && t.p)}${macro('Carbs', n[2], t && t.c)}${macro('Fat', n[3], t && t.f)}</button>
    ${S.settings.water ? waterCard(d) : ''}
    ${offer ? '<button class="note" id="ciGo"><span><b>Your weekly check-in is ready</b><small>See what the last few weeks say about your target.</small></span><i aria-hidden="true">›</i></button>' : ''}
    ${t ? '' : '<a class="note" href="#welcome/1"><span><b>Want a daily target?</b><small>Tell the app a little about you. It takes a minute.</small></span><i aria-hidden="true">›</i></a>'}
    <div class="meals">${meals}</div>
    ${backupDue() ? '<button class="note quiet" id="bkGo"><span><small>Your log lives only on this device. Save a backup now and then.</small></span><i aria-hidden="true">›</i></button>' : ''}
    <div class="quick"><button type="button" id="qFind"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2L21 21"/></svg>Search for a food</button><button type="button" id="qScan"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6v12M8 6v12M11.5 6v12M15 6v12M20 6v12"/></svg>Scan</button></div>`;
};
// After something is logged, the big number counts to its new value and the new rows settle in. Only when it is the same day, shown the same way.
let stood = {};
function settle(v, d) {
  const b = $('.hero b', v), to = readNum(b.textContent), was = stood, ids = new Set(dayLog(d).map(e => e.id)), key = d + $('.hero>span', v).textContent; stood = { d, key, to, ids };
  if (was.d !== d || !moves()) return; $$('.food[data-e]', v).forEach(e => { if (!was.ids.has(e.dataset.e)) e.parentNode.classList.add('new'); });
  if (was.key !== key || was.to === to) return; const t0 = performance.now(); b.textContent = fmt(was.to);
  const step = t => { if (!b.isConnected) return; const p = Math.min(1, Math.max(0, (t - t0) / 500)); b.textContent = fmt(was.to + (to - was.to) * (1 - (1 - p) ** 3)); if (p < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
}
let swept = [];   // where the arc and the rings stood last, so they sweep on from there
function sweep(v) {
  const l = $$('.hero .v,.mac .v,.wat .v', v), was = swept; swept = l.map(e => e.style.strokeDasharray);
  l.forEach((e, i) => { const to = swept[i], from = was[i] || '0 200'; if (to === from) return; e.style.transition = 'none'; e.style.strokeDasharray = from; void e.getBoundingClientRect(); e.style.transition = ''; e.style.strokeDasharray = to; });
}
AFTER.today = v => {
  const d = dayArg(); wireInstallBanner(); sweep(v); settle(v, d);
  $('#dayIn').addEventListener('change', e => { if (isDay(e.target.value)) goDay(e.target.value); });
  v.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.day) goDay(b.dataset.day);
    else if (b.dataset.dup) dupEntry(b.dataset.dup);
    else if (b.dataset.del) dropEntry(b.dataset.del);
    else if (b.id === 'qFind' || b.id === 'qScan') { const at = d === today() ? atNow() : ''; if (b.id === 'qFind') { addSheet(d, '', at); $('#aQ').focus(); } else { addTo = { date: d, meal: '', at }; addText = ''; addFrom = 'today'; scanSheet(); } }
    else if (own(b.dataset, 'first')) $('#addBtn').click();
    else if (b.dataset.e) { const w = b.closest('.sw'); if (w.scrollLeft > 8) w.scrollLeft = 0; else entrySheet(b.dataset.e); }
    else if (b.dataset.group) { const g = dayGroups(d)[+b.dataset.group]; if (g) mealSheet(d, g); }
    else if (b.id === 'hero') { S.settings.show = S.settings.show === 'left' ? 'eaten' : 'left'; save(); Haptic.tap(); render(); }
    else if (b.id === 'wAdd') { const kb = document.activeElement === b; if (addWater(d, glassMl())) { render(); if (kb) $('#wAdd').focus({ preventScroll: true }); } }
    else if (b.id === 'wOpen') waterSheet(d);
    else if (b.id === 'macs') detailSheet(dayName(d), dayTotal(d));
    else if (b.id === 'ciGo') checkinSheet();
    else if (b.id === 'bkGo') exportData();
  });
  // one row open at a time
  let open = null; v.addEventListener('scroll', e => { const w = e.target; if (!w.classList || !w.classList.contains('sw') || w === open || w.scrollLeft < 8) return; if (open && open.isConnected) open.scrollLeft = 0; open = w; }, true);
};

const nutRows = n => `<dl class="rows">${[['Calories', 0, ''], ['Protein', 1, ' g'], ['Carbs', 2, ' g'], ['Fiber', 4, ' g'], ['Sugar', 5, ' g'], ['Fat', 3, ' g'], ['Saturated fat', 6, ' g'], ['Sodium', 7, ' mg']].map(([l, i, u]) => `<div><dt>${l}</dt><dd>${n[i] == null ? '—' : fmt(n[i], i && i < 7 ? 1 : 0) + u}</dd></div>`).join('')}</dl>`;
function detailSheet(title, n) { sheet(title, `${nutRows(n)}<p class="muted">Some foods don’t list every number, so fiber, sugar, saturated fat and sodium can read a little low.</p>`); }

// One meal: when it was, its totals, and the way to save it as a favorite or bring it to today.
function mealSheet(d, { meal: k, at, list: l }, fav) {
  const n = sumN(l.map(e => e.n)), past = d !== today();
  sheet(MEALS[k] || 'What you ate', `${mealRow('mWhen', k)}<button type="button" class="btn primary" id="mAdd">Add food here</button><button type="button" class="btn" id="mFav" aria-expanded="false">☆ Save as a favorite</button>
    <form id="mSave" class="stack tile inset" autocomplete="off" hidden><div class="g2">${field('mName', 'Name', '', 'text', 'maxlength="60" placeholder="Usual breakfast"')}${field('mServ', 'Servings it makes', '1')}</div><button class="btn primary">Save favorite</button></form>
    <p class="muted">${esc(l.map(e => e.name).join(', ').slice(0, 300))}</p>${nutRows(n)}
    ${past ? `<button class="btn" id="mCopy">Copy to today</button>` : ''}`, { onClose: render, at: { id: 'mWhen', at } });
  // moves everything in it to the new time or meal
  const ids = new Set(l.map(e => e.id)); wireWhen('mWhen', (meal, at) => { S.log = S.log.map(e => ids.has(e.id) ? { ...e, meal, at } : e); $('#sheetBody h2').textContent = MEALS[meal] || 'What you ate'; save(); });
  $('#mAdd').addEventListener('click', () => addSheet(d, segVal('mWhen'), whenVal('mWhen')));
  const openFav = () => { $('#mSave').hidden = false; $('#mFav').hidden = true; $('#mName').focus(); }; $('#mFav').addEventListener('click', openFav); if (fav) openFav();
  if (past) $('#mCopy').addEventListener('click', () => { const copied = [...ids].map(id => S.log.find(e => e.id === id)).filter(Boolean).map(e => relog(e, today(), e.meal).id), k = segVal('mWhen'); Sfx.click(); closeSheet(); go('#today'); toast(`${MEALS[k] || 'Everything there'} copied to today`, () => dropAgain(copied)); });
  $('#mSave').addEventListener('submit', e => {
    e.preventDefault(); const name = $('#mName').value.trim().slice(0, 60), q = readNum($('#mServ').value);
    if (!name) return toast('Give it a name'); if (!(q >= 0.1 && q <= 100)) return toast('Servings must be a number like 1 or 4'); if (!nutsFit(timesN(n, 1 / q))) return toast('Check how many servings it makes');
    S.foods.push({ id: uid(), kind: 'meal', name, serving: '1 serving', g: null, n: timesN(n, 1 / q), items: l.map(x => x.name).slice(0, 60), code: '', src: '' });
    save(); Sfx.triad(); Haptic.win(); closeSheet(); moment(`${name} saved`, 'It’s in your favorites when you add food');
  });
}

// Pick something eaten in the last week to keep as a favorite.
function newFavorite() {
  const seen = new Set(), all = Array.from({ length: 8 }, (_, i) => addDays(today(), -i)).flatMap(d => dayGroups(d).reverse().map(g => ({ d, g }))).filter(x => !(x.g.list.length === 1 && S.foods.some(f => f.kind === 'meal' && x.g.list[0].key === 'c:' + f.id)) && !seen.has(x.g.list.map(e => e.name).join('|')) && seen.add(x.g.list.map(e => e.name).join('|'))).slice(0, 30);
  const b = sheet('New favorite', all.length ? `<p class="muted">Pick a meal you had. Give it a name, and next time it’s one tap.</p><div>${all.map(({ d, g }, i) => `<button class="food" data-i="${i}"><span class="t"><b>${esc(g.list.map(e => e.name).join(', ').slice(0, 120))}</b><small>${esc(dayName(d))}, ${esc(groupName(g))}</small></span><span class="num">${fmt(sumN(g.list.map(e => e.n))[0])}</span></button>`).join('')}</div>` : '<p class="muted">Log a meal first. Then you can save it here and add it again with one tap.</p>', { back: backToAdd, onClose: render });
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (t) mealSheet(all[+t.dataset.i].d, all[+t.dataset.i].g, true); });
}
