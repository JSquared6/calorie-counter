import { defineConfig } from 'vitest/config';
// Fast suite (npm test). The fuzz suite has its own capped config: vitest.fuzz.config.js (npm run fuzz).
export default defineConfig({ test: { include: ['tests/*.test.js'], testTimeout: 30_000 } });
