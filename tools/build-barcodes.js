// Makes barcodes/0.txt to 63.txt, the product list that ships with the app, from the Open Food Facts export (Open Database
// License). It keeps products sold in the United States that someone scanned in the last year.
//
//   curl -O https://openfoodfacts-ds.s3.eu-west-3.amazonaws.com/en.openfoodfacts.org.products.csv.gz     (about 1.6 GB)
//   node tools/build-barcodes.js en.openfoodfacts.org.products.csv.gz
//
// After making a new list, change the name BARCODES in sw.js, or phones keep the old one.
//
// Reading serving sizes and spotting wrong numbers is the app's own code, so the list and a scan always agree. The app reads
// the files in js/domain/shipped-products.js.
import fs from 'node:fs';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { normalizeBarcode, PRODUCT_LIST_PARTS, productListPart } from '../js/core/barcode.js';
import { parseProduct } from '../js/core/product-facts.js';

/** @typedef {NonNullable<ReturnType<typeof parseProduct>>} ListProduct */

const OUTPUT = new URL('../barcodes/', import.meta.url);
const COUNTRY = 'united-states';
const SIGNIFICANT_DIGITS = 4;
const MILLIGRAMS_PER_GRAM = 1000;
const BYTES_PER_MEGABYTE = 1e6;

/** The export's names for the nutrients, in the order of `NUTRIENTS` in js/core/nutrients.js. Sodium comes last, in grams. */
const NUTRIENTS_BEFORE_SODIUM = [
  'energy-kcal',
  'proteins',
  'carbohydrates',
  'fat',
  'fiber',
  'sugars',
  'saturated-fat',
];

/**
 * The number in a cell, or null when it is empty.
 * @param {string} text
 */
const toNumber = (text) => (text ? Number(text) : null);
/**
 * A text without tabs and line breaks, which would break the list's own lines.
 * @param {string} text
 */
const toOneLine = (text) => text.replace(/[\t\r\n]+/g, ' ').trim();

/**
 * The rows of the export, each as a function that gives the text of a column.
 * @param {string} file
 * @returns {AsyncGenerator<(column: string) => string>}
 */
async function* rowsOf(file) {
  const input = fs.createReadStream(file).pipe(zlib.createGunzip());
  /** @type {Map<string, number> | null} */
  let columns = null;
  for await (const line of readline.createInterface({ input, crlfDelay: Infinity })) {
    const cells = line.split('\t');
    if (columns) yield (name) => cells[columns.get(name)] ?? '';
    else columns = new Map(cells.map((name, index) => [name, index]));
  }
}

/**
 * A row of the export, read by the app's own code. Null when its numbers can't be right.
 * @param {(column: string) => string} cell
 * @param {string} code
 */
function productOf(cell, code) {
  const sodiumGrams = toNumber(cell('sodium_100g'));
  return parseProduct({
    code,
    name: toOneLine(cell('product_name')),
    brand: toOneLine(cell('brands')),
    serving: cell('serving_size'),
    grams: toNumber(cell('serving_quantity')),
    kj: toNumber(cell('energy-kj_100g')) ?? toNumber(cell('energy_100g')),
    n: [
      ...NUTRIENTS_BEFORE_SODIUM.map((name) => toNumber(cell(`${name}_100g`))),
      sodiumGrams == null ? null : sodiumGrams * MILLIGRAMS_PER_GRAM,
    ],
  });
}

/**
 * The products to ship, by barcode. When a barcode is in the export twice, the one scanned most wins.
 * @param {string} file
 */
async function readProducts(file) {
  const best = new Map();
  for await (const cell of rowsOf(file)) {
    const scans = Number(cell('unique_scans_n')) || 0;
    if (scans < 1 || !cell('countries_tags').includes(COUNTRY)) continue;
    const code = normalizeBarcode(cell('code'));
    if (!code || best.get(code)?.scans >= scans) continue;
    const product = productOf(cell, code);
    if (product) best.set(code, { product, scans });
  }
  return [...best.values()].map(({ product }) => product);
}

/**
 * One line of the list. What the app assumes by itself is left empty, and empty cells at the end are left off.
 * @param {ListProduct} product
 */
function toLine(product) {
  /**
   * A number in as few characters as it needs, or nothing when it is unknown.
   * @param {number | null} value
   */
  const shortNumber = (value) =>
    value == null ? '' : String(Number(value.toPrecision(SIGNIFICANT_DIGITS)));
  return [
    product.code,
    product.name,
    product.unitName === 'serving' ? '' : product.unitName,
    product.gramsPerUnit,
    product.defaultUnits === 1 ? '' : product.defaultUnits,
    product.check[0] ?? '',
    ...product.per100g.map(shortNumber),
  ]
    .join('\t')
    .replace(/\t+$/, '');
}

/**
 * Writes the products to the files of `barcodes/`, each in the file its code belongs to.
 * @param {ListProduct[]} products
 */
function writeList(products) {
  /** The lines of each file. */
  const parts = Array.from({ length: PRODUCT_LIST_PARTS }, () => /** @type {string[]} */ ([]));
  const inOrder = products.toSorted((a, b) => (a.code < b.code ? -1 : 1));
  for (const product of inOrder) parts[productListPart(product.code)].push(toLine(product));

  fs.rmSync(OUTPUT, { recursive: true, force: true });
  fs.mkdirSync(OUTPUT);
  let size = 0;
  let downloadSize = 0;
  parts.forEach((lines, part) => {
    const text = lines.join('\n') + '\n';
    size += Buffer.byteLength(text);
    downloadSize += zlib.gzipSync(text).length;
    fs.writeFileSync(new URL(`${part}.txt`, OUTPUT), text);
  });
  return { size, downloadSize };
}

const [exportFile] = process.argv.slice(2);
if (!exportFile) {
  console.error('Usage: node tools/build-barcodes.js en.openfoodfacts.org.products.csv.gz');
  process.exit(1);
}
const products = await readProducts(exportFile);
const { size, downloadSize } = writeList(products);
/**
 * How many products came through the checks this way.
 * @param {string} check
 */
const countWith = (check) => products.filter((product) => product.check === check).length;
/**
 * A size in megabytes, with one decimal.
 * @param {number} bytes
 */
const megabytes = (bytes) => (bytes / BYTES_PER_MEGABYTE).toFixed(1);
console.log(
  `${products.length} products, ${countWith('size')} without a serving size, ` +
    `${countWith('numbers')} with numbers to check. ` +
    `${megabytes(size)} MB, ${megabytes(downloadSize)} MB to download.`,
);
