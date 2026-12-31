import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n').trim(), notices = read('public/THIRD-PARTY-NOTICES.txt');
const LIBRARIES: Record<string, string> = { three: 'three/LICENSE', 'three/examples/jsm/libs/meshopt_decoder.module.js': 'meshoptimizer/LICENSE.md' };
describe('third-party notices', () => {
  it('cover every library the game imports', () => { const used = new Set(globSync('src/**/*.ts').flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?\s*'([@a-z][\w@/.-]*)'/g)].map((m) => m[1]))); expect(used.size).toBeGreaterThan(1); for (const u of used) { const l = LIBRARIES[u] ?? (u.startsWith('three/examples/jsm/') && !u.includes('/libs/') ? LIBRARIES.three : undefined); expect(l, `${u} needs its licence in THIRD-PARTY-NOTICES.txt`).toBeTruthy(); expect(notices).toContain(read(`node_modules/${l}`)); } });
  it('name map-derived data kept outside public/data', () => { expect(notices).toContain('src/core/sealanes.json'); expect(read('src/core/sealanes.json')).toContain('ODbL'); });
  it.each(['three/LICENSE', 'meshoptimizer/LICENSE.md', '@fontsource/shippori-mincho/LICENSE', '@fontsource/zen-kaku-gothic-new/LICENSE'])('carry the full text of %s', (f) => expect(notices).toContain(read(`node_modules/${f}`)));
  it('carry the terms of the map data', () => { for (const w of ['OpenStreetMap contributors', 'opendatacommons.org/licenses/odbl', 'produced using Copernicus WorldDEM-30 ©', 'do not incur any liability', 'ESA WorldCover', 'creativecommons.org/licenses/by/4.0']) expect(notices).toContain(w); });
});
