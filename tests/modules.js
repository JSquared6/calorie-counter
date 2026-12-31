// Lets the tests reach inside the app's modules. The app itself never uses this file.
//
// A test wants to read and replace things a page can't see: `state`, `searchFoods`, `save`. So every exported name also
// becomes a property of the page's global object, and a test can write `app.get('state.log.length')`. That works only
// while no two modules export the same name, which `npm run check` makes sure of.
import fs from 'node:fs';
import path from 'node:path';

const IMPORT = /^import\s+(?:[^'";]*?\s+from\s+)?'([^']+)';/gm;
const EXPORT = /^export (async function|function|const|let|class) ([\w$]+)/gm;

/**
 * The files a module imports, as full paths.
 * @param {string} file
 * @param {string} [source]
 */
export const importsOf = (file, source = fs.readFileSync(file, 'utf8')) =>
  [...source.matchAll(IMPORT)].map(([, target]) => path.resolve(path.dirname(file), target));

/**
 * Everything a module exports: `[{ name, isConstant }]`.
 * @param {string} source
 */
export const exportsOf = (source) =>
  [...source.matchAll(EXPORT)].map(([, keyword, name]) => ({
    name,
    isConstant: keyword === 'const' || keyword === 'class',
  }));

/**
 * Every module that `entry` needs, itself included, in the order a browser runs them.
 * @param {string} entry
 */
export function modulesInOrder(entry) {
  /** @type {string[]} */
  const ordered = [];
  const seen = new Set();
  /**
   * Puts a module in the list, after everything that it imports.
   * @param {string} file
   */
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    importsOf(file).forEach(visit);
    ordered.push(file);
  };
  visit(path.resolve(entry));
  return ordered;
}

/**
 * Code that makes a module's exports readable, and where possible replaceable, from outside.
 * @param {string} source
 */
export function exposeExports(source) {
  const properties = exportsOf(source).map(({ name, isConstant }) => {
    const setter = isConstant ? '' : ` set: (value) => { ${name} = value; },`;
    return `${name}: { get: () => ${name},${setter} configurable: true },`;
  });
  return `\n;Object.defineProperties(globalThis, {${properties.join(' ')}});\n`;
}

/**
 * A module turned into a plain script, for jsdom, which can't run modules. The names it imports are found on the global
 * object, where the modules before it have put them. Line numbers stay the same.
 * @param {string} source
 */
export function toScript(source) {
  const body = source
    .replace(IMPORT, (statement) => statement.replace(/[^\n]/g, ' '))
    .replace(EXPORT, '       $1 $2');
  return `(() => { 'use strict'; ${body}${exposeExports(source)}})();`;
}
