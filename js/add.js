/* Adding food: your usual foods first, then search, a scan, quick calories, or a new food. */
'use strict';

let addTo = { date: '', meal: '', at: '' }, addText = '', addTab = 'u';   // u: usual foods, f: favorites
const foodRow = (r, i, on) => `<div class="pick"><button type="button" class="pick-t" data-open="${i}"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></button><button type="button" class="ic plus${on ? ' on' : ''}" data-quick="${i}" aria-pressed="${on}" aria-label="${on ? 'Added' : 'Add'} ${esc(r.name)}">${on ? '✓' : '+'}</button></div>`;

const kindName = f => f.kind === 'meal' ? 'favorite' : 'food';
const addedTo = (meal, at) => at ? `Added at ${fmtAt(at)}` : MEALS[meal] ? `Added to ${MEALS[meal].toLowerCase()}` : 'Added';
function addSheet(date, meal, at, keep) {
  addTo = { date, meal, at }; if (!keep) addText = '';
  const added = new Map();   // row → the entry it added, so a second tap takes it back
  sheet('Add food', `${whenRow('aMeal', at, meal)}
    <div class="find"><input id="aQ" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" placeholder="Search foods" aria-label="Search foods" value="${esc(addText)}"><button type="button" class="btn" id="aScan">Scan</button></div>
    ${seg('aTab', [['u', 'Usual'], ['f', 'Favorites']], addTab, 'Show')}
    <div id="aList"></div>
    <div class="links"><button type="button" class="linkbtn" id="aQuickN">Quick calories</button><button type="button" class="linkbtn" id="aNew">New food</button></div>`, { onClose: render });
  let rows = [];
  const lastUse = new Map(); for (const e of S.log) if (e.key) lastUse.set(e.key, e);   // each food's last amount
  const draw = () => {
    const q = $('#aQ').value.trim(); addText = q; added.clear();
    let near = false;
    if (q) { const found = searchFoods(q); near = !!found.near; rows = found.map(h => { const f = foodOf(h.key), past = lastUse.get(h.key), u = past ? { label: past.unit, ug: past.ug } : f.units[0], n = past ? past.q : startQty(u); return { name: h.name, sub: `${amountText(n, u.label)} · ${fmt(f.per(n, u)[0])} cal`, key: h.key, add: () => logFood(date, addTo.meal, f, n, u, addTo.at) }; }); }
    else if (addTab === 'f') rows = favorites().map(f => { const x = foodOf('c:' + f.id); return { name: f.name, sub: `${f.items.length > 1 ? f.items.join(', ').slice(0, 70) + ' · ' : ''}${fmt(f.n[0])} cal`, key: x.key, add: () => logFood(date, addTo.meal, x, 1, x.units[0], addTo.at) }; });
    else rows = usualFoods(addTo.meal).map(e => ({ name: e.name, sub: `${e.unit ? amountText(e.q, e.unit) + ' · ' : ''}${fmt(e.n[0])} cal`, key: e.key, entry: e, add: () => relog(e, date, addTo.meal, addTo.at) }));
    const fav = !q && addTab === 'f'; $('#aTab').hidden = !!q;
    const meal = addTo.meal, before = dayLog(addDays(date, -1)).filter(e => e.meal === meal), same = !q && !fav && meal && before.length && !dayLog(date).some(e => e.meal === meal) ? `<button type="button" class="note" id="aSame"><span><b>Same as ${date === today() ? 'yesterday' : 'the day before'}</b><small>${esc(before.map(e => e.name).join(', ').slice(0, 90))} · ${fmt(sumN(before.map(e => e.n))[0])} cal</small></span><i aria-hidden="true">+</i></button>` : '';
    $('#aList').innerHTML = same + (fav ? rows.map((r, i) => foodRow(r, i, false)).join('') + (rows.length ? '' : '<p class="muted">Meals you have again and again live here. Save one once, then add it with one tap.</p>') + '<button type="button" class="btn wide-btn" id="aFav">☆ New favorite</button>' : rows.length ? (q ? near ? '<p class="eyebrow">No exact match. These are close.</p>' : '' : '') + rows.map((r, i) => foodRow(r, i, false)).join('')
      : q ? `<p class="muted">Nothing called “${esc(q)}”. Try fewer words, or add it as a new food.</p>` : '<p class="muted">Search for what you had. The foods you eat often will wait here for you.</p>');
    const nf = $('#aFav'); if (nf) nf.addEventListener('click', newFavorite); const s = $('#aSame'); if (s) s.addEventListener('click', () => { const ids = before.map(e => relog(e, date, meal, addTo.at).id); Sfx.click(); Haptic.tap(); closeSheet(); toast(`${MEALS[meal]} added`, () => dropAgain(ids)); });
  };
  $('#aQ').addEventListener('input', draw); $('#aQ').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
  wireSeg('aTab', t => { addTab = t; draw(); });
  wireWhen('aMeal', (meal, at) => { const same = addTo.meal === meal; Object.assign(addTo, { meal, at }); if (!same) draw(); });
  $('#aList').addEventListener('click', e => {
    const o = e.target.closest('[data-open]'), k = e.target.closest('[data-quick]');
    if (k) {
      const i = +k.dataset.quick, had = added.get(i);
      if (had) { S.log = S.log.filter(x => x.id !== had.id); added.delete(i); save(); } else { const e = rows[i].add(); if (!e) { portionSheet(rows[i].key); return toast('That’s a lot of food. Check the amount.'); } added.set(i, e); askPersist(); Sfx.click(); }
      Haptic.tap(); const on = added.has(i); k.classList.toggle('on', on); k.setAttribute('aria-pressed', on); k.setAttribute('aria-label', `${on ? 'Added' : 'Add'} ${rows[i].name}`); k.textContent = on ? '✓' : '+';
      toast(on ? addedTo(addTo.meal, addTo.at) : 'Taken back');
    } else if (o) { const r = rows[+o.dataset.open]; if (r.key && foodOf(r.key)) portionSheet(r.key); else if (r.entry) quickSheet(r.entry, true); }
  });
  $('#aQuickN').addEventListener('click', () => quickSheet()); $('#aNew').addEventListener('click', () => foodSheet(null, { name: addText })); $('#aScan').addEventListener('click', scanSheet);
  draw();
}
const backToAdd = () => addSheet(addTo.date, addTo.meal, addTo.at, true);

/* ---------- how much ---------- */
// For a new entry (key) or one already in the log (entry).
function portionSheet(key, entry) {
  const f = foodOf(key), last = entry || S.log.findLast(e => e.key === key); if (!f) return;
  const units = [...f.units]; let ui = last ? units.findIndex(u => u.label === last.unit) : 0;
  if (last && ui < 0 && last.ug) { units.unshift({ label: last.unit, ug: last.ug }); ui = 0; } if (ui < 0) ui = 0;
  let q = last && last.unit === units[ui].label ? last.q : startQty(units[ui]);
  sheet(f.name, `<div class="amt"><button type="button" class="ic big" id="pLess" aria-label="Less">−</button><input id="pQ" class="lg" type="text" inputmode="decimal" autocomplete="off" aria-label="Amount" value="${fmt(q, 2).replace(/,/g, '')}"><button type="button" class="ic big" id="pMore" aria-label="More">+</button></div>
    <label class="f">Portion<select id="pU">${units.map((u, i) => `<option value="${i}"${i === ui ? ' selected' : ''}>${esc(u.label)}${u.ug && !['g', 'oz'].includes(u.label) ? ` (${fmt(u.ug)} g)` : ''}</option>`).join('')}</select></label>
    ${whenRow('pMeal', (entry || addTo).at, (entry || addTo).meal)}
    <div class="sum" id="pSum" aria-live="polite"></div>
    <button class="btn primary" id="pSave">${entry ? 'Save' : 'Add'}</button>
    ${entry ? '<button class="btn plain" id="pDel">Delete</button>' : ''}${f.own ? `<p class="center"><button type="button" class="linkbtn" id="pEdit">Edit this ${kindName(f.own)}</button></p>${f.own.src === 'off' ? `<p class="muted center">${OFF_CREDIT}</p>` : ''}` : ''}`, { back: entry ? null : backToAdd, onClose: render });
  const read = () => readNum($('#pQ').value), now = () => { const v = read(); return inLim(v, 'q') ? f.per(v, units[ui]) : null; };
  const draw = () => { const n = now(); $('#pSum').innerHTML = n ? `<b>${fmt(n[0])}</b> cal<span>${fmt(n[1])} g protein · ${fmt(n[2])} g carbs · ${fmt(n[3])} g fat</span>` : '<span>Type an amount</span>'; };
  const step = dir => { const v = read() || 0, s = units[ui].label === 'g' ? 10 : units[ui].label === 'oz' ? 1 : 0.5; const nx = dir > 0 ? v + s : v - s; if (nx <= 0) return; $('#pQ').value = String(r2(nx)); Haptic.tap(); draw(); };
  $('#pLess').addEventListener('click', () => step(-1)); $('#pMore').addEventListener('click', () => step(1)); $('#pQ').addEventListener('input', draw); $('#pQ').addEventListener('focus', e => e.target.select());
  // changing the portion keeps the amount of food when moving to grams or ounces, and starts at one otherwise
  $('#pU').addEventListener('change', e => { const was = units[ui], v = read(); ui = +e.target.value; const u = units[ui]; $('#pQ').value = ['g', 'oz'].includes(u.label) && was.ug && v ? String(r2(+(v * was.ug / u.ug).toFixed(u.label === 'g' ? 0 : 1)) || 1) : String(startQty(u)); draw(); });
  wireWhen('pMeal');
  $('#pSave').addEventListener('click', () => {
    const n = now(); if (!n) return toast('Enter an amount, like 1 or 1.5'); if (!nutsFit(n)) return toast('That’s a lot of food. Check the amount.'); const meal = segVal('pMeal'), at = whenVal('pMeal'), u = units[ui];
    if (entry) { S.log = S.log.map(e => e.id === entry.id ? { ...e, meal, at, q: read(), unit: u.label, ug: u.ug, n } : e); save(); }
    else { logFood(addTo.date, meal, f, read(), u, at); askPersist(); }
    Sfx.click(); Haptic.tap(); if (entry) closeSheet(); else { addText = ''; addSheet(addTo.date, meal, at); } toast(entry ? 'Saved' : addedTo(meal, at));
  });
  if (entry) $('#pDel').addEventListener('click', () => dropEntry(entry.id));
  if (f.own) $('#pEdit').addEventListener('click', () => foodSheet(f.own.id)); draw();
}
// One tap deletes, because Undo brings it back.
function dropEntry(id) { const back = takeOut('log', id); Haptic.tap(); closeSheet(); toast('Deleted', back); }
const afterUndo = msg => { save(); Haptic.tap(); if (!sheetEl().open) render(); toast(msg); };
// Removes one record from S.log, S.foods or S.body, and returns the function that puts it back where it was.
function takeOut(list, id) {
  const i = S[list].findIndex(x => x.id === id), x = S[list][i]; if (!x) return null;
  S[list] = S[list].filter(y => y.id !== id); save();
  return () => { if (!S[list].some(y => y.id === id)) S[list] = [...S[list].slice(0, i), x, ...S[list].slice(i)]; afterUndo('Put back'); };
}
// Takes back everything one tap added.
function dropAgain(ids) { const s = new Set(ids); S.log = S.log.filter(e => !s.has(e.id)); afterUndo('Taken back'); }
function entrySheet(id) { const e = S.log.find(x => x.id === id); if (!e) return; if (e.key && foodOf(e.key)) { addTo = { date: e.date, meal: e.meal, at: e.at }; portionSheet(e.key, e); } else quickSheet(e); }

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
  sheet(entry && !copy ? 'Edit' : 'Quick calories', `<form id="qForm" class="stack" autocomplete="off">${field('qName', 'Name (optional)', entry ? entry.name : '', 'text', 'maxlength="60" placeholder="Dinner out"')}${nutFields(entry && entry.n, 4)}
    <p class="muted">A good guess beats a blank. Leave calories empty and they’re added up from the grams.</p>${whenRow('qMeal', (entry && !copy ? entry : addTo).at, (entry && !copy ? entry : addTo).meal)}<button class="btn primary">${entry && !copy ? 'Save' : 'Add'}</button></form>${entry && !copy ? '<button class="btn plain" id="qDel">Delete</button>' : ''}`, { back: entry && !copy ? null : backToAdd, onClose: render });
  wireWhen('qMeal'); if (!entry) $('#n_kcal').focus();
  $('#qForm').addEventListener('submit', e => {
    e.preventDefault(); const n = readNut(4); if (typeof n === 'string') return toast(n); const name = $('#qName').value.trim().slice(0, 60) || 'Quick calories', meal = segVal('qMeal'), at = whenVal('qMeal');
    if (entry && !copy) { const extra = entry.n.slice(4); S.log = S.log.map(x => x.id === entry.id ? { ...x, name, meal, at, n: [...n.slice(0, 4), ...extra] } : x); }
    else S.log.push({ id: uid(), date: addTo.date, at, meal, name, key: '', q: 1, unit: '', ug: null, n });
    save(); askPersist(); Sfx.click(); Haptic.tap(); closeSheet(); toast(entry && !copy ? 'Saved' : addedTo(meal, at));
  });
  if (entry && !copy) $('#qDel').addEventListener('click', () => dropEntry(entry.id));
}
// A food of the user's own, copied from its label. seed fills the form from a scan: { name, serving, g, n, code, src }.
function foodSheet(id, seed = {}, after) {
  const cur = id ? S.foods.find(f => f.id === id) : null; if (id && !cur) return; const v = cur || seed;
  sheet(cur ? `Edit ${kindName(cur)}` : seed.src === 'off' ? 'Check the label' : 'New food', `<form id="fForm" class="stack" autocomplete="off">
    ${seed.src === 'off' && !cur ? '<p class="muted">Found it. Compare these with the package, then save. Next time it works with no signal.</p>' : seed.why ? `<p class="muted">${esc(seed.why)}</p>` : ''}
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
