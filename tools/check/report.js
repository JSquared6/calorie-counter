// Prints what the checks find, and remembers if anything failed.

const INDENT = '\n      ';
const MOST_SHOWN = 20;

let hasFailed = false;

export const anyFailed = () => hasFailed;
export const heading = (text) => console.log(`\n${text}`);
export const pass = (text) => console.log(`   ✓ ${text}`);
export const warn = (text) => console.log(`   ⚠ ${text}`);

export function fail(text) {
  console.log(`   ✗ ${text}`);
  hasFailed = true;
}

const asList = (problems) => INDENT + problems.slice(0, MOST_SHOWN).join(INDENT);

/** Passes when the list of problems is empty, and otherwise fails and shows them. */
export function expectNone(problems, { good, bad }) {
  if (problems.length) fail(`${bad}:${asList(problems)}`);
  else pass(good);
}

/** Says something only when there is something to say, and never fails the check. */
export function warnAbout(findings, text) {
  if (findings.length) warn(`${text}:${asList(findings)}`);
}
