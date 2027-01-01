import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
export default defineConfig({
  base: './',
  plugins: [react()],
  test: { include: ['src/**/*.test.ts'], environment: 'node', testTimeout: 300_000, hookTimeout: 120_000 },
});
