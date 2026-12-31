/**
 * A barcode reader for what zxing loses: a code bent round a can, a little blurred, noisy or at an angle, as moving video
 * is. zxing measures the bars along single lines and expects them evenly spaced. This one:
 *
 * 1. finds where the bars are and which way they run (`findBarAreas`),
 * 2. averages the picture along the bars, which gives one clean line of darkness across them (`darknessAcross`),
 * 3. finds the places on that line where a code could start and end (`findPlaces`),
 * 4. matches every digit against what its bars look like at three amounts of blur (`readDigits`), and shifts, stretches and
 *    bends the place until it fits best (`improveFit`).
 *
 * EAN-13 and UPC-A only. It is pure arithmetic on a grey picture, without a library.
 *
 * It runs as a classic Worker, so the camera stays smooth, and shares nothing with the modules: `scanner/readers.js` sends
 * `{ id, grey, w, h }` and gets `{ id, hit }` back.
 *
 * Words used here: a **module** is the width of the thinnest bar. A code is 95 modules wide: a guard of 3 modules, six
 * digits of 7, a guard of 5 in the middle, six digits of 7, and a guard of 3. A **place** says where a code lies on a line.
 * @module workers/bent-barcode
 */
'use strict';

/* ---------- The barcode standard (EAN-13) ---------- */

const CODE_MODULES = 95;
const DIGIT_MODULES = 7;
const DIGITS_PER_HALF = 6;
/** Where the first digit of each half starts. */
const LEFT_HALF_START = 3;
const RIGHT_HALF_START = 50;
const CODE_MIDDLE = CODE_MODULES / 2;

/** The bars (1) and spaces (0) of the digits 0 to 9 in the left half. */
const LEFT_ODD = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];
/**
 * The pattern with bars for spaces, as the right half has them.
 * @param {string} bits
 */
const swapBarsAndSpaces = (bits) => [...bits].map((bit) => (bit === '1' ? '0' : '1')).join('');
const RIGHT = LEFT_ODD.map(swapBarsAndSpaces);
const LEFT_EVEN = RIGHT.map((bits) => [...bits].reverse().join(''));

/** The first digit has no bars of its own: it follows from which of the next six are odd (L) or even (G). */
const FIRST_DIGIT_PARITIES = [
  'LLLLLL',
  'LLGLGG',
  'LLGGLG',
  'LLGGGL',
  'LGLLGG',
  'LGGLLG',
  'LGGGLL',
  'LGLGLG',
  'LGLGGL',
  'LGGLGL',
];

/** The guards as [module, is it a bar], with the white margin on both sides. */
const END_GUARDS = [
  [-3, 0],
  [-2, 0],
  [-1, 0],
  [0, 1],
  [1, 0],
  [2, 1],
  [92, 1],
  [93, 0],
  [94, 1],
  [95, 0],
  [96, 0],
  [97, 0],
];
const MIDDLE_GUARD = [
  [45, 0],
  [46, 1],
  [47, 0],
  [48, 1],
  [49, 0],
];

/** In the sum that the last digit completes, the digits count once and three times in turn. */
const HEAVY_DIGIT = 3;

/**
 * The last digit makes this sum a multiple of ten.
 * @param {string} code
 */
function hasRightCheckDigit(code) {
  let sum = 0;
  for (let i = 0; i < code.length; i++) sum += Number(code[i]) * (i % 2 ? HEAVY_DIGIT : 1);
  return sum % 10 === 0;
}

/* ---------- What digits look like ---------- */

/** How blurred a picture can be, in modules. */
const BLURS = [0.25, 0.55, 0.85];
const SAMPLES_PER_MODULE = 3;
/** A digit is compared together with one module on either side. */
const COMPARED_MODULES = DIGIT_MODULES + 2;
const SAMPLE_COUNT = COMPARED_MODULES * SAMPLES_PER_MODULE;
/** Bars further away than this don't blur into a sample. */
const BLUR_REACH = 9;

/**
 * Brings samples to an average of 0 and a length of 1, so two sets can be compared whatever the light.
 * @param {Float32Array} samples changed in place
 */
function normalize(samples) {
  let average = 0;
  for (const sample of samples) average += sample;
  average /= samples.length;
  let squares = 0;
  for (let i = 0; i < samples.length; i++) {
    samples[i] -= average;
    squares += samples[i] * samples[i];
  }
  const length = Math.sqrt(squares) || 1;
  for (let i = 0; i < samples.length; i++) samples[i] /= length;
  return samples;
}

/**
 * What a digit looks like when blurred.
 * @param {string} before the two modules before it, which are the same for every digit in this half
 * @param {string} bits of the digit
 * @param {string} after the two modules after it
 * @param {number} blur in modules
 */
function blurredDigit(before, bits, after, blur) {
  const modules = before + bits + after;
  const spread = blur * SAMPLES_PER_MODULE;
  const start = (before.length - 1) * SAMPLES_PER_MODULE;
  const lastSample = modules.length * SAMPLES_PER_MODULE - 1;
  const samples = new Float32Array(SAMPLE_COUNT);
  for (let i = 0; i < samples.length; i++) {
    const center = start + i;
    let dark = 0;
    let total = 0;
    const from = Math.max(0, center - BLUR_REACH);
    const to = Math.min(lastSample, center + BLUR_REACH);
    for (let j = from; j <= to; j++) {
      const weight = Math.exp(-((j - center) ** 2) / (2 * spread * spread));
      total += weight;
      if (modules[Math.floor(j / SAMPLES_PER_MODULE)] === '1') dark += weight;
    }
    samples[i] = dark / total;
  }
  return normalize(samples);
}

/** @typedef {{ left: Float32Array[], right: Float32Array[] }} Templates what the digits of each half look like at one blur */

/** For each blur: ten odd and ten even digits for the left half, and ten for the right. */
const TEMPLATES = BLURS.map((blur) => ({
  left: [...LEFT_ODD, ...LEFT_EVEN].map((bits) => blurredDigit('01', bits, '00', blur)),
  right: RIGHT.map((bits) => blurredDigit('10', bits, '11', blur)),
}));

/* ---------- One line across the bars ---------- */

/**
 * @typedef {object} Place
 * Where a code lies on a line.
 * @property {number} start where the first bar begins, in pixels
 * @property {number} moduleWidth in pixels
 * @property {number} bend how far the middle is pushed along, in modules
 * @property {number} skew how far the quarters are pushed, in modules
 */

/**
 * Where a module really is on a bent code. The ends stay put, and the middle moves most.
 * @param {number} module 0 to 95
 * @param {number} bend how far the middle is pushed along, in modules
 * @param {number} skew how far the quarters are pushed, in modules
 */
function bentPosition(module, bend, skew) {
  const share =
    module > 0 && module < CODE_MODULES
      ? (module * (CODE_MODULES - module)) / (CODE_MIDDLE * CODE_MIDDLE)
      : 0;
  return module + share * (bend + (skew * (CODE_MIDDLE - module)) / (CODE_MIDDLE / 2));
}

/** @typedef {{ digits: string, parities: string, fit: number, gap: number }} Reading what {@link readDigits} made of a place */

/** A line of darkness that can say quickly how dark any stretch of it is. */
class DarknessLine {
  /** @param {number[]} values how dark each pixel of the line is */
  constructor(values) {
    this.values = values;
    this.length = values.length;
    /** The total of everything before each point. */
    this.totals = new Float64Array(values.length + 1);
    for (let i = 0; i < values.length; i++) this.totals[i + 1] = this.totals[i] + values[i];
  }

  /**
   * The darkness of the line from its start to a place, which may fall inside a pixel.
   * @param {number} position
   */
  #totalUpTo(position) {
    const { length } = this;
    const at = position < 0 ? 0 : position > length ? length : position;
    const whole = at | 0;
    return this.totals[whole] + (whole < length ? (at - whole) * this.values[whole] : 0);
  }

  /**
   * The average darkness between two positions.
   * @param {number} from
   * @param {number} to
   */
  average(from, to) {
    return (this.#totalUpTo(to) - this.#totalUpTo(from)) / (to - from);
  }

  /**
   * How much darker the two pixels from a point on are than the two before it: above 0 where light turns dark, below 0
   * where dark turns light.
   * @param {number} i
   */
  change(i) {
    return this.totals[i + 2] - 2 * this.totals[i] + this.totals[i - 2];
  }
}

/** The part of a module that is measured for a guard: its edges are blurred. */
const GUARD_MODULE_FROM = 0.15;
const GUARD_MODULE_TO = 0.85;

/** Below this, a sum is only what rounding left. */
const ALMOST_ZERO = 1e-6;

/**
 * How well guard bars fit a place, from -1 to 1 (the correlation of dark and light with bar and space).
 * @param {DarknessLine} line
 * @param {number} start where the first bar begins, in pixels
 * @param {number} moduleWidth in pixels
 * @param {number[][]} guard as in {@link END_GUARDS}
 * @param {number} bend in modules
 */
function guardFit(line, start, moduleWidth, guard, bend) {
  let bars = 0;
  let dark = 0;
  let darkBars = 0;
  let darkSquares = 0;
  for (const [module, isBar] of guard) {
    const position = start + (bend ? bentPosition(module, bend, 0) : module) * moduleWidth;
    const darkness = line.average(
      position + GUARD_MODULE_FROM * moduleWidth,
      position + GUARD_MODULE_TO * moduleWidth,
    );
    bars += isBar;
    dark += darkness;
    darkBars += isBar * darkness;
    darkSquares += darkness * darkness;
  }
  const count = guard.length;
  const spread = (bars - (bars * bars) / count) * (darkSquares - (dark * dark) / count);
  const isFlat = spread <= ALMOST_ZERO;
  return isFlat ? 0 : (darkBars - (bars * dark) / count) / Math.sqrt(spread);
}

/** An edge counts when it is at least this part of the sharpest one. */
const EDGE_SHARE = 0.1;
const EDGE_MARGIN = 3;

/**
 * The spots where light turns dark (`starts`) and where dark turns light (`ends`).
 * @param {DarknessLine} line
 */
function findEdges(line) {
  const last = line.length - EDGE_MARGIN;
  let sharpest = 0;
  for (let i = EDGE_MARGIN; i < last; i++) sharpest = Math.max(sharpest, Math.abs(line.change(i)));
  const enough = sharpest * EDGE_SHARE;
  const starts = [];
  const ends = [];
  for (let i = EDGE_MARGIN; i < last; i++) {
    const change = line.change(i);
    const previous = line.change(i - 1);
    const next = line.change(i + 1);
    if (change > enough && change >= previous && change > next) starts.push(i);
    else if (-change > enough && change <= previous && change < next) ends.push(i);
  }
  return { starts, ends };
}

const MODULE_WIDTH_MIN = 1.1; // in pixels; thinner bars can't be told apart
const END_GUARD_FIT_MIN = 0.5;
const MIDDLE_GUARD_FIT_MIN = 0.4;
/* The bends that are tried for the middle guard, in modules. */
const BEND_FROM = -1.8;
const BEND_TO = 1.9;
const BEND_STEP = 0.3;
const PLACES_MAX = 10;

/**
 * The likeliest places of a code. A code starts where light turns dark and ends where dark turns light, so only pairs of
 * such edges are tried: first the two end guards, which most wrong places fail, then the middle one at each bend.
 * @param {DarknessLine} line
 * @returns {Place[]} best first
 */
function findPlaces(line) {
  const { starts, ends } = findEdges(line);
  const found = [];
  for (const start of starts) {
    for (const end of ends) {
      const moduleWidth = (end - start) / CODE_MODULES;
      if (moduleWidth < MODULE_WIDTH_MIN) continue;
      const endFit = guardFit(line, start, moduleWidth, END_GUARDS, 0);
      if (endFit < END_GUARD_FIT_MIN) continue;
      let middleFit = 0;
      let bend = 0;
      for (let tried = BEND_FROM; tried < BEND_TO; tried += BEND_STEP) {
        const fit = guardFit(line, start, moduleWidth, MIDDLE_GUARD, tried);
        if (fit > middleFit) {
          middleFit = fit;
          bend = tried;
        }
      }
      if (middleFit > MIDDLE_GUARD_FIT_MIN) {
        found.push({ place: { start, moduleWidth, bend, skew: 0 }, fit: endFit + middleFit });
      }
    }
  }
  found.sort((a, b) => b.fit - a.fit);
  return found.slice(0, PLACES_MAX).map(({ place }) => place);
}

/**
 * The template that looks most like the samples.
 * @param {Float32Array} samples
 * @param {Float32Array[]} templates
 * @returns {{ index: number, fit: number, secondFit: number }}
 */
function bestTemplate(samples, templates) {
  let index = 0;
  let fit = -1;
  let secondFit = -1;
  for (let k = 0; k < templates.length; k++) {
    const template = templates[k];
    let likeness = 0;
    for (let i = 0; i < samples.length; i++) likeness += samples[i] * template[i];
    if (likeness > fit) {
      secondFit = fit;
      fit = likeness;
      index = k;
    } else if (likeness > secondFit) {
      secondFit = likeness;
    }
  }
  return { index, fit, secondFit };
}

const digitSamples = new Float32Array(SAMPLE_COUNT); // used again for every digit, because there are very many

/**
 * Measures how dark a digit and the module on either side of it are, ready to compare with the templates.
 * @param {DarknessLine} line
 * @param {Place} place
 * @param {number} firstModule where the digit starts
 */
function sampleDigit(line, { start, moduleWidth, bend, skew }, firstModule) {
  const from = start + bentPosition(firstModule, bend, skew) * moduleWidth;
  const to = start + bentPosition(firstModule + DIGIT_MODULES, bend, skew) * moduleWidth;
  const width = (to - from) / DIGIT_MODULES;
  for (let i = 0; i < digitSamples.length; i++) {
    digitSamples[i] = line.average(
      from - width + (i * width) / SAMPLES_PER_MODULE,
      from - width + ((i + 1) * width) / SAMPLES_PER_MODULE,
    );
  }
  return normalize(digitSamples);
}

/**
 * Reads the twelve digits that have bars, at one place and one blur.
 * @param {DarknessLine} line
 * @param {Place} place
 * @param {Templates} templates
 * @returns {Reading} `fit` is how well they match on average, and
 *   `gap` how far ahead of its second choice the least clear digit is
 */
function readDigits(line, place, templates) {
  let digits = '';
  let parities = '';
  let totalFit = 0;
  let gap = 1;
  /**
   * Reads the six digits on one side of the middle bars.
   * @param {number} halfStart the module where its first digit starts
   * @param {Float32Array[]} halfTemplates
   * @param {boolean} isLeft the left half also says which of its digits are odd and which even
   */
  const readHalf = (halfStart, halfTemplates, isLeft) => {
    for (let i = 0; i < DIGITS_PER_HALF; i++) {
      const samples = sampleDigit(line, place, halfStart + i * DIGIT_MODULES);
      const best = bestTemplate(samples, halfTemplates);
      totalFit += best.fit;
      gap = Math.min(gap, best.fit - best.secondFit);
      digits += best.index % 10;
      if (isLeft) parities += best.index < 10 ? 'L' : 'G';
    }
  };
  readHalf(LEFT_HALF_START, templates.left, true);
  readHalf(RIGHT_HALF_START, templates.right, false);
  return { digits, parities, fit: totalFit / (2 * DIGITS_PER_HALF), gap };
}

/* The fine search: how far to move, in modules, and how often to try again at each size. */
const SEARCH_STEPS = [0.4, 0.2, 0.1];
const SEARCH_ROUNDS = 5;

/** The ways to change a place: what a step of one module does to its start, its length, its bend and its skew. */
const CHANGES = [
  { start: 1, length: 0, bend: 0, skew: 0 }, // the whole code moves
  { start: 1, length: -1, bend: 0, skew: 0 }, // the start moves and the end stays
  { start: 0, length: 1, bend: 0, skew: 0 }, // the end moves and the start stays
  { start: 0, length: 0, bend: 1, skew: 0 },
  { start: 0, length: 0, bend: 0, skew: 1 },
];

/**
 * A place, changed in one of the ways of {@link CHANGES}.
 * @param {Place} place
 * @param {typeof CHANGES[number]} change
 * @param {number} step in modules
 * @returns {Place}
 */
const changePlace = (place, change, step) => ({
  start: place.start + change.start * step * place.moduleWidth,
  moduleWidth: place.moduleWidth * (1 + (change.length * step) / CODE_MODULES),
  bend: place.bend + change.bend * step,
  skew: place.skew + change.skew * step,
});

/** @typedef {{ place: Place, reading: Reading, templates: Templates }} Candidate a place that may hold a code */

/**
 * Shifts, stretches and bends a place for as long as the digits fit better.
 * @param {DarknessLine} line
 * @param {Candidate} candidate
 */
function improveFit(line, { place, reading, templates }) {
  for (const size of SEARCH_STEPS) {
    for (let round = 0; round < SEARCH_ROUNDS; round++) {
      let hasImproved = false;
      for (const change of CHANGES) {
        for (const step of [size, -size]) {
          const changed = changePlace(place, change, step);
          const changedReading = readDigits(line, changed, templates);
          if (changedReading.fit > reading.fit) {
            reading = changedReading;
            place = changed;
            hasImproved = true;
          }
        }
      }
      if (!hasImproved) break;
    }
  }
  return { place, reading };
}

const LIKELY_FIT_MIN = 0.6;
/** Only the few likeliest places are worth the fine search. */
const SEARCHED_MAX = 4;

/**
 * Reads the code on a line.
 * @param {DarknessLine} line
 * @returns {{ code: string, fit: number, gap: number, middle: number } | null} `middle` is where its middle lies
 */
function readLine(line) {
  /** @type {Candidate[]} */
  const likely = [];
  for (const place of findPlaces(line)) {
    for (const templates of TEMPLATES) {
      const reading = readDigits(line, place, templates);
      if (reading.fit > LIKELY_FIT_MIN) likely.push({ place, reading, templates });
    }
  }
  likely.sort((a, b) => b.reading.fit - a.reading.fit);

  let best = null;
  for (const candidate of likely.slice(0, SEARCHED_MAX)) {
    const { place, reading } = improveFit(line, candidate);
    if (best && reading.fit <= best.fit) continue;
    const firstDigit = FIRST_DIGIT_PARITIES.indexOf(reading.parities);
    if (firstDigit < 0) continue;
    const code = firstDigit + reading.digits;
    if (!hasRightCheckDigit(code)) continue;
    const middle =
      place.start + bentPosition(CODE_MIDDLE, place.bend, place.skew) * place.moduleWidth;
    best = { code, fit: reading.fit, gap: reading.gap, middle };
  }
  return best;
}

/* ---------- Finding the bars in the picture ---------- */

/**
 * @typedef {{ grey: Float32Array, width: number, height: number }} Picture
 * A grey picture: one brightness (0 to 255) for each pixel, row by row.
 */

/** @typedef {{ x: number, y: number, xx: number, yy: number, xy: number, strength: number, angle: number }} Block */

const BLOCKS_PER_SIDE = 20;
const BLOCK_SIZE_MIN = 16;
const PICTURE_MARGIN = 2;

/**
 * Cuts the picture into blocks and measures the edges in each.
 * @param {Picture} picture
 * @returns {Block[]} blocks with their middle (`x`, `y`), the sums of the squared slopes (`xx`, `yy`, `xy`), the `angle` across the
 *   edges, and `strength`: high where there are many edges that all point the same way
 */
function measureBlocks({ grey, width, height }) {
  const size = Math.max(BLOCK_SIZE_MIN, Math.round(Math.min(width, height) / BLOCKS_PER_SIDE));
  const blocks = [];
  for (let top = PICTURE_MARGIN; top + size < height - PICTURE_MARGIN; top += size) {
    for (let left = PICTURE_MARGIN; left + size < width - PICTURE_MARGIN; left += size) {
      let xx = 0;
      let yy = 0;
      let xy = 0;
      // Every other row is enough.
      for (let y = top; y < top + size; y += 2) {
        for (let x = left; x < left + size; x++) {
          const i = y * width + x;
          const above = i - width;
          const below = i + width;
          const slopeX =
            grey[above + 1] +
            grey[i + 1] +
            grey[below + 1] -
            grey[above - 1] -
            grey[i - 1] -
            grey[below - 1];
          const slopeY =
            grey[below - 1] +
            grey[below] +
            grey[below + 1] -
            grey[above - 1] -
            grey[above] -
            grey[above + 1];
          xx += slopeX * slopeX;
          yy += slopeY * slopeY;
          xy += slopeX * slopeY;
        }
      }
      const oneWay = Math.hypot(xx - yy, 2 * xy);
      const strength = (oneWay * oneWay) / (xx + yy + 1);
      const angle = Math.atan2(2 * xy, xx - yy) / 2;
      blocks.push({ x: left + size / 2, y: top + size / 2, xx, yy, xy, strength, angle });
    }
  }
  return blocks;
}

const ANGLE_BINS = 36;
const NEIGHBOUR_WEIGHT = 0.7;

/**
 * The angle that most edges have, or null when there are no edges.
 * @param {Block[]} blocks
 */
function commonAngle(blocks) {
  const bins = new Float64Array(ANGLE_BINS);
  for (const { angle, strength } of blocks) {
    const bin = Math.floor((angle / Math.PI + 0.5) * ANGLE_BINS) % ANGLE_BINS;
    bins[bin] += Math.sqrt(strength);
  }
  let fullest = 0;
  let mostEdges = 0;
  for (let i = 0; i < ANGLE_BINS; i++) {
    const neighbours = bins[(i + 1) % ANGLE_BINS] + bins[(i + ANGLE_BINS - 1) % ANGLE_BINS];
    const edges = bins[i] + neighbours * NEIGHBOUR_WEIGHT;
    if (edges > mostEdges) {
      mostEdges = edges;
      fullest = i;
    }
  }
  return mostEdges ? ((fullest + 0.5) / ANGLE_BINS - 0.5) * Math.PI : null;
}

/**
 * How far apart two directions are, in radians. Opposite directions are the same.
 * @param {number} a
 * @param {number} b
 */
const angleBetween = (a, b) => Math.abs(((a - b + Math.PI * 1.5) % Math.PI) - Math.PI / 2);

const AREAS_MAX = 3;
const SAME_ANGLE = 0.16; // in radians, about 9 degrees
/** Blocks weaker than this part of the strongest don't belong to the bars. */
const BLOCK_STRENGTH_SHARE = 0.12;

/**
 * @typedef {object} BarArea
 * Where a barcode may be.
 * @property {number} x
 * @property {number} y
 * @property {number} angle across the bars, in radians
 * @property {number} spread how far it reaches along the bars, in pixels (the standard deviation)
 */

/**
 * The middle, angle and size of an area made of blocks. The stronger a block, the more it counts.
 * @param {Block[]} blocks
 * @returns {BarArea}
 */
function areaOf(blocks) {
  let xx = 0;
  let yy = 0;
  let xy = 0;
  let total = 0;
  let x = 0;
  let y = 0;
  for (const block of blocks) {
    xx += block.xx;
    yy += block.yy;
    xy += block.xy;
    const weight = Math.sqrt(block.strength);
    total += weight;
    x += block.x * weight;
    y += block.y * weight;
  }
  x /= total;
  y /= total;
  const angle = Math.atan2(2 * xy, xx - yy) / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let variance = 0;
  for (const block of blocks) {
    const alongBars = (block.y - y) * cos - (block.x - x) * sin;
    variance += Math.sqrt(block.strength) * alongBars ** 2;
  }
  return { x, y, angle, spread: Math.sqrt(variance / total) };
}

/**
 * Finds the parts of the picture where all edges point the same way, as the bars of a barcode do.
 * @param {Picture} picture
 * @returns {BarArea[]}
 */
function findBarAreas(picture) {
  let blocks = measureBlocks(picture);
  const areas = [];
  while (areas.length < AREAS_MAX) {
    const angle = commonAngle(blocks);
    if (angle === null) break;
    const alike = blocks.filter((block) => angleBetween(block.angle, angle) < SAME_ANGLE);
    const strongest = Math.max(...alike.map(({ strength }) => strength));
    const strong = alike.filter(({ strength }) => strength >= strongest * BLOCK_STRENGTH_SHARE);
    if (!strong.length) break;
    areas.push(areaOf(strong));
    const used = new Set(alike);
    blocks = blocks.filter((block) => !used.has(block));
  }
  return areas;
}

/* ---------- From the picture to a line ---------- */

const WHITE = 255;

/**
 * The brightness between four pixels, or null outside the picture.
 * @param {Picture} picture
 * @param {number} x
 * @param {number} y
 */
function brightnessAt({ grey, width, height }, x, y) {
  const left = x | 0;
  const top = y | 0;
  if (x < 0 || y < 0 || left + 1 >= width || top + 1 >= height) return null;
  const right = x - left;
  const down = y - top;
  const i = top * width + left;
  const upper = grey[i] * (1 - right) + grey[i + 1] * right;
  const lower = grey[i + width] * (1 - right) + grey[i + width + 1] * right;
  return upper * (1 - down) + lower * down;
}

/** How far to each side points are averaged, in pixels: this part of the picture's short side, within limits. */
const AVERAGED_PART = 40;
const AVERAGED_MIN = 8;
const AVERAGED_MAX = 24;

/**
 * The darkness along a line across the bars. Every point is averaged along the bars, which takes the noise out.
 * @param {Picture} picture
 * @param {{ x: number, y: number, cos: number, sin: number }} line its middle and direction
 * @returns {{ values: number[], from: number }} `from` is where the values begin, counted from the middle of the line
 */
function darknessAcross(picture, { x, y, cos, sin }) {
  const { width, height } = picture;
  const halfLength = Math.ceil(Math.hypot(width, height) / 2);
  const shortSide = Math.min(width, height);
  const reach = Math.max(
    AVERAGED_MIN,
    Math.min(AVERAGED_MAX, Math.round(shortSide / AVERAGED_PART)),
  );
  const values = [];
  let from = 0;
  for (let along = -halfLength; along <= halfLength; along++) {
    let total = 0;
    let count = 0;
    for (let aside = -reach; aside <= reach; aside++) {
      const brightness = brightnessAt(
        picture,
        x + cos * along - sin * aside,
        y + sin * along + cos * aside,
      );
      if (brightness === null) continue;
      total += brightness;
      count++;
    }
    if (count <= reach) continue; // mostly outside the picture
    if (!values.length) from = along;
    values.push(WHITE - total / count);
  }
  return { values, from };
}

/* ---------- Everything together ---------- */

/** The lines that are tried across an area, from its middle outwards, as a part of its spread. */
const LINE_OFFSETS = [0, -0.45, 0.45, -0.9, 0.9, -1.35, 1.35];
const LINE_LENGTH_MIN = 118;

/* In testing, every wrong reading matched its second choice of digit within 0.07. Right ones are mostly clear by 0.1. */
const FIT_MIN = 0.89;
const GAP_MIN = 0.09;

/**
 * Reads a line in both directions, because a code may be upside down.
 * @param {number[]} values how dark each pixel of the line is
 */
function readBothWays(values) {
  const forwards = readLine(new DarknessLine(values));
  const backwards = readLine(new DarknessLine([...values].reverse()));
  if (backwards) backwards.middle = values.length - 1 - backwards.middle;
  return [forwards, backwards].filter(
    (reading) => reading && reading.fit >= FIT_MIN && reading.gap >= GAP_MIN,
  );
}

/**
 * Reads the barcode in a grey picture.
 * @param {Float32Array} grey the brightness of each pixel, 0 to 255
 * @param {number} width
 * @param {number} height
 * @returns {{ code: string, sure: boolean, x: number, y: number } | null} `sure` when two lines agreed. Otherwise a second
 *   picture has to give the same code.
 */
function readBentBarcode(grey, width, height) {
  const picture = { grey, width, height };
  /** The first reading of each code. */
  const seen = new Map();
  for (const area of findBarAreas(picture)) {
    const cos = Math.cos(area.angle);
    const sin = Math.sin(area.angle);
    for (const offset of LINE_OFFSETS) {
      const x = area.x - sin * offset * area.spread;
      const y = area.y + cos * offset * area.spread;
      const { values, from } = darknessAcross(picture, { x, y, cos, sin });
      if (values.length < LINE_LENGTH_MIN) continue;
      for (const { code, fit, middle } of readBothWays(values)) {
        const first = seen.get(code);
        if (first) return { code, sure: true, x: first.x, y: first.y };
        const along = from + middle;
        seen.set(code, { code, fit, x: area.x + cos * along, y: area.y + sin * along });
      }
    }
  }
  const [best] = [...seen.values()].sort((a, b) => b.fit - a.fit);
  return best ? { code: best.code, sure: false, x: best.x, y: best.y } : null;
}

const isWorker = !('document' in globalThis) && typeof postMessage === 'function';
if (isWorker) {
  onmessage = ({ data: { id, grey, w, h } }) => {
    postMessage({ id, hit: readBentBarcode(grey, w, h) });
  };
}
