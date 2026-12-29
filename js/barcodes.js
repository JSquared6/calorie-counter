/* Barcodes: the user's own products (S.barcodes, kept in the custom_barcodes store), the list that ships with the app
   (barcodes/), and the checks that catch a missing serving size or numbers that can't be right. Nothing here asks the internet. */
'use strict';

const OFF_CREDIT = 'Product data from <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a>, under the Open Database License.';   // check:allow (a plain link)

// Digits only, with a valid check digit. 12-digit UPC-A and its 13-digit form with a leading 0 are one product.
// UPC-E is the short code on cans: six digits that stand for a full UPC-A, so it is written out in full first.
const okCheck = t => { const d = t.split('').map(Number), chk = d.pop(), s = d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0); return (10 - s % 10) % 10 === chk; };
function fromUpcE(t) { if (!/^[01]\d{7}$/.test(t)) return ''; const [n, a, b, c, d, e, f, k] = t; return n + (f < '3' ? a + b + f + '0000' + c + d + e : f === '3' ? a + b + c + '00000' + d + e : f === '4' ? a + b + c + d + '00000' + e : a + b + c + d + e + '0000' + f) + k; }
function cleanCode(t, format = '') {
  t = String(t).replace(/\D/g, ''); const short = t.length === 8 && (/upc.?e/i.test(format) || !okCheck(t)) ? fromUpcE(t) : ''; if (short) t = short;
  if (![8, 12, 13, 14].includes(t.length) || !okCheck(t)) return ''; return t.length === 12 ? '0' + t : t.length === 14 && t[0] === '0' ? t.slice(1) : t;
}

/* ---------- serving sizes, as people and Open Food Facts write them ---------- */
const FLOZ = 29.5735, UNIT_CHIPS = ['serving', 'bottle', 'can', 'bar', 'scoop', 'slice', 'piece', 'packet'];
// The kinds of thing a serving is counted in, and other spellings for them.
const UNIT_WORDS = 'bottle can bar scoop slice piece cookie cracker chip pouch packet pack package bag container bowl stick egg tortilla bun bagel muffin link roll sandwich patty burger burrito waffle pancake pizza cake tray box carton meal wrap pretzel olive meatball ball square biscuit crisp gummy capsule tablet jar cube shell stalk fillet nugget wafer bagel pie pastry taco doughnut cupcake brownie jug tub sachet cup tbsp tsp'.split(' ');
const UNIT_ALSO = { tablespoon: 'tbsp', tbs: 'tbsp', thsp: 'tbsp', tbsps: 'tbsp', teaspoon: 'tsp', tsps: 'tsp', pc: 'piece', pcs: 'piece', plece: 'piece', pleces: 'piece', cups: 'cup', patties: 'patty', pastries: 'pastry', gummies: 'gummy', pouches: 'pouch', boxes: 'box', sandwiches: 'sandwich', donut: 'doughnut', donuts: 'doughnut', pkg: 'package', envelope: 'packet' };
const unitWord = w => { w = own(UNIT_ALSO, w) ? UNIT_ALSO[w] : w; return UNIT_WORDS.includes(w) ? w : UNIT_WORDS.includes(w.replace(/s$/, '')) ? w.replace(/s$/, '') : ''; };
// "500 ml", "16.9 fl oz", "1.1 oz", "32" → grams, or null. A millilitre counts as a gram, as labels and Open Food Facts do.
function readWeight(text, bare = false) {
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|g|gr|grm|grams?|ml|mlt|cl|l|litres?|liters?|fl\.? ?oz|fluid ounces?|oza|oz|onz|ounces?|lbs?)?(?![a-z])/i, t = String(text ?? '').toLowerCase();
  for (let rest = t, x; (x = m.exec(rest)); rest = rest.slice(x.index + x[0].length)) {
    const v = +x[1].replace(',', '.'), u = x[2] || ''; if (!u && !(bare && rest.trim() === x[0].trim())) continue;
    const k = !u || /^(g|gr|grm|gram|grams|ml|mlt)$/.test(u) ? 1 : u === 'kg' || /^l/.test(u) && !/^lb/.test(u) ? 1000 : u === 'cl' ? 10 : /^fl|^oza/.test(u) ? FLOZ : /^lb/.test(u) ? 453.6 : OZ; return v > 0 ? Math.round(v * k * 10) / 10 : null;
  }
  return null;
}
const FRACTIONS = [[.25, '1/4'], [.33, '1/3'], [.5, '1/2'], [.67, '2/3'], [.75, '3/4'], [.13, '1/8']];
// "2 scoops (36 g)" → a scoop of 18 g, usually 2. "1 bottle (500 ml)" → a bottle of 500 g. "0.25 cup (45 g)" → "1/4 cup" of 45 g.
// known: the weight, when the source gives it on its own. null when there is no weight at all, or only the "100 g" a form fills in.
function servingOf(text, known) {
  const t = String(text ?? '').toLowerCase().replace(/["#]/g, ' ').replace(/\s+/g, ' ').trim(), inside = /\(([^()]*)\)/.exec(t), g = known >= 0.1 && known <= 5000 ? known : readWeight(inside ? inside[1] : '') || readWeight(t);
  if (!(g >= 0.1 && g <= 5000) || (Math.abs(g - 100) < .01 && /^(100(\.0+)?) ?(g|ml|gr|grams?)?$|^$/.test(t))) return null;
  const plainUnit = { unitName: 'serving', gramsPerUnit: r2(g), defaultUnits: 1 };
  for (const part of [t.split('(')[0], inside ? inside[1] : '']) {
    const m = /^(\d+(?:[.,]\d+)?|\d+ ?\/ ?\d+)? ?([a-z][a-z .,-]*)$/.exec(part.trim()); if (!m) continue;
    const word = m[2].split(/[ .,-]+/).map(unitWord).find(Boolean); if (!word) continue;
    const [a, b] = (m[1] || '1').replace(',', '.').split('/').map(Number), n = b ? a / b : a; if (!(n > 0 && n <= 100 && g / n >= 0.05)) return plainUnit;
    if (n % 1 === 0) return { unitName: word, gramsPerUnit: Math.round(g / n * 1e3) / 1e3, defaultUnits: n };
    const f = FRACTIONS.find(x => Math.abs(x[0] - n) < .012); return { unitName: `${f ? f[1] : r2(n)} ${word}`, gramsPerUnit: r2(g), defaultUnits: 1 };
  }
  return plainUnit;
}

/* ---------- what a source says about a product, checked before anyone sees it ---------- */
const r4 = v => v == null ? null : Math.round(v * 1e4) / 1e4, energyOf = n => (n[1] || 0) * 4 + (n[2] || 0) * 4 + (n[3] || 0) * 9;
// People often type a label's numbers, which are for one serving, as if they were for 100 g. The site's kilojoules then
// disagree with its calories by just that much. When they do, the calories are the label's, and so is each other number
// that adds up with them. Sodium is entered on its own there, so it stays. Returns the real numbers per 100 g, or null.
function perServing(n, kj, g) {
  if (!n[0] || !(kj > 0) || (g > 67 && g < 150) || Math.abs(kj / n[0] - 1) < .03) return null;   // the last: calories typed into the kilojoules box
  const off = Math.log(kj / 4.184 / n[0]), want = Math.log(100 / g); if (Math.abs(off) < .3 || Math.abs(off - want) > .3) return null;
  const sum = energyOf(n), same = !sum || Math.abs(Math.log(sum / n[0])) <= Math.abs(Math.log(sum / (kj / 4.184)));
  return n.map((v, i) => v != null && (i === 0 || (same && i < 7)) ? v * 100 / g : v);
}
// True when the calories can't come from the protein, carbs and fat beside them, or there is more in it than its own weight.
function wontAddUp(n) {
  const sum = energyOf(n), fibre = (n[4] || 0) * 2; if ((n[1] || 0) + (n[2] || 0) + (n[3] || 0) > 105) return true;
  if (n[1] == null || n[2] == null || n[3] == null) return false; const lo = Math.min(sum - fibre, n[0]), hi = Math.max(sum, n[0]);
  return hi - lo > Math.max(30, hi * .3) && !(n[0] < sum && n[0] >= sum - fibre);
}
/* p: { code, name, brand, serving, grams, n: per 100 g, kj }. Returns a record shaped like the ones in S.barcodes, or null without
   a name and believable calories. check: 'size' when the source has no serving size, 'numbers' when they can't all be right:
   the logger then asks for the one number that settles it, the calories on the label. */
function readProduct(p) {
  const n = NUTS.map((_, i) => typeof p.n[i] === 'number' && isFinite(p.n[i]) && p.n[i] >= 0 ? p.n[i] : null); if (n[0] == null && p.kj > 0) n[0] = p.kj / 4.184;
  if (n[0] == null || n[0] > 950 || n.slice(1, 7).some(v => v != null && v > 101)) return null; if (n[7] > 10000) n[7] = null;   // over 10 g of sodium in 100 g is a milligram/gram mix-up, common there: better unknown than wrong
  const title = String(p.name || '').replace(/\s+/g, ' ').trim(), brand = String(p.brand || '').split(',')[0].trim(); if (!title && !brand) return null;
  const calm = s => /[a-z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s(/&-])([a-z])/g, (m, a, b) => a + b.toUpperCase());   // "SWEET TEA" is a data entry habit, not a name
  const name = (title && brand && !plain(title).includes(plain(brand)) ? `${calm(title)}, ${calm(brand)}` : calm(title || brand)).slice(0, 120), s = servingOf(p.serving, p.grams), fixed = s && perServing(n, p.kj, s.gramsPerUnit * s.defaultUnits), per = (fixed || n).map(r4);
  return { code: p.code, name, ...(s || { unitName: 'serving', gramsPerUnit: 100, defaultUnits: 1 }), per100g: per, src: 'off', check: per[0] < 3 ? '' : !s ? 'size' : wontAddUp(per) || per[0] * s.gramsPerUnit * s.defaultUnits / 100 > 1500 ? 'numbers' : '' };
}
// The label's calories for one unit settle it. With no serving size, they give the size: 140 of 28 per 100 g is a 500 g bottle.
// With one, the numbers were typed for a serving instead of 100 g, or the calories alone are wrong, or the recipe has changed.
function fromLabel(rec, kcal, unitName = rec.unitName) {
  const k = rec.per100g[0], g = rec.gramsPerUnit; if (!(kcal > 0) || !(k > 0)) return null;
  if (rec.check === 'size') { const size = Math.round(kcal / k * 1000) / 10; return size >= 0.5 && size <= 5000 ? { ...rec, unitName, gramsPerUnit: size, defaultUnits: 1, check: '' } : null; }
  const want = kcal * 100 / g, typed = Math.abs(kcal / k - 1) < .04, sum = energyOf(rec.per100g), only = !typed && sum > 0 && Math.abs(sum / want - 1) < .15;
  const per = rec.per100g.map((v, i) => v == null ? null : i === 0 ? want : only || i === 7 ? v : v * want / k).map(r4); return nutsFit(per) ? { ...rec, unitName, per100g: per, check: '' } : null;
}

/* ---------- the user's own products ---------- */
const barcodeOf = code => S.barcodes.find(b => b.code === code) || null;
function saveBarcode(rec) { const i = S.barcodes.findIndex(b => b.code === rec.code); S.barcodes = i < 0 ? [...S.barcodes, rec] : S.barcodes.map((b, j) => j === i ? rec : b); save(); }
// A record as something to log: its own unit, grams and ounces.
const foodFrom = rec => ({ key: 'b:' + rec.code, name: rec.name, own: rec, rec, units: [{ label: rec.unitName, ug: rec.gramsPerUnit, q: rec.defaultUnits }, { label: 'g', ug: 1 }, { label: 'oz', ug: OZ }], per: (q, u) => timesN(rec.per100g, q * u.ug / 100) });

/* ---------- the list that ships with the app: LIST_PARTS small files, so a scan reads one of them ---------- */
const LIST_PARTS = 64, listFile = code => `barcodes/${Number(BigInt(code) % BigInt(LIST_PARTS))}.txt`;
// One line of a file: code, name, unit, grams per unit, usual units, check, then the eight numbers per 100 g.
function readLine(code, line) {
  const [, name, unitName, g, d, check, ...n] = line.split('\t'); return { code, name, unitName: unitName || 'serving', gramsPerUnit: +g || 100, defaultUnits: +d || 1, per100g: NUTS.map((_, i) => n[i] ? +n[i] : n[i] === '0' ? 0 : null), src: 'off', check: { s: 'size', n: 'numbers' }[check] || '' };
}
// The product, null when the list doesn't have it, or undefined when the file couldn't be read (the first download didn't finish).
async function findProduct(code) {
  try { const r = await fetch(listFile(code)); if (!r.ok) return undefined; const t = '\n' + await r.text(), i = t.indexOf(`\n${code}\t`); if (i < 0) return null; const end = t.indexOf('\n', i + 1); return readLine(code, t.slice(i + 1, end < 0 ? undefined : end)); } catch (e) { return undefined; }
}
