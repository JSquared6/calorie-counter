// The guides name files, functions and commands. When one of those is renamed or removed, the guide has to follow.
import { exists, filesIn, read } from './project-files.js';
import { expectNone, heading } from './report.js';

/** What a newcomer reads. The changelog, the handoff log and the audits tell about the past, so they may name old things. */
const GUIDES = [
  'README.md',
  'CLAUDE.md',
  'CONTRIBUTING.md',
  'docs/ARCHITECTURE.md',
  'docs/CODEBASE_MAP.md',
  'docs/RELEASING.md',
];

/** Text between backticks. */
const CODE = /`([^`\n]+)`/g;
const REPOSITORY_PATH = /^(?:js|css|tests|tools|docs|icons|welcome|vendor|barcodes)\/[\w./-]*$/;
const FUNCTION_CALL = /^#?([a-z]\w+)\(\)$/i;
const COMMAND = /\bnpm run ([\w:]+)/g;
const LINK = /\]\((?!https?:|#)([^)#]+)[^)]*\)/g;

/** A name that stands for many, such as `openX()`. */
const PATTERN_NAME = /X|Something|^x/;

/** All code that a guide can speak about, as one text. */
const allCode = () =>
  [...filesIn('js'), ...filesIn('tests'), ...filesIn('tools'), 'sw.js', 'start-guard.js']
    .filter((file) => file.endsWith('.js') && file !== 'js/data/foods-data.js')
    .map(read)
    .join('\n');

/**
 * What a guide names that isn't there.
 * @param {string} guide
 * @param {string} code
 * @param {Record<string, string>} commands the scripts in package.json
 */
function brokenNamesIn(guide, code, commands) {
  const text = read(guide);
  const names = [...text.matchAll(CODE)].map(([, name]) => name);
  const folder = guide.includes('/') ? 'docs/' : '';
  /**
   * True when the code has a function of this name.
   * @param {string} name
   */
  const isFunction = (name) =>
    PATTERN_NAME.test(name) ||
    new RegExp(`(?:function\\*? |const |#|window\\.|^ +(?:async )?)${name}\\b`, 'm').test(code);
  return [
    ...names.filter(
      (name) => REPOSITORY_PATH.test(name) && !name.startsWith('docs/reference') && !exists(name),
    ),
    ...names.filter(
      (name) => FUNCTION_CALL.test(name) && !isFunction(name.match(FUNCTION_CALL)[1]),
    ),
    ...[...text.matchAll(COMMAND)].map(([, name]) => name).filter((name) => !commands[name]),
    ...[...text.matchAll(LINK)]
      .map(([, target]) => target)
      .filter((target) => !exists(folder + target)),
  ].map((name) => `${guide}: ${name}`);
}

/** Every file, function, command and link in the guides exists. */
export function checkDocumentation() {
  heading('Guides');
  const code = allCode();
  const { scripts } = JSON.parse(read('package.json'));
  expectNone(
    GUIDES.flatMap((guide) => brokenNamesIn(guide, code, scripts)),
    {
      good: 'every file, function, command and link they name is there',
      bad: 'named in a guide, but not there',
    },
  );
}
