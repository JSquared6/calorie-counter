/* Adding food: your usual foods first, then search, a scan, quick calories, or a new food. */
'use strict';

let addTo = { date: '', meal: '', at: '' }, addText = '', addFrom = 'tray', addFavs = false;   // addFrom: where Back leads; addFavs: only favorites
const foodRow = (r, i) => `<div class="pick"><button type="button" class="pick-t" data-open="${i}"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></button><button type="button" class="ic plus" data-quick="${i}" aria-pressed="false" aria-label="Add ${esc(r.name)}">+</button></div>`;

const kindName = f => f.recipe ? 'recipe' : f.kind === 'meal' ? 'favorite' : 'food';
const addedTo = (meal, at) => at ? `Added at ${fmtAt(at)}` : MEALS[meal] ? `Added to ${MEALS[meal].toLowerCase()}` : 'Added';
// Foods as rows to add. They read addTo when tapped, so a time or meal picked later still counts.
const usualRow = e => ({ name: e.name, sub: `${e.unit ? amountText(e.q, e.unit) + ' · ' : ''}${fmt(e.n[0])} cal`, key: e.key, entry: e, add: () => relog(e, addTo.date, addTo.meal, addTo.at) });
const favRow = f => { const x = foodOf('c:' + f.id); return { name: f.name, sub: `${f.items.length > 1 ? f.items.join(', ').slice(0, 70) + ' · ' : ''}${fmt(f.n[0])} cal`, key: x.key, add: () => logFood(addTo.date, addTo.meal, x, 1, x.units[0], addTo.at) }; };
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
  const show = wireRows($('#aList')), lastUse = new Map(); for (const e of S.log) if (e.key) lastUse.set(e.key, e);   // each food's last amount
  const draw = () => {
    const q = $('#aQ').value.trim(); addText = q;
    if (q) {
      const found = searchFoods(q), rows = found.map(h => { const f = foodOf(h.key), past = lastUse.get(h.key), u = past ? { label: past.unit, ug: past.ug } : f.units[0], n = past ? past.q : startQty(u); return { name: h.name, sub: `${amountText(n, u.label)} · ${fmt(f.per(n, u)[0])} cal`, key: h.key, add: () => logFood(date, addTo.meal, f, n, u, addTo.at) }; });
      return show(rows, rows.length ? (found.near ? '<p class="eyebrow">No exact match. These are close.</p>' : '') + rows.map(foodRow).join('') : `<p class="muted">Nothing called “${esc(q)}”. Try fewer words, or add it as a new food.</p>`);
    }
    const all = favorites(), fav = (addFavs ? all : all.slice(0, 3)).map(favRow), mine = new Set(all.map(f => 'c:' + f.id));
    if (addFavs) return show(fav, fav.map(foodRow).join('') || '<p class="muted">Meals you have again and again live here. Save one once, then add it with one tap.</p>');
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
const backToAdd = () => addFrom === 'tray' ? traySheet(addTo.date, addTo.meal, addTo.at) : addSheet(addTo.date, addTo.meal, addTo.at, { keep: true });

/* ---------- how much ---------- */
// For a new entry (key) or one already in the log (entry).
function portionSheet(key, entry) {
  const f = foodOf(key), last = entry || S.log.findLast(e => e.key === key); if (!f) return;
  const units = [...f.units]; let ui = last ? units.findIndex(u => u.label === last.unit) : 0;
  if (last && ui < 0 && last.ug) { units.unshift({ label: last.unit, ug: last.ug }); ui = 0; } if (ui < 0) ui = 0;
  let q = last && last.unit === units[ui].label ? last.q : startQty(units[ui]);
  sheet(f.name, `<div class="amt"><input id="pQ" class="lg" type="text" inputmode="decimal" autocomplete="off" aria-label="Amount" value="${fmt(q, 2).replace(/,/g, '')}"><select id="pU" aria-label="Portion">${units.map((u, i) => `<option value="${i}"${i === ui ? ' selected' : ''}>${esc(u.label)}${u.ug && !['g', 'oz'].includes(u.label) ? ` (${fmt(u.ug)} g)` : ''}</option>`).join('')}</select></div>
    ${ruler('pR', 'Amount')}<div class="chips" id="pX"></div>
    ${mealRow('pMeal', (entry || addTo).meal)}
    <p class="muted center" id="pSum" aria-live="polite"></p>
    <button class="btn primary" id="pSave"></button>
    ${entry ? entryEnds('pDel') : ''}${f.own ? `<p class="center"><button type="button" class="linkbtn" id="pEdit">Edit this ${kindName(f.own)}</button></p>${f.own.src === 'off' ? `<p class="muted center">${OFF_CREDIT}</p>` : ''}` : ''}`, { back: entry ? null : backToAdd, onClose: render, at: { id: 'pMeal', at: (entry || addTo).at } });
  const read = () => readNum($('#pQ').value), now = () => { const v = read(); return inLim(v, 'q') ? f.per(v, units[ui]) : null; };
  const put = v => { $('#pQ').value = String(r2(v)); draw(); }, dial = wireRuler('pR', put);
  // grams go by 5, everything else by quarters; the three chips are the amounts people reach for
  const scale = () => { const u = units[ui].label, g = u === 'g', many = units[ui].q >= 2 && units[ui].q % 1 === 0 ? units[ui].q : 0, chips = g ? [50, 100, 200] : u === 'oz' ? [2, 4, 8] : many ? [Math.ceil(many / 2), many, many * 2] : [0.5, 1, 2]; dial.scale({ lo: g ? 5 : 0.25, hi: g ? 1000 : u === 'oz' ? 32 : Math.max(12, many * 3), step: g ? 5 : 0.25, major: g ? 10 : 4, unit: u }); dial.to(read());
    $('#pX').replaceChildren(...chips.map(c => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.q = c; b.textContent = c + (g || u === 'oz' ? ' ' + u : many ? '' : '×'); return b; })); };
  const draw = () => { const n = now(), v = read(); $('#pSum').textContent = n ? `${fmt(n[1])} g protein · ${fmt(n[2])} g carbs · ${fmt(n[3])} g fat` : 'Type an amount'; $('#pSave').textContent = `${entry ? 'Save' : 'Add'}${n ? ` · ${fmt(n[0])} cal` : ''}`; $$('#pX button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.q === v)); };
  $('#pX').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (!b) return; Haptic.tap(); put(+b.dataset.q); dial.to(+b.dataset.q); });
  $('#pQ').addEventListener('input', () => { draw(); dial.to(read()); }); $('#pQ').addEventListener('focus', e => e.target.select());
  // changing the portion keeps the amount of food when moving to grams or ounces, and starts at one otherwise
  $('#pU').addEventListener('change', e => { const was = units[ui], v = read(); ui = +e.target.value; const u = units[ui]; $('#pQ').value = ['g', 'oz'].includes(u.label) && was.ug && v ? String(r2(+(v * was.ug / u.ug).toFixed(u.label === 'g' ? 0 : 1)) || 1) : String(startQty(u)); scale(); draw(); });
  wireWhen('pMeal');
  $('#pSave').addEventListener('click', () => {
    const n = now(); if (!n) return toast('Enter an amount, like 1 or 1.5'); if (!nutsFit(n)) return toast('That’s a lot of food. Check the amount.'); const meal = segVal('pMeal'), at = whenVal('pMeal'), u = units[ui];
    if (entry) { S.log = S.log.map(e => e.id === entry.id ? { ...e, meal, at, q: read(), unit: u.label, ug: u.ug, n } : e); save(); }
    else { logFood(addTo.date, meal, f, read(), u, at); askPersist(); }
    Sfx.click(); Haptic.tap(); if (entry) closeSheet(); else { addText = ''; Object.assign(addTo, { meal, at }); backToAdd(); } toast(entry ? 'Saved' : addedTo(meal, at));
  });
  if (entry) wireEnds('pDel', entry.id);
  if (f.own) $('#pEdit').addEventListener('click', () => foodSheet(f.own.id)); scale(); draw();
}
// One tap deletes, because Undo brings it back.
const shut = () => { if (sheetEl().open) closeSheet(); else render(); };
function dropEntry(id) { const back = takeOut('log', id); if (!back) return; Haptic.tap(); shut(); toast('Deleted', back); }
function dupEntry(id) { const e = S.log.find(x => x.id === id); if (!e) return; const c = relog(e, e.date, e.meal); Sfx.click(); Haptic.tap(); shut(); toast(`${e.name.slice(0, 40)} added again`, () => dropAgain([c.id])); }
const entryEnds = del => `<div class="g2"><button type="button" class="btn plain" id="eDup">Duplicate</button><button type="button" class="btn plain" id="${del}">Delete</button></div>`;
const wireEnds = (del, id) => { $('#eDup').addEventListener('click', () => dupEntry(id)); $('#' + del).addEventListener('click', () => dropEntry(id)); };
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
    <p class="muted">A good guess beats a blank. Leave calories empty and they’re added up from the grams.</p>${mealRow('qMeal', (entry && !copy ? entry : addTo).meal)}<button class="btn primary">${entry && !copy ? 'Save' : 'Add'}</button></form>${entry && !copy ? entryEnds('qDel') : ''}`, { back: entry && !copy ? null : backToAdd, onClose: render, at: { id: 'qMeal', at: (entry && !copy ? entry : addTo).at } });
  wireWhen('qMeal'); if (!entry) $('#n_kcal').focus();
  $('#qForm').addEventListener('submit', e => {
    e.preventDefault(); const n = readNut(4); if (typeof n === 'string') return toast(n); const name = $('#qName').value.trim().slice(0, 60) || 'Quick calories', meal = segVal('qMeal'), at = whenVal('qMeal');
    if (entry && !copy) { const extra = entry.n.slice(4); S.log = S.log.map(x => x.id === entry.id ? { ...x, name, meal, at, n: [...n.slice(0, 4), ...extra] } : x); }
    else S.log.push({ id: uid(), date: addTo.date, at, meal, name, key: '', q: 1, unit: '', ug: null, n });
    save(); askPersist(); Sfx.click(); Haptic.tap(); closeSheet(); toast(entry && !copy ? 'Saved' : addedTo(meal, at));
  });
  if (entry && !copy) wireEnds('qDel', entry.id);
}
// A food of the user's own, copied from its label. seed fills the form from a scan: { name, serving, g, n, code, src }.
function foodSheet(id, seed = {}, after) {
  const cur = id ? S.foods.find(f => f.id === id) : null; if (id && !cur) return; if (cur && cur.recipe) return recipeSheet(id); const v = cur || seed;
  sheet(cur ? `Edit ${kindName(cur)}` : seed.src === 'off' ? 'Check the label' : 'New food', `<form id="fForm" class="stack" autocomplete="off">
    ${seed.src === 'off' && !cur ? '<p class="muted">Found it. Compare these with the package, then save. Next time it works with no signal.</p>' : seed.why ? `<p class="muted">${esc(seed.why)}</p>` : ''}
    ${field('fName', 'Name', v.name || '', 'text', 'maxlength="120" placeholder="Oat bar"')}<div class="g2">${field('fServ', 'One serving is', v.serving || '', 'text', 'maxlength="60" placeholder="1 bar"')}${field('fG', 'Grams in a serving (optional)', v.g ? String(r2(v.g)) : '')}</div>
    <p class="eyebrow">In one serving</p>${nutFields(v.n, 8)}${seed.alt && !cur ? `<p class="muted" id="fAltP">Label says something else? <button type="button" class="linkbtn" id="fAlt">Try ${fmt(seed.alt[0])} calories</button></p>` : ''}<button class="btn primary">${cur ? 'Save' : 'Save and add'}</button></form>${cur ? `<button class="btn plain" id="fDel">Delete this ${kindName(cur)}</button><p class="muted center">Days you already logged keep their numbers.</p>` : ''}${v.src === 'off' ? `<p class="muted center">${OFF_CREDIT}</p>` : ''}`, { back: cur ? null : backToAdd, onClose: render });
  // Open Food Facts mixes up "per serving" and "per 100 g": one tap swaps between the two readings.
  if ($('#fAlt')) { let now = seed.n, other = seed.alt; $('#fAlt').addEventListener('click', () => { [now, other] = [other, now]; LABEL.forEach(([k], i) => { $('#n_' + k).value = now[i] != null ? String(now[i]) : ''; }); $('#fAlt').textContent = `Try ${fmt(other[0])} calories`; Haptic.tap(); }); }
  $('#fForm').addEventListener('submit', e => {
    e.preventDefault(); const name = $('#fName').value.trim().slice(0, 120), n = readNut(8), g = readNum($('#fG').value);
    if (!name) return toast('Give the food a name'); if (typeof n === 'string') return toast(n); if (g != null && !(g > 0 && g <= 5000)) return toast('Check the grams in a serving');
    const f = { id: cur ? cur.id : uid(), kind: cur ? cur.kind : 'food', name, serving: $('#fServ').value.trim().slice(0, 60) || '1 serving', g, n, items: cur ? cur.items : [], code: v.code || '', src: v.src === 'off' ? 'off' : '' };
    if (cur) S.foods = S.foods.map(x => x.id === f.id ? f : x); else S.foods.push(f);
    save(); askPersist(); Haptic.tap(); if (cur) { closeSheet(); toast('Saved'); } else portionSheet('c:' + f.id);
  });
  if (cur) $('#fDel').addEventListener('click', e => confirmTap(e.target, 'Tap again to delete', () => { const back = takeOut('foods', cur.id); closeSheet(); toast('Deleted', back); }));
}
