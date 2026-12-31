import { describe, expect, it } from 'vitest';
import { ALL, LONG, ride } from '../drive';
import { route as R } from '../helpers';
describe('cars where the road turns into a cycle path', () => {
  it('come and go out of sight where the road turns into a cycle path', () => { const bad: string[] = []; for (const q of ALL) for (const [s, dir] of [[q.a + 350, -1], [q.b - 350, 1], [q.a - 300, 1], [q.b + 300, -1]] as const) for (const k of [7, 8, 9]) if (s > 5 && s < R.length - 5) { const r = ride(Math.round(s) + k, s, { dir, time: 100, pals: 2 }); bad.push(...r.bad.slice(0, 1), ...r.pops.slice(0, 1)); } expect(bad).toEqual([]); }, LONG);
});
