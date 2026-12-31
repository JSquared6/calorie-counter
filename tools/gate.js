// The release gate: every check must pass before a version goes live.   npm run gate
//
// Quick by default, about two minutes. `npm run gate -- --full` runs the same checks for longer: ten times the fuzzing, 2,000
// simulated people instead of 200, and a clumsy user for ten minutes.
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const isFull = process.argv.includes('--full');
const SIMULATED_PEOPLE = isFull ? 2000 : 200;
const SIMULATED_WEEKS = 26;
const SOAK_MINUTES = isFull ? 10 : 0.4;
const FUZZ_SCALE = isFull ? '1' : '0.1';
const FUZZ_WORKERS = '3'; // leaves room for the soak test beside it
const LINES_SHOWN_ON_FAILURE = 40;

/** @type {{ name: string, passed: boolean, seconds: number }[]} */
const results = [];

/**
 * Runs a command to its end. Its output is shown only when it fails.
 * @param {string} name
 * @param {string} command
 * @param {NodeJS.ProcessEnv} [extraEnv]
 */
function run(name, command, extraEnv = {}) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const child = spawn(command, { shell: true, env: { ...process.env, ...extraEnv } });
    let output = '';
    /**
     * Keeps what a check prints, to show it when the check fails.
     * @param {unknown} chunk
     */
    const collect = (chunk) => {
      output += chunk;
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('close', (exitCode) => {
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      results.push({ name, passed: exitCode === 0, seconds });
      if (exitCode !== 0) {
        const end = output.split('\n').slice(-LINES_SHOWN_ON_FAILURE).join('\n');
        console.log(`\n--- ${name} ---\n${end}`);
      }
      resolve();
    });
  });
}

await Promise.all([
  run('project rules: offline files, privacy, versions, layers', 'npm run -s check'),
  run('code rules', 'npm run -s lint'),
  run('types', 'npm run -s types'),
  run('layout of the code', 'npm run -s format:check'),
  run('documentation has no gaps', 'npm run -s docs:check'),
]);
await Promise.all([
  run('unit and screen tests', 'npm test --silent'),
  run(
    'simulated people: targets stay safe',
    `npm run -s montecarlo -- ${SIMULATED_PEOPLE} ${SIMULATED_WEEKS}`,
  ),
  run('walkthrough in a real browser, offline', 'npm run -s e2e'),
]);
// Alone, so nothing else slows it down.
await run('speed with five years of data', 'npm run -s perf');
await Promise.all([
  run('random and hostile input', 'npm run -s fuzz', { FUZZ_WORKERS, FUZZ_SCALE }),
  run('a clumsy user for a long time', `npm run -s soak -- ${SOAK_MINUTES}`),
]);

console.log('');
for (const { name, passed, seconds } of results) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}  (${seconds} s)`);
}
const [, version] = fs.readFileSync('js/config.js', 'utf8').match(/APP_VERSION = '([^']+)'/);
const failedCount = results.filter(({ passed }) => !passed).length;
console.log(
  failedCount
    ? `\nGATE CLOSED: ${failedCount} of ${results.length} failed. Don't release v${version}.`
    : `\nGATE OPEN: all ${results.length} checks passed for v${version}.`,
);
process.exitCode = failedCount ? 1 : 0;
