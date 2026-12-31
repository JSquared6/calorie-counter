/**
 * Scanning a barcode: with the camera, from a photo, or by typing its number. The readers and the product list ship with the
 * app, so a scan asks nothing of any other site.
 * @module screens/log/scan
 */
import { normalizeBarcode } from '../../core/barcode.js';
import { $ } from '../../core/dom.js';
import { openCamera, stopCamera } from '../../scanner/camera.js';
import { LiveScan } from '../../scanner/live-scan.js';
import { readPhoto } from '../../scanner/photo.js';
import { render } from '../../ui/router.js';
import { openSheet } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { adding } from './adding.js';
import { lookUpProduct } from './product-lookup.js';

const HTML = `<div class="scan">
  <div class="camera" id="cameraBox"><video id="cameraVideo" playsinline muted autoplay></video><i aria-hidden="true"></i></div>
  <div class="stack">
    <p class="muted center" id="cameraText" role="status">Opening the camera…</p>
    <label class="btn">Take a photo instead<input type="file" id="photoFile" accept="image/*" capture="environment" class="visually-hidden"></label>
    <form id="codeForm" class="find" autocomplete="off"><input id="codeField" type="text" inputmode="numeric" maxlength="18" placeholder="Or type the number" aria-label="Barcode number"><button class="btn">Look up</button></form>
    <small class="center" id="cameraDetail" hidden></small>
  </div>
</div>`;

/**
 * Shows what is happening. The sheet may have closed in the meantime.
 * @param {string} text
 */
function showStatus(text) {
  const status = $('#cameraText');
  if (status && status.textContent !== text) status.textContent = text;
}

/** Opens the scanner. */
export function openScanner() {
  let isOpen = true;
  /** @type {MediaStream | null} */
  let stream = null;
  /** @type {LiveScan | null} */
  let liveScan = null;

  /** Turns the camera off. It is safe to call twice. */
  const stop = () => {
    isOpen = false;
    liveScan?.stop();
    stopCamera(stream);
    stream = null;
  };
  /**
   * Goes on to the product, once.
   * @param {string} code
   */
  const onFound = (code) => {
    if (!isOpen) return;
    stop();
    sounds.click();
    haptics.tap();
    lookUpProduct(code);
  };
  openSheet('Scan a barcode', HTML, {
    /** Turns the camera off before going back. */
    back() {
      stop();
      adding.goBack();
    },
    /** Turns the camera off when the sheet is swiped away. */
    onClose() {
      stop();
      render();
    },
  });

  $('#photoFile').addEventListener('change', (event) => readPickedPhoto(event.target, onFound));
  $('#codeForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const code = normalizeBarcode($('#codeField').value);
    if (code) onFound(code);
    else showToast('That number doesn’t look right. Check it and try again.');
  });

  /** Opens the camera and starts reading, unless the sheet was closed in the meantime. */
  const startCamera = async () => {
    const opened = await openCamera();
    if (!isOpen) {
      stopCamera(opened);
      return;
    }
    stream = opened;
    const video = /** @type {any} */ ($('#cameraVideo'));
    video.srcObject = stream;
    await video.play().catch(() => {});
    showStatus('Point at the barcode, any way up');
    liveScan = new LiveScan({
      video,
      box: $('#cameraBox'),
      track: stream.getVideoTracks()[0],
      onFound,
      onHint: showStatus,
      onDetails: showCameraDetails,
      onFailed: () => showStatus('The scanner couldn’t start. Type the number instead.'),
    });
    if (isOpen) liveScan.readNext();
  };
  startCamera().catch(() => {
    if (!isOpen) return;
    const box = $('#cameraBox');
    if (box) box.hidden = true;
    showStatus('No camera here, or it isn’t allowed. Take a photo or type the number.');
  });
}

/**
 * Reads a barcode from a photo the person picked.
 * @param {HTMLInputElement} input
 * @param {(code: string) => void} onFound
 */
async function readPickedPhoto(input, onFound) {
  const [photo] = input.files;
  input.value = ''; // so the same photo can be picked again
  if (!photo) return;
  showStatus('Reading the photo…');
  try {
    const code = await readPhoto(photo);
    if (code) onFound(code);
    else showStatus('No barcode found. Try again with it flat, sharp and filling the photo.');
  } catch {
    showStatus('That photo couldn’t be read. Type the number instead.');
  }
}

/**
 * Shown once, the first time.
 * @param {string} details
 */
function showCameraDetails(details) {
  const line = $('#cameraDetail');
  if (!line?.hidden) return;
  line.textContent = details;
  line.hidden = false;
}
