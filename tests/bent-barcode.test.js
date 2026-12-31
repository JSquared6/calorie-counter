// The second barcode reader (js/workers/bent-barcode.js), on drawn pictures of what a phone sees: codes bent round a can,
// blurred, noisy, small, turned.
import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import vm from 'node:vm';
import { barsOf } from './barcode-bars.js';

const code = fs.readFileSync(new URL('../js/workers/bent-barcode.js', import.meta.url), 'utf8');
const readBentBarcode = new vm.Script(code + '\nreadBentBarcode').runInNewContext({ document: {} });

const SIDE = 600;
const BARS_HEIGHT = 45;

/** A plain generator (Park and Miller), as the pictures were drawn with it when the reader was tuned. */
const drawingRandom = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/**
 * Draws bars as a camera would see them. Sizes are in modules, the width of the thinnest bar.
 * @param {string} bars ones and zeros
 * @param {object} [look]
 * @param {number} [look.module] pixels in a module
 * @param {number} [look.degrees] how far it is turned
 * @param {number} [look.bend] how far the middle is pushed along, as on a can
 * @param {number} [look.blur]
 * @param {number} [look.noise] in grey levels
 * @param {number} [look.seed] of the noise
 */
function picture(
  bars,
  { module = 4, degrees = 0, bend = 0, blur = 0.4, noise = 12, seed = 7 } = {},
) {
  const grey = new Float32Array(SIDE * SIDE);
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const count = bars.length;
  const random = drawingRandom(seed);
  /** 1 where the code has a bar and 0 where it has a space. */
  const inkAt = (place) => Number(bars[Math.floor(place)] === '1');

  /** The ink at a place along the bars, blurred over its neighbours. */
  const blurredInk = (place) => {
    let ink = 0;
    let weights = 0;
    for (let step = -4; step <= 4; step++) {
      const weight = Math.exp((-step * step) / 4);
      ink += weight * inkAt(place + (step * blur) / 1.5);
      weights += weight;
    }
    return ink / weights;
  };

  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const right = x - SIDE / 2;
      const down = y - SIDE / 2;
      const along = (right * cos + down * sin) / module + count / 2;
      const across = Math.abs(-right * sin + down * cos) / module;
      const isOnCode = along > 0 && along < count;
      const push = isOnCode ? (bend * 4 * along * (count - along)) / count / count : 0;
      const ink = across < BARS_HEIGHT / 2 ? blurredInk(along - push) : 0;
      const grain = (random() + random() + random() - 1.5) * noise * 2;
      grey[y * SIDE + x] = 200 - ink * 150 + grain;
    }
  }
  return grey;
}

/** Draws bars and reads the picture. */
const read = (bars, look) => readBentBarcode(picture(bars, look), SIDE, SIDE);

const CODES = ['3017620422003', '0036000291452'];

describe('reading barcodes bent round a can', () => {
  test.each([
    ['flat', {}],
    ['bent by a whole bar', { bend: 1.1 }],
    ['bent the other way', { bend: -1.1 }],
    ['bent, sideways', { bend: 1, degrees: 90 }],
    ['bent, at a slant, upside down', { bend: 0.8, degrees: 215 }],
    ['small', { module: 2, blur: 0.2 }],
    ['blurred and noisy', { blur: 0.6, noise: 25, bend: 0.6 }],
  ])('%s', (name, look) => {
    for (const number of CODES) {
      const hit = read(barsOf(number), look);
      expect(hit?.code).toBe(number);
      expect(Math.hypot(hit.x - SIDE / 2, hit.y - SIDE / 2)).toBeLessThan(40);
    }
  });

  test('never makes a number up: noise, plain stripes, damaged codes and other kinds of barcode', () => {
    const random = drawingRandom(3);
    /** So many bars and spaces by chance. */
    const randomBars = (count) =>
      Array.from({ length: count }, () => (random() < 0.5 ? '1' : '0')).join('');
    /** The same code with a stretch of it replaced by chance. */
    const damaged = (bars) =>
      [...bars].map((bar, at) => (at > 30 && at < 40 ? randomBars(1) : bar)).join('');
    const kinds = [
      () => randomBars(95),
      () => `101${randomBars(89)}101`,
      () => '10'.repeat(47) + '1',
      () => damaged(barsOf(CODES[0])),
    ];
    const madeUp = [];
    for (let round = 0; round < 24; round++) {
      const hit = read(kinds[round % kinds.length](), {
        degrees: round * 23,
        bend: ((round % 5) - 2) * 0.5,
        seed: round + 1,
        noise: 5 + (round % 3) * 10,
      });
      if (hit && hit.code !== CODES[0]) madeUp.push([round, hit]);
    }
    expect(madeUp).toEqual([]);
  }, 120_000);
});
