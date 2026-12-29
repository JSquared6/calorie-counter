/* Adding food: your usual foods first, then search, a scan, quick calories, or a new food. */
'use strict';

let addTo = { date: '', meal: '', at: '' }, addText = '', addFrom = 'tray', addFavs = false;   // addFrom: where Back leads; addFavs: only favorites
const foodRow = (r, i) => `<div class="pick"><button type="button" class="pick-t" data-open="${i}"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></button><button type="button" class="ic plus" data-quick="${i}" aria-pressed="false" aria-label="Add ${esc(r.name)}">+</button></div>`;

const kindName = f => f.recipe ? 'recipe' : f.kind === 'meal' ? 'favorite' : 'food';
const addedTo = (meal, at) => at ? `Added at ${fmtAt(at)}` : MEALS[meal] ? `Added to ${MEALS[meal].toLowerCase()}` : 'Added';
// Foods as rows to add. They read addTo when tapped, so a time or meal picked later still counts.
const usualRow = e => ({ name: e.name, sub: `${e.unit ? amountText(e.q, e.unit) + ' · ' : ''}${fmt(e.n[0])} cal`, key: e.key, entry: e, add: () => relog(e, addTo.date, addTo.meal, addTo.at) });
const foodAs = f => { const { q, u } = usualAmount(f); return { name: f.name, sub: `${amountText(q, u.label)} · ${fmt(f.per(q, u)[0])} cal`, key: f.key, add: () => logFood(addTo.date, addTo.meal, f, q, u, addTo.at) }; };
const favRow = key => { const x = foodOf(key), f = x.own; return !isMeal(x) ? foodAs(x) : { name: f.name, sub: `${f.items.length > 1 ? f.items.join(', ').slice(0, 70) + ' · ' : ''}${fmt(f.n[0])} cal`, key, add: () => logFood(addTo.date, addTo.meal, x, 1, x.units[0], addTo.at) }; };
// The rows' + adds with one tap, and a second tap takes it back. The name opens the amount. Returns show(rows, html around them).
function wireRows(box) {
  let rows = []; const added = new Map();   // row → the entry it added
  box.addEventListener('click', e => {
    const o = e.target.closest('[data-open]'), k = e.target.closest('[data-quick]');
    if (k) {
      const i = +k.dataset.quick, had = added.get(i);
      if (had) { S.log = S.log.filter(x => x.id !== had.id); added.delete(i); save(); } else { const e = rows[i].add(); if (!e) { portionSheet(rows[i].key); return toast('That’s a lot of food. Check the amount.'); } added.set(i, e); askPersist(); Sfx.click(); }
      Haptic.tap(); const on = added.has(i); k.classList.toggle('on', on); k.setAttribute('aria-pressed', on); k.setAttribute('aria-label', `${on ? 'Added' : 'Add'} ${rows[i].name}`); k.textContent = on ? '✓' : '+';
      toast(on ? addedTo(addTo.meal, addTo.at) : 'Taken back');
    } else if (o) { const r = rows[+o.dataset.open]; if (r.key && foodOf(r.key)) portionSheet(r.key); else if (r.entry) quickSheet(r.entry, true); }
  });
  return (list, html) => { rows = list; added.clear(); box.innerHTML = html; };
}

/* ---------- + Log: the small tray by the thumb ---------- */
const BUMPS = [['+100 cal', [100, null, null, null]], ['+250 cal', [250, null, null, null]], ['+10 g protein', [40, 10, null, null]]];   // 10 g of protein is 40 calories, as in readNut()
const TRAY = [['tScan', 'Scan', 'M4 6v12M8 6v12M11.5 6v12M15 6v12M20 6v12'], ['tFav', 'Favorites', 'M12 4l2.4 5 5.6.7-4.1 3.9 1 5.5-4.9-2.7-4.9 2.7 1-5.5L4 9.7 9.6 9z'], ['tQuick', 'Quick', 'M13 3L6 13.5h5L10.5 21 18 10.5h-5z'], ['tRecipe', 'Recipe', 'M5 11h14v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM2.5 13H5M19 13h2.5M9 7.5V5M12 7.5V4M15 7.5V5'], ['tFind', 'Search', 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2L21 21']];
function traySheet(date, meal, at) {
  addTo = { date, meal, at }; addText = ''; addFrom = 'tray'; let bump = null;   // the entry the chips are adding to
  const past = dayGroups(addDays(date, -1)), which = () => { $('#tWhich').textContent = MEALS[addTo.meal] || 'Which meal?'; };
  sheet('Log food', `<div id="tRows">${past.length ? `<button type="button" class="line" id="tSame"><span>${sameAs(date)}</span><span class="muted">${fmt(dayTotal(addDays(date, -1))[0])} cal</span><i aria-hidden="true">›</i></button>` : ''}<div id="tList"></div></div>
    <div class="chips" id="tBump">${BUMPS.map(([l], i) => `<button type="button" class="chip" data-b="${i}">${l}</button>`).join('')}</div>
    <div class="acts">${TRAY.map(([id, l, d]) => `<button type="button" id="${id}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${l}</button>`).join('')}</div>${timeWheels('tMeal')}${mealRow('tMeal', meal)}
    <div class="spread">${timeChip('tMeal', at)}<button type="button" class="btn plain" data-close>Close</button></div>`, { onClose: render, tray: true });
  // the meals wait under the time, so the tray stays small; the chip says which one is picked
  $('#tMealT').insertAdjacentHTML('beforeend', ' <span id="tWhich"></span>'); which(); if (past.length) $('#tSame').addEventListener('click', sameSheet);
  const show = wireRows($('#tList')), draw = () => { const l = usualFoods(addTo.meal, past.length ? 2 : 3).map(usualRow); show(l, l.map(foodRow).join('')); }; draw();
  wireWhen('tMeal', (meal, at) => { const same = addTo.meal === meal; Object.assign(addTo, { meal, at }); which(); if (!same) draw(); });
  // taps on the chips grow one entry, until the time or the meal changes
  $('#tBump').addEventListener('click', e => {
    const c = e.target.closest('[data-b]'); if (!c) return; const [, more] = BUMPS[+c.dataset.b], was = bump && S.log.find(x => x.id === bump && x.meal === addTo.meal && x.at === addTo.at), n = sumN([more, ...(was ? [was.n.slice(0, 4)] : [])].map(l => [...l, null, null, null, null]));
    if (!nutsFit(n)) return toast('That’s a lot of food. Check the amount.');
    if (was) S.log = S.log.map(x => x.id === was.id ? { ...x, n } : x); else { bump = uid(); S.log.push({ id: bump, ...addTo, name: 'Quick calories', key: '', q: 1, unit: '', ug: null, n }); }
    const id = bump; save(); askPersist(); Sfx.click(); Haptic.tap();
    toast(`${fmt(n[0])} cal${n[1] ? `, ${fmt(n[1])} g protein` : ''} logged`, () => { S.log = was ? S.log.map(x => x.id === id ? was : x) : S.log.filter(x => x.id !== id); afterUndo('Taken back'); });
  });
  $('#tFind').addEventListener('click', () => { addSheet(addTo.date, addTo.meal, addTo.at); $('#aQ').focus(); }); $('#tFav').addEventListener('click', () => addSheet(addTo.date, addTo.meal, addTo.at, { favs: true }));
  $('#tQuick').addEventListener('click', () => quickSheet()); $('#tScan').addEventListener('click', scanSheet); $('#tRecipe').addEventListener('click', () => recipeSheet());
}

/* ---------- the day before, to have again: one meal or all of it, at the times it was eaten ---------- */
const sameAs = date => `Same as ${date === today() ? 'yesterday' : 'the day before'}`;
function sameSheet() {
  const { date } = addTo, all = dayGroups(addDays(date, -1)), added = new Map();   // card → the ids it added
  const b = sheet(sameAs(date), `<div>${all.map((g, i) => `<div class="pick"><span class="pick-t"><b>${esc(groupName(g))}</b><small>${esc(g.list.map(e => e.name).join(', ').slice(0, 90))} · ${fmt(sumN(g.list.map(e => e.n))[0])} cal</small></span><button type="button" class="ic plus" data-g="${i}" aria-pressed="false" aria-label="Add ${esc(groupName(g))}">+</button></div>`).join('')}</div>${all.length > 1 ? '<button type="button" class="btn" id="sAll">Add the whole day</button>' : ''}`, { back: backToAdd, onClose: render });
  const copy = l => l.map(e => relog(e, date, e.meal).id), mark = (i, on) => { const k = $(`[data-g="${i}"]`, b); if (!k) return; k.classList.toggle('on', on); k.setAttribute('aria-pressed', on); k.textContent = on ? '✓' : '+'; };
  b.addEventListener('click', e => {
    const k = e.target.closest('[data-g]'); if (!k) return; const i = +k.dataset.g, had = added.get(i); if (!had) Haptic.tap();
    const off = () => { const ids = added.get(i) || []; S.log = S.log.filter(x => !ids.includes(x.id)); added.delete(i); mark(i, false); afterUndo('Taken back'); };
    if (had) return off(); added.set(i, copy(all[i].list)); askPersist(); Sfx.click(); mark(i, true); toast(`${groupName(all[i])} added`, off);
  });
  if (all.length > 1) $('#sAll').addEventListener('click', () => { const ids = all.flatMap((g, i) => added.has(i) ? [] : copy(g.list)); if (!ids.length) return closeSheet(); askPersist(); Sfx.click(); Haptic.tap(); closeSheet(); toast('The whole day added', () => dropAgain(ids)); });
}

/* ---------- search, favorites and usual foods ---------- */
function addSheet(date, meal, at, { keep, favs } = {}) {
  addTo = { date, meal, at }; addFrom = 'add'; if (!keep) { addText = ''; addFavs = !!favs; }
  sheet(addFavs ? 'Favorites' : 'Add food', `<div class="find"><input id="aQ" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" placeholder="Search foods" aria-label="Search foods" value="${esc(addText)}"><button type="button" class="btn" id="aScan">Scan</button></div>
    ${mealRow('aMeal', meal)}
    <div id="aList"></div>
    <div class="links"><button type="button" class="linkbtn" id="aQuickN">Quick calories</button><button type="button" class="linkbtn" id="aNew">New food</button><button type="button" class="linkbtn" id="aRecipe">New recipe</button><button type="button" class="linkbtn" id="aFav">New favorite</button></div>`, { onClose: render, at: { id: 'aMeal', at } });
  const show = wireRows($('#aList')), lastUse = new Map(); for (const e of S.log) if (e.key && e.unit) lastUse.set(e.key, e);   // each food's last amount
  const draw = () => {
    const q = $('#aQ').value.trim(); addText = q;
    if (q) {
      const found = searchFoods(q), rows = found.map(h => { const f = foodOf(h.key), { q: n, u } = usualAmount(f, lastUse.get(h.key) || null); return { name: h.name, sub: `${amountText(n, u.label)} · ${fmt(f.per(n, u)[0])} cal`, key: h.key, add: () => logFood(date, addTo.meal, f, n, u, addTo.at) }; });
      const wet = S.settings.water && /^((plain|tap|ice|iced|bottled|drinking|sparkling) )?water$/i.test(q) ? `<button type="button" class="note" id="aWater"><span><b>Drank some water?</b><small>Add ${fmtV(glassMl())} to your water for the day.</small></span><i aria-hidden="true">+</i></button>` : '';
      show(rows, wet + (rows.length ? (found.near ? '<p class="eyebrow">No exact match. These are close.</p>' : '') + rows.map(foodRow).join('') : `<p class="muted">Nothing called “${esc(q)}”. Try fewer words, or add it as a new food.</p>`)); const w = $('#aWater'); if (w) w.addEventListener('click', () => addWater(date, glassMl())); return;
    }
    const all = favorites(), fav = (addFavs ? all : all.slice(0, 3)).map(favRow), mine = new Set(all);
    if (addFavs) return show(fav, fav.map(foodRow).join('') || '<p class="muted">Foods and meals you have again and again live here. Open a food and tap its star ☆ to keep it here.</p>');
    const usual = usualFoods(addTo.meal).filter(e => !mine.has(e.key)).map(usualRow), rows = [...fav, ...usual], html = rows.map(foodRow);
    const meal = addTo.meal, before = dayLog(addDays(date, -1)).filter(e => e.meal === meal), same = meal && before.length && !dayLog(date).some(e => e.meal === meal) ? `<button type="button" class="note" id="aSame"><span><b>Same as ${date === today() ? 'yesterday' : 'the day before'}</b><small>${esc(before.map(e => e.name).join(', ').slice(0, 90))} · ${fmt(sumN(before.map(e => e.n))[0])} cal</small></span><i aria-hidden="true">+</i></button>` : '';
    show(rows, same + (fav.length ? `<div class="spread"><p class="eyebrow">Favorites</p>${all.length > 3 ? `<button type="button" class="linkbtn" id="aAll">All ${all.length}</button>` : ''}</div>${html.slice(0, fav.length).join('')}${usual.length ? '<p class="eyebrow">Usual</p>' : ''}` : '') + html.slice(fav.length).join('')
      + (rows.length ? '' : '<p class="muted">Search for what you had. The foods you eat often will wait here for you.</p>'));
    const s = $('#aSame'), l = $('#aAll'); if (l) l.addEventListener('click', () => addSheet(date, addTo.meal, addTo.at, { favs: true }));
    if (s) s.addEventListener('click', () => { const ids = before.map(e => relog(e, date, meal, addTo.at).id); Sfx.click(); Haptic.tap(); closeSheet(); toast(`${MEALS[meal]} added`, () => dropAgain(ids)); });
  };
  $('#aQ').addEventListener('input', draw); $('#aQ').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
  wireWhen('aMeal', (meal, at) => { const same = addTo.meal === meal; Object.assign(addTo, { meal, at }); if (!same) draw(); });
  $('#aQuickN').addEventListener('click', () => quickSheet()); $('#aNew').addEventListener('click', () => foodSheet(null, { name: addText })); $('#aFav').addEventListener('click', newFavorite); $('#aRecipe').addEventListener('click', () => recipeSheet()); $('#aScan').addEventListener('click', scanSheet);
  draw();
}
const backToAdd = () => addFrom === 'today' ? closeSheet() : addFrom === 'tray' ? traySheet(addTo.date, addTo.meal, addTo.at) : addSheet(addTo.date, addTo.meal, addTo.at, { keep: true });

/* ---------- how much ---------- */
const TIMES = [0.5, 1, 1.5, 2], timesChips = id => `<div class="chips" id="${id}" role="group" aria-label="Times the usual amount">${TIMES.map(k => `<button type="button" class="chip" data-x="${k}" aria-pressed="false">${k}×</button>`).join('')}</div>`;
const WEIGHED = ['g', 'oz'], r1 = v => Math.round(v * 10) / 10;
// The numbers in one line each, the everyday ones first. What a food doesn't list is left out.
const nutLines = n => `<b>${fmt(n[1])} g protein · ${fmt(n[2])} g carbs · ${fmt(n[3])} g fat</b><small>${[['Fiber', 4], ['Sugar', 5], ['Sat. fat', 6], ['Sodium', 7]].filter(x => n[x[1]] != null).map(([l, i]) => `${l} ${fmt(n[i], i === 7 ? 0 : 1)}${i === 7 ? ' mg' : ' g'}`).join(' · ')}</small>`;
// What a logged entry was made of, from the entry itself: days already logged keep their numbers when the food has changed since.
const perEntry = (e, f) => (q, u) => u.label === e.unit && u.ug === e.ug ? timesN(e.n, q / e.q) : u.ug && e.ug ? timesN(e.n, q * u.ug / (e.q * e.ug)) : f.per(q, u);
const foodOfEntry = e => (e.key && foodOf(e.key)) || (e.unit ? { key: '', name: e.name, own: null, units: [{ label: e.unit, ug: e.ug }, ...(e.ug ? [{ label: 'g', ug: 1 }, { label: 'oz', ug: OZ }] : [])].filter((u, i, l) => l.findIndex(x => x.label === u.label) === i), per: () => e.n } : null);
/* For a new entry (key) or one already in the log (entry). A product just scanned comes with rec: its record, not saved yet.
   scan: start from its usual amount instead of the last one. q, unit: the amount to come back to. */
function portionSheet(key, entry, { rec, scan, edited, q: q0, unit: unit0 } = {}) {
  let f = rec ? foodFrom(rec) : entry ? foodOfEntry(entry) : foodOf(key); if (!f) return;
  const own = f.own, saved = f.rec && !rec, last = entry || (scan ? null : S.log.findLast(e => e.key === key)), to = entry || addTo;
  let units, ui, q, home, per; const at = l => units.findIndex(u => u.label === l), known = u => u.ug && !WEIGHED.includes(u.label);
  const load = () => { units = [...f.units]; per = entry && !edited ? perEntry(entry, f) : f.per; };
  load(); const start = unit0 ? { unit: unit0, q: q0 } : last && last.unit ? last : null; ui = 0;
  if (start) { ui = at(start.unit); if (ui < 0 && start.ug) { ui = units.findIndex(u => known(u) && u.ug === start.ug); if (ui < 0) { units.unshift({ label: start.unit, ug: start.ug }); ui = 0; } } if (ui < 0) ui = 0; }
  else if (f.rec && f.rec.check === 'size') ui = at('g');   // the size isn't known, so say 100 g and not "1 serving"
  const u1 = units[ui]; q = start && (start.unit === u1.label || start.ug === u1.ug) ? start.q : startQty(u1); home = WEIGHED.includes(u1.label) ? Math.max(0, units.findIndex(u => !WEIGHED.includes(u.label))) : ui;
  const ask = f.rec && f.rec.check, unitGuess = r => r.unitName === 'serving' && /\b(tea|water|soda|cola|juice|drink|lemonade|coffee|kombucha)\b/i.test(r.name) ? 'bottle' : r.unitName;
  let named = ask ? unitGuess(f.rec) : '';
  sheet(f.name, `${f.rec ? `<div class="tags">${saved && !ask ? '<span class="tag">Saved</span>' : ''}<span class="muted" id="pTag">${ask ? '' : saved ? '' : edited ? 'Your numbers. They’re saved when you add it.' : `New to you. One ${esc(f.rec.unitName)} is ${fmt(per(1, units[0])[0])} calories. Does the label agree?`}</span></div>` : ''}
    ${ask ? `<div class="tile inset stack ask"><p><b>${ask === 'size' ? 'The list doesn’t say how big this is.' : 'These numbers don’t add up.'}</b> Copy the calories from the label and the rest is worked out.</p><div class="chips wrap" id="pAskU" role="group" aria-label="What the label counts in">${[...new Set([named, ...UNIT_CHIPS])].slice(0, 6).map(u => `<button type="button" class="chip" data-u="${esc(u)}" aria-pressed="${u === named}">${esc(u)}</button>`).join('')}</div>${field('pAsk', 'Calories on the label', '', 'decimal', 'maxlength="6"')}</div>` : ''}
    <div class="amt"><input id="pQ" class="lg" type="text" inputmode="decimal" autocomplete="off" aria-label="Amount" value="${fmt(q, 2).replace(/,/g, '')}"><select id="pU" aria-label="Portion"></select></div>
    <div id="pM"></div>
    ${ruler('pR', 'Amount')}${timesChips('pX')}
    <div class="nut" id="pSum" aria-live="polite"></div>
    ${mealRow('pMeal', to.meal)}
    <button class="btn primary" id="pSave"></button>
    ${entry ? entryEnds('pDel') : ''}<div class="links">${own ? `<button type="button" class="linkbtn" id="pEdit">${f.rec ? 'Edit unit or nutrition' : `Edit this ${kindName(own)}`}</button>` : ''}</div>${own && own.src === 'off' ? `<p class="muted center">${OFF_CREDIT}</p>` : ''}`, { back: entry ? null : backToAdd, onClose: render, at: { id: 'pMeal', at: to.at } });
  const read = () => readNum($('#pQ').value), now = () => { const v = read(); return inLim(v, 'q') ? per(v, units[ui]) : null; };
  const put = v => { $('#pQ').value = String(r2(v)); draw(); }, dial = wireRuler('pR', put);
  // The switch: this food's own unit, or grams. Both show the same amount of food.
  const gi = () => at('g'), swap = i => { const was = units[ui], u = units[i], v = read(); ui = i; $('#pU').value = String(i); if (!WEIGHED.includes(u.label)) home = i; const g = was.ug && u.ug && v > 0 ? v * was.ug / u.ug : 0; $('#pQ').value = String((WEIGHED.includes(u.label) ? r1(g) : r2(g)) || startQty(u)); };
  const fill = () => {
    $('#pU').innerHTML = units.map((u, i) => `<option value="${i}"${i === ui ? ' selected' : ''}>${esc(u.label)}${known(u) ? ` (${fmt(u.ug, u.ug < 20 ? 1 : 0)} g)` : ''}</option>`).join('');
    const g = gi(), h = units[home], both = g >= 0 && !WEIGHED.includes(h.label); $('#pM').innerHTML = both ? seg('pMode', [['u', h.label], ['g', 'Grams']], units[ui].label === 'g' ? 'g' : ui === home ? 'u' : '', 'Log by') : ''; paint($('#pM'));
    if (both) wireSeg('pMode', v => { const i = v === 'g' ? gi() : home; if (i !== ui) { swap(i); scale(); draw(); } });
  };
  // One times is the usual amount: one scoop, two slices, six pieces. In grams it is the weight of that.
  const base = () => { const u = units[ui], h = units[home]; return ui === home || !h.ug || WEIGHED.includes(h.label) ? startQty(u) : startQty(h) * h.ug / u.ug; }, times = k => { const v = base() * k; return units[ui].label === 'g' ? r1(v) : r2(v); };
  // grams go by 5, everything else by quarters
  const scale = () => { const u = units[ui].label, g = u === 'g', many = units[ui].q >= 2 ? units[ui].q : 0; dial.scale({ lo: g ? 5 : 0.25, hi: g ? 1000 : u === 'oz' ? 32 : Math.max(12, many * 3), step: g ? 5 : 0.25, major: g ? 10 : 4, unit: u }); dial.to(read()); };
  const draw = () => {
    const n = now(), v = read(), u = units[ui]; $('#pSave').textContent = `${entry ? 'Save' : 'Add'}${n ? ` · ${fmt(n[0])} cal` : ''}`; $$('#pX button').forEach(b => b.setAttribute('aria-pressed', times(+b.dataset.x) === v));
    $('#pSum').innerHTML = n ? `<span>${esc(amountText(v, u.label))}${known(u) ? ` · ${fmt(v * u.ug, 1)} g` : u.ug && known(units[home]) ? ` · ${esc(amountText(r2(v * u.ug / units[home].ug), units[home].label))}` : ''}</span>${nutLines(n)}` : '<span>Type an amount</span>';
  };
  $('#pX').addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; Haptic.tap(); put(times(+b.dataset.x)); dial.to(read()); });
  $('#pQ').addEventListener('input', () => { draw(); dial.to(read()); }); $('#pQ').addEventListener('focus', e => e.target.select());
  // changing the portion keeps the amount of food when moving to grams or ounces, and starts at one otherwise
  $('#pU').addEventListener('change', e => { const i = +e.target.value; if (WEIGHED.includes(units[i].label)) swap(i); else { ui = home = i; $('#pQ').value = String(startQty(units[i])); } fill(); scale(); draw(); });
  wireWhen('pMeal');
  if (ask) {
    // the label's calories turn into the size of one, or into the right numbers, as they are typed
    const first = f.rec, settle = () => { const k = readNum($('#pAsk').value), r = fromLabel(first, k, named); rec = r || first; edited = edited || !!r; f = foodFrom(rec); load(); home = 0; ui = r ? 0 : first.check === 'size' ? at('g') : 0; $('#pQ').value = String(startQty(units[ui])); fill(); scale(); draw(); };
    $('#pAsk').addEventListener('input', settle); $('#pAskU').addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (!b) return; Haptic.tap(); named = b.dataset.u; $$('#pAskU button').forEach(x => x.setAttribute('aria-pressed', x === b)); settle(); });
  }
  // the star beside the name: one tap makes any food a favorite, another takes it out
  if (f.key && !isMeal(f)) $('#sheetBody h2').insertAdjacentHTML('afterend', '<button type="button" class="ic star" id="pFav" aria-label="Favorite"></button>');
  const fav = $('#pFav'), star = () => { const on = isFav(f.key); fav.textContent = on ? '★' : '☆'; fav.setAttribute('aria-pressed', on); };
  if (fav) { star(); fav.addEventListener('click', () => { const on = !isFav(f.key); if (rec && on) saveBarcode(rec); setFav(f.key, on); star(); Haptic.tap(); Sfx.click(); toast(on ? 'In your favorites' : 'Taken out of favorites'); }); }
  $('#pSave').addEventListener('click', () => {
    const n = now(); if (!n) return toast('Enter an amount, like 1 or 1.5'); if (!nutsFit(n)) return toast('That’s a lot of food. Check the amount.'); const meal = segVal('pMeal'), at = whenVal('pMeal'), u = units[ui];
    if (rec) saveBarcode(rec);   // the product as it was logged, for the next scan
    if (entry) { S.log = S.log.map(e => e.id === entry.id ? { ...e, name: rec ? rec.name : e.name, meal, at, q: read(), unit: u.label, ug: u.ug, n } : e); save(); }
    else { logFood(addTo.date, meal, f, read(), u, at); askPersist(); }
    Sfx.click(); Haptic.tap(); if (entry) closeSheet(); else { addText = ''; Object.assign(addTo, { meal, at }); backToAdd(); } toast(entry ? 'Saved' : addedTo(meal, at));
  });
  if (entry) wireEnds('pDel', entry.id);
  if (own) $('#pEdit').addEventListener('click', () => {
    if (!f.rec) return foodSheet(own.id); if (!entry) Object.assign(addTo, { meal: segVal('pMeal'), at: whenVal('pMeal') });
    const u = units[ui], keep = { q: read() || 1, unit: u.label === f.rec.unitName ? '' : u.label }, e2 = entry && { ...entry, meal: segVal('pMeal'), at: whenVal('pMeal') };
    labelSheet(f.rec, { back: () => portionSheet(key, e2, { rec, scan, edited, q: keep.q, unit: keep.unit || f.rec.unitName }), done: r => portionSheet(key, e2, { rec: r, edited: true, q: r.defaultUnits !== f.rec.defaultUnits && !keep.unit ? r.defaultUnits : keep.q, unit: keep.unit && r.check !== f.rec.check ? r.unitName : keep.unit || r.unitName }) });
  });
  fill(); scale(); draw();
}
// Going through 100 g and back turns a label's 3 g into 3.01. Shown the way a label prints it; what's stored isn't touched.
const asLabel = (v, i) => { if (v == null) return null; const t = i === 0 && v >= 5 ? Math.round(v) : Math.round(v * 10) / 10; return Math.abs(t - v) <= .02 * v || i === 0 ? t : r2(v); };
/* What one unit of a scanned product is, and what's in it. rec: a record, or { code } for a product nobody has typed in yet.
   Numbers are for one unit, as on a label. When the weight changes, each number nobody touched follows it. done(record) gets the result. */
function labelSheet(rec, { back, done, del } = {}) {
  const fresh = !rec.per100g, g0 = rec.gramsPerUnit, one = fresh ? null : timesN(rec.per100g, g0 / 100).map(asLabel), touched = new Set();
  sheet(fresh ? 'New product' : 'Unit and nutrition', `<form id="fForm" class="stack" autocomplete="off">${fresh ? '<p class="muted">This one isn’t in the list yet. Copy the label once, and it’s saved under this barcode.</p>' : ''}
    ${field('fName', 'Name', rec.name || '', 'text', 'maxlength="120" placeholder="Iced tea"')}
    <div class="stack tightest">${field('fUnit', 'You have it by the', rec.unitName || 'serving', 'text', 'maxlength="30" autocapitalize="none" placeholder="scoop"')}<div class="chips wrap" id="fUnits">${UNIT_CHIPS.map(u => `<button type="button" class="chip" data-u="${u}">${u}</button>`).join('')}</div></div>
    <div class="g2">${field('fG', 'Grams or mL in one', g0 ? String(g0) : '', 'text', 'maxlength="20" placeholder="16.9 fl oz"')}${field('fDef', 'Usual amount', String(rec.defaultUnits || 1))}</div>
    <p class="eyebrow" id="fOne"></p>${nutFields(one, 8)}<button class="btn primary">${del ? 'Save' : fresh ? 'Next' : 'Use these'}</button></form>${del ? '<button class="btn plain" id="fDel">Delete this product</button><p class="muted center">Days you already logged keep their numbers.</p>' : ''}${rec.src === 'off' ? `<p class="muted center">${OFF_CREDIT}</p>` : ''}`, { back, onClose: render });
  const unit = () => unitSaid($('#fUnit').value.slice(0, 30)), grams = () => readWeight($('#fG').value, true), show = () => { $('#fOne').textContent = `In one ${unit()}`; $$('#fUnits button').forEach(b => b.setAttribute('aria-pressed', b.dataset.u === unit())); }; show();
  $('#fUnits').addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (b) { $('#fUnit').value = b.dataset.u; Haptic.tap(); show(); } }); $('#fUnit').addEventListener('input', show);
  LABEL.forEach(([k], i) => $('#n_' + k).addEventListener('input', () => touched.add(i)));
  $('#fG').addEventListener('input', () => { const g = grams(); if (fresh || !g) return; LABEL.forEach(([k], i) => { if (!touched.has(i) && rec.per100g[i] != null) $('#n_' + k).value = String(asLabel(rec.per100g[i] * g / 100, i)); }); });
  $('#fForm').addEventListener('submit', e => {
    e.preventDefault(); const name = $('#fName').value.trim().slice(0, 120), g = grams(), n = readNut(8), d = readNum($('#fDef').value) ?? 1;
    if (!name) return toast('Give it a name'); if (!(g >= 0.1 && g <= 5000)) return toast('Enter the grams or mL in one. It’s beside the serving size on the label.'); if (typeof n === 'string') return toast(n); if (!inLim(d, 'q')) return toast('Check how many you usually have');
    // numbers nobody touched keep their full precision
    const per = n.map((v, i) => v == null ? null : !fresh && !touched.has(i) && rec.per100g[i] != null ? rec.per100g[i] : r4(v * 100 / g)); if (!nutsFit(per)) return toast('Check the grams. That’s too much for their weight.');
    Haptic.tap(); done({ code: rec.code, name, unitName: unit(), gramsPerUnit: g, defaultUnits: d, per100g: per, src: rec.src || '', check: '' });
  });
  if (del) $('#fDel').addEventListener('click', e => confirmTap(e.target, 'Tap again to delete', del));
}
// One tap deletes, because Undo brings it back.
const shut = () => { if (sheetEl().open) closeSheet(); else render(); };
function dropEntry(id) { const back = takeOut('log', id); if (!back) return; Haptic.tap(); shut(); toast('Deleted', back); }
function dupEntry(id) { const e = S.log.find(x => x.id === id); if (!e) return; const c = relog(e, e.date, e.meal); Sfx.click(); Haptic.tap(); shut(); toast(`${e.name.slice(0, 40)} added again`, () => dropAgain([c.id])); }
const entryEnds = del => `<div class="g2"><button type="button" class="btn plain" id="eDup">Duplicate</button><button type="button" class="btn plain" id="${del}">Delete</button></div>`;
const wireEnds = (del, id) => { $('#eDup').addEventListener('click', () => dupEntry(id)); $('#' + del).addEventListener('click', () => dropEntry(id)); };
const afterUndo = msg => { save(); Haptic.tap(); if (!sheetEl().open) render(); toast(msg); };
// Removes one record from S.log, S.foods, S.body or S.barcodes (whose id is the code), and returns the function that puts it back where it was.
function takeOut(list, id) {
  const is = y => (y.id ?? y.code) === id, i = S[list].findIndex(is), x = S[list][i]; if (!x) return null;
  S[list] = S[list].filter(y => !is(y)); save();
  return () => { if (!S[list].some(is)) S[list] = [...S[list].slice(0, i), x, ...S[list].slice(i)]; afterUndo('Put back'); };
}
// Takes back everything one tap added.
function dropAgain(ids) { const s = new Set(ids); S.log = S.log.filter(e => !s.has(e.id)); afterUndo('Taken back'); }
function entrySheet(id) { const e = S.log.find(x => x.id === id); if (!e) return; if (foodOfEntry(e)) { addTo = { date: e.date, meal: e.meal, at: e.at }; portionSheet(e.key, e); } else quickSheet(e); }

/* ---------- numbers typed by hand: quick calories, and the label form for a new food ---------- */
const LABEL = [['kcal', 'Calories'], ['p', 'Protein (g)'], ['c', 'Carbs (g)'], ['f', 'Fat (g)'], ['fib', 'Fiber (g)'], ['sug', 'Sugar (g)'], ['sat', 'Saturated fat (g)'], ['na', 'Sodium (mg)']];
const nutFields = (n, count) => `<div class="g2">${LABEL.slice(0, count).map(([k, l], i) => field('n_' + k, l, n && n[i] != null ? String(n[i]) : '')).join('')}</div>`;
// The numbers as a list of eight, or a message. Blank calories are added up from protein, carbs and fat.
function readNut(count) {
  const n = NUTS.map(() => null);
  for (let i = 0; i < count; i++) { const v = readNum($('#n_' + LABEL[i][0]).value); if (v == null) continue; if (!inLim(v, i === 0 ? 'kcal' : i === 7 ? 'na' : 'g')) return `Check ${LABEL[i][1].toLowerCase()}`; n[i] = r2(v); }
  if (n[0] == null) { if (n[1] == null && n[2] == null && n[3] == null) return 'Enter the calories'; n[0] = Math.round((n[1] || 0) * 4 + (n[2] || 0) * 4 + (n[3] || 0) * 9); if (!nutsFit(n)) return 'Those grams add up to too much. Check them.'; }
  return n;
}
function quickSheet(entry, copy) {
  sheet(entry && !copy ? 'Edit' : 'Quick calories', `<form id="qForm" class="stack" autocomplete="off">${field('qName', 'Name (optional)', entry ? entry.name : '', 'text', 'maxlength="60" placeholder="Dinner out"')}${nutFields(entry && entry.n, 4)}${entry ? timesChips('qX') : ''}
    <p class="muted">A good guess beats a blank. Leave calories empty and they’re added up from the grams.</p>${mealRow('qMeal', (entry && !copy ? entry : addTo).meal)}<button class="btn primary">${entry && !copy ? 'Save' : 'Add'}</button></form>${entry && !copy ? entryEnds('qDel') : ''}`, { back: entry && !copy ? null : backToAdd, onClose: render, at: { id: 'qMeal', at: (entry && !copy ? entry : addTo).at } });
  let k = 1;   // how many times the entry as it was. Numbers typed over the result stand.
  const mark = () => $$('#qX button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.x === k));
  if (entry) { mark(); $('#qX').addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; k = +b.dataset.x; Haptic.tap(); mark(); timesN(entry.n, k).slice(0, 4).forEach((v, i) => { $('#n_' + LABEL[i][0]).value = v == null ? '' : String(v); }); }); }
  wireWhen('qMeal'); if (!entry) $('#n_kcal').focus();
  $('#qForm').addEventListener('submit', e => {
    e.preventDefault(); const n = readNut(4); if (typeof n === 'string') return toast(n); const name = $('#qName').value.trim().slice(0, 60) || 'Quick calories', meal = segVal('qMeal'), at = whenVal('qMeal');
    if (entry && !copy) { const extra = timesN(entry.n.slice(4), k); S.log = S.log.map(x => x.id === entry.id ? { ...x, name, meal, at, n: [...n.slice(0, 4), ...extra] } : x); }
    else S.log.push({ id: uid(), date: addTo.date, at, meal, name, key: '', q: 1, unit: '', ug: null, n });
    save(); askPersist(); Sfx.click(); Haptic.tap(); closeSheet(); toast(entry && !copy ? 'Saved' : addedTo(meal, at));
  });
  if (entry && !copy) wireEnds('qDel', entry.id);
}
// A food of the user's own, copied from its label. seed: { name } from the search. Scanned products have labelSheet().
function foodSheet(id, seed = {}, after) {
  const cur = id ? S.foods.find(f => f.id === id) : null; if (id && !cur) return; if (cur && cur.recipe) return recipeSheet(id); const v = cur || seed;
  sheet(cur ? `Edit ${kindName(cur)}` : 'New food', `<form id="fForm" class="stack" autocomplete="off">
    ${field('fName', 'Name', v.name || '', 'text', 'maxlength="120" placeholder="Oat bar"')}<div class="g2">${field('fServ', 'One serving is', v.serving || '', 'text', 'maxlength="60" placeholder="1 bar"')}${field('fG', 'Grams in a serving (optional)', v.g ? String(r2(v.g)) : '')}</div>
    <p class="eyebrow">In one serving</p>${nutFields(v.n, 8)}<button class="btn primary">${cur ? 'Save' : 'Save and add'}</button></form>${cur ? `<button class="btn plain" id="fDel">Delete this ${kindName(cur)}</button><p class="muted center">Days you already logged keep their numbers.</p>` : ''}${v.src === 'off' ? `<p class="muted center">${OFF_CREDIT}</p>` : ''}`, { back: cur ? null : backToAdd, onClose: render });
  $('#fForm').addEventListener('submit', e => {
    e.preventDefault(); const name = $('#fName').value.trim().slice(0, 120), n = readNut(8), g = readNum($('#fG').value);
    if (!name) return toast('Give the food a name'); if (typeof n === 'string') return toast(n); if (g != null && !(g > 0 && g <= 5000)) return toast('Check the grams in a serving');
    const f = { id: cur ? cur.id : uid(), kind: cur ? cur.kind : 'food', name, serving: $('#fServ').value.trim().slice(0, 60) || '1 serving', g, n, items: cur ? cur.items : [], code: v.code || '', src: v.src === 'off' ? 'off' : '' };
    if (cur) S.foods = S.foods.map(x => x.id === f.id ? f : x); else S.foods.push(f);
    save(); askPersist(); Haptic.tap(); if (cur) { closeSheet(); toast('Saved'); } else portionSheet('c:' + f.id);
  });
  if (cur) $('#fDel').addEventListener('click', e => confirmTap(e.target, 'Tap again to delete', () => { const back = takeOut('foods', cur.id); closeSheet(); toast('Deleted', back); }));
}
