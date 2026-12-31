import { describe, expect, it } from 'vitest';
import { LONG, ride } from '../drive';
describe('cars among other cyclists', () => {
  it('nobody touches anybody among other cyclists, at any pace', () => { const bad: string[] = []; for (let k = 0; k < 36; k++) { const r = ride(500 + k, [12500, 27000, 31000, 52000, 57000, 69500][k % 6], { dir: k % 2 ? 1 : -1, pals: 4, pace: [1, 1, 2, 4][k % 4], time: 150 }); if (r.bad.length) bad.push(`${k}: ${r.bad[0]}`); if (r.end < 350) bad.push(`${k}: held up, ${r.end.toFixed(0)} m`); } expect(bad).toEqual([]); }, LONG);
});
