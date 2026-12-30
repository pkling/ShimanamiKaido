import { describe, expect, it } from 'vitest';
import { chevrons } from '../../src/ui/map';
import { route } from '../helpers';
const mpp = 60, px = (v: number) => v / mpp, CYCLE = 1 / 0.28;
describe.each(['south', 'north'] as const)('travel arrows on the map, riding %s', (dir) => {
  const g = dir === 'south' ? 1 : -1, at = (phase: number, s = dir === 'south' ? 0 : route.length) => chevrons(route, { dir, s, mpp, phase }, px, px);
  it('drift towards the finish, without a jump when the pattern repeats', () => {
    for (let k = 0; k < 24; k++) {
      const now = at((k * CYCLE) / 12), next = at(((k + 1) * CYCLE) / 12); expect(now.length).toBeGreaterThan(10);
      for (const a of now.slice(1, -1)) { const near = next.reduce((m, b) => (Math.abs(b.s - a.s) < Math.abs(m.s - a.s) ? b : m)), moved = ((near.s - a.s) * g) / mpp; expect(moved, `step ${k}, arrow at ${Math.round(a.s)} m`).toBeGreaterThan(0); expect(moved).toBeLessThan(12); }
    }
  });
  it('point the way they drift', () => { for (const a of at(0)) { const q = route.at(a.s + g * 9 * mpp), dx = px(q.x) - a.x, dy = px(q.z) - a.y; expect(Math.cos(a.angle) * dx + Math.sin(a.angle) * dy).toBeGreaterThan(0); } });
  it('cover only what is left of the ride', () => { const s = route.length / 2; for (const a of at(1, s)) expect((a.s - s) * g).toBeGreaterThan(0); });
});
