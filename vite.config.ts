import { defineConfig } from 'vitest/config';

// Relative base: the same build works at /, at /ShimanamiKaido/ on GitHub Pages, and in PR previews.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900, assetsInlineLimit: 0, rollupOptions: { output: { manualChunks: (id: string) => (id.includes('node_modules/three') ? 'three' : undefined) } } },
  test: { include: ['tests/{unit,data,assets}/**/*.test.ts'], environment: 'node', testTimeout: 20000 },
});
