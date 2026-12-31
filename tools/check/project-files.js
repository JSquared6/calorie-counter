// What is in the app's folder, for the checks in this folder. Paths are relative to the repository, with forward slashes.
import fs from 'node:fs';
import path from 'node:path';

/** The folders that belong to the app. */
const APP_FOLDERS = ['js', 'css', 'vendor', 'icons'];

/**
 * The text of a file.
 * @param {string} file
 */
export const read = (file) => fs.readFileSync(file, 'utf8');
/**
 * True when there is such a file.
 * @param {string} file
 */
export const exists = (file) => fs.existsSync(file);

/**
 * Every file in a folder and the folders inside it.
 * @param {string} folder
 */
export function filesIn(folder) {
  return fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => path.join(entry.parentPath, entry.name).split(path.sep).join('/'))
    .sort();
}

/**
 * True for a file with code that runs in the browser.
 * @param {string} file
 */
const isCode = (file) => /\.(js|css|html)$/.test(file);

const appFiles = [
  'index.html',
  '404.html',
  'start-guard.js',
  'manifest.json',
  ...APP_FOLDERS.flatMap(filesIn),
];

/** The page to share. It isn't part of the app, but it lives on the same site and follows the same rules. */
const welcomePage = filesIn('welcome').filter(isCode);

export const files = {
  /** Everything the app needs to run offline. */
  app: appFiles,
  welcomePage,
  /** Everything that people's phones run or show. */
  code: [...appFiles.filter(isCode), 'sw.js', 'manifest.json', ...welcomePage],
  styles: filesIn('css'),
  pages: [...appFiles, ...welcomePage].filter((file) => file.endsWith('.html')),
  modules: filesIn('js').filter((file) => !file.startsWith('js/workers/')),
};

/**
 * Third-party code. It carries addresses and code paths that never run here, so some rules only warn about it.
 * @param {string} file
 */
export const isVendored = (file) => file.startsWith('vendor/');

/**
 * A line that opens with a comment sign.
 * @param {string} line
 */
const isComment = (line) => /^\s*(\/\/|\/\*|\*|<!--)/.test(line);

/**
 * Calls `visit(line, file, number)` for every line of our own rules' interest: no comments, and no lines marked
 * `check:allow` (for a deliberate exception, such as a link that is only shown).
 * @param {(line: string, file: string, number: number) => void} visit
 */
export function forEachCodeLine(visit) {
  for (const file of files.code) {
    read(file)
      .split('\n')
      .forEach((line, index) => {
        if (!line.includes('check:allow') && !isComment(line)) visit(line, file, index + 1);
      });
  }
}
