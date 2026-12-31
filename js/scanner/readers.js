/**
 * The three barcode readers. Each takes a picture, and all of them work without a connection.
 *
 * 1. The phone's own, in Android browsers that have it. It copes best with blur, glare and any angle, so it goes first.
 * 2. zxing (`vendor/`), which works everywhere.
 * 3. `workers/bent-barcode.js`, for a code that is bent round a can or a little blurred. It takes its time, so it works
 *    beside the page.
 * @module scanner/readers
 */
import { normalizeBarcode } from '../core/barcode.js';
import { within } from '../core/promises.js';
import { codeNearestMiddle, greyLevelsOf, pixelsOf } from './pictures.js';

/* ---------- 1: the phone's own ---------- */

const PHONE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
const PHONE_READER_TIMEOUT_MS = 3000;

/**
 * The phone’s own reader, once someone has asked for it.
 * @type {Promise<any> | null}
 */
export let phoneReaderPromise = null;

/** The phone's barcode reader, or null when it has none that reads product codes. */
export function phoneReader() {
  phoneReaderPromise ??= findPhoneReader();
  return phoneReaderPromise;
}

/** The phone's own barcode reader for the kinds of code on food, or null when it has none. */
async function findPhoneReader() {
  try {
    const { BarcodeDetector } = /** @type {any} */ (window);
    /** @type {string[]} */
    const supported = await BarcodeDetector.getSupportedFormats();
    const formats = supported.filter((format) => PHONE_FORMATS.includes(format));
    return formats.includes('ean_13') ? new BarcodeDetector({ formats }) : null;
  } catch {
    return null;
  }
}

/**
 * Reads a picture with the phone's own reader. Returns the digits, or `''`.
 * @param {HTMLCanvasElement} canvas
 */
export async function readWithPhone(canvas) {
  const reader = await phoneReader();
  if (!reader) return '';
  try {
    /** @type {{ rawValue: string, format: string, boundingBox: DOMRectReadOnly }[]} */
    const found = await within(reader.detect(canvas), PHONE_READER_TIMEOUT_MS);
    const codes = found.map(({ rawValue, format, boundingBox: box }) => ({
      code: normalizeBarcode(rawValue, format),
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
    }));
    return codeNearestMiddle(codes, canvas);
  } catch {
    phoneReaderPromise = Promise.resolve(null); // it doesn't work here, so don't try it again
    return '';
  }
}

/* ---------- 2: zxing ---------- */

const ZXING_SCRIPT = 'vendor/zxing-reader.js';
const ZXING_WASM = 'vendor/zxing_reader.wasm';
const ZXING_OPTIONS = {
  formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'],
  tryHarder: true,
  maxNumberOfSymbols: 8,
};

/** @type {Promise<any> | null} */
let zxingPromise = null;

/** Loads zxing on first use, because most visits never scan. */
export function loadZxing() {
  zxingPromise ??= addZxingScript().catch((error) => {
    zxingPromise = null; // the next scan tries again
    throw error;
  });
  return zxingPromise;
}

/** Loads the shipped reader's script. It is large, so only a scan asks for it. */
function addZxingScript() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = ZXING_SCRIPT;
    script.onload = () => {
      try {
        const { ZXingWASM } = /** @type {any} */ (window);
        /**
         * Tells the reader where its WebAssembly file is.
         * @param {string} file
         */
        const locateFile = (file) => (file.endsWith('.wasm') ? ZXING_WASM : file);
        ZXingWASM.prepareZXingModule({ overrides: { locateFile } });
        resolve(ZXingWASM);
      } catch (error) {
        reject(error);
      }
    };
    script.onerror = () => reject(new Error('The barcode reader did not load'));
    document.head.append(script);
  });
}

/**
 * Reads a picture with zxing. Returns the digits, or `''`.
 * @param {HTMLCanvasElement} canvas
 */
export async function readWithZxing(canvas) {
  const zxing = await loadZxing();
  /** @type {{ text: string, format: string, position: Record<'topLeft' | 'bottomRight', DOMPoint> }[]} */
  const found = await zxing.readBarcodes(pixelsOf(canvas), ZXING_OPTIONS);
  const codes = found.map(({ text, format, position: { topLeft, bottomRight } }) => ({
    code: normalizeBarcode(text, format),
    x: (topLeft.x + bottomRight.x) / 2,
    y: (topLeft.y + bottomRight.y) / 2,
  }));
  return codeNearestMiddle(codes, canvas);
}

/* ---------- 3: bent codes ---------- */

const BENT_READER_TIMEOUT_MS = 8000;
const BENT_READER_CRASHES_MAX = 3;

/**
 * @typedef {object} BentCode
 * What the reader for bent codes found.
 * @property {string} code
 * @property {boolean} sure false when a second look has to agree
 * @property {number} x
 * @property {number} y
 */

/** @type {Worker | null} */
let bentWorker = null;
let crashCount = 0;
let lastRequestId = 0;
/** Who waits for each answer. */
const waiting = new Map();

/** Starts the worker that reads bent codes, and hands each answer to whoever asked for it. */
function startBentWorker() {
  const worker = new Worker('js/workers/bent-barcode.js');
  worker.onmessage = ({ data }) => {
    waiting.get(data.id)?.(data.hit);
    waiting.delete(data.id);
  };
  worker.onerror = () => {
    crashCount++;
    worker.terminate();
    bentWorker = null;
    for (const answer of waiting.values()) answer(null);
    waiting.clear();
  };
  return worker;
}

/**
 * Reads a picture with the reader for bent codes.
 * @param {HTMLCanvasElement} canvas
 * @returns {Promise<BentCode | null>}
 */
export async function readBentCode(canvas) {
  if (crashCount >= BENT_READER_CRASHES_MAX) return null;
  const id = ++lastRequestId;
  try {
    bentWorker ??= startBentWorker();
    const grey = greyLevelsOf(canvas);
    const answer = new Promise((resolve) => {
      waiting.set(id, resolve);
      const { width: w, height: h } = canvas;
      bentWorker.postMessage({ id, grey, w, h }, [grey.buffer]);
    });
    return await within(answer, BENT_READER_TIMEOUT_MS);
  } catch {
    waiting.delete(id);
    return null;
  }
}
