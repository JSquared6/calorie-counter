// The code rules: `npm run lint`. They catch mistakes (a missing import, an unused name) and keep the code easy to follow
// (short functions, documented modules). Layout is left to Prettier.
import fs from 'node:fs';
import js from '@eslint/js';
import jsdoc from 'eslint-plugin-jsdoc';
import globals from 'globals';
import { exportsOf, modulesInOrder } from './tests/modules.js';

const APP_FILES = ['js/**/*.js'];

/** Tests that run inside the page can use every name the app exports (see `tests/modules.js`). */
const appNames = Object.fromEntries(
  modulesInOrder('js/main.js')
    .flatMap((file) => exportsOf(fs.readFileSync(file, 'utf8')))
    .map(({ name }) => [name, 'writable']),
);

/** What `tests/monkey.js` adds to the page. */
const monkeyNames = { monkey: 'readonly', recordText: 'readonly', stateFaults: 'readonly' };

/** Correct JavaScript that `tests/modules.js` can't read: it finds imports and exports by their first words. */
const HARD_FOR_THE_TESTS = [
  {
    selector: 'ImportNamespaceSpecifier, ImportDefaultSpecifier',
    message:
      "Import names one by one, as in `import { a, b } from './file.js'`: the tests can't read other forms.",
  },
  {
    selector:
      'ExportNamedDeclaration[declaration=null], ExportDefaultDeclaration, ExportAllDeclaration',
    message:
      "Write `export` before the declaration, as in `export const a`: the tests can't read other forms.",
  },
];

/** `import { a as b }`, which no selector can compare. */
const noRenamedImports = {
  create: (context) => ({
    ImportSpecifier(node) {
      if (node.imported.name === node.local.name) return;
      const message = `Import ${node.imported.name} under its own name: the tests find it by that (tests/modules.js).`;
      context.report({ node, message });
    },
  }),
};

export default [
  { ignores: ['vendor/', 'docs/reference/', 'js/data/foods-data.js'] },
  js.configs.recommended,
  {
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: APP_FILES,
    ignores: ['js/workers/**'],
    languageOptions: { sourceType: 'module', globals: globals.browser },
    plugins: { jsdoc, app: { rules: { 'no-renamed-imports': noRenamedImports } } },
    settings: { jsdoc: { mode: 'typescript' } },
    rules: {
      'app/no-renamed-imports': 'error',
      'no-restricted-syntax': ['error', ...HARD_FOR_THE_TESTS],
      complexity: ['error', 20],
      'max-depth': ['error', 4],
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 90, skipBlankLines: true, skipComments: true }],
      'max-params': ['error', 5],
      'max-statements-per-line': ['error', { max: 1 }],
      'no-shadow': 'error',
      'no-nested-ternary': 'error',
      'jsdoc/require-file-overview': [
        'error',
        {
          tags: { module: { mustExist: true, preventDuplicates: true, initialCommentsOnly: true } },
        },
      ],
      'jsdoc/check-param-names': 'error',
      'jsdoc/check-tag-names': 'error',
      'jsdoc/no-undefined-types': 'off', // the type check does this
    },
  },
  {
    // A table, and one long subject. Splitting them would only spread them out.
    files: ['js/data/grocery-data.js'],
    rules: { 'max-lines': 'off' },
  },
  {
    files: ['js/workers/**/*.js'],
    languageOptions: { sourceType: 'script', globals: globals.worker },
  },
  {
    files: ['welcome/*.js', 'start-guard.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
  },
  {
    files: ['sw.js'],
    languageOptions: { sourceType: 'script', globals: globals.serviceworker },
  },
  {
    files: ['tests/**/*.js', 'tools/**/*.js'],
    rules: { 'one-var': ['error', 'never'], 'max-statements-per-line': ['error', { max: 1 }] },
  },
  {
    files: ['tests/**/*.js', 'tools/**/*.js', '*.config.js'],
    languageOptions: { sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['tests/*.test.js', 'tests/app-driver.js', 'tests/monkey.js', 'tests/e2e/**/*.js'],
    languageOptions: { globals: { ...appNames, ...monkeyNames } },
  },
];
