/**
 * Making backup files.
 *
 * What people log lives only on their device, so a backup file is the only other copy. The file is JSON:
 * `{ app: APP_ID, appVersion, schemaVersion, exported, data }`, where `data` is the whole record. Reading one back is in
 * `app/replace-record.js`.
 * @module app/backup
 */
import { APP_ID, APP_NAME, APP_VERSION, SCHEMA_VERSION } from '../config.js';
import { today } from '../core/dates.js';
import { $ } from '../core/dom.js';
import { setSaveStatusListener } from '../state/database.js';
import { flush, save, state } from '../state/store.js';
import { clearSaveWarning, showSaveWarning } from '../ui/banners.js';
import { render } from '../ui/router.js';
import { showToast } from '../ui/toast.js';

/* ---------- making a backup ---------- */

const JSON_TYPE = 'application/json';
const DOWNLOAD_CLEANUP_MS = 1000;

/** The whole record as the text of a backup file. */
export const backupText = () =>
  JSON.stringify({
    app: APP_ID,
    appVersion: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exported: new Date().toISOString(),
    data: state,
  });

/** Notes when the backup was made and how much was logged by then, so the app knows when to remind. */
function rememberBackup() {
  state.settings.lastBackup = today();
  state.settings.entriesAtBackup = state.log.length;
  save();
  render();
}

/**
 * Saves a backup: with the share menu on phones (Files, AirDrop, email), as a download everywhere else. It is built from
 * memory, so it works even when storage is full. That is exactly when the save warning offers it.
 */
export async function exportBackup() {
  flush();
  const name = `${APP_ID}-backup-${today()}.json`;
  const text = backupText();
  try {
    const file = new File([text], name, { type: JSON_TYPE });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: `${APP_NAME} backup` });
      rememberBackup();
      showToast('Backup saved');
      return;
    }
  } catch (error) {
    if (error?.name === 'AbortError') return; // the person closed the share menu
  }
  download(name, text);
  rememberBackup();
  showToast('Backup saved to your downloads');
}

/**
 * Hands the browser a file to save.
 * The link stays on the page for a moment, because some browsers read it only after the click.
 * @param {string} name
 * @param {string} text
 */
function download(name, text) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: JSON_TYPE }));
  link.download = name;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
    link.remove();
  }, DOWNLOAD_CLEANUP_MS);
}

/* ---------- reminding ---------- */

const RECORDS_WORTH_A_BACKUP = 5;
const REMIND_AFTER_DAYS = 30;
const REMIND_AFTER_ENTRIES = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

/** True when there is something to lose and the last backup is old, or there is none. */
export function isBackupDue() {
  if (state.log.length + state.body.length < RECORDS_WORTH_A_BACKUP) return false;
  const { lastBackup, entriesAtBackup } = state.settings;
  if (!lastBackup) return true;
  const age = Date.now() - new Date(lastBackup).getTime();
  return (
    age > REMIND_AFTER_DAYS * DAY_MS || state.log.length - entriesAtBackup >= REMIND_AFTER_ENTRIES
  );
}

/* ---------- when saving fails ---------- */

setSaveStatusListener((status) => {
  if (status === 'ok') clearSaveWarning();
  else showSaveWarning(status);
});
$('#saveWarnGo').addEventListener('click', exportBackup);
