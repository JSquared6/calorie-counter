/* Core: config, helpers, the saved-data shape (schema, migrations, validation) and storage. Loads first. */
'use strict';

/* ======================= CONFIG ======================= */
// Prefix for every storage key, cache, database and channel. Every repo on username.github.io shares ONE origin,
// so localStorage, IndexedDB and Cache Storage are shared with your other apps there: a unique prefix keeps them apart.
// It must never start with "fmf-": the FMF Program's service worker deletes every old cache whose name starts that way.
const APP_ID = 'calorie-counter';
const APP_NAME = 'FMF Calories';
const APP_VERSION = '0.7.0';   // bump together with VERSION in sw.js, once per release
const SCHEMA_VERSION = 5;      // bump when the saved shape changes, and add MIGRATIONS[n] (n → n+1)

/* ======================= HELPERS ======================= */
const own = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);   // own keys only: never "__proto__"
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
// Everything from saved or imported data goes through esc() before it touches innerHTML. A backup file is untrusted input.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// The moment, then four characters that count up from a random start: two made in the same millisecond never match.
let uidN = Math.floor(Math.random() * 36 ** 4);
const uid = () => Date.now().toString(36) + (uidN = (uidN + 1) % 36 ** 4).toString(36).padStart(4, '0');
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isDay = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(new Date(v + 'T00:00:00'));
const addDays = (d, n) => { const [y, m, dd] = d.split('-').map(Number), x = new Date(y, m - 1, dd + n); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
const dayNum = d => { const [y, m, dd] = d.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, dd) / 864e5); };
const dayGap = (a, b) => dayNum(b) - dayNum(a);
const asDate = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd); };
const shortDay = d => asDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const dayName = d => d === today() ? 'Today' : d === addDays(today(), -1) ? 'Yesterday' : asDate(d).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
// The time something was eaten: "08:15", or "" when nobody said. Shown the way the phone shows times.
const isAt = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const atOf = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`, atNow = () => atOf(new Date()), minsOf = at => +at.slice(0, 2) * 60 + +at.slice(3);
const fmtAt = at => isAt(at) ? new Date(2000, 0, 1, +at.slice(0, 2), +at.slice(3)).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
// Every number on screen goes through fmt(), so NaN or Infinity can never show.
const fmt = (v, dp = 0) => typeof v === 'number' && isFinite(v) ? (+v.toFixed(dp) || 0).toLocaleString('en-US', { maximumFractionDigits: dp }) : '—';
// Reads what someone typed: "1,200", "1200", "12.5" or "12,5". null when blank, NaN when it isn't a number.
function readNum(v) {
  v = String(v ?? '').trim(); if (!v) return null;
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) v = v.replace(/,/g, '');
  v = v.replace(',', '.'); return /^\d*\.?\d+$|^\d+\.$/.test(v) ? +v : NaN;
}
let toastT;
// undo: a function that takes the change back. With it the toast gets a button and stays longer. The next toast replaces it.
// An open sheet sits above the whole page, so the toast moves inside it to stay visible.
function toast(msg, undo) { const t = $('#toast'), d = $('#sheet'); if (!t) return; const home = d && d.open ? d : document.body; if (t.parentNode !== home) home.append(t); t.textContent = msg; t.classList.toggle('act', !!undo);
  const off = () => { t.classList.remove('on', 'act'); const b = $('button', t); if (b) b.remove(); };
  if (undo) { const b = document.createElement('button'); b.type = 'button'; b.id = 'undo'; b.textContent = 'Undo'; b.addEventListener('click', () => { off(); undo(); }); t.append(b); }
  t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(off, undo ? 7000 : 2600); }
// A small, calm "well done" for the few things worth it: setup finished, a meal saved, a new target. It never blocks a tap.
let momentT;
function moment(title, sub) {
  const m = $('#moment'); if (!m) return; clearTimeout(momentT); $('#toast').classList.remove('on', 'act'); m.hidden = true;
  $('b', m).textContent = title; $('small', m).textContent = sub || ''; void m.offsetWidth; m.hidden = false; momentT = setTimeout(() => { m.hidden = true; }, 2400);
}
// CSP blocks style="" attributes. Computed styling goes in data- attributes and paint() applies them through the CSSOM.
//   data-dash="40" → 40% of a line with pathLength 100   data-n, data-i → a pill row's size and place   data-c="#aabbcc" → a colour (hex only)
function paint(root = document) {
  $$('[data-dash]', root).forEach(el => { const n = Math.max(0, Math.min(100, +el.dataset.dash || 0)); el.style.strokeDasharray = `${n} 200`; el.style.opacity = n ? 1 : 0; });
  $$('.seg[data-n]', root).forEach(el => { el.style.setProperty('--n', el.dataset.n); el.style.setProperty('--i', Math.max(0, +el.dataset.i)); });
  $$('[data-c]', root).forEach(el => { if (/^#[0-9a-f]{3,8}$/i.test(el.dataset.c)) el.style.setProperty('--c', el.dataset.c); });
}

/* ======================= SAVED DATA ======================= */
// One record, separate top-level branches. History (what the user logged) never shares a branch with settings,
// so resetting preferences can't touch history, and backups stay readable.
// Weights are kilograms and lengths centimetres, whatever units are shown.
const MEALS = { b: 'Breakfast', l: 'Lunch', n: 'Dinner', s: 'Snack' };
const NUTS = ['kcal', 'p', 'c', 'f', 'fib', 'sug', 'sat', 'na'];   // the order of every nutrient list: kcal, grams, and sodium in mg
const SIZES = { waist: 'Waist', hips: 'Hips', chest: 'Chest', arm: 'Upper arm', thigh: 'Thigh', neck: 'Neck' };   // cm
const LIMITS = { kg: [20, 400], cm: [90, 250], size: [10, 300], fat: [2, 70], kcal: [0, 20000], g: [0, 5000], na: [0, 100000], q: [0.01, 10000], ml: [0, 20000], wGoal: [200, 5000], glass: [10, 2000] };   // the last three are water, in ml
const inLim = (v, k) => typeof v === 'number' && isFinite(v) && v >= LIMITS[k][0] && v <= LIMITS[k][1];
// True when a nutrient list is within what a reload keeps. Anything bigger is a typo, so say so instead of losing it later.
const nutsFit = n => n.every((v, i) => v == null || inLim(v, i === 0 ? 'kcal' : i === 7 ? 'na' : 'g'));
const BLANK = () => ({
  schemaVersion: SCHEMA_VERSION,
  // --- history ---
  log: [],       // { id, date, at: 'HH:MM' eaten | '', meal: b|l|n|s | '' not said, name, key: 'u:id' built-in | 'c:id' own | 'b:code' scanned | '', q, unit, ug: grams per unit | null, n: [8 totals] }
  body: [],      // { id, date, kg | null, fat: % | null, waist, hips, chest, arm, thigh, neck: cm | null }
  targets: [],   // { date, kcal, p, c, f, by: 'plan' | 'checkin' | 'own' }: each holds from its date until the next one
  water: [],     // { date, ml }: one total a day, oldest first. No entry means none was logged
  // --- the user's own foods and saved meals ---
  foods: [],     // { id, kind: 'food' | 'meal', name, serving, g: grams per serving | null, n: [8 per serving], items: [names],
                 //   code: barcode digits | '' (only scans from before 0.6.0 that had no weight), src: 'off' when the numbers came from Open Food Facts }
                 //   recipe: { makes: servings, lines: [{ text, said, key, q, unit, ug, n, ask, mine }] }, only on a meal made from one (js/ingredients.js)
  barcodes: [],  // { code, name, unitName: 'scoop', gramsPerUnit: 32, defaultUnits: 1, per100g: [8], src, check: '' | 'size' | 'numbers' still to be settled }
                 //   the user's own version of each scanned product. DB keeps these in their own store, custom_barcodes, keyed by the code
  favs: [],      // food keys starred by the user, newest last. Saved meals are favorites without a star
  draft: null,   // the recipe being put in: { name, makes, text, lines: [as above] | null, fresh }
  // --- profile: all optional ---
  profile: { name: '', sex: '', born: null, cm: null, activity: 'light', goal: 'keep', goalSet: false, pace: 0.5, goalKg: null, burn: null },   // goalSet: they have answered lose, maintain or gain
  // --- settings ---
  settings: { units: 'us', theme: 'system', sound: true, show: 'left', welcomed: false, checkin: '', installDismissed: '', lastBackup: '', entriesAtBackup: 0, seen: '',
    water: true, waterGoal: null, glass: null },   // water: shown on Today. waterGoal and glass in ml, null until chosen (js/water.js)
});
// MIGRATIONS[n] upgrades data from schema n to n+1. Only add or reshape fields; never drop the user's history.
const MIGRATIONS = {
  // 2 added the time eaten, and made the meal optional. An id starts with the moment it was logged, so an entry logged on its
  // own day, at an hour that suits its meal, gets that time. Any other keeps no time: better none than a wrong one.
  1: d => { const suits = at => { const h = minsOf(at) / 60; return h < 10.5 ? 'b' : h < 15 ? 'l' : h >= 17 && h < 21.5 ? 'n' : 's'; }; for (const e of Array.isArray(d.log) ? d.log : []) { if (!e || typeof e !== 'object' || own(e, 'at') || typeof e.id !== 'string' || !/^[0-9a-z]{12}/.test(e.id)) continue; const t = new Date(parseInt(e.id.slice(0, 8), 36)); if (`${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}` === e.date && suits(atOf(t)) === e.meal) e.at = atOf(t); } return d; },
  // 3 added goalSet. Losing used to be the goal before anyone chose it, so with no target built on it and no goal weight it
  // wasn't a choice: those people start at maintaining until they answer. Someone with a target keeps it, and is asked once.
  2: d => { const p = d.profile, had = Array.isArray(d.targets) && d.targets.length > 0; if (p && typeof p === 'object' && !Array.isArray(p) && !had) { if (p.goal === 'lose' && !p.goalKg) p.goal = 'keep'; else p.goalSet = p.goal === 'lose' || p.goal === 'gain'; } return d; },
  // 4 gave scanned products their own list, with the weight of one unit and the numbers per 100 g. Those saved with a weight move there, and
  // what was logged from them points to the new place; the logged numbers stay. Without a weight there is no per 100 g, so they stay as they are.
  3: d => {
    const l = Array.isArray(d.foods) ? d.foods : [], out = Array.isArray(d.barcodes) ? d.barcodes : [], codes = new Set(), keys = new Map();
    for (const f of l) {
      if (!f || typeof f !== 'object' || f.kind === 'meal' || typeof f.id !== 'string' || typeof f.code !== 'string' || !/^\d{6,14}$/.test(f.code) || codes.has(f.code) || !(typeof f.g === 'number' && f.g >= 0.1 && f.g <= 5000) || !Array.isArray(f.n)) continue;
      const per = NUTS.map((_, i) => typeof f.n[i] === 'number' && isFinite(f.n[i]) ? Math.round(f.n[i] / f.g * 1e6) / 1e4 : null); if (!nutsFit(per)) continue;
      const s = servingOf(f.serving, f.g), whole = s && s.defaultUnits === 1; codes.add(f.code); keys.set('c:' + f.id, 'b:' + f.code);
      out.push({ code: f.code, name: f.name, unitName: whole ? s.unitName : 'serving', gramsPerUnit: f.g, defaultUnits: 1, per100g: per, src: f.src, check: !s && f.src === 'off' ? 'size' : '' });
    }
    if (codes.size) { d.foods = l.filter(f => !(f && keys.has('c:' + f.id))); for (const e of Array.isArray(d.log) ? d.log : []) if (e && keys.has(e.key)) e.key = keys.get(e.key); }
    d.barcodes = out; return d;
  },
  // 5 added recipes (`recipe` on a saved meal, and `draft`) and `water`. Nothing older has any of them.
  4: d => d,
};
// What one unit of a product is called. Grams and ounces are always offered beside it, so it can't be called that.
const unitSaid = v => { v = v.trim(); return !v || /^(g|gr|grams?|oz|ounces?|ml)$/i.test(v) ? 'serving' : v; };
const KEY = /^[ucb]:[\w-]{1,40}$/;   // what a logged food points to
// The version a file says it has. Only a number or a string of one counts: turning a hostile object into a number throws.
const schemaOf = v => (typeof v === 'number' || typeof v === 'string') && Number.isInteger(+v) && +v > 0 ? +v : 1;
function migrate(d) {
  let v = schemaOf(d.schemaVersion);
  while (v < SCHEMA_VERSION && MIGRATIONS[v]) { try { d = MIGRATIONS[v](d) || d; } catch (e) { } v++; d.schemaVersion = v; }
  return d;
}
// The only door into S. Builds a fresh BLANK() and copies in each known field after checking it, so a damaged,
// hand-edited or hostile backup can't crash a screen. A field that isn't listed here is dropped: add every new
// field to BLANK() AND here (the "settings survive a reload" test catches a forgotten one).
function hydrate(d) {
  const b = BLANK();
  if (!d || typeof d !== 'object' || Array.isArray(d)) return b;
  // Deep copy, without prototype-polluting keys. The slow key-by-key pass runs only when such a word is in there at all:
  // on years of data it made opening the app take a second longer on a slow phone. Every string is capped below by str().
  const text = JSON.stringify(d);
  d = migrate(/__proto__|constructor|prototype|\\u/.test(text) ? JSON.parse(text, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype') ? undefined : v) : JSON.parse(text));
  const fin = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
  const str = (v, max, def = '') => typeof v === 'string' ? v.slice(0, max) : def;
  const bool = (v, def) => typeof v === 'boolean' ? v : def;
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const list = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object' && !Array.isArray(x));
  const lim = (v, k) => inLim(v, k) ? v : null;
  const nuts = v => NUTS.map((k, i) => lim(Array.isArray(v) ? v[i] : null, i === 0 ? 'kcal' : k === 'na' ? 'na' : 'g'));
  const pick = (v, all, def) => all.includes(v) ? v : def;
  const ids = new Set(), id = v => { let x = str(v, 40); if (!x || ids.has(x)) x = uid(); ids.add(x); return x; };   // ids are unique: edits and deletes act by id
  // history
  b.log = list(d.log).filter(e => isDay(e.date)).slice(0, 300000).map(e => ({ id: id(e.id), date: e.date, at: isAt(e.at) ? e.at : '', meal: pick(e.meal, Object.keys(MEALS), ''), name: str(e.name, 160), key: KEY.test(e.key) ? e.key : '',
    q: lim(e.q, 'q') ?? 1, unit: str(e.unit, 60), ug: fin(e.ug, 0.01, 5000) ? e.ug : null, n: nuts(e.n) }));
  b.body = list(d.body).filter(e => isDay(e.date)).slice(0, 20000).map(e => ({ id: id(e.id), date: e.date, kg: lim(e.kg, 'kg'), fat: lim(e.fat, 'fat'), ...Object.fromEntries(Object.keys(SIZES).map(k => [k, lim(e[k], 'size')])) }))
    .filter(e => ['kg', 'fat', ...Object.keys(SIZES)].some(k => e[k] != null));
  const byDate = new Map(); list(d.targets).filter(t => isDay(t.date) && fin(t.kcal, 800, 20000)).slice(0, 5000).forEach(t => byDate.set(t.date, { date: t.date, kcal: t.kcal, p: lim(t.p, 'g') ?? 0, c: lim(t.c, 'g') ?? 0, f: lim(t.f, 'g') ?? 0, by: pick(t.by, ['plan', 'checkin', 'own'], 'own') }));
  b.targets = [...byDate.values()].sort((x, y) => x.date < y.date ? -1 : 1);
  const sips = new Map(); list(d.water).filter(w => isDay(w.date) && lim(w.ml, 'ml')).slice(0, 20000).forEach(w => sips.set(w.date, { date: w.date, ml: w.ml }));
  b.water = [...sips.values()].sort((x, y) => x.date < y.date ? -1 : 1);
  const line = l => ({ text: str(l.text, 200), said: str(l.said, 60), key: KEY.test(l.key) ? l.key : '', q: lim(l.q, 'q') ?? 1, unit: str(l.unit, 60), ug: fin(l.ug, 0.01, 5000) ? l.ug : null, n: nuts(l.n), ask: pick(l.ask, ['', 'food', 'amount'], ''), mine: bool(l.mine, false) });
  const lines = v => list(v).slice(0, 100).map(line), makes = v => fin(v, 0.5, 200) ? v : 1;
  b.foods = list(d.foods).slice(0, 5000).map(f => ({ id: id(f.id), kind: pick(f.kind, ['food', 'meal'], 'food'), name: str(f.name, 160, 'Food') || 'Food', serving: str(f.serving, 60) || '1 serving', g: fin(f.g, 0.01, 5000) ? f.g : null, n: nuts(f.n),
    items: (Array.isArray(f.items) ? f.items : []).filter(x => typeof x === 'string').slice(0, 60).map(x => x.slice(0, 160)), code: typeof f.code === 'string' && /^\d{6,14}$/.test(f.code) ? f.code : '', src: f.src === 'off' ? 'off' : '',
    ...(f.kind === 'meal' && Array.isArray(obj(f.recipe).lines) ? { recipe: { makes: makes(f.recipe.makes), lines: lines(f.recipe.lines) } } : {}) }));
  const dr = obj(d.draft); if (typeof dr.text === 'string' && (dr.text.trim() || Array.isArray(dr.lines))) b.draft = { name: str(dr.name, 60), makes: makes(dr.makes), text: str(dr.text, 21000), lines: Array.isArray(dr.lines) ? lines(dr.lines) : null, fresh: bool(dr.fresh, false) };
  const codes = new Set();
  b.barcodes = list(d.barcodes).filter(x => typeof x.code === 'string' && /^\d{6,14}$/.test(x.code) && !codes.has(x.code) && codes.add(x.code)).slice(0, 20000).map(x => ({ code: x.code, name: str(x.name, 120) || 'Food', unitName: unitSaid(str(x.unitName, 30)),
    gramsPerUnit: fin(x.gramsPerUnit, 0.01, 5000) ? x.gramsPerUnit : 100, defaultUnits: lim(x.defaultUnits, 'q') ?? 1, per100g: nuts(x.per100g), src: x.src === 'off' ? 'off' : '', check: pick(x.check, ['', 'size', 'numbers'], '') }));
  b.favs = [...new Set((Array.isArray(d.favs) ? d.favs : []).filter(k => typeof k === 'string' && KEY.test(k)))].slice(0, 5000);
  // profile
  const p = obj(d.profile), bp = b.profile;
  bp.name = str(p.name, 40);
  bp.sex = pick(p.sex, ['M', 'F'], '');
  bp.born = Number.isInteger(p.born) && p.born >= 1900 && p.born <= new Date().getFullYear() ? p.born : null;
  bp.cm = lim(p.cm, 'cm');
  bp.activity = pick(p.activity, ['sit', 'light', 'mod', 'very'], 'light');
  bp.goal = pick(p.goal, ['lose', 'keep', 'gain'], 'keep'); bp.goalSet = bool(p.goalSet, false);
  bp.pace = pick(p.pace, [0.25, 0.5, 0.75], 0.5);
  bp.goalKg = lim(p.goalKg, 'kg');
  bp.burn = fin(p.burn, 800, 8000) ? p.burn : null;
  // settings: wrong type → default; fixed choices whitelisted; numbers range-checked
  const s = obj(d.settings), st = b.settings;
  st.units = pick(s.units, ['us', 'metric'], 'us');
  st.theme = pick(s.theme, ['system', 'dark', 'light'], 'system');
  st.sound = bool(s.sound, true);
  st.show = pick(s.show, ['left', 'eaten'], 'left');
  st.welcomed = bool(s.welcomed, false);
  for (const k of ['checkin', 'installDismissed', 'lastBackup']) st[k] = isDay(s[k]) ? s[k] : '';
  st.seen = typeof s.seen === 'string' && /^\d{1,3}(\.\d{1,3}){2}$/.test(s.seen) ? s.seen : '';   // the version whose news was last shown
  st.entriesAtBackup = Number.isInteger(s.entriesAtBackup) && s.entriesAtBackup >= 0 ? s.entriesAtBackup : 0;
  st.water = bool(s.water, true); st.waterGoal = lim(s.waterGoal, 'wGoal'); st.glass = lim(s.glass, 'glass');
  if (fin(d._saved, 0, 8.64e15)) b._saved = d._saved;
  return b;
}
let S = BLANK();
let loaded = false;   // true once the saved data has been read (js/main.js). Nothing is written before that.

/* ======================= STORAGE: IndexedDB, with a localStorage mirror ======================= */
// Database name, version and store are frozen once you ship: renaming them strands every user's data.
const MIRROR_MAX = 1.5e6;   // characters
// Two stores: 'kv' holds the record, and 'custom_barcodes' its scanned products, one row for each barcode. In memory they are one, S.
// The version only goes up: an app that opens a lower one than the phone has gets no database at all. Bringing back an old release keeps this number.
const DB_VERSION = 2, CODES = 'custom_barcodes';
const DB = {
  db: null, bc: null, rows: new Map(),   // rows: each barcode → what the store holds for it, as text, so a save writes only what changed
  // IndexedDB can be missing or blocked (private browsing, locked-down profiles). The app then runs on the mirror.
  open() {
    return new Promise(res => {
      const done = () => res(); const guard = setTimeout(done, 2500);   // never hang start-up on a stuck open
      try {
        if (!window.indexedDB) { clearTimeout(guard); return done(); }
        const rq = indexedDB.open(APP_ID, DB_VERSION);
        rq.onupgradeneeded = () => { const d = rq.result, has = n => d.objectStoreNames.contains(n); if (!has('kv')) d.createObjectStore('kv'); if (!has(CODES)) d.createObjectStore(CODES, { keyPath: 'code' }); };
        rq.onsuccess = () => { clearTimeout(guard); DB.db = rq.result; DB.db.onversionchange = () => { try { DB.db.close(); } catch (e) { } DB.db = null; }; done(); };
        rq.onerror = rq.onblocked = () => { clearTimeout(guard); DB.db = null; done(); };
      } catch (e) { clearTimeout(guard); done(); }
    });
  },
  // Reads both copies and returns whichever was saved last.
  get(k) {
    let ls = null; try { ls = JSON.parse(localStorage.getItem(`${APP_ID}-${k}`)); } catch (e) { ls = null; }
    return new Promise(res => {
      if (!DB.db) { res(ls); return; }
      const pick = idb => res(!idb ? ls : !ls ? idb : ((ls._saved || 0) > (idb._saved || 0) ? ls : idb));
      try {
        const main = k === 'state', tx = DB.db.transaction(main ? ['kv', CODES] : 'kv'), rq = tx.objectStore('kv').get(k), all = main ? tx.objectStore(CODES).getAll() : null;
        tx.oncomplete = () => { const d = rq.result ?? null; if (main) { DB.rows = new Map(all.result.map(r => [r.code, JSON.stringify(r)])); if (d && !Array.isArray(d.barcodes) && schemaOf(d.schemaVersion) > 3) d.barcodes = all.result; } pick(d); };
        tx.onerror = tx.onabort = () => pick(null);
      } catch (e) { pick(null); }
    });
  },
  // Writes both copies, each all-or-nothing, so a failed write leaves the last good copy instead of half-written data.
  // Resolves true once at least one store holds it, and reports trouble to saveTrouble().
  set(k, v) {
    let lsOk = true, lsErr = null, json = '';
    const mirror = () => { try { localStorage.setItem(`${APP_ID}-${k}`, json); lsOk = true; } catch (e) { lsOk = false; lsErr = e; } };
    try { json = JSON.stringify(v); } catch (e) { saveTrouble(false, e, null); return Promise.resolve(false); }
    // localStorage holds about 5 MB for every app on this origin together. After a couple of years of logging, the copy
    // there would crowd out the others (the FMF Program lives here too), so only the database keeps the record.
    if (DB.db && json.length > MIRROR_MAX) { lsOk = false; try { localStorage.removeItem(`${APP_ID}-${k}`); } catch (e) { } } else mirror();
    if (!DB.db) { saveTrouble(lsOk, lsErr, null); return Promise.resolve(lsOk); }
    return new Promise(res => {
      let settled = false;
      const end = (ok, err) => { if (settled) return; settled = true; if (!ok) { mirror(); ok = lsOk; } saveTrouble(ok, lsErr, err); res(ok); };
      try {
        const tx = DB.db.transaction(['kv', CODES], 'readwrite'), { barcodes, ...rest } = v, st = tx.objectStore(CODES), rows = new Map(barcodes.map(b => [b.code, JSON.stringify(b)]));
        tx.objectStore('kv').put(rest, k);   // the store makes its own copy
        // both stores change together or not at all
        if (!rows.size) st.clear(); else { for (const b of barcodes) if (DB.rows.get(b.code) !== rows.get(b.code)) st.put(b); for (const c of DB.rows.keys()) if (!rows.has(c)) st.delete(c); }
        tx.oncomplete = () => { DB.rows = rows; end(true, null); };
        tx.onerror = tx.onabort = () => end(false, tx.error || new Error('write failed'));
      } catch (e) { end(false, e); }
    });
  },
  // A spare copy under its own key (the data from before an import, for Undo). Resolves true if stored.
  keep(k, v) {
    return new Promise(res => {
      const ls = () => { try { localStorage.setItem(`${APP_ID}-${k}`, JSON.stringify(v)); res(true); } catch (e) { res(false); } };
      if (!DB.db) return ls();
      try { const tx = DB.db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(JSON.parse(JSON.stringify(v)), k); tx.oncomplete = () => res(true); tx.onerror = tx.onabort = ls; } catch (e) { ls(); }
    });
  },
  drop(k) {
    try { localStorage.removeItem(`${APP_ID}-${k}`); } catch (e) { }
    try { if (DB.db) DB.db.transaction('kv', 'readwrite').objectStore('kv').delete(k); } catch (e) { }
  },
};
// Out of space. Browsers name it differently: Chrome/Safari QuotaExceededError (code 22), old Firefox NS_ERROR_DOM_QUOTA_REACHED (1014).
const isQuota = e => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
// Nothing stored → urgent warning. Stored only in the small mirror because IndexedDB is full → early warning. Fine → clear.
function saveTrouble(saved, lsErr, idbErr) {
  if (typeof SaveWarn !== 'object') return;
  if (!saved) SaveWarn.show(isQuota(lsErr) || isQuota(idbErr) ? 'full' : 'failed');
  else if (isQuota(idbErr)) SaveWarn.show('low');
  else SaveWarn.ok();
}

/* ======================= SAVING ======================= */
// Ask the browser not to evict our data, after the user's first real work (not at launch: Firefox shows a prompt,
// and browsers grant it more readily after real use). Override hasOwnWork() to match your app.
let persistAsked = false;
const hasOwnWork = () => S.log.length > 0 || S.body.length > 0 || S.water.length > 0;
async function askPersist() {
  if (persistAsked) return; persistAsked = true;
  try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (e) { }
}
let saveT = null;
// Writes are batched for 150 ms, and flushed at once when the app is hidden or closed: a frozen background tab
// may never run the timer, so nothing typed is lost to a locked screen.
function save() { if (!loaded) return; clearTimeout(saveT); saveT = setTimeout(flush, 150); }
function flush() {
  // Closing or hiding the app while it is still opening must not write the empty record over the real one.
  if (!loaded) return Promise.resolve(false);
  clearTimeout(saveT); saveT = null; S._saved = Date.now();
  if (!persistAsked && !(navigator.userActivation && !navigator.userActivation.hasBeenActive)) { try { if (hasOwnWork()) askPersist(); } catch (e) { } }
  const p = DB.set('state', S); p.then(ok => { if (ok && DB.bc) try { DB.bc.postMessage('saved'); } catch (e) { } });
  return p;
}
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
async function storageStatus() {
  const out = { persisted: 'Unknown on this browser', use: 'Unknown on this browser' };
  try { if (navigator.storage && navigator.storage.persisted) out.persisted = (await navigator.storage.persisted()) ? "Yes. The browser won't clear it to make room." : 'Not yet. Keep backing up.'; } catch (e) { }
  try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); if (e.usage != null && e.quota) out.use = `${(e.usage / 1e6).toFixed(1)} MB of ${(e.quota / 1e6).toFixed(0)} MB`; } } catch (e) { }
  return out;
}
