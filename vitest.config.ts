import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 180_000,
    // the tests that build apps run one file at a time: each starts Vite
    fileParallelism: false,
    env: { SINTER_STRICT: '' },
  },
});
