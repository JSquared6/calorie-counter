/**
 * Reading the barcode in a photo. One photo is the only chance, so everything is tried.
 * @module scanner/photo
 */
import { normalizeBarcode } from '../core/barcode.js';
import { cropMiddle, turnHalfway } from './pictures.js';
import { readBentCode, readWithPhone, readWithZxing } from './readers.js';

/* The longest side to read at, in pixels. A smaller picture steadies noise. */
const FULL_SIDE = 2600;
const SMALL_SIDE = 1200;
const BIG_PHOTO_PIXELS = 1e6;
const BENT_SIDES = [1000, 1500];

/**
 * The phone's reader, zxing, and zxing again for a barcode at a slant.
 * @param {HTMLCanvasElement} canvas
 */
const readStraight = async (canvas) =>
  (await readWithPhone(canvas)) ||
  (await readWithZxing(canvas)) ||
  (await readWithZxing(turnHalfway(canvas)));

/**
 * Reads the barcode in a photo at one size after another, and last as a bent code.
 * @param {Blob} blob
 * @param {number} [shape] of the box on screen, width divided by height. Left out, the whole photo is read.
 * @returns {Promise<string>} the digits, or `''`
 */
export async function readPhoto(blob, shape) {
  const photo = await createImageBitmap(blob);
  /**
   * The middle of the photo, with its longest side this many pixels.
   * @param {number} longestSide
   */
  const cropAt = (longestSide) =>
    cropMiddle(photo, photo, shape || photo.width / photo.height, longestSide);
  try {
    let code = '';
    let failure = null;
    try {
      code = await readStraight(cropAt(FULL_SIDE));
      const isBig = photo.width * photo.height > BIG_PHOTO_PIXELS;
      if (!code && isBig) code = await readStraight(cropAt(SMALL_SIDE));
    } catch (error) {
      failure = error;
    }
    code ||= await readBentPhoto(cropAt);
    if (!code && failure) throw failure;
    return code;
  } finally {
    photo.close();
  }
}

/**
 * What the reader for bent codes isn't sure of has to come out the same at two sizes.
 * @param {(longestSide: number) => HTMLCanvasElement} cropAt
 */
async function readBentPhoto(cropAt) {
  const [firstSide, secondSide] = BENT_SIDES;
  const first = await readBentCode(cropAt(firstSide));
  if (first?.sure) return normalizeBarcode(first.code);
  const second = await readBentCode(cropAt(secondSide));
  if (!second) return '';
  const isConfirmed = second.sure || first?.code === second.code;
  return isConfirmed ? normalizeBarcode(second.code) : '';
}
