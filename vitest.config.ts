import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      // Only the pure logic these tests target. Route handlers and React components need an
      // integration harness rather than unit coverage, so they are excluded from the
      // thresholds instead of inflating them with untested files.
      include: [
        'src/lib/**/*.ts',
        'src/config/env.ts',
        'src/services/tracker/analytics.ts',
        'src/services/tracker/ai.ts',
        'src/services/tracker/document.ts',
      ],
      exclude: ['**/*.test.ts', 'src/lib/auth.ts', 'src/lib/markdown.ts'],
    },
  },
});
