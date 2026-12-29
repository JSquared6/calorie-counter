/* Recipes: paste or type the ingredients, say how many servings it makes, and the calories are worked out
   from the food list (js/ingredients.js reads the lines). A recipe is kept as a favorite, with its lines. */
'use strict';

let rec = null;   // the recipe on screen: { id: '' while it's new, name, makes, text: as typed, lines: null until they're read, fresh: servings nobody has set yet }
let recT = null;
const RECIPE_MAX = 21000,   // 100 lines of 200, as hydrate() keeps
  MAKES = 4, okMakes = v => typeof v === 'number' && v >= 0.5 && v <= 200;
// A new recipe is kept as it's typed, so a look at the web page it comes from loses nothing. slow: while typing.
function keepDraft(slow) {
  if (rec.id) return; const { name, makes, text, lines, fresh } = rec; S.draft = text.trim() || lines ? { name, makes, text, lines, fresh: !!fresh } : null;
  clearTimeout(recT); if (slow) recT = setTimeout(save, 700); else save();
}
const recipeSum = () => sumN(rec.lines.map(l => l.n)), oneServing = () => timesN(recipeSum(), 1 / rec.makes);

function recipeSheet(id) {
  const f = id && S.foods.find(x => x.id === id);
  rec = f && f.recipe ? { id, name: f.name, makes: f.recipe.makes, text: '', lines: f.recipe.lines.map(l => ({ ...l })) } : S.draft ? { id: '', ...S.draft } : { id: '', name: '', makes: MAKES, text: '', lines: null, fresh: true };
  if (rec.lines) recipeReview(); else recipeText();
}

/* ---------- 1: paste or type it ---------- */
function recipeText() {
  sheet('New recipe', `<form id="rForm" class="stack" autocomplete="off"><label class="f">Paste or type the ingredients, one on each line. No nutrition facts needed.<textarea id="rText" rows="9" maxlength="${RECIPE_MAX}" autocapitalize="sentences" placeholder="1 lb ground beef&#10;1 onion&#10;2 cans diced tomatoes&#10;8 oz spaghetti">${esc(rec.text)}</textarea></label>
    <button class="btn primary">Work out the calories</button></form><p class="center"><button type="button" class="linkbtn" id="rClear"${rec.text ? '' : ' hidden'}>Start again</button></p>`, { back: backToAdd, onClose: render });
  const box = $('#rText'); if (!rec.text) box.focus();
  box.addEventListener('input', () => { rec.text = box.value.slice(0, RECIPE_MAX); $('#rClear').hidden = !box.value; keepDraft(true); });
  $('#rClear').addEventListener('click', () => { const was = S.draft; rec = { id: '', name: '', makes: MAKES, text: '', lines: null, fresh: true }; S.draft = null; save(); Haptic.tap(); recipeText(); toast('Cleared', () => { S.draft = was; afterUndo('Put back'); if (sheetEl().open) recipeSheet(); }); });
  $('#rForm').addEventListener('submit', e => {
    e.preventDefault(); const r = readRecipe(box.value); if (!r.lines.length) return toast('Add an ingredient, like 1 lb ground beef');
    const had = rec.lines || []; rec.text = box.value.slice(0, RECIPE_MAX); rec.lines = r.lines.map(t => had.find(l => l.text === tidy(t)) || toLine(t)); rec.left = r.left.length;
    if (r.name) rec.name = r.name; if (r.makes) { rec.makes = r.makes; rec.fresh = false; }
    keepDraft(); askPersist(); Haptic.tap(); recipeReview();
  });
}

/* ---------- 2: look it over ---------- */
const lineFood = l => { const f = l.key && foodOf(l.key); return f ? f.name : ''; };
const lineSub = l => !l.key ? (l.ask ? 'Not found, so not counted. Tap to choose a food.' : 'Next to no calories') : `${lineFood(l) || l.said}${l.ug ? ` · ${fmt(l.q * l.ug)} g` : ''}`;
const lineRow = (l, i) => `<button type="button" class="food" data-l="${i}"><span class="t"><b>${esc(l.text)}</b><small>${l.ask ? '<span class="check">Check</span> ' : ''}${esc(lineSub(l))}</small></span><span class="num">${fmt(l.n[0])}</span></button>`;
function recipeReview() {
  const edit = !!rec.id;
  const b = sheet(edit ? 'Edit recipe' : 'Your recipe', `<form id="rForm" class="stack" autocomplete="off"><div class="g2 name-n">${field('rName', 'Name', rec.name, 'text', 'maxlength="60" placeholder="Beef stew"')}${field('rMakes', 'Servings it makes', String(rec.makes))}</div>
    <div class="sum" id="rSum" aria-live="polite"></div>
    <div><p class="eyebrow" id="rHead"></p><div id="rLines"></div></div>
    <div class="find"><input id="rAdd" type="text" enterkeyhint="done" autocomplete="off" maxlength="200" placeholder="Add an ingredient" aria-label="Add an ingredient, like 1 cup rice"><button type="button" class="btn" id="rAddGo">Add</button></div>
    ${rec.left ? `<p class="muted">${rec.left === 1 ? 'One line looked' : `${rec.left} lines looked`} like cooking steps, so ${rec.left === 1 ? 'it was' : 'they were'} left out.</p>` : ''}
    <button class="btn primary">${edit ? 'Save' : 'Save and log'}</button>${edit ? '' : '<button type="button" class="btn plain" id="rKeep">Just save</button>'}</form>
    ${edit ? '<button type="button" class="btn plain" id="rDel">Delete this recipe</button><p class="muted center">Days you already logged keep their numbers.</p>' : ''}`, { back: edit ? null : () => { rec.text = rec.lines.map(l => l.text).join('\n'); rec.left = 0; keepDraft(); recipeText(); }, onClose: render });
  const draw = () => {
    const n = oneServing(), ask = rec.lines.filter(l => l.ask).length;
    $('#rSum').innerHTML = okMakes(readNum($('#rMakes').value)) ? `<b>${fmt(n[0])}</b> cal in each serving<span>${fmt(n[1])} g protein · ${fmt(n[2])} g carbs · ${fmt(n[3])} g fat</span>${rec.fresh ? `<span>If it makes ${fmt(rec.makes, 1)} servings. Change that if it doesn’t.</span>` : ''}` : 'How many servings does it make?';
    $('#rHead').textContent = ask ? `${ask} to check. Tap any line to change it.` : 'Tap a line to change it'; $('#rLines').innerHTML = rec.lines.map(lineRow).join('') || '<p class="muted">No ingredients yet.</p>';
  }; draw();
  $('#rName').addEventListener('input', e => { rec.name = e.target.value.slice(0, 60); keepDraft(true); });
  $('#rMakes').addEventListener('input', e => { const v = readNum(e.target.value); if (okMakes(v)) { rec.makes = v; rec.fresh = false; keepDraft(true); } draw(); }); $('#rMakes').addEventListener('focus', e => e.target.select());
  const addLine = () => { const t = $('#rAdd').value.trim(); if (!t) return $('#rAdd').focus(); if (rec.lines.length >= 100) return toast('That’s as many ingredients as one recipe holds'); rec.lines.push(toLine(t)); $('#rAdd').value = ''; keepDraft(); Haptic.tap(); draw(); $('#rAdd').focus(); };
  $('#rAddGo').addEventListener('click', addLine); $('#rAdd').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addLine(); } });
  $('#rLines').addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (t) { Haptic.tap(); lineSheet(+t.dataset.l, b.scrollTop); } });
  const keep = () => {
    if ($('#rAdd').value.trim()) addLine();   // typed, but Add not tapped yet
    const name = $('#rName').value.trim().slice(0, 60), makes = readNum($('#rMakes').value); if (!name) { $('#rName').focus(); toast('Give the recipe a name'); return null; }
    if (!okMakes(makes)) { toast('How many servings does it make?'); return null; } rec.makes = makes; const n = oneServing();
    if (n[0] == null) { toast('Add an ingredient first'); return null; } if (!nutsFit(n)) { toast('That’s a lot of food. Check the amounts.'); return null; }
    const f = { id: rec.id || uid(), kind: 'meal', name, serving: '1 serving', g: null, n, items: rec.lines.filter(l => l.key).map(l => (l.said || l.text).slice(0, 160)).slice(0, 60), code: '', src: '', recipe: { makes, lines: rec.lines } };
    if (edit) S.foods = S.foods.map(x => x.id === f.id ? f : x); else { S.foods.push(f); S.draft = null; } clearTimeout(recT); save(); askPersist(); Haptic.win(); return f;
  };
  $('#rForm').addEventListener('submit', e => { e.preventDefault(); const f = keep(); if (!f) return; if (edit) { closeSheet(); toast('Saved'); } else { portionSheet('c:' + f.id); } });
  if (edit) $('#rDel').addEventListener('click', () => { const back = takeOut('foods', rec.id); closeSheet(); if (back) toast('Deleted', back); });
  else $('#rKeep').addEventListener('click', () => { const f = keep(); if (!f) return; Sfx.triad(); closeSheet(); moment(`${f.name} saved`, 'It’s in your favorites when you add food'); });
}

/* ---------- one ingredient: another food, or another amount ---------- */
// Its own portions, then the kitchen measures that make sense for it.
function lineUnits(f, l) {
  const words = nameWords(l.text), x = shelf().find(x => x.key === f.key) || null, out = l.unit && l.key === f.key ? [{ label: l.unit, ug: l.ug }] : [], put = (label, ug) => { if (ug !== undefined && !out.some(u => u.label === label)) out.push({ label, ug }); };
  for (const u of f.units) put(u.label, u.ug); if (f.own && !f.units[0].ug) return out;
  for (const u of ['cup', 'tbsp', 'tsp']) { const g = spoonGrams(f, x, u, words); if (g != null) put(u, g * SPOON[u]); } put('g', 1); put('oz', OZ); put('lb', WEIGH.lb); return out;
}
function lineSheet(i, at) {
  let l = rec.lines[i], units = [], typed = false; if (!l) return; const back = () => { recipeReview(); $('#sheetBody').scrollTop = at || 0; };
  sheet('Ingredient', `<p class="lead">${esc(l.text)}</p><div class="stack" id="lNow"></div>
    <div class="stack"><p class="eyebrow">${l.key ? 'Not the right food?' : 'Choose a food'}</p><input id="lQ" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" placeholder="Search foods" aria-label="Search foods"><div class="opts" id="lList"></div></div>
    <button type="button" class="btn primary" id="lOk">Done</button><div class="g2"><button type="button" class="btn plain" id="lFree">Count as zero</button><button type="button" class="btn plain" id="lDel">Remove</button></div>`, { back, onClose: render });
  const say = () => { $('#lSum').textContent = l.n[0] == null ? 'Type an amount' : `${fmt(l.n[0])} cal${l.ug ? ` · ${fmt(l.q * l.ug)} g` : ''}`; };
  const amount = (q, u) => { const f = foodOf(l.key), n = inLim(q, 'q') ? f.per(q, u) : null; if (!n || !nutsFit(n)) { l = { ...l, n: NONE() }; return say(); } typed = true; l = { ...l, q, unit: u.label, ug: u.ug ?? null, n }; say(); };
  const now = () => {
    const f = l.key && foodOf(l.key), el = $('#lNow'); if (!f) { el.innerHTML = l.ask ? '<p class="muted">This one isn’t in the food list by that name. Search for something close.</p>' : '<p class="muted">Next to no calories, so it counts as zero.</p>'; return; }
    units = lineUnits(f, l); let ui = Math.max(0, units.findIndex(u => u.label === l.unit));
    el.innerHTML = `<p><b>${esc(f.name)}</b></p><div class="amt"><input id="lA" class="lg" type="text" inputmode="decimal" autocomplete="off" aria-label="Amount" value="${fmt(l.q, 2).replace(/,/g, '')}"><select id="lU" aria-label="Measure">${units.map((u, k) => `<option value="${k}"${k === ui ? ' selected' : ''}>${esc(u.label)}</option>`).join('')}</select></div><p class="muted center" id="lSum" aria-live="polite"></p>`; say();
    $('#lA').addEventListener('input', e => amount(readNum(e.target.value), units[ui])); $('#lA').addEventListener('focus', e => e.target.select());
    $('#lU').addEventListener('change', e => { ui = +e.target.value; amount(readNum($('#lA').value), units[ui]); });
  };
  let hits = []; const list = () => { const q = $('#lQ').value.trim(); hits = searchFoods(q || l.said.split(' ').filter(w => !HOW.has(oneOf(w))).join(' ') || l.said || l.text, q ? 12 : 4).filter(h => h.key !== l.key && h.key !== 'c:' + rec.id); $('#lList').innerHTML = hits.map((h, k) => `<button type="button" data-h="${k}">${esc(h.name)}</button>`).join('') || (q ? `<p class="muted">Nothing called “${esc(q)}”.</p>` : ''); };
  now(); list(); if (!l.key && l.ask) $('#lQ').focus();
  $('#lQ').addEventListener('input', list); $('#lQ').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
  $('#lList').addEventListener('click', e => { const t = e.target.closest('[data-h]'); if (!t) return; l = toLine(rec.lines[i].text, hits[+t.dataset.h].key); typed = false; Haptic.tap(); $('#lQ').value = ''; now(); list(); $('#sheetBody').scrollTop = 0; });
  const put = v => { rec.lines[i] = v; keepDraft(); Haptic.tap(); back(); };
  $('#lOk').addEventListener('click', () => {
    if (!l.key) return back(); if (l.n[0] == null) return toast('Enter an amount, like 1 or 1.5');
    // the line says what it now is, so going back to the text keeps the change
    const unit = /^(whole|small|medium|large)$/.test(l.unit) ? (l.unit === 'whole' ? '' : l.unit) : l.unit.replace(/[,(].*$/, '').trim();
    put({ ...l, text: typed ? `${amountText(l.q, unit) || fmt(l.q, 2)} ${l.said || lineFood(l)}`.slice(0, 200) : l.text, ask: '' });
  });
  $('#lFree').addEventListener('click', () => put({ ...rec.lines[i], key: '', q: 1, unit: '', ug: null, n: FREE(), ask: '', mine: false }));
  $('#lDel').addEventListener('click', () => { const r = rec, gone = r.lines[i]; r.lines = r.lines.filter(x => x !== gone); keepDraft(); Haptic.tap(); back(); toast('Removed', () => { if (rec !== r) return; r.lines = [...r.lines.slice(0, i), gone, ...r.lines.slice(i)]; keepDraft(); if (sheetEl().open) recipeReview(); toast('Put back'); }); });
}
