import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const here = fileURLToPath(new URL('.', import.meta.url));

// The page lives in web/. Files in web/public (the sky images) are served and copied as they are.
export default defineConfig({
  root: 'web',
  base: './', // relative asset paths, so the built page works from any folder or sub-path
  build: { outDir: '../dist', emptyOutDir: true },
  test: { root: here, include: ['tests/**/*.test.ts'] },
});
