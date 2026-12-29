/* Versioned JSON backup and restore. The user's data lives only on their device: the backup file is the only
   other copy. A file is untrusted input: everything goes through hydrate() and esc().
   File format: { app: APP_ID, appVersion, schemaVersion, exported, data: S } */
'use strict';

const BACKUP_MAX = 80e6;   // bytes: ten years of heavy logging is about 25 MB, so a real backup is never refused
const backupText = () => JSON.stringify({ app: APP_ID, appVersion: APP_VERSION, schemaVersion: SCHEMA_VERSION, exported: new Date().toISOString(), data: S });

// Share sheet on phones (save to Files, AirDrop, email), a download everywhere else. Built from memory, so it
// works even when storage is full and nothing can be saved: that's exactly when the save warning offers it.
async function exportData() {
  flush();
  const name = `${APP_ID}-backup-${today()}.json`, text = backupText();
  const done = () => { S.settings.lastBackup = today(); S.settings.entriesAtBackup = S.log.length; save(); if (typeof render === 'function') render(); };
  try {
    const file = new File([text], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: `${APP_NAME} backup` }); done(); toast('Backup saved'); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); done(); toast('Backup saved to your downloads');
}

// Importing replaces everything. Nothing changes unless the whole file checks out AND the new data is safely saved;
// the data from before is kept so the import can be undone.
const NOT_OURS = `That file isn't a ${APP_NAME} backup`;
let swapping = false, cleared = 0;   // one replacement of the whole record at a time, and none that began before a clear
function importData(e) {
  const input = e.target, f = input.files && input.files[0]; input.value = '';   // cleared now, so the same file can be picked again
  if (!f) return;
  if (f.size > BACKUP_MAX) return toast('That file is too big to be a backup');
  const r = new FileReader(), era = cleared;
  r.onload = async () => {
    if (swapping || era !== cleared) return;
    let j, next;
    try { j = JSON.parse(r.result); if (!j || typeof j !== 'object' || j.app !== APP_ID || !j.data || typeof j.data !== 'object' || Array.isArray(j.data)) throw 0; }
    catch (err) { return toast(NOT_OURS); }
    // A newer version may have saved fields this one doesn't know. Importing would silently drop them: refuse instead.
    if (Math.max(schemaOf(j.data.schemaVersion), schemaOf(j.schemaVersion)) > SCHEMA_VERSION) return toast('This backup came from a newer version of the app. Update the app, then import it again.');
    try { next = hydrate(j.data); } catch (err) { return toast(NOT_OURS); }
    swapping = true; flush();
    const prev = S, kept = await DB.keep('preimport', prev);
    S = next; const ok = await flush(); swapping = false;
    if (!ok) { S = prev; if (kept) DB.drop('preimport'); return toast("Can't save the backup on this device. Nothing was changed."); }
    try { if (kept) localStorage.setItem(`${APP_ID}-undo-import`, today()); else localStorage.removeItem(`${APP_ID}-undo-import`); } catch (x) { }
    persistAsked = false; askPersist(); applyTheme(); toast('Backup restored'); go('#today');
  };
  r.onerror = () => toast("Couldn't read that file");
  r.readAsText(f);
}
function undoDate() { try { return localStorage.getItem(`${APP_ID}-undo-import`) || ''; } catch (e) { return ''; } }
function clearUndo() { DB.drop('preimport'); try { localStorage.removeItem(`${APP_ID}-undo-import`); } catch (e) { } }
async function undoImport() {
  const prev = await DB.get('preimport');
  if (!prev) { clearUndo(); render(); return toast('Nothing to undo'); }
  const cur = S; S = hydrate(prev);
  if (!(await flush())) { S = cur; return toast("Can't save on this device right now. Nothing was changed."); }
  clearUndo(); applyTheme(); toast('Import undone'); render();
}
// Start over, two sizes like the FMF Program: the food log alone, or everything (BLANK, then setup). The empty
// record takes the old one's place everywhere, so nothing old stays in storage: only this moment's Undo still has it.
const clearedLog = () => ({ ...S, log: [], water: [], settings: { ...S.settings, checkin: '', entriesAtBackup: 0 } });
async function replaceAll(next, said, to = '#you') {
  if (swapping) return; swapping = true; cleared++;
  await flush();   // finished first, so a slow or failed save of the old record can't land on top of the new one
  const prev = S; if (DB.bc) try { DB.bc.postMessage('cleared'); } catch (e) { }
  S = next(); const ok = await flush(); swapping = false;
  if (!ok) { S = prev; if (DB.bc) try { DB.bc.postMessage('saved'); } catch (e) { } return toast("Can't save on this device right now. Nothing was changed."); }
  clearUndo(); applyTheme(); go(to);
  toast(said, async () => { const now = S; S = prev; if (!(await flush())) { S = now; return toast("Can't save on this device right now. Nothing was changed."); } applyTheme(); toast('Your data is back'); go('#today'); });
}
// Remind once there's something to lose: every 30 days, or after 100 new entries.
function backupDue() {
  if (S.log.length + S.body.length < 5) return false;
  const last = S.settings.lastBackup;
  return !last || (Date.now() - new Date(last).getTime()) > 30 * 864e5 || S.log.length - S.settings.entriesAtBackup >= 100;
}
