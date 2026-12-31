import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Pages lets browsers reuse a file for ten minutes. Files from public/ keep their names, so their addresses carry a hash instead.
const files = Object.fromEntries(['data', 'models', 'textures'].flatMap((d) => readdirSync(`public/${d}`).map((f) => [`${d}/${f}`, createHash('sha256').update(readFileSync(`public/${d}/${f}`)).digest('hex').slice(0, 8)])));

// Relative base: the same build works at / on its own domain, and under a sub-path such as /ShimanamiKaido/ on a fork's GitHub Pages.
export default defineConfig({
  base: './',
  define: { __FILES__: JSON.stringify(files) },
  build: { target: 'es2022', chunkSizeWarningLimit: 900, assetsInlineLimit: 0, rollupOptions: { output: { manualChunks: (id: string) => (id.includes('node_modules/three') ? 'three' : undefined) } } },
  test: { include: ['tests/{unit,data,assets}/**/*.test.ts'], environment: 'node', testTimeout: 20000 },
});
