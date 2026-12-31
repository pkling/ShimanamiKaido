import { describe, expect, it } from 'vitest';
import { CarTraffic, spot } from '../../src/core/cars';
import { ALL, E, LONG, random, ride } from '../drive';
import { route as R } from '../helpers';
describe('cars on the shared roads', () => {
  it('drive on every long stretch of ordinary road and nowhere else', () => {
    expect(ALL.length).toBe(6); let km = 0; for (const q of ALL) { km += (q.b - q.a) / 1000; for (let s = q.a; s <= q.b; s += 4) { expect(R.shareAt(s)).toBeLessThan(0.001); } } expect(km).toBeGreaterThan(44); expect(km).toBeLessThan(48);
    const T = new CarTraffic(R, ALL, random(3)); T.step(0.03, 40000, 1, []); expect(T.cars).toEqual([]);
  });
  it('leave by the mapped side roads, along lines without kinks or steps', () => {
    const ends = ALL.flatMap((q) => q.ends), bad: string[] = [], off: number[] = []; expect(ends.filter(Boolean).length, ALL.map((q) => q.ends.map((e, i) => `${i ? q.b : q.a}:${e?.length}`)).join(' ')).toBe(12);
    for (const q of ALL) for (let u = q.u0; u < q.u1 - 1; u += 0.5) { const a = spot(R, q, u), b = spot(R, q, u + 0.5), near = q.a - u < 45 && u - q.b < 45, turn = Math.acos(Math.min(1, a.tx * b.tx + a.tz * b.tz)); if (!a.route && (turn > 0.16 || (near && Math.abs(b.h - a.h) > 0.18 /* the steepest side road drawn */) || Math.hypot(b.x - a.x, b.z - a.z) > 0.75)) bad.push(`u=${u} turn ${turn.toFixed(2)} dh ${(b.h - a.h).toFixed(2)} d ${Math.hypot(b.x - a.x, b.z - a.z).toFixed(2)}`); if (!near) off.push(Math.abs(a.h - 0.015 - E.paving(a.x, a.z))); } expect(bad.slice(0, 12)).toEqual([]);
    off.sort((a, b) => a - b); expect(off[Math.floor(off.length * 0.97)], 'wheels on the road as drawn').toBeLessThan(0.05); expect(off[off.length - 1]).toBeLessThan(0.5); // the road itself has a few small steps out there
  });
  for (const dir of [1, -1] as const) it(`go round a relaxed rider with room to spare, ${dir > 0 ? 'south' : 'north'}bound`, () => { let passed = 0, met = 0; for (let k = 0; k < 12; k++) { const r = ride(100 + k, [13000, 26000, 30000, 54000, 58000, 14500][k % 6], { dir }); expect(r.bad.slice(0, 3)).toEqual([]); expect(r.tight).toBeGreaterThan(0.6); expect(r.pops).toEqual([]); expect(r.end).toBeGreaterThan(900); passed += r.passed; met += r.met; expect(r.most).toBeLessThan(16); } expect(passed).toBeGreaterThan(12); expect(met).toBeGreaterThan(24); }, LONG);
  it('drive on past a rider who has stopped', () => { for (let k = 0; k < 6; k++) { const r = ride(40 + k, 28000, { rest: true, time: 200 }); expect(r.bad.slice(0, 3)).toEqual([]); expect(r.passed + r.met).toBeGreaterThan(3); expect(r.stuck).toBeLessThan(40); } }, LONG);
});
