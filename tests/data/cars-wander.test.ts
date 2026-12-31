import { describe, expect, it } from 'vitest';
import { LONG, ride } from '../drive';
describe('cars and a player who steers anywhere', () => {
  it('nor when the player wanders all over the road', () => { const bad: string[] = []; for (let k = 0; k < 36; k++) { const r = ride(900 + k, [12500, 27000, 31000, 52000, 57000, 69500][k % 6], { dir: k % 2 ? 1 : -1, swerve: true, time: 150 }); if (r.bad.length) bad.push(`${k}: ${r.bad[0]}`); } expect(bad).toEqual([]); }, LONG);
});
