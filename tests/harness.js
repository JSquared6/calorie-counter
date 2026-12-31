// Runs the real, unmodified app inside jsdom with a fake IndexedDB. Nothing here changes the app: it only provides what
// jsdom lacks, and helpers that drive the app like a person does.
import { JSDOM } from 'jsdom';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { modulesInOrder, toScript } from './modules.js';

const APP = path.resolve(import.meta.dirname, '..');
/** The text of one of the app's files. */
const readAppFile = (name) => fs.readFileSync(path.join(APP, name), 'utf8');

const html = readAppFile('index.html');

/** `tools/mutate.js` runs the tests on a version of one file with a fault in it. */
const { MUTATED, MUTATED_SOURCE } = process.env;
/** The code of a module, or its broken copy while `tools/mutate.js` runs. */
const sourceOf = (filename) => {
  const isMutated = MUTATED && filename === path.join(APP, MUTATED);
  return fs.readFileSync(isMutated ? MUTATED_SOURCE : filename, 'utf8');
};
const scripts = modulesInOrder(path.join(APP, 'js/main.js')).map(
  (filename) => new vm.Script(toScript(sourceOf(filename)), { filename }),
);
// Served like GitHub Pages: https://<user>.github.io/<repo>/. The repo's path comes from 404.html.
const repoPath = readAppFile('404.html').match(/url=(\/[^"]*)"/)[1];
const BASE = `https://example.github.io${repoPath}`;

/** Waits so many milliseconds. */
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until `check` is true, and gives up quietly: what the test then expects says what is wrong. */
async function waitUntil(check, { every, atMost }) {
  for (let waited = 0; waited < atMost && !check(); waited += every) await sleep(every);
}

/** Browser parts that jsdom doesn't have. */
function addMissingParts(window, idb) {
  window.indexedDB = idb;
  window.IDBKeyRange = IDBKeyRange;
  window.matchMedia = () => ({
    matches: false,
    /** Nothing ever happens to this pretend object. */
    addEventListener() {},
    /** Nothing was added, so there is nothing to take away. */
    removeEventListener() {},
  });
  window.scrollTo = () => {};
  const dialog = window.HTMLDialogElement.prototype;
  dialog.showModal = function () {
    this.setAttribute('open', '');
  };
  dialog.close = function () {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new window.Event('close'));
  };
}

/** Records downloads instead of making them. */
function recordDownloads(window) {
  const downloads = { created: new Map(), clicks: [] };
  window.URL.createObjectURL = (blob) => {
    const url = `blob:${BASE}${downloads.created.size + 1}`;
    downloads.created.set(url, blob);
    return url;
  };
  window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function () {
    downloads.clicks.push({ href: this.href, download: this.download });
  };
  return downloads;
}

/**
 * Starts the app.
 * @param {object} [options]
 * @param {IDBFactory} [options.idb] with `ls`, from another app: the same phone after a reload
 * @param {Record<string, string>} [options.ls] what is in localStorage
 * @param {string} [options.hash] the address it opens on
 * @param {(window: any) => void} [options.before] changes the browser before the app runs
 */
export async function boot({ idb = new IDBFactory(), ls = {}, hash = '#today', before } = {}) {
  const dom = new JSDOM(html, {
    url: BASE + hash,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const { document } = window;
  for (const [key, value] of Object.entries(ls)) window.localStorage.setItem(key, value);
  addMissingParts(window, idb);
  if (before) before(window);
  const downloads = recordDownloads(window);

  const errors = [];
  window.addEventListener('error', (event) => errors.push(event.error || event.message));
  window.addEventListener('unhandledrejection', (event) => errors.push(event.reason));
  const context = dom.getInternalVMContext();
  for (const script of scripts) script.runInContext(context);
  const isOpen = 'isLoaded && document.querySelector("#view").children.length > 0';
  await waitUntil(() => window.eval(isOpen), { every: 20, atMost: 1000 });

  /** The first element that fits, or null. */
  const $ = (selector) => document.querySelector(selector);
  /** Every element that fits, in a list. */
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  /** The first element that fits. Its absence fails the test in plain words. */
  const find = (selector) => {
    const element = $(selector);
    if (!element) throw new Error(`nothing on screen fits ${selector}`);
    return element;
  };
  /** Makes an event happen to an element. */
  const send = (element, type) =>
    element.dispatchEvent(new window.Event(type, { bubbles: true, cancelable: true }));
  /** The words of the message at the bottom. */
  const toast = () => $('#toast').textContent;

  return {
    w: window,
    idb,
    urls: downloads,
    /** Everything that went wrong on the page. */
    errors,
    $,
    $$,
    /** The message at the bottom of the screen. */
    toast,
    /** Runs code inside the app, where every exported name can be used (see `modules.js`). */
    get: (code) => window.eval(code),

    /**
     * Runs a function inside the page, where it can use every name the app exports. It sees nothing else of the test:
     * what it needs goes in as `values`.
     */
    run: (action, ...values) => window.eval(`(${action})(...${JSON.stringify(values)})`),

    /** A copy of the record to compare with, without the time it was saved. */
    snapshot() {
      const { _saved, ...record } = JSON.parse(JSON.stringify(window.eval('state')));
      return record;
    },
    /** Saves now, and waits until it is on disk. */
    async flush() {
      window.eval('flush()');
      await sleep(60);
    },
    /** A copy of localStorage. */
    lsDump: () => ({ ...window.localStorage }),
    /** Opens a screen by its address. */
    async go(address) {
      window.location.hash = address;
      await sleep(20);
    },

    /** The text of the last backup that was exported. */
    exported() {
      const blob = downloads.created.get(downloads.clicks.at(-1).href);
      return new Promise((resolve) => {
        const reader = new window.FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsText(blob);
      });
    },
    /** Imports a file the way the file picker does. Resolves to the message once the save has settled. */
    async importText(text) {
      const file = new window.File([text], 'backup.json', { type: 'application/json' });
      $('#toast').textContent = '';
      window.eval('importBackup')({ target: { files: [file], value: file.name } });
      await waitUntil(toast, { every: 10, atMost: 1000 });
      await sleep(250);
      return toast();
    },

    /* What a person does. */
    /** Types a value into a field and leaves it. */
    fill(selector, value) {
      const field = find(selector);
      field.value = value;
      send(field, 'input');
      send(field, 'change');
    },
    /** Taps an element, or the first one that fits a selector. */
    async tap(target) {
      const element = typeof target === 'string' ? find(target) : target;
      element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
      await sleep(5);
    },
    /** Sends a form, as its big button does. */
    async submit(selector) {
      send(find(selector), 'submit');
      await sleep(5);
    },

    close: () => window.close(),
  };
}

/** The phone's screen: locking it hides the app, and unlocking it brings the app back. */
export function screen(app) {
  const { document, Event } = app.w;
  let isHidden = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => isHidden });
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (isHidden ? 'hidden' : 'visible'),
  });
  /** Hides the page or brings it back, as switching apps does. */
  const change = (hidden) => {
    isHidden = hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  };
  return { lock: () => change(true), unlock: () => change(false) };
}
