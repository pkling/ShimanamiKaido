import { describe, expect, it } from 'vitest';
import { BIKES, BIKE_IDS, type BikeId } from '../../src/core/bikes';
import { newRide, stepRide } from '../../src/core/physics';
import { advance, laneOf, LENGTH, plan, relax, stepTraveller, type Traveller } from '../../src/core/traffic';
/** Two bicycles, 1.8 m long and 0.6 m across the bars, in the same place. */
const clash = (a: Traveller, b: Traveller) => Math.abs(a.s - b.s) < 1.8 + (a.long ?? 0) + (b.long ?? 0) && Math.abs(a.lateral - (a.dir === b.dir ? 1 : -1) * b.lateral) < 0.6;
interface Run { passed: boolean; hits: string[]; right: number; /** seconds spent over to the right */ out: number; end: Traveller; slowest: number }
/** The player in relax mode among other riders, as game.ts runs it. */
function run(bike: BikeId, half: (s: number) => number, pals: (Traveller & { want: number })[], o: { pace?: number; dir?: 1 | -1; time?: number; grade?: number } = {}): Run {
  const b = BIKES[bike], dir = o.dir ?? 1, pace = o.pace ?? 1, dt = 1 / 30, st = newRide(laneOf(half(0))), me: Traveller = { s: 0, v: 0, dir, lateral: st.lateral, long: b.long }, r: Run = { passed: false, hits: [], right: -9, out: 0, end: me, slowest: 99 }; st.v = b.cruise * 0.9; let out = false;
  for (let t = 0; t < (o.time ?? 120); t += dt) {
    const h = half(me.s), g = o.grade ?? 0; me.v = st.v * pace; me.lateral = st.lateral; const c = { pedal: 0, brake: 0, steer: 0 }; out = relax(c, st, b, me, pals, h, g, pace, out, dt);
    stepRide(st, b, c, g, 0, -(h - 0.5), h - 0.65, dt); me.s += advance(me, pals, st.v * pace * dt) * dir; me.lateral = st.lateral; r.right = Math.max(r.right, st.lateral); if (st.lateral > laneOf(h) + 0.4) r.out += dt; if (t > 5) r.slowest = Math.min(r.slowest, st.v);
    for (const p of pals) stepTraveller(p, [me, ...pals.filter((x) => x !== p)], half(p.s), p.want, dt); for (const [i, p] of pals.entries()) { if (clash(me, p)) r.hits.push(`player and ${i} at ${t.toFixed(1)} s`); for (const x of pals.slice(i + 1)) if (clash(p, x)) r.hits.push(`others at ${t.toFixed(1)} s`); }
  }
  r.passed = pals.every((p) => p.dir !== dir || (me.s - p.s) * dir > 0); return r;
}
const pal = (s: number, want: number, dir: 1 | -1, half: number) => ({ s, v: want, want, dir, lateral: laneOf(half) });
describe('relax mode shares the path', () => {
  for (const bike of BIKE_IDS) for (const half of [1.5, 2, 3.4]) for (const dir of [1, -1] as const) it(`${bike} goes round a slower rider on the right, ${half * 2} m wide, ${dir > 0 ? 'south' : 'north'}bound`, () => {
    const c = BIKES[bike].cruise, r = run(bike, () => half, [pal(35 * dir, c * 0.7, dir, half)], { dir }); expect(r.hits).toEqual([]); expect(r.passed).toBe(true); expect(r.right).toBeGreaterThan(laneOf(half) + 0.6); expect(r.end.lateral).toBeCloseTo(laneOf(half), 0); expect(r.slowest).toBeGreaterThan(c * 0.55); // back on the left afterwards, and no need to brake
  });
  for (const pace of [1, 2, 4]) it(`waits behind while someone comes the other way, at pace ${pace}`, () => { const half = 1.5, c = BIKES.cross.cruise, r = run('cross', () => half, [pal(14, c * 0.6, 1, half), pal(75 * pace, 5.2, -1, half)], { pace }); expect(r.hits).toEqual([]); expect(r.passed).toBe(true); });
  for (const bike of BIKE_IDS) for (const half of [1.5, 2, 3.4]) for (const pace of [1, 2, 4]) it(`${bike} pops over to pass and comes right back, ${half * 2} m wide, at pace ${pace}`, () => {
    const r = run(bike, () => half, [pal(60 * pace, BIKES[bike].cruise * 0.75, 1, half)], { pace }); expect(r.hits).toEqual([]); expect(r.passed).toBe(true); expect(r.out).toBeGreaterThan(1); expect(r.out).toBeLessThan(6); expect(r.end.lateral).toBeCloseTo(laneOf(half), 1);
  });
  it('stays left when there is nobody to pass', () => { const r = run('ebike', () => 2, [pal(60, 9, 1, 2)]); expect(r.right).toBeLessThan(laneOf(2) + 0.1); expect(r.hits).toEqual([]); });
  it('does not turn back into the rider beside it', () => { const me: Traveller = { s: 0, v: 5, dir: 1, lateral: 0.8 }; for (const g of [-LENGTH + 0.1, 0, LENGTH - 0.1]) expect(plan(me, [{ s: g, v: 4, dir: 1, lateral: -0.35 }], 1.5, 5).lateral).toBeGreaterThan(0.4); });
  it('busy days: nobody ever rides through anybody', () => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, bad: string[] = []; let stuck = 0;
    for (let k = 0; k < 240; k++) { const w0 = 1.5 + rnd() * 2, w1 = 1.5 + rnd() * 2, half = (s: number) => (Math.floor(Math.abs(s) / 90) % 2 ? w0 : w1), wide = (s: number) => { const q = (Math.abs(s) % 90) / 90; return q > 0.9 ? half(s) + ((half(Math.abs(s) + 90) - half(s)) * (q - 0.9)) / 0.1 : half(s); }, dir = k % 2 ? 1 : -1, bike = BIKE_IDS[k % BIKE_IDS.length], c = BIKES[bike].cruise, n = 1 + Math.floor(rnd() * 4), pace = [1, 1, 2, 4][Math.floor(k / 4) % 4];
      const pals = Array.from({ length: n }, (_, i) => { const on = rnd() < 0.5, s = dir * (12 + i * 14 + rnd() * 8 + (on ? 120 : 0)); return pal(s, on ? 4 + rnd() * 2.5 : c * (0.55 + rnd() * 0.5), (on ? -dir : dir) as 1 | -1, wide(s)); });
      const r = run(bike, wide, pals, { pace, dir, time: 70, grade: (rnd() - 0.5) * 0.06 }); if (r.hits.length) bad.push(`${k} (${bike}, pace ${pace}): ${r.hits[0]}`); if (Math.abs(r.end.s) < 40) stuck++; }
    expect(bad).toEqual([]); expect(stuck).toBe(0);
  });
});
