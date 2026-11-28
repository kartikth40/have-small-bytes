import path from 'node:path'
import { defineConfig } from 'vitest/config'

// Integration tests read TEST_DATABASE_URI (throwaway PostgreSQL 17 database) themselves
// and skip or fail with a clear message when it is missing.
export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname),
      // `server-only` throws under the default export condition that Vitest resolves.
      'server-only': path.resolve(import.meta.dirname, 'tests/stubs/server-only.ts'),
    },
  },
  test: {
    environment: 'node',
    include: [
      'tests/unit/**/*.test.{ts,tsx}',
      'tests/property/**/*.test.{ts,tsx}',
      'tests/integration/**/*.test.{ts,tsx}',
      'tests/component/**/*.test.{ts,tsx}',
    ],
    exclude: ['.next/**', '.media/**', 'node_modules/**'],
    // Integration tests share one database, so test files run one at a time.
    fileParallelism: false,
  },
})
