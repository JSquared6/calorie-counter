// The rules that keep the modules apart, as described in docs/ARCHITECTURE.md.
import path from 'node:path';
import { exportsOf, importsOf } from '../../tests/modules.js';
import { exists, files, read } from './project-files.js';
import { expectNone, heading, pass } from './report.js';

/** From the bottom up. A module may import from its own layer and the ones before it, never from a later one. */
const LAYERS = [
  'js/config.js',
  'js/core/',
  'js/data/',
  'js/state/',
  'js/domain/',
  'js/ui/',
  'js/app/',
  'js/scanner/',
  'js/screens/',
  'js/main.js',
];

/** @typedef {{ from: string, to: string }} Import one module that imports another, both as paths */

/**
 * The place of a module's layer in the order, counted from the bottom.
 * @param {string} file
 */
const layerOf = (file) => LAYERS.findIndex((layer) => file.startsWith(layer));

/** Every import in the app. */
const allImports = () =>
  files.modules.flatMap((from) =>
    importsOf(from).map((target) => ({ from, to: path.relative('.', target) })),
  );

/**
 * The first circle of imports, as a list of files, or an empty list.
 * @param {Import[]} imports
 */
function findCircle(imports) {
  const finished = new Set();
  /**
   * Follows the imports of a file, and returns the way round when it comes back to where it was.
   * @param {string} file
   * @param {string[]} trail the files on the way to it
   * @returns {string[]}
   */
  const visit = (file, trail) => {
    if (trail.includes(file)) return [...trail.slice(trail.indexOf(file)), file];
    if (finished.has(file)) return [];
    for (const { to } of imports.filter(({ from }) => from === file)) {
      const circle = visit(to, [...trail, file]);
      if (circle.length) return circle;
    }
    finished.add(file);
    return [];
  };
  for (const file of files.modules) {
    const circle = visit(file, []);
    if (circle.length) return circle;
  }
  return [];
}

/** The tests make every export a global name (see tests/modules.js), so no two modules may share one. */
function sharedExports() {
  const ownerOf = new Map();
  const shared = [];
  for (const file of files.modules) {
    for (const { name } of exportsOf(read(file))) {
      if (ownerOf.has(name)) shared.push(`${name}: ${ownerOf.get(name)} and ${file}`);
      ownerOf.set(name, file);
    }
  }
  return shared;
}

/** Modules import only what exists, only downwards, and never in a circle. */
export function checkArchitecture() {
  heading('Architecture: the modules keep to their layers');
  const imports = allImports();
  /**
   * An import in words.
   * @param {Import} link
   */
  const describe = ({ from, to }) => `${from} imports ${to}`;
  expectNone(
    files.modules.filter((file) => layerOf(file) < 0),
    { good: 'every module is in a known layer', bad: 'modules outside the known folders' },
  );
  expectNone(imports.filter(({ to }) => !exists(to)).map(describe), {
    good: 'every imported file exists',
    bad: 'imports of files that are not there',
  });
  expectNone(imports.filter(({ from, to }) => layerOf(to) > layerOf(from)).map(describe), {
    good: 'imports only go down the layers',
    bad: 'imports of a higher layer (move the code, or pass the function in)',
  });
  expectNone(findCircle(imports), { good: 'no circles of imports', bad: 'a circle of imports' });
  expectNone(sharedExports(), {
    good: 'every exported name is used once',
    bad: 'names exported by two modules (rename one)',
  });
  pass(`${files.modules.length} modules, ${imports.length} imports`);
}
