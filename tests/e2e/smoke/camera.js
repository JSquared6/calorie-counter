// The live camera: first a film of a barcode, then drawn scenes that are hard to read, and the readers one by one.
import fs from 'node:fs';
import path from 'node:path';
import { barsOf } from '../../barcode-bars.js';
import { FIXTURES } from '../browser.js';

/** The code on the film and the photo: a jar that `products.js` has saved as the person's own. */
const JAR = '3017620422003';
/** As narrow as in the first report from a phone: under one and a half pixels a bar. */
const FAR_AWAY = 1.45 / 1920;

/**
 * One code in a scene.
 * @typedef {object} DrawnCode
 * @property {string} code
 * @property {number} barWidth as a part of the picture's width
 * @property {number} degrees how far it is turned
 * @property {number} [x] the middle, as a part of the picture's width
 */

/** @type {{ name: string, codes: DrawnCode[], expected: string }[]} */
const HARD_SCENES = [
  { name: 'sideways', codes: [{ code: JAR, barWidth: 0.002, degrees: 90 }], expected: JAR },
  { name: 'at a slant', codes: [{ code: JAR, barWidth: 0.002, degrees: 45 }], expected: JAR },
  {
    name: 'small, as in the first report from a phone',
    codes: [{ code: JAR, barWidth: FAR_AWAY, degrees: 90 }],
    expected: JAR,
  },
  {
    name: 'two in view: the middle one wins',
    codes: [
      { code: '4006381333931', barWidth: 0.0012, degrees: 0, x: 0.27 },
      { code: JAR, barWidth: 0.0012, degrees: 90 },
    ],
    expected: JAR,
  },
  {
    name: 'a short code on a can (UPC-E)',
    codes: [{ code: '04252614', barWidth: 0.002, degrees: 0 }],
    expected: '0042100005264',
  },
];

/**
 * Runs inside the page. A drawn scene stands in for the camera and, like one, gives the size it is asked for.
 * @param {{ bars: string, barWidth: number, degrees: number, x?: number }[]} codes
 */
function pointCameraAt(codes) {
  const HAND_TILT = 3; // nobody holds a phone straight
  /** Draws one frame: the codes of the scene on a plain background. */
  const draw = (canvas) => {
    const { width, height } = canvas;
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#b9b2a6';
    pen.fillRect(0, 0, width, height);
    for (const { bars, barWidth, degrees, x = 0.5 } of codes) {
      const bar = barWidth * width;
      const codeWidth = bars.length * bar;
      const codeHeight = codeWidth * 0.66;
      const left = -codeWidth / 2;
      const top = -codeWidth / 3;
      pen.save();
      pen.translate(x * width, height / 2);
      pen.rotate(((degrees + HAND_TILT) * Math.PI) / 180);
      pen.fillStyle = '#eee';
      pen.fillRect(left - 10 * bar, top - 5, codeWidth + 20 * bar, codeHeight + 10);
      pen.fillStyle = '#222';
      [...bars].forEach((ink, index) => {
        if (ink === '1') pen.fillRect(left + index * bar, top, bar, codeHeight);
      });
      pen.restore();
    }
  };
  navigator.mediaDevices.getUserMedia = async ({ video }) => {
    const width = Math.min(1920, video.width.ideal);
    const height = Math.round((width * 9) / 16);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    draw(canvas);
    clearInterval(window.drawing);
    window.drawing = setInterval(() => draw(canvas), 50);
    return canvas.captureStream(20);
  };
}

/** Points the camera at some codes, opens the scanner, and gives the number it reads, or `''`. */
async function scan(page, codes, timeout = 8000) {
  await page.evaluate(() => closeSheet());
  const drawn = codes.map(({ code, ...place }) => ({ ...place, bars: barsOf(code) }));
  await page.evaluate(pointCameraAt, drawn);
  await page.evaluate(() => {
    window.scannedCode = '';
    openAddFood({ date: today(), meal: '', at: '' });
  });
  await page.click('#openScanner');
  await page.waitForFunction(() => window.scannedCode, null, { timeout }).catch(() => {});
  return page.evaluate(() => window.scannedCode);
}

/** Every way to scan: film, hard codes, the bent reader by itself, a sharp still, and the phone's own reader. */
export async function checkCamera(phone) {
  await scanFilm(phone);
  const { page } = phone;
  await page.evaluate(() => {
    window.realLookUp = lookUpProduct;
    lookUpProduct = (code) => {
      window.scannedCode = code;
      closeSheet();
    };
  });
  await scanHardCodes(phone);
  await useBentReaderAlone(phone);
  await takeStill(phone);
  await usePhoneReader(phone);
  await page.evaluate(() => {
    closeSheet();
    lookUpProduct = window.realLookUp;
    clearInterval(window.drawing);
  });
}

/** Scans the film that the browser plays as its camera. */
async function scanFilm({ page, check }) {
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = window.realGetUserMedia;
    location.hash = '#today';
  });
  await page.waitForTimeout(100);
  await page.click('#scanFood');
  await page.waitForSelector('#portionSave', { timeout: 25000 }).catch(() => {});
  const isSavedProduct = await page.evaluate(
    () => $('.tag')?.textContent === 'Saved' && /spoon/.test($('#portionUnit').textContent),
  );
  check(
    'live camera reads a barcode, one tap from Today, and the saved product comes up',
    isSavedProduct,
    await page.textContent('#sheet'),
  );
  await page.evaluate(() => closeSheet());
  await page.waitForTimeout(100);
}

/** Scans codes that are sideways, slanted, small, or next to another code. */
async function scanHardCodes({ page, check }) {
  for (const { name, codes, expected } of HARD_SCENES) {
    const read = await scan(page, codes);
    check(`live camera, ${name}`, read === expected, `read: ${read || 'nothing'}`);
  }
}

/** The second reader (js/workers/bent-barcode.js) has to manage alone, as the first can't follow a code bent round a can. */
async function useBentReaderAlone({ page, check }) {
  await page.evaluate(() => {
    window.realReadWithZxing = readWithZxing;
    readWithZxing = async () => '';
  });
  const read = await scan(page, [{ code: JAR, barWidth: 0.002, degrees: 90 }]);
  check('live camera: the second reader works beside the page', read === JAR, read);
  await page.evaluate(() => {
    readWithZxing = window.realReadWithZxing;
  });
}

/** Only a real phone has a camera that takes stills, so one is stood in for. */
async function takeStill({ page, check }) {
  const photo = fs.readFileSync(path.join(FIXTURES, 'barcode.png')).toString('base64');
  await page.evaluate((base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    window.realImageCapture = window.ImageCapture;
    window.ImageCapture = class {
      /** The sharp still that the pretend camera takes. */
      async takePhoto() {
        return new Blob([bytes], { type: 'image/png' });
      }
    };
  }, photo);
  const read = await scan(page, [], 9000);
  check('live camera: when video isn’t enough it takes a still by itself', read === JAR, read);
  await page.evaluate(() => {
    window.ImageCapture = window.realImageCapture;
  });
}

/** Android's own reader, stood in for. It sees two codes, and the middle one wins. */
async function usePhoneReader({ page, check }) {
  await page.evaluate(() => {
    /** A code as the phone's own reader reports it. */
    const hit = (rawValue, format, x, y) => ({
      rawValue,
      format,
      boundingBox: { x, y, width: 9, height: 9 },
    });
    window.BarcodeDetector = class {
      /** The kinds of code the pretend reader knows, with one the app has no use for. */
      static async getSupportedFormats() {
        return ['ean_13', 'upc_a', 'qr_code'];
      }
      /** Finds two codes, so the app has to pick the one in the middle. */
      async detect({ width, height }) {
        const middle = hit('036000291452', 'upc_a', width / 2, height / 2);
        return [middle, hit('4006381333931', 'ean_13', 0, 0)];
      }
    };
    phoneReaderPromise = null;
  });
  const read = await scan(page, [], 5000);
  check(
    'live camera: the phone’s own reader is used where there is one',
    read === '0036000291452',
    read,
  );
  await page.evaluate(() => {
    delete window.BarcodeDetector;
    phoneReaderPromise = null;
  });
}
