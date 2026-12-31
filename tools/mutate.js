// Finds rules that no test guards: `npm run mutate`, or `npm run mutate js/domain/targets.js` for one file. Name the
// test files that should notice too: they run first, and all others only on what those miss, which is much quicker. For
// example `npm run mutate js/domain/units.js tests/units.test.js`.
//
// It changes one number or one condition at a time, only in memory, and runs the tests on the result. When they still
// pass, nothing guards that rule, and it is listed. Some of those can't be guarded, because the change makes no difference
// (a limit that is never reached, a shortcut that only saves time). So this is a list to read, not a check to pass.
//
// All files together take several hours. The gate doesn't run it.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse } from 'espree';
import { filesIn } from './check/project-files.js';

const FOLDERS = ['js/core', 'js/state', 'js/domain', 'js/ui', 'js/app', 'js/scanner', 'js/screens'];

const asked = process.argv.slice(2);
const quickTests = asked.filter((file) => file.startsWith('tests/'));

/** These tests don't run the app's modules, so no change here can fail them. */
const UNRELATED_TESTS = 'tests/bent-barcode.test.js';

/**
 * What each comparison and choice becomes.
 * @type {Record<string, string>}
 */
const OPPOSITES = {
  '<': '>=',
  '<=': '>',
  '>': '<=',
  '>=': '<',
  '===': '!==',
  '!==': '===',
  '&&': '||',
  '||': '&&',
  '*': '/',
  '/': '*',
};

/**
 * Every node of the code below `node`, with the chain of nodes above it.
 * @param {any} node
 * @param {any[]} [above]
 * @returns {Generator<{ node: any, above: any[] }>}
 */
function* walk(node, above = []) {
  if (!node || typeof node.type !== 'string') return;
  yield { node, above };
  for (const child of Object.values(node).flat()) {
    if (child && typeof child === 'object') yield* walk(child, [node, ...above]);
  }
}

/**
 * The changes to try on one file: `{ start, end, text }`, to replace that part of its source.
 * @param {string} source
 */
function changesFor(source) {
  const code = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const changes = [];
  for (const { node, above } of walk(code)) {
    const [start, end] = node.range;
    if (node.type === 'Literal' && typeof node.value === 'number') {
      const isIndex = above[0].type === 'MemberExpression';
      if (!isIndex) changes.push({ start, end, text: String(node.value ? node.value * 2 : 1) });
    }
    if (OPPOSITES[node.operator] && node.left) {
      const operatorAt = source.indexOf(node.operator, node.left.range[1]);
      const operatorEnd = operatorAt + node.operator.length;
      changes.push({ start: operatorAt, end: operatorEnd, text: OPPOSITES[node.operator] });
    }
    if (node.type === 'IfStatement' && node.test.type !== 'BinaryExpression') {
      const [testStart, testEnd] = node.test.range;
      changes.push({ start: testStart, end: testEnd, text: 'false' });
      changes.push({ start: testStart, end: testEnd, text: 'true' });
    }
    if (node.type === 'ConditionalExpression' && node.test.type !== 'BinaryExpression') {
      const [testStart, testEnd] = node.test.range;
      changes.push({
        start: testStart,
        end: testEnd,
        text: `!(${source.slice(testStart, testEnd)})`,
      });
    }
  }
  return changes;
}

/**
 * The line number of a place in the code.
 * @param {string} source
 * @param {number} position
 */
const lineAt = (source, position) => source.slice(0, position).split('\n').length;

/**
 * True when a test fails on the changed file.
 * @param {string} file
 * @param {string} changedSource
 * @param {string} folder
 * @param {string[]} [testsAsked] the test files to run, or none for all
 */
function isNoticed(file, changedSource, folder, testsAsked = quickTests) {
  const changedFile = path.join(folder, 'changed.js');
  fs.writeFileSync(changedFile, changedSource);
  const { status } = spawnSync(
    'npx',
    ['vitest', 'run', '--bail', '1', '--exclude', UNRELATED_TESTS, ...testsAsked],
    { env: { ...process.env, MUTATED: file, MUTATED_SOURCE: changedFile }, timeout: 120_000 },
  );
  return status !== 0; // also when it never ended
}

const filesAsked = asked.filter((file) => !quickTests.includes(file));
const files = filesAsked.length ? filesAsked : FOLDERS.flatMap(filesIn);
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'mutate-'));
if (isNoticed(files[0], fs.readFileSync(files[0], 'utf8'), folder)) {
  throw new Error(
    'The tests fail on the unchanged code, so they would seem to notice every change.',
  );
}
let tried = 0;
let unnoticed = 0;
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  for (const { start, end, text } of changesFor(source)) {
    tried++;
    const changedCode = source.slice(0, start) + text + source.slice(end);
    if (isNoticed(file, changedCode, folder) || isNoticed(file, changedCode, folder, [])) continue;
    unnoticed++;
    const line = lineAt(source, start);
    console.log(`${file}:${line}  ${source.slice(start, end)} → ${text}`);
    console.log(`    ${source.split('\n')[line - 1].trim()}`);
  }
}
fs.rmSync(folder, { recursive: true });
console.log(`\n${tried} changes tried, ${tried - unnoticed} noticed, ${unnoticed} not.`);
