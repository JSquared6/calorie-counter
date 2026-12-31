import { defineConfig } from 'vitest/config';
// Property-based fuzzing (fast-check). ALWAYS CAPPED: every worker boots the whole app in jsdom, and an uncapped
// run once used more than 20 GB of memory and froze the machine. Each file runs in its own process with a hard
// heap limit, so a runaway file fails loudly instead of taking the computer down.
//   FUZZ_WORKERS=6     files in parallel          FUZZ_HEAP_MB=2048   heap cap per worker
//   FUZZ_SCALE=0.1     share of the full run count (1 = deep run, same caps)
const workers = Math.max(1, Math.min(8, Number(process.env.FUZZ_WORKERS) || 6));
const heap = Math.max(512, Math.min(4096, Number(process.env.FUZZ_HEAP_MB) || 2048));
export default defineConfig({
  test: {
    include: ['tests/fuzz/**/*.fuzz.test.js'],
    testTimeout: 30 * 60_000,
    hookTimeout: 120_000,
    pool: 'forks',
    maxWorkers: workers,
    execArgv: [`--max-old-space-size=${heap}`],
    env: { FUZZ_HEAP_CAP_MB: String(heap) },
    setupFiles: ['tests/fuzz/memory-cap.js'], // stops the run when Vitest no longer applies the cap
    fileParallelism: true,
  },
});
