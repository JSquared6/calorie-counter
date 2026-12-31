// Prints what the checks find, and remembers if anything failed.

const INDENT = '\n      ';
const MOST_SHOWN = 20;

let hasFailed = false;

/** True once a check has failed. */
export const anyFailed = () => hasFailed;
/** Starts a group of checks. */
export const heading = (text) => console.log(`\n${text}`);
/** Prints a check that passed. */
export const pass = (text) => console.log(`   ✓ ${text}`);
/** Prints something to look at that doesn't fail the run. */
export const warn = (text) => console.log(`   ⚠ ${text}`);

/** Prints a check that failed, which fails the run. */
export function fail(text) {
  console.log(`   ✗ ${text}`);
  hasFailed = true;
}

/** The first few problems, one on a line. */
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
