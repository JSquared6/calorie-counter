// What the style files have to say the same: with index.html, with the scripts, and with each other.
import { files, read } from './project-files.js';
import { expectNone, fail, heading, pass } from './report.js';

/**
 * The declarations of the first rule with this selector.
 * @param {string} styles
 * @param {string} selector
 */
function declarationsOf(styles, selector) {
  const start = styles.indexOf(`${selector} {`);
  if (start < 0) return [];
  const body = styles.slice(styles.indexOf('{', start) + 1, styles.indexOf('}', start));
  return body
    .split(';')
    .map((declaration) => declaration.trim())
    .filter(Boolean);
}

/**
 * The dark colours are there twice: for phones that are dark, and for people who chose dark. CSS can't share them.
 * @param {string} styles
 */
function checkDarkColours(styles) {
  const ofPhone = declarationsOf(styles, ':root:not([data-theme])');
  const chosen = declarationsOf(styles, ":root[data-theme='dark']");
  const different = [
    ...ofPhone.filter((declaration) => !chosen.includes(declaration)),
    ...chosen.filter((declaration) => !ofPhone.includes(declaration)),
  ];
  if (!ofPhone.length || !chosen.length) fail('css/tokens.css: a block of dark colours is missing');
  else {
    expectNone(different, {
      good: 'both blocks of dark colours are the same',
      bad: 'css/tokens.css: these are in only one of the two blocks of dark colours',
    });
  }
}

/** Sizes a script counts with, and the rule in css/ that sets them. */
const SHARED_SIZES = [
  { file: 'js/ui/ruler.js', name: 'TICK_WIDTH', selector: '.ruler i', property: 'flex' },
  {
    file: 'js/ui/time-picker.js',
    name: 'WHEEL_ROW_HEIGHT',
    selector: '.wheel span',
    property: 'height',
  },
];

/**
 * A size that both the code and the styles use has to be the same in both.
 * @param {string} styles
 */
function checkSharedSizes(styles) {
  for (const { file, name, selector, property } of SHARED_SIZES) {
    const size = read(file).match(new RegExp(`${name} = (\\d+)`))?.[1];
    const declaration = declarationsOf(styles, selector).find((text) =>
      text.startsWith(property + ':'),
    );
    if (size && declaration?.includes(`${size}px`))
      pass(`${name} is ${size}px in ${file} and css/`);
    else fail(`${name} is ${size}px in ${file}, but css/ has "${selector} { ${declaration} }"`);
  }
}

/** A style file that index.html doesn't link does nothing. The order there decides which rule wins, so it is written by hand. */
function checkEveryStyleFileIsLinked() {
  const page = read('index.html');
  expectNone(
    files.styles.filter((file) => !page.includes(`<link rel="stylesheet" href="${file}">`)),
    { good: 'index.html links every style file', bad: 'in css/ but not linked in index.html' },
  );
}

/** The checks on `css/`. */
export function checkStyles() {
  heading('Styles');
  const styles = files.styles.map(read).join('\n');
  checkEveryStyleFileIsLinked();
  checkDarkColours(styles);
  checkSharedSizes(styles);
}
