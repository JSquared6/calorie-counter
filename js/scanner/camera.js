/**
 * Opening the camera.
 *
 * Three things decide whether a barcode can be read: enough pixels across it, focus, and which lens the browser picked. So
 * this asks for full HD, continuous focus and a 2× zoom (the phone is then held far enough away to focus), and moves to the
 * main back camera when the one it was given can't focus.
 * @module scanner/camera
 */
import { within } from '../core/promises.js';

/** @typedef {{ focusMode?: string[] }} CameraAbilities the part of them that is used */

const FULL_HD = { width: { ideal: 1920 }, height: { ideal: 1080 } };
const BACK_CAMERA = { facingMode: 'environment' };
const ZOOM = 2;
const SETTING_TIMEOUT_MS = 1500;

/** Android calls the main back camera "camera2 0, facing back". */
const MAIN_BACK_CAMERA = /\b0, facing back/i;

/**
 * Asks the browser for a camera, without sound.
 * @param {MediaTrackConstraints} choice
 */
const askForCamera = (choice) =>
  navigator.mediaDevices.getUserMedia({ video: { ...FULL_HD, ...choice }, audio: false });

/**
 * What a camera can do. `any`, because TypeScript doesn't know focus and zoom.
 * @param {MediaStream} stream
 */
function abilitiesOf(stream) {
  try {
    return /** @type {any} */ (stream.getVideoTracks()[0].getCapabilities()) || {};
  } catch {
    return {}; // Firefox doesn't tell
  }
}

/**
 * True for a camera that keeps focusing by itself.
 * @param {CameraAbilities} abilities
 */
const canFocus = ({ focusMode }) => (focusMode || []).includes('continuous');

/**
 * Turns the camera off.
 * @param {MediaStream | null} stream
 */
export const stopCamera = (stream) => stream?.getTracks().forEach((track) => track.stop());

/**
 * The main back camera, when the browser gave another one that can't focus.
 * @param {MediaStream} stream
 */
async function switchToMainCamera(stream) {
  const abilities = abilitiesOf(stream);
  if (!abilities.focusMode || canFocus(abilities)) return stream;
  const { deviceId: currentId } = stream.getVideoTracks()[0].getSettings();
  const devices = await navigator.mediaDevices.enumerateDevices();
  const main = devices.find(
    ({ kind, deviceId, label }) =>
      kind === 'videoinput' && deviceId !== currentId && MAIN_BACK_CAMERA.test(label),
  );
  if (!main) return stream;
  stopCamera(stream);
  return askForCamera({ deviceId: { exact: main.deviceId } }).catch(() =>
    askForCamera(BACK_CAMERA),
  );
}

/**
 * Turns on continuous focus, and zooms in a little where the camera can.
 * @param {MediaStream} stream
 */
async function setFocusAndZoom(stream) {
  const track = stream.getVideoTracks()[0];
  const abilities = abilitiesOf(stream);
  /**
   * Tries one setting. The camera works without it, so a refusal is fine.
   * @param {any} setting
   */
  const apply = (setting) =>
    within(track.applyConstraints({ advanced: [setting] }), SETTING_TIMEOUT_MS).catch(() => {});
  if (canFocus(abilities)) await apply({ focusMode: 'continuous' });
  if (abilities.zoom?.max > 1) await apply({ zoom: Math.min(ZOOM, abilities.zoom.max) });
}

/**
 * Opens the back camera. It fails when there is none or it isn't allowed.
 * @returns {Promise<MediaStream>}
 */
export async function openCamera() {
  let stream = await askForCamera(BACK_CAMERA);
  try {
    stream = await switchToMainCamera(stream);
  } catch {
    // the first camera will do
  }
  try {
    await setFocusAndZoom(stream);
  } catch {
    // the camera works without them
  }
  return stream;
}
