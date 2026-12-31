// Runs before each fuzz file, and stops it when its process has no memory cap. A new version of Vitest once ignored the
// setting without failing, and a run without a cap can freeze the machine.
import { getHeapStatistics } from 'node:v8';

const BYTES_PER_MB = 1024 * 1024;
/** Node adds room of its own to the cap: up to a few hundred MB. */
const NODE_EXTRA_MB = 512;

const cap = Number(process.env.FUZZ_HEAP_CAP_MB);
const limit = getHeapStatistics().heap_size_limit / BYTES_PER_MB;
if (!(limit <= cap + NODE_EXTRA_MB)) {
  throw new Error(`The memory cap of ${cap} MB isn't in force: this process may use ${limit} MB.`);
}
