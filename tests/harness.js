// Boots the real, unmodified app scripts inside jsdom with a fake IndexedDB. Nothing here changes app code:
// it only provides browser APIs jsdom lacks, plus helpers to drive the app like a user.
import { JSDOM } from 'jsdom';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export const APP = path.resolve(import.meta.dirname, '..');
const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const code = scripts.map(s => [s, fs.readFileSync(path.join(APP, s), 'utf8')]);
// served like GitHub Pages: https://<user>.github.io/<repo>/ (the repo path comes from 404.html)
const repo = (fs.readFileSync(path.join(APP, '404.html'), 'utf8').match(/url=(\/[^"]*)"/) || [, '/app/'])[1];
export const BASE = `https://example.github.io${repo}`;
export const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Start the app. Pass `idb` and `ls` (localStorage contents) to simulate a reload of the same device. */
export async function boot({ idb = new IDBFactory(), ls = {}, hash = '#today', before } = {}) {
  const dom = new JSDOM(html, { url: BASE + hash, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  for (const [k, v] of Object.entries(ls)) w.localStorage.setItem(k, v);
  w.indexedDB = idb; w.IDBKeyRange = IDBKeyRange;
  w.matchMedia = () => ({ matches: false, addEventListener() { }, removeEventListener() { } });
  w.scrollTo = () => { };
  // jsdom has no modal dialogs
  const D = w.HTMLDialogElement.prototype; D.showModal = function () { this.setAttribute('open', ''); }; D.close = function () { if (!this.hasAttribute('open')) return; this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); };
  if (before) before(w);
  // export plumbing: record object URLs and download clicks
  const urls = { created: new Map(), clicks: [] };
  let n = 0;
  w.URL.createObjectURL = blob => { const u = `blob:${BASE}${++n}`; urls.created.set(u, blob); return u; };
  w.URL.revokeObjectURL = () => { };
  w.HTMLAnchorElement.prototype.click = function () { urls.clicks.push({ href: this.href, download: this.download }); };
  const errors = [];
  w.addEventListener('error', e => errors.push(e.error || e.message));
  w.addEventListener('unhandledrejection', e => errors.push(e.reason));
  // classic scripts in one realm share top-level const/let, exactly as <script> tags do
  const ctx = dom.getInternalVMContext();
  for (const [name, src] of code) new vm.Script(src, { filename: name }).runInContext(ctx);
  for (let i = 0; i < 50 && !w.eval('loaded && document.querySelector("#view").children.length'); i++) await sleep(20);
  const app = {
    dom, w, idb, urls, errors,
    get: expr => w.eval(expr),
    toast: () => w.document.querySelector('#toast').textContent,
    $: s => w.document.querySelector(s),
    /** Clean copy of the state for deep comparison (drops the save timestamp). */
    snapshot() { const s = JSON.parse(JSON.stringify(w.eval('S'))); delete s._saved; return s; },
    async flush() { w.eval('flush()'); await sleep(60); },
    lsDump() { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; },
    async go(hash) { w.location.hash = hash; await sleep(20); },
    /** Read the last exported backup file as text. */
    exported() { const b = urls.created.get(urls.clicks.at(-1).href); return new Promise(res => { const r = new w.FileReader(); r.onload = () => res(r.result); r.readAsText(b); }); },
    /** Import a file exactly as the file picker does; resolves once the toast changes and the save settles. */
    async importText(text, name = 'backup.json') {
      const input = { files: [new w.File([text], name, { type: 'application/json' })], value: 'C:\\fakepath\\' + name };
      w.document.querySelector('#toast').textContent = '';
      w.eval('importData')({ target: input });
      for (let i = 0; i < 100 && !this.toast(); i++) await sleep(10);
      await sleep(250);
      return this.toast();
    },
    close() { w.close(); },
    /** Type into a field, tap a button, submit a form: what a person does. */
    fill(sel, v) { const e = w.document.querySelector(sel); if (!e) throw new Error('no field ' + sel); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); e.dispatchEvent(new w.Event('change', { bubbles: true })); },
    async tap(sel) { const e = typeof sel === 'string' ? w.document.querySelector(sel) : sel; if (!e) throw new Error('nothing to tap at ' + sel); e.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })); await sleep(5); },
    async submit(sel) { const e = w.document.querySelector(sel); if (!e) throw new Error('no form ' + sel); e.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(5); },
  };
  return app;
}

/** The device's clock, moved by hand: every timer reads Date.now(). */
export function clock(app) { let off = 0; const real = app.w.Date.now.bind(app.w.Date); app.w.Date.now = () => real() + off; return { jump: s => { off += s * 1000; } }; }
/** Lock the screen / switch apps, and come back. */
export function screen(app) {
  let hidden = false; const d = app.w.document;
  Object.defineProperty(d, 'hidden', { configurable: true, get: () => hidden });
  Object.defineProperty(d, 'visibilityState', { configurable: true, get: () => hidden ? 'hidden' : 'visible' });
  const fire = () => d.dispatchEvent(new app.w.Event('visibilitychange'));
  return { lock() { hidden = true; fire(); }, unlock() { hidden = false; fire(); } };
}
