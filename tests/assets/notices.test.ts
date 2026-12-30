import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n').trim(), notices = read('public/THIRD-PARTY-NOTICES.txt');
describe('third-party notices', () => {
  it.each(['three/LICENSE', 'meshoptimizer/LICENSE.md', '@fontsource/shippori-mincho/LICENSE', '@fontsource/zen-kaku-gothic-new/LICENSE'])('carry the full text of %s', (f) => expect(notices).toContain(read(`node_modules/${f}`)));
  it('carry the terms of the map data', () => { for (const w of ['OpenStreetMap contributors', 'opendatacommons.org/licenses/odbl', 'produced using Copernicus WorldDEM-30 ©', 'do not incur any liability', 'ESA WorldCover', 'creativecommons.org/licenses/by/4.0']) expect(notices).toContain(w); });
});
