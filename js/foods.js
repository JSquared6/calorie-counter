/* Foods: the built-in list (foods-data.js), the user's own foods and saved meals, search, portions and sums. */
'use strict';

let FOODS = null;   // parsed on first use, so opening the app never waits for it
const BY_ID = new Map();
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '');
function foodsAll() {
  if (FOODS) return FOODS;
  FOODS = FOODS_TEXT.split('\n').map((l, i) => {
    const a = l.split('\t'), f = { key: 'u:' + a[0], name: a[1], n: a.slice(2, 10).map(x => x === '' ? null : +x), ports: a[10] || '', i, common: i < FOODS_COMMON, find: ' ' + plain(a[1]).replace(/[^a-z0-9%]+/g, ' ') };
    BY_ID.set(f.key, f); return f;
  });
  return FOODS;
}
const r2 = v => v == null ? null : Math.round(v * 100) / 100;
const timesN = (n, k) => n.map(v => v == null ? null : r2(v * k));
// Adds up lists of eight nutrients. A nutrient nobody logged stays null, so it shows a dash and never a false zero.
function sumN(list) { const t = NUTS.map(() => null); for (const n of list) n.forEach((v, i) => { if (v != null) t[i] = (t[i] || 0) + v; }); return t.map(r2); }

const OZ = 28.3495;
// A food by its key, or null. units: [{ label, ug: grams per unit | null }]; the first is the usual one.
function foodOf(key) {
  if (key.startsWith('u:')) {
    foodsAll(); const f = BY_ID.get(key); if (!f) return null;
    const ports = f.ports ? f.ports.split('|').map(p => { const [label, g] = p.split('~'); return { label, ug: +g }; }) : [];
    return { key, name: f.name, own: null, units: [...ports, { label: 'g', ug: 1 }, { label: 'oz', ug: OZ }].filter((u, i, l) => l.findIndex(x => x.label === u.label) === i), per: (q, u) => timesN(f.n, q * u.ug / 100) };
  }
  const o = key.startsWith('c:') && S.foods.find(x => x.id === key.slice(2)); if (!o) return null;
  const serv = { label: o.serving, ug: o.g };
  const units = [serv, ...(o.g ? [{ label: 'g', ug: 1 }, { label: 'oz', ug: OZ }].filter(u => u.label !== o.serving) : [])];
  return { key, name: o.name, own: o, units, per: (q, u) => timesN(o.n, u.label === o.serving || !o.g ? q : q * u.ug / o.g) };
}
const startQty = u => u.label === 'g' ? 100 : 1;
// "2 large", "150 g", "2 cups, chopped", "2 × 3 oz"
const COUNTED = /^(cup|slice|piece|can|container|bar|cookie|cake|patty|fillet|bagel|muffin|tortilla|date|stalk|ear|serving|bottle|packet|burger|burrito|glass|shot|scoop|square|doughnut|pancake|waffle|pita|fruit|cracker|thigh|drumstick|sandwich)\b/;
const amountText = (q, unit) => !unit ? '' : /^(\d|half)/.test(unit) ? (q === 1 ? unit : `${fmt(q, 2)} × ${unit}`) : `${fmt(q, 2)} ${q > 1 ? unit.replace(COUNTED, m => m === 'patty' ? 'patties' : m === 'glass' ? 'glasses' : m === 'sandwich' ? 'sandwiches' : m + 's') : unit}`;

/* ---------- the log ---------- */
const dayLog = d => S.log.filter(e => e.date === d);
const dayTotal = d => sumN(dayLog(d).map(e => e.n));
function logFood(date, meal, food, q, u) {
  const e = { id: uid(), date, meal, name: food.name, key: food.key, q, unit: u.label, ug: u.ug, n: food.per(q, u) };
  S.log.push(e); save(); return e;
}
function relog(e, date, meal) { const c = { ...e, id: uid(), date, meal, n: [...e.n] }; S.log.push(c); save(); return c; }

// What this person usually eats: frequent and recent foods, with the last amount they used. Foods eaten at this
// meal before count three times as much, so breakfast opens with breakfast.
function usualFoods(meal, max = 25) {
  const from = addDays(today(), -90), t = today(), m = new Map();
  for (const e of S.log) {
    if (e.date < from) continue;
    const k = e.key || 'q:' + e.name + e.n[0]; let r = m.get(k); if (!r) m.set(k, r = { e, score: 0 });
    if (e.date >= r.e.date) r.e = e;
    r.score += (e.meal === meal ? 3 : 1) * Math.exp(-Math.max(0, dayGap(e.date, t)) / 21);
  }
  return [...m.values()].sort((a, b) => b.score - a.score).slice(0, max).map(r => r.e);
}
// "eggs" also finds Egg, "blueberry" finds Blueberries, "tomatoes" finds Tomato.
const oneOf = w => w.length < 4 ? w : w.replace(/ies$|oes$|berry$/, m => ({ ies: '', oes: 'o', berry: 'berr' })[m]).replace(/([^s])s$/, '$1');
// Every typed word must start a word in the name. The user's own foods come first, then everyday foods, then short names.
function searchFoods(q, max = 40) {
  const words = plain(q).replace(/[^a-z0-9%]+/g, ' ').trim().split(' ').filter(Boolean).map(oneOf); if (!words.length) return [];
  const used = new Set(S.log.slice(-600).map(e => e.key)), hits = [];
  const score = (find, name, base) => { let s = base; if (find.startsWith(' ' + words.join(' '))) s -= 8; if (find.trim() === words.join(' ')) s -= 60; return s; };
  for (const f of S.foods) { const find = ' ' + plain(f.name).replace(/[^a-z0-9%]+/g, ' '); if (words.every(w => find.includes(' ' + w))) hits.push({ key: 'c:' + f.id, name: f.name, s: score(find, f.name, -200) + f.name.length / 4 }); }
  for (const f of foodsAll()) if (words.every(w => f.find.includes(' ' + w))) hits.push({ key: f.key, name: f.name, s: score(f.find, f.name, (f.common ? f.i / 10 - 110 : f.name.length / 4) - (used.has(f.key) ? 60 : 0)) });
  return hits.sort((a, b) => a.s - b.s).slice(0, max);
}
