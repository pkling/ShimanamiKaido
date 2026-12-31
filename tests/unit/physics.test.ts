import { describe, expect, it } from 'vitest';
import { BIKE_IDS, BIKES } from '../../src/core/bikes';
import { assistRatio, cruisePedal, newRide, stepRide } from '../../src/core/physics';
const go = { pedal: 0.6, brake: 0, steer: 0 }, run = (id: (typeof BIKE_IDS)[number], secs: number, grade: number, input = go, dt = 1 / 60) => { const r = newRide(); for (let t = 0; t < secs; t += dt) stepRide(r, BIKES[id], input, grade, 0, -2, 2, dt); return r; };
describe('e-bike assist follows Japanese law', () => {
  it('is 2:1 up to 10 km/h and gone at 24 km/h', () => { expect(assistRatio(5 / 3.6)).toBe(2); expect(assistRatio(10 / 3.6)).toBeCloseTo(2, 5); expect(assistRatio(17 / 3.6)).toBeCloseTo(1, 5); expect(assistRatio(24 / 3.6)).toBeCloseTo(0, 9); expect(assistRatio(40 / 3.6)).toBe(0); });
  it('only the e-bike and the cargo bike have a motor', () => { for (const id of BIKE_IDS) expect(run(id, 8, 0.03).motor > 0, id).toBe(id === 'ebike' || id === 'cargo'); });
});
describe.each(BIKE_IDS)('%s', (id) => {
  it('reaches a believable easy speed on the flat', () => { const v = run(id, 90, 0).v * 3.6; expect(v).toBeGreaterThan(9); expect(v).toBeLessThan(26); });
  it('never stalls on the steepest climb of the route', () => { expect(run(id, 60, 0.11).v).toBeGreaterThan(0.8); });
  it('never runs away downhill', () => { expect(run(id, 120, -0.11).v).toBeLessThanOrEqual(BIKES[id].maxSpeed * 1.05); expect(run(id, 120, -0.11, { pedal: 0, brake: 0, steer: 0 }).v).toBeLessThanOrEqual(BIKES[id].maxSpeed * 1.05); });
  it('stops with the brake, and stays stopped', () => { const r = run(id, 30, 0); for (let i = 0; i < 400; i++) stepRide(r, BIKES[id], { pedal: 0, brake: 1, steer: 0 }, 0, 0, -2, 2, 1 / 60); expect(r.v).toBe(0); });
  it('stays on the path however hard it is steered', () => { for (const steer of [-1, 1]) { const r = run(id, 40, 0, { pedal: 1, brake: 0, steer }); expect(Math.abs(r.lateral)).toBeLessThan(2.15); } });
  it('rides the same at 30 and 120 frames a second', () => { expect(run(id, 40, 0.02, go, 1 / 30).v).toBeCloseTo(run(id, 40, 0.02, go, 1 / 120).v, 1); });
  it('slows for bends', () => { const r = newRide(), b = BIKES[id]; for (let i = 0; i < 3600; i++) stepRide(r, b, { pedal: 1, brake: 0, steer: 0 }, -0.03, 0.12, -2, 2, 1 / 60); expect(r.v).toBeLessThan(Math.sqrt(2.6 / 0.12) + 1); });
  it('relax mode settles near cruising pace', () => { const r = newRide(), b = BIKES[id]; for (let i = 0; i < 60 * 90; i++) stepRide(r, b, { pedal: cruisePedal(b, r.v, 0), brake: 0, steer: 0 }, 0, 0, -2, 2, 1 / 60); expect(r.v).toBeGreaterThan(b.cruise * 0.8); expect(r.v).toBeLessThan(b.cruise * 1.2); });
});
it('climbs: e-bike beats cross bike beats mamachari', () => { const [e, c, m] = (['ebike', 'cross', 'mamachari'] as const).map((b) => run(b, 60, 0.05).v); expect(e).toBeGreaterThan(c); expect(c).toBeGreaterThan(m); });
