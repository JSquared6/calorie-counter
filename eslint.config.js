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
    /** Looks at each imported name. */
    ImportSpecifier(node) {
      if (node.imported.name === node.local.name) return;
      const message = `Import ${node.imported.name} under its own name: the tests find it by that (tests/modules.js).`;
      context.report({ node, message });
    },
  }),
};

/**
 * `state` is changed with `changeRecord()`, which also saves it. The type check refuses `state.log = …` and
 * `state.log.push()`; it can't see this one.
 */
const NO_HIDDEN_CHANGES = {
  selector:
    "CallExpression[callee.object.name='Object'][callee.property.name='assign'] > :matches(MemberExpression[object.name='state'], Identifier[name='state']):first-child",
  message:
    'Change the record with changeRecord(), changeSettings() or changeProfile(), which also save it.',
};

/** Screens show the record. What can be done to it are functions in `domain/`, which tests can reach without a page. */
const CHANGES_ARE_NAMED = {
  selector: "ImportSpecifier[imported.name='changeRecord']",
  message: 'Give this change a function in js/domain/ and call that from the screen.',
};

/** Numbers that explain themselves: none, one, a pair, a half, tens, hours, and the steps between units. */
const PLAIN_NUMBERS = new Set([0, 0.5, 1, 2, 10, 12, 24, 60, 100, 1000]);

const FUNCTIONS = ['ArrowFunctionExpression', 'FunctionDeclaration', 'FunctionExpression'];

/** Numbers in the middle of a function that a reader has to guess the meaning of. */
const namedNumbers = {
  create: (context) => ({
    /** Looks at each value written out in the code. */
    Literal(node) {
      if (typeof node.value !== 'number' || PLAIN_NUMBERS.has(node.value)) return;
      if (node.parent.type === 'VariableDeclarator') return; // it has a name already
      const around = context.sourceCode.getAncestors(node);
      if (!around.some(({ type }) => FUNCTIONS.includes(type))) return;
      if (context.sourceCode.getText(node.parent).startsWith('Math.PI')) return; // a part of a circle
      const message = `Give ${node.raw} a name: a constant above the function that says what it is.`;
      context.report({ node, message });
    },
  }),
};

/**
 * Arrow functions with a name. One inside a call, as in `list.map((item) => …)`, is a step of the function around it, and
 * one handed over as an option is described with the option's type.
 */
const NAMED_ARROWS = ['VariableDeclarator > ArrowFunctionExpression'];

/** Every function says what it does, and what goes into it. */
const DOCUMENTED = {
  'jsdoc/require-jsdoc': [
    'error',
    {
      require: {
        ArrowFunctionExpression: false,
        ClassDeclaration: true,
        FunctionDeclaration: true,
        MethodDefinition: true,
      },
      contexts: NAMED_ARROWS,
      checkConstructors: false,
      enableFixer: false,
    },
  ],
  'jsdoc/require-description': [
    'error',
    {
      contexts: ['FunctionDeclaration', 'MethodDefinition', ...NAMED_ARROWS],
      checkConstructors: false,
    },
  ],
  'jsdoc/require-param': ['error', { checkDestructured: false }],
  'jsdoc/require-param-type': 'error',
  'jsdoc/check-param-names': ['error', { checkDestructured: false }],
  'jsdoc/check-tag-names': 'error',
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
    files: [...APP_FILES, 'sw.js', 'start-guard.js', 'welcome/*.js'],
    plugins: { jsdoc, app: { rules: { 'named-numbers': namedNumbers } } },
    settings: { jsdoc: { mode: 'typescript' } },
    rules: { ...DOCUMENTED, 'app/named-numbers': 'error' },
  },
  {
    files: APP_FILES,
    ignores: ['js/workers/**'],
    languageOptions: { sourceType: 'module', globals: globals.browser },
    plugins: { imports: { rules: { 'no-renamed-imports': noRenamedImports } } },
    rules: {
      'imports/no-renamed-imports': 'error',
      'no-restricted-syntax': ['error', ...HARD_FOR_THE_TESTS, NO_HIDDEN_CHANGES],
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
    },
  },
  {
    files: ['js/ui/**/*.js', 'js/app/**/*.js', 'js/screens/**/*.js'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...HARD_FOR_THE_TESTS,
        NO_HIDDEN_CHANGES,
        CHANGES_ARE_NAMED,
      ],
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
    files: ['tests/**/*.js', 'tools/**/*.js', '*.config.js'],
    plugins: { jsdoc },
    settings: { jsdoc: { mode: 'typescript' } },
    rules: DOCUMENTED,
  },
  {
    files: ['tests/**/*.js', '*.config.js'],
    ignores: ['tests/modules.js'],
    // Nothing checks types here, so they are only written where they help.
    rules: { 'jsdoc/require-param': 'off', 'jsdoc/require-param-type': 'off' },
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
