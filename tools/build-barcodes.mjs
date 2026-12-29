// Makes barcodes/0.txt to 63.txt, the product list that ships with the app, from the Open Food Facts export (Open Database License).
//   curl -O https://openfoodfacts-ds.s3.eu-west-3.amazonaws.com/en.openfoodfacts.org.products.csv.gz     (about 1.6 GB)
//   node tools/build-barcodes.mjs en.openfoodfacts.org.products.csv.gz
// Products sold in the United States that someone scanned in the last year.
// Reading serving sizes and spotting wrong numbers is the app's own code (js/barcodes.js), so both always agree.
// After a new list, change BARS in sw.js, or phones keep the old one.
import fs from 'node:fs'; import vm from 'node:vm'; import zlib from 'node:zlib'; import readline from 'node:readline';
const src = f => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8'), cut = (s, re) => s.match(re)[0];
const core = src('core.js'), foods = src('foods.js'), ctx = vm.createContext({});
vm.runInContext([cut(core, /const own = .*/), cut(core, /const NUTS = .*/), cut(foods, /const plain = .*/), cut(foods, /const r2 = .*/), cut(foods, /const OZ = .*/), src('barcodes.js'), 'globalThis.X = { cleanCode, readProduct, LIST_PARTS };'].join('\n'), ctx);
const { cleanCode, readProduct, LIST_PARTS } = ctx.X, num = s => s === '' || s == null ? null : +s, short = v => v == null ? '' : String(+(+v).toPrecision(4)), clean = s => s.replace(/[\t\r\n]+/g, ' ').trim();
const best = new Map(), count = { all: 0, size: 0, numbers: 0 }; let col = null;
for await (const line of readline.createInterface({ input: fs.createReadStream(process.argv[2]).pipe(zlib.createGunzip()), crlfDelay: Infinity })) {
  const c = line.split('\t'); if (!col) { col = Object.fromEntries(c.map((n, i) => [n, i])); continue; }
  const g = k => c[col[k]] ?? '', scans = +g('unique_scans_n') || 0; if (scans < 1 || !/united-states/.test(g('countries_tags'))) continue;
  const code = cleanCode(g('code')); if (!code || (best.has(code) && best.get(code).scans >= scans)) continue; const na = num(g('sodium_100g'));
  const p = readProduct({ code, name: clean(g('product_name')), brand: clean(g('brands')), serving: g('serving_size'), grams: num(g('serving_quantity')), kj: num(g('energy-kj_100g')) ?? num(g('energy_100g')), n: [...['energy-kcal', 'proteins', 'carbohydrates', 'fat', 'fiber', 'sugars', 'saturated-fat'].map(k => num(g(k + '_100g'))), na == null ? null : na * 1000] });
  if (p) best.set(code, { p, scans });
}
const parts = Array.from({ length: LIST_PARTS }, () => []);
for (const [code, { p }] of [...best].sort((a, b) => a[0] < b[0] ? -1 : 1)) {
  count.all++; if (p.check) count[p.check]++;
  parts[Number(BigInt(code) % BigInt(LIST_PARTS))].push([code, p.name, p.unitName === 'serving' ? '' : p.unitName, p.gramsPerUnit, p.defaultUnits === 1 ? '' : p.defaultUnits, p.check[0] || '', ...p.per100g.map(short)].join('\t').replace(/\t+$/, ''));
}
const dir = new URL('../barcodes/', import.meta.url); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
let raw = 0, gz = 0; parts.forEach((l, i) => { const t = l.join('\n') + '\n'; raw += Buffer.byteLength(t); gz += zlib.gzipSync(t).length; fs.writeFileSync(new URL(i + '.txt', dir), t); });
console.log(count, `${(raw / 1e6).toFixed(1)} MB, ${(gz / 1e6).toFixed(1)} MB to download`);
