// How much of the full run the fuzz tests do: FUZZ_SCALE=1 is all of it, and a tenth is the usual.
const SCALE = Math.max(0.01, Number(process.env.FUZZ_SCALE) || 0.1);

/** The number of runs for a test that does `full` of them in a full run. */
export const runs = (full) => Math.max(20, Math.round(full * SCALE));

/** One full run may take ten minutes. */
export const TIMEOUT = 600_000;
