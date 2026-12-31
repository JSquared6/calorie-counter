/**
 * Reading a barcode from the live camera, picture after picture, until one is found.
 * @module scanner/live-scan
 */
import { normalizeBarcode } from '../core/barcode.js';
import { formatNumber } from '../core/numbers.js';
import { within } from '../core/promises.js';
import { readPhoto } from './photo.js';
import { cropMiddle, turnHalfway } from './pictures.js';
import { phoneReader, readBentCode, readWithPhone, readWithZxing } from './readers.js';

const PAUSE_BETWEEN_PICTURES_MS = 120;

/* The longest side to read at, in pixels. */
const VIDEO_SIDE = 1600;
const BENT_SIDE = 1000;
/** zxing also reads a slightly smaller picture, which steadies noise and unlucky pixel edges. */
const SMALLER = 0.72;

/** Codes this short have little to check themselves with. */
const SHORT_CODE_DIGITS = 8;

/* The reader for bent codes starts a little later. */
const BENT_AFTER_MS = 500;
/** An older answer doesn't count: the camera may point at something else by now. */
const BENT_ANSWER_MAX_MS = 1500;
/** How far from the middle a bent code may be, as a part of the shorter side. */
const BENT_MIDDLE_SHARE = 0.35;

/* Every few seconds a full-size photo is taken from the running camera. */
const FIRST_STILL_AFTER_MS = 1500;
const STILL_EVERY_MS = 3000;
const STILL_TIMEOUT_MS = 4000;

/* When to give advice. */
const HINT_AFTER_MS = 6000;
const LAST_HINT_AFTER_MS = 14000;

/**
 * Takes full-size photos from a running camera, where the browser can.
 * @param {MediaStreamTrack} track
 */
const stillCameraOf = (track) =>
  typeof ImageCapture === 'function' ? new ImageCapture(track) : null;

/** Reads barcodes from a running camera until it finds one or is stopped. */
export class LiveScan {
  isRunning = true;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #timer;
  #startedAt = performance.now();
  #pictureCount = 0;
  /** An 8-digit code that was read once. */
  #shortCode = '';
  #isReadingBent = false;
  /** A bent code that was read once, without being sure. */
  #bentCode = '';
  #stillCamera;
  #nextStillAt = this.#startedAt + FIRST_STILL_AFTER_MS;

  /**
   * @param {object} options
   * @param {HTMLVideoElement} options.video plays the camera
   * @param {HTMLElement} options.box the frame on screen: only what shows in it is read
   * @param {MediaStreamTrack} options.track
   * @param {(code: string) => void} options.onFound
   * @param {(hint: string) => void} options.onHint
   * @param {(details: string) => void} options.onDetails says what the camera is really doing, once it has taken long
   * @param {() => void} options.onFailed
   */
  constructor({ video, box, track, onFound, onHint, onDetails, onFailed }) {
    this.video = video;
    this.box = box;
    this.track = track;
    /** Told the barcode, once. */
    this.onFound = onFound;
    /** Told what may help, such as more light, when it takes long. */
    this.onHint = onHint;
    /** Told what the camera is really doing, to show when someone reports a problem. */
    this.onDetails = onDetails;
    /** Told that reading has stopped working. */
    this.onFailed = onFailed;
    this.#stillCamera = stillCameraOf(track);
  }

  /** Stops looking. The camera stays on: see `stopCamera()`. */
  stop() {
    this.isRunning = false;
    clearTimeout(this.#timer);
  }

  /** Reads one picture and plans the next. */
  async readNext() {
    if (!this.isRunning) return;
    try {
      if (this.video.videoWidth && !document.hidden) {
        const code = await this.#readPicture();
        if (code) {
          this.onFound(code);
          return;
        }
        if (!this.isRunning) return;
        await this.#giveAdvice();
      }
    } catch {
      this.onFailed();
      return;
    }
    this.#timer = setTimeout(() => this.readNext(), PAUSE_BETWEEN_PICTURES_MS);
  }

  /** Takes what is in the frame now and tries the readers on it, the fastest first. */
  async #readPicture() {
    const { video, box } = this;
    const shape = box.clientWidth / box.clientHeight || 1;
    const size = { width: video.videoWidth, height: video.videoHeight };
    const picture = cropMiddle(video, size, shape, VIDEO_SIDE);
    const now = performance.now();
    const found = (await readWithPhone(picture)) || (await this.#readWithZxing(picture, shape));
    const code = this.#confirmShort(found);
    if (code) return code;

    if (!this.#isReadingBent && now - this.#startedAt > BENT_AFTER_MS) {
      this.#readBent(cropMiddle(picture, picture, shape, BENT_SIDE));
    }
    const isStillDue = this.#stillCamera && this.isRunning && now > this.#nextStillAt;
    return isStillDue ? this.#readStill(shape) : '';
  }

  /**
   * zxing takes turns: the picture as it is, a little smaller, and turned for a barcode at a slant.
   * @param {HTMLCanvasElement} picture
   * @param {number} shape
   */
  async #readWithZxing(picture, shape) {
    const longestSide = Math.max(picture.width, picture.height);
    const variants = [
      () => picture,
      () => cropMiddle(picture, picture, shape, longestSide * SMALLER),
      () => turnHalfway(picture),
    ];
    const variant = variants[this.#pictureCount++ % variants.length]();
    try {
      return await readWithZxing(variant);
    } catch (error) {
      if (await phoneReader()) return ''; // the phone's reader can carry on alone
      throw error;
    }
  }

  /**
   * In moving video, a short code has to be read twice.
   * @param {string} code
   */
  #confirmShort(code) {
    if (!code || code.length > SHORT_CODE_DIGITS || code === this.#shortCode) return code;
    this.#shortCode = code;
    return '';
  }

  /**
   * Works on its own while the video goes on.
   * @param {HTMLCanvasElement} picture
   */
  async #readBent(picture) {
    this.#isReadingBent = true;
    const askedAt = performance.now();
    const hit = await readBentCode(picture);
    this.#isReadingBent = false;
    const isTooLate = performance.now() - askedAt > BENT_ANSWER_MAX_MS;
    if (!this.isRunning || !hit || isTooLate) return;

    const { width, height } = picture;
    const fromMiddle = Math.hypot(hit.x - width / 2, hit.y - height / 2);
    if (fromMiddle > Math.min(width, height) * BENT_MIDDLE_SHARE) return;
    const code = normalizeBarcode(hit.code);
    if (hit.sure || code === this.#bentCode) this.onFound(code);
    else this.#bentCode = code;
  }

  /**
   * Takes a full-size photo and reads that. It shows more than the video does.
   * @param {number} shape
   */
  async #readStill(shape) {
    let code = '';
    try {
      const photo = await within(this.#stillCamera.takePhoto(), STILL_TIMEOUT_MS);
      code = await readPhoto(photo, shape);
    } catch {
      this.#stillCamera = null; // it doesn't work here
    }
    this.#nextStillAt = performance.now() + STILL_EVERY_MS;
    return code;
  }

  /** Tells what may help when nothing has been read for a while. */
  async #giveAdvice() {
    const waited = performance.now() - this.#startedAt;
    if (waited <= HINT_AFTER_MS) return;
    if (waited <= LAST_HINT_AFTER_MS) {
      this.onHint('Hold it still, about a hand away. Tilt it if it shines');
      return;
    }
    this.onHint('Still looking. A photo can work better in poor light.');
    this.onDetails(await this.#cameraDetails());
  }

  /** What the camera is doing, so a screenshot of a scan that won't work explains itself. */
  async #cameraDetails() {
    const { videoWidth, videoHeight } = this.video;
    const settings = /** @type {any} */ (this.track.getSettings?.()) ?? {};
    const reader = (await phoneReader()) ? 'phone reader' : 'built-in reader';
    return (
      `Camera ${videoWidth} × ${videoHeight}, zoom ${formatNumber(settings.zoom || 1, 1)}×, ` +
      `focus ${settings.focusMode || 'unknown'}, ${reader}${this.#stillCamera ? ', stills' : ''}`
    );
  }
}
