import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 30000, // 30 seconds for browser tests
    hookTimeout: 10000, // 10 seconds for setup/teardown
    include: ['tests/**/*.test.ts', 'tests/**/*.spec.ts'],
    exclude: ['node_modules', 'dist', 'examples'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'dist/',
        'examples/',
        'tests/',
        '**/*.test.ts',
        '**/*.spec.ts',
        'vitest.config.ts',
      ],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@/agent': path.resolve(__dirname, './src/agent'),
      '@/browser': path.resolve(__dirname, './src/browser'),
      '@/controller': path.resolve(__dirname, './src/controller'),
      '@/dom': path.resolve(__dirname, './src/dom'),
      '@/utils': path.resolve(__dirname, './src/utils'),
      '@/telemetry': path.resolve(__dirname, './src/telemetry'),
    },
  },
});