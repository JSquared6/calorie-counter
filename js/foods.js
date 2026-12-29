/* Foods: the built-in list (foods-data.js), the user's own foods and saved meals, search, portions and sums. */
'use strict';

let FOODS = null;   // parsed on first use, so opening the app never waits for it
const BY_ID = new Map();
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '');
const wordsOf = s => plain(s).replace(/[^a-z0-9%]+/g, ' ').trim();
// What a search looks at: the words of the name, and the other names people use for it ("coke" for cola).
const findable = (name, also = '') => ({ find: ` ${wordsOf(name)} `, alt: also ? ` ${wordsOf(also)} ` : '', also });
function foodsAll() {
  if (FOODS) return FOODS;
  const cols = FOODS_TEXT.split('\t').map(c => c.split('\n'));   // the list is kept column by column
  FOODS = cols[0].map((_, i) => {
    const a = cols.map(c => c[i]), f = { key: 'u:' + a[0], name: a[1], n: a.slice(2, 10).map(x => x === '' ? null : +x), ports: a[10] || '', i, common: i < FOODS_COMMON, ...findable(a[1], a[11]) };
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
    const ports = f.ports ? f.ports.split('|').map(p => { const [label, g, q] = p.split('~'); return { label, ug: +g, ...(q ? { q: +q } : {}) }; }) : [];
    return { key, name: f.name, own: null, units: [...ports, { label: 'g', ug: 1 }, { label: 'oz', ug: OZ }].filter((u, i, l) => l.findIndex(x => x.label === u.label) === i), per: (q, u) => timesN(f.n, q * u.ug / 100) };
  }
  if (key.startsWith('b:')) { const r = barcodeOf(key.slice(2)); return r && foodFrom(r); }
  const o = key.startsWith('c:') && S.foods.find(x => x.id === key.slice(2)); if (!o) return null;
  const serv = { label: o.serving, ug: o.g };
  const units = [serv, ...(o.g ? [{ label: 'g', ug: 1 }, { label: 'oz', ug: OZ }].filter(u => u.label !== o.serving) : [])];
  return { key, name: o.name, own: o, units, per: (q, u) => timesN(o.n, u.label === o.serving || !o.g ? q : q * u.ug / o.g) };
}
// How much of a portion to start with: what people usually have ("6 pieces", "1.25 cups") where the list says so.
const startQty = u => u.q || (u.label === 'g' ? 100 : 1);
// "2 large", "150 g", "2 cups, chopped", "2 × 3 oz"
const COUNTED = /^((?:crab|egg|pizza|baby|breakfast|small|medium|large|peanut butter) )?(cup|slice|piece|can|container|bar|cookie|cake|patty|fillet|bagel|muffin|tortilla|date|stalk|ear|serving|bottle|packet|burger|burrito|glass|shot|scoop|doughnut|pancake|waffle|pita|fruit|cracker|thigh|drumstick|sandwich|nugget|stick|wing|tender|link|egg|olive|meatball|roll|marshmallow|tamale|pastry|square|pouch|jar|tub|pack|package|bag|box|carton|bowl|tray|biscuit|crisp|chip|gummy|capsule|tablet|cube|shell|wafer|wrap|pie|pretzel|sachet|ball|bun|meal|jug|taco|cupcake|brownie|nugget|stalk)\b/;
const amountText = (q, unit) => !unit ? '' : /^(\d|half)/.test(unit) ? (q === 1 ? unit : `${fmt(q, 2)} × ${unit}`) : `${fmt(q, 2)} ${q > 1 ? unit.replace(COUNTED, m => /(patty|pastry|gummy)$/.test(m) ? m.slice(0, -1) + 'ies' : /(glass|sandwich|pouch|box)$/.test(m) ? m + 'es' : m + 's') : unit}`;

/* ---------- the log ---------- */
const dayLog = d => S.log.filter(e => e.date === d);
const dayTotal = d => sumN(dayLog(d).map(e => e.n));
function logFood(date, meal, food, q, u, at = '') {
  const e = { id: uid(), date, at, meal, name: food.name, key: food.key, q, unit: u.label, ug: u.ug, n: food.per(q, u) }; if (!nutsFit(e.n)) return null;   // more than a reload keeps: the caller asks for the amount
  S.log.push(e); save(); return e;
}
function relog(e, date, meal, at = e.at) { const c = { ...e, id: uid(), date, at, meal, n: [...e.n] }; S.log.push(c); save(); return c; }

// A day as it was eaten: entries of one meal within half an hour of each other sit together, in order of time. Entries with
// no time sit where that meal usually falls, or last.
const USUAL_AT = { b: '08:00', l: '12:30', s: '15:30', n: '18:30', '': '23:59' };
function dayGroups(d) {
  const out = [], when = e => minsOf(e.at || USUAL_AT[e.meal]);
  for (const e of dayLog(d).map((e, i) => [when(e), i, e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2])) {
    const g = out.findLast(g => g.meal === e.meal && !g.at === !e.at && when(e) - g.from <= 30); if (g) g.list.push(e); else out.push({ meal: e.meal, at: e.at, from: when(e), list: [e] });
  }
  return out;
}

const groupName = g => [fmtAt(g.at), MEALS[g.meal]].filter(Boolean).join(', ') || 'No time set';
// Favorites, as food keys: saved meals, and any food with a star. The ones used last come first.
function favorites() { const used = new Map(); S.log.forEach((e, i) => { if (e.key) used.set(e.key, i); }); return [...new Set([...S.foods.filter(f => f.kind === 'meal').map(f => 'c:' + f.id), ...S.favs])].filter(foodOf).map((k, i) => [used.get(k) ?? -1, i, k]).sort((a, b) => b[0] - a[0] || b[1] - a[1]).map(x => x[2]); }
const isMeal = f => !!f.own && f.own.kind === 'meal', isFav = key => S.favs.includes(key);
const setFav = (key, on) => { S.favs = S.favs.filter(k => k !== key); if (on) S.favs.push(key); save(); };
// The amount to start with: the last one used, or the usual portion.
function usualAmount(f, last = S.log.findLast(e => e.key === f.key)) { const u = last && last.unit ? { label: last.unit, ug: last.ug } : f.units[0]; return { u, q: last && last.unit ? last.q : startQty(u) }; }

// What this person usually eats: frequent and recent foods, with the last amount they used. Foods eaten at this
// meal before count three times as much, so breakfast opens with breakfast.
function usualFoods(meal, max = 25) {
  const from = addDays(today(), -90), t = today(), m = new Map();
  for (const e of S.log) {
    if (e.date < from || (!e.key && e.name === 'Quick calories')) continue;   // a bare number says nothing about what it was
    const k = e.key || 'q:' + e.name + e.n[0]; let r = m.get(k); if (!r) m.set(k, r = { e, score: 0 });
    if (e.date >= r.e.date) r.e = e;
    r.score += (meal && e.meal === meal ? 3 : 1) * Math.exp(-Math.max(0, dayGap(e.date, t)) / 21);
  }
  return [...m.values()].sort((a, b) => b.score - a.score).slice(0, max).map(r => r.e);
}
/* ---------- search: forgiving about plurals, word order, everyday names and typos ---------- */
// "eggs" also finds Egg, "blueberry" finds Blueberries, "tomatoes" finds Tomato.
const oneOf = w => w.length < 4 ? w : w.replace(/rries$|oes?$|berry$/, m => ({ rries: 'rr', oes: 'o', oe: 'o', berry: 'berr' })[m]).replace(/([^s])s$/, '$1');
const ENDS = /^(y|ies|s|es)? /;   // what may follow for the word to count as whole
const SMALL = new Set('a an and the of with in on or for from n w my some'.split(' '));
// Other words for the same thing. The food list writes American English in full.
const SAME = Object.fromEntries(`yoghurt:yogurt|prawn:shrimp|aubergine:eggplant|courgette:zucchini|coke:cola|pepsi:cola|soda:cola,soft drink|mince:ground|minced:ground|catsup:ketchup|donut:doughnut|doughnut:donut|chilli:chili|omelette:omelet|lasagne:lasagna|veggie:vegetable|veg:vegetable|crisp:potato chip|coriander:cilantro|rocket:arugula|beetroot:beet|swede:rutabaga|garbanzo:chickpea|chickpea:garbanzo|porridge:oatmeal|capsicum:pepper|decaf:decaffeinated|wholemeal:whole wheat|wholegrain:whole grain|bbq:barbecue|choc:chocolate|mayo:mayonnaise|parm:parmesan|mozz:mozzarella|avo:avocado|pb:peanut butter|burger:hamburger,cheeseburger|hamburger:burger|skimmed:skim|semi:reduced|fatfree:fat free|lowfat:low fat|nonfat:skim,fat free|fiber:fibre|sub:submarine|fry:fries|grilled:broiled,roasted,cooked|baked:roasted,cooked|roasted:roast,cooked|boiled:cooked|steamed:cooked|fried:fry,fast food|homemade:home recipe|takeout:restaurant,fast food|takeaway:restaurant,fast food|icecream:ice cream|scallion:spring onion|maize:corn|filet:fillet|wrap:tortilla|smoothy:smoothie|kebob:kebab|wiener:frankfurter|hotdog:hot dog`.split('|').map(l => { const [k, v] = l.split(':'); return [k, v.split(',').map(x => x.split(' ').map(oneOf))]; }));
// "2 eggs", "100 g chicken", "a cup of rice": the amount comes later, on its own screen
const AMOUNT = /^(?:(?:\d+(?:[.,]\d+)?|\d\/\d|an?|one|two|three|half)\s+(?:(?:cups?|slices?|bowls?|glass(?:es)?|pieces?|oz|ounces?|g|grams?|tbsp|tsp|cans?|bottles?|servings?)\s+)?(?:of\s+)?|(?:cups?|slices?|bowls?|glass(?:es)?|pieces?|cans?|bottles?|handfuls?)\s+of\s+)([a-z].*)$/i;
const CHAIN = /burger king|mcdonald|wendy|taco bell|kfc|kentucky|popeye|domino|pizza hut|papa john|little caesar|subway|arby|applebee|denny|friday|cracker barrel|olive garden|on the border|carrabba|chick fil|jack in the box|hardee|digiorno|restaurant/;
let VOCAB = null;   // every word in the built-in list → how much it matters (everyday foods count most)
function vocab() { if (!VOCAB) { VOCAB = new Map(); for (const f of foodsAll()) for (const w of (f.find + f.alt).split(' ')) if (w) VOCAB.set(w, (VOCAB.get(w) || 0) + (f.common ? 20 : 1)); } return VOCAB; }
// How many slips (a letter missing, extra, wrong, or two swapped) turn a into b. Stops counting past max.
function slips(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2 = [], p1 = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) { let v = Math.min(p1[j] + 1, row[j - 1] + 1, p1[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); row.push(v); low = Math.min(low, v); }
    if (low > max) return max + 1; p2 = p1; p1 = row;
  }
  return p1[b.length];
}
// The likeliest words someone meant: the fewest slips, the same first letter, then the commonest word.
function meant(w, extra) {
  if (w.length < 4 || /\d/.test(w)) return []; const max = w.length > 6 ? 2 : 1, l = [];
  const look = (v, n) => { if (v.length < 3 || v === w) return; let d = slips(w, v, max); if (d > max && w.length > 4 && v.length > w.length) d = slips(w, v.slice(0, w.length), 1) + 0.5; if (d <= max) l.push([d + (v[0] === w[0] ? 0 : 0.7), n, v]); };
  for (const [v, n] of vocab()) look(v, n); for (const v of extra) look(v, 40);
  l.sort((a, b) => a[0] - b[0] || b[1] - a[1]); return l.filter(x => x[0] <= l[0][0] + 0.2).slice(0, 5).map(x => oneOf(x[2]));
}
// How well one word (already without its plural) fits a food: 0 is a whole word at the front of its name, null is not at all.
// part: what it costs to be only the start of a longer word.
function fit(f, w, part = 6) {
  let best = null, at = f.find.indexOf(' ' + w);
  while (at >= 0) { const c = (ENDS.test(f.find.slice(at + 1 + w.length, at + 6 + w.length)) ? 0 : part) + Math.min(6, at / 6); if (best == null || c < best) best = c; at = f.find.indexOf(' ' + w, at + 1); }
  if (f.alt && (best == null || best > 14)) { at = f.alt.indexOf(' ' + w); if (at >= 0) { const c = 14 + (ENDS.test(f.alt.slice(at + 1 + w.length, at + 6 + w.length)) ? 0 : part); if (best == null || c < best) best = c; } }
  return best;
}
const key1 = s => s.split(' ').filter(w => !SMALL.has(w)).map(oneOf).join(' ');   // for comparing whole names: "Mac & cheese" and "mac and cheese"
/* The user's own foods come first, then everyday foods, then the long tail. Every word has to fit, itself or as another
   word for the same thing. If nothing does, words are tried as typos; if still nothing, the foods that fit most of the
   words come back with .near set, so the screen can say these are only close. */
function searchFoods(q, max = 40) {
  const typed = wordsOf(q.trim().replace(AMOUNT, '$1')).split(' ').filter(Boolean); if (!typed.length) return [];
  const big = typed.filter(w => !SMALL.has(w)), words = (big.length ? big : typed).slice(0, 12), used = new Set(S.log.slice(-600).map(e => e.key)), chain = CHAIN.test(words.join(' '));
  const mine = S.foods.map(f => ({ key: 'c:' + f.id, name: f.name, own: true, ...findable(f.name) })).concat(S.barcodes.map(b => ({ key: 'b:' + b.code, name: b.name, own: true, ...findable(b.name) }))), all = [...mine, ...foodsAll()], known = vocab(), mineWords = new Set(mine.flatMap(f => f.find.split(' ')).filter(Boolean));
  const begins = w => { for (const v of known.keys()) if (v.startsWith(w)) return true; for (const v of mineWords) if (v.startsWith(w)) return true; return false; };
  const parts = new Map(), whole = t => { if (!parts.has(t)) parts.set(t, ['', 's', 'es', 'y', 'ies'].some(e => known.has(t + e)) ? 16 : 6); return parts.get(t); };   // "ham" is a word, so it rarely means hamburger
  // each typed word → [{ ts: words that must all fit, c: cost }]
  const ways = (w, guess) => {
    const one = oneOf(w), l = [{ ts: [one], c: 0 }]; if (/[^r]ies$/.test(w)) l.push({ ts: [w.replace(/ies$/, 'y')], c: 0 }); for (const ts of (own(SAME, w) ? SAME[w] : own(SAME, one) ? SAME[one] : [])) l.push({ ts, c: 4 });
    if (guess || !begins(one)) { for (let i = 3; i <= w.length - 3; i++) if (known.has(w.slice(0, i)) && known.has(w.slice(i))) l.push({ ts: [oneOf(w.slice(0, i)), oneOf(w.slice(i))], c: 3 }); if (!known.has(w)) for (const m of meant(w, mineWords)) l.push({ ts: [m], c: 9 }); }
    return l;
  };
  const rate = f => (f.own ? -200 : f.common ? f.i / 60 - 45 : 0) - (used.has(f.key) ? 25 : 0) + f.name.length / 8 + (!chain && !f.common && CHAIN.test(f.find) ? 12 : 0) + sameName(f);
  // the name as typed, and with its typos put right
  const asKeys = new Set([key1(words.join(' ')), words.map(w => begins(oneOf(w)) ? oneOf(w) : meant(w, mineWords)[0] || w).join(' ')]);
  const sameName = f => { if (asKeys.has(key1(f.find.trim()))) return -40; if (f.also && f.also.split(';').some(a => asKeys.has(key1(wordsOf(a))))) return -50; return f.find.startsWith(` ${words.join(' ')} `) ? -8 : 0; };
  const cost = (f, way) => { let best = null; for (const { ts, c } of way) { let s = c; for (const t of ts) { const x = fit(f, t, whole(t)); if (x == null) { s = null; break; } s += x; } if (s != null && (best == null || s < best)) best = s; } return best; };
  const run = plan => { const hits = []; for (const f of all) { let s = 0; for (const way of plan) { const x = cost(f, way); if (x == null) { s = null; break; } s += x; } if (s != null) hits.push({ key: f.key, name: f.name, s: s + rate(f) }); } return hits; };
  const joined = words.slice(1).map((w, i) => [...words.slice(0, i), words[i] + w, ...words.slice(i + 2)]).filter((l, i) => known.has(words[i] + words[i + 1]) || known.has(oneOf(words[i] + words[i + 1])));   // "cheese burger"
  const sort = l => { const m = new Map(); for (const h of l) if (!m.has(h.key) || h.s < m.get(h.key).s) m.set(h.key, h); return [...m.values()].sort((a, b) => a.s - b.s).slice(0, max); };
  let hits = [words, ...joined].flatMap(l => run(l.map(w => ways(w)))); if (hits.length > 2) return sort(hits);
  const plan = words.map(w => ways(w, true)); hits = hits.concat(run(plan).map(h => ({ ...h, s: h.s + (hits.length ? 200 : 5) }))); if (hits.length || words.length < 2) return sort(hits);
  // only some of the words: rare words say more than common ones, and at least half the meaning has to be there
  const n = plan.map(way => all.reduce((k, f) => k + (cost(f, way) != null), 0)), worth = n.map(k => k ? Math.sqrt(Math.log(all.length / k)) : 0), total = worth.reduce((a, b) => a + b, 0); if (!total) return [];
  for (const f of all) { let got = 0, s = 0; plan.forEach((way, i) => { const x = cost(f, way); if (x != null) { got += words[i].length > 2 ? worth[i] : 0; s += x; } }); if (got > total * 0.36) hits.push({ key: f.key, name: f.name, s: s + rate(f) + (1 - got / total) * 220 }); }
  hits = sort(hits).slice(0, 12); hits.near = true; return hits;
}
