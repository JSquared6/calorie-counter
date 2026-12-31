/**
 * Cutting and turning camera pictures for the barcode readers.
 * @module scanner/pictures
 */

/**
 * An empty canvas of a size in whole pixels.
 * @param {number} width
 * @param {number} height
 */
function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  return canvas;
}

/**
 * A drawing context for a canvas whose pixels are read back often.
 * @param {HTMLCanvasElement} canvas
 */
const contextOf = (canvas) => canvas.getContext('2d', { willReadFrequently: true });

/**
 * Copies the middle of a picture, cut to the shape of the box on screen. Only what the person sees is read.
 * @param {CanvasImageSource} source
 * @param {{ width: number, height: number }} size of the source
 * @param {number} shape width divided by height
 * @param {number} longestSide in pixels; a bigger picture is made smaller
 * @returns {HTMLCanvasElement}
 */
export function cropMiddle(source, { width, height }, shape, longestSide) {
  const cropWidth = Math.min(width, height * shape);
  const cropHeight = cropWidth / shape;
  const scale = Math.min(1, longestSide / Math.max(cropWidth, cropHeight));
  const canvas = createCanvas(cropWidth * scale, cropHeight * scale);
  contextOf(canvas).drawImage(
    source,
    (width - cropWidth) / 2,
    (height - cropHeight) / 2,
    cropWidth,
    cropHeight,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return canvas;
}

/**
 * The same picture turned by 45 degrees, for a barcode that lies at a slant.
 * @param {HTMLCanvasElement} source
 */
export function turnHalfway(source) {
  const canvas = createCanvas(source.width, source.height);
  const context = contextOf(canvas);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(Math.PI / 4);
  context.drawImage(source, -canvas.width / 2, -canvas.height / 2);
  return canvas;
}

/**
 * The colours of a picture.
 * @param {HTMLCanvasElement} canvas
 */
export const pixelsOf = (canvas) =>
  canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);

/** A pixel is four numbers: red, green, blue and how see-through it is. */
const NUMBERS_PER_PIXEL = 4;

/** How bright each colour looks to the eye. */
const BRIGHTNESS = { red: 0.3, green: 0.59, blue: 0.11 };

/**
 * The brightness of every pixel, from 0 to 255.
 * @param {HTMLCanvasElement} canvas
 */
export function greyLevelsOf(canvas) {
  const { data } = pixelsOf(canvas);
  const grey = new Float32Array(canvas.width * canvas.height);
  for (let pixel = 0, i = 0; pixel < grey.length; pixel++, i += NUMBERS_PER_PIXEL) {
    grey[pixel] =
      data[i] * BRIGHTNESS.red + data[i + 1] * BRIGHTNESS.green + data[i + 2] * BRIGHTNESS.blue;
  }
  return grey;
}

/**
 * With several barcodes in view, the one nearest the middle is the one being pointed at.
 * @param {{ code: string, x: number, y: number }[]} found
 * @param {{ width: number, height: number }} size
 * @returns {string} its digits, or `''`
 */
export function codeNearestMiddle(found, { width, height }) {
  /**
   * How far a code is from the middle of the picture.
   * @param {{ x: number, y: number }} code
   */
  const distance = ({ x, y }) => Math.hypot(x - width / 2, y - height / 2);
  const readable = found.filter(({ code }) => code);
  return readable.sort((a, b) => distance(a) - distance(b))[0]?.code || '';
}
