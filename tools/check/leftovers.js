// Things that are fine while working on the code, and never in a release.
import { files, isVendored, read } from './project-files.js';
import { expectNone, heading } from './report.js';

const LEFTOVER = /console\.log|\bdebugger\b|\bTODO\b|\bFIXME\b/;

/** Nothing that was only meant for while the code was being written. */
export function checkLeftovers() {
  heading('Leftovers');
  const found = files.code
    .filter((file) => !isVendored(file) && file !== 'js/data/foods-data.js')
    .flatMap((file) =>
      read(file)
        .split('\n')
        .flatMap((line, index) => (LEFTOVER.test(line) ? [`${file}:${index + 1}`] : [])),
    );
  expectNone(found, {
    good: 'no console.log, debugger, TODO or FIXME',
    bad: 'debugging or unfinished work left in the app',
  });
}
