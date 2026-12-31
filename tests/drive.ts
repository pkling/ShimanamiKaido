/** Rides among cars and other cyclists, stepped as game.ts steps them. */
import { BIKES } from '../src/core/bikes';
import { BODY, CarTraffic, spot, stretches, type Car } from '../src/core/cars';
import { Earthworks } from '../src/core/geo';
import { newRide, stepRide } from '../src/core/physics';
import { advance, keep, laneOf, relax, stepTraveller, type Traveller } from '../src/core/traffic';
import { route as R, scenery, terrain } from './helpers';
/* long simulations */ export const LONG = 60_000;
export const S = scenery(), E = new Earthworks(R, terrain(), S.motorways, S.roads), ALL = stretches(R, E, S.roads), half = (s: number) => R.widthAt(s) / 2;
export const random = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
/** Metres of air between a bicycle (0.6 m across) and a car side by side, negative when they touch; Infinity when one is past the other. */
const air = (c: Car, o: Traveller) => { const b = BODY(c); return Math.abs(o.s - c.u) > b.hl + 0.9 + (o.long ?? 0) ? Infinity : Math.abs((o.dir === c.dir ? o.lateral : -o.lateral) - c.lateral) - b.hw - 0.3; };
/** Does a bicycle touch the car, seen from above, wherever the two roads lead? */
const touch = (T: CarTraffic, c: Car, o: Traveller) => { const p = spot(R, T.now!, c.u), q = R.at(o.s), g = c.lateral * c.dir, f = o.lateral * o.dir, dx = q.x - q.tz * f - p.x + p.tz * g, dz = q.z + q.tx * f - p.z - p.tx * g, b = BODY(c); return Math.abs(q.h - p.h) < 2 && Math.abs(dx * p.tx + dz * p.tz) < b.hl + 0.6 && Math.abs(-dx * p.tz + dz * p.tx) < b.hw + 0.25; };
interface Out { bad: string[]; tight: number; passed: number; met: number; near: number; pops: string[]; end: number; slow: number; stuck: number; most: number }
/** A ride among cars and other cyclists, as game.ts runs it. `swerve`: the player steers wherever they like instead of relaxing. */
export function ride(seed: number, from: number, o: { dir?: 1 | -1; pace?: number; time?: number; pals?: number; swerve?: boolean; rest?: boolean } = {}): Out {
  const rnd = random(seed), T = new CarTraffic(R, ALL, rnd), dir = o.dir ?? 1, pace = o.pace ?? 1, b = BIKES.cross, dt = 1 / 30, st = newRide(laneOf(half(from))), me: Traveller = { s: from, v: 0, dir, lateral: st.lateral, long: b.long }, r: Out = { bad: [], tight: 9, passed: 0, met: 0, near: 0, pops: [], end: 0, slow: 0, stuck: 0, most: 0 }; st.v = 5; let out = false, aim = 0; const side = new Map<Car, number>(), still = new Map<Car, number>();
  const pals = Array.from({ length: o.pals ?? 0 }, (_, i) => { const on = i % 2 === 1, s = from + dir * (30 + i * 45), d = (on ? -dir : dir) as 1 | -1; return { s, v: 4, want: 3.6 + rnd(), dir: d, lateral: laneOf(half(s)) }; });
  for (let t = 0; t < (o.time ?? 240); t += dt) {
    const before = new Set(T.cars); T.step(dt, me.s, dir, [me, ...pals], pace, 1); const seen = T.seen(pace), h = half(me.s); r.most = Math.max(r.most, T.cars.length);
    if (t > 0 && before.size) { for (const c of T.cars) if (!before.has(c) && Math.abs(c.u - me.s) < 125) r.pops.push(`came at ${(c.u - me.s).toFixed(0)} m, s=${me.s.toFixed(0)}`); }
    if (!o.rest) {
      const c = { pedal: 0, brake: 0, steer: 0 }; me.v = st.v * pace; if (o.swerve) { if (rnd() < dt / 2) aim = -(h - 0.6) + rnd() * (2 * h - 1.3); c.pedal = rnd() < 0.9 ? 0.5 : 0; c.steer = Math.max(-1, Math.min(1, (aim - st.lateral) * 2)); } else out = relax(c, st, b, me, [...pals, ...seen], h, 0, pace, out, dt);
      const l0 = st.lateral; stepRide(st, b, c, 0, 0, -(h - 0.5), h - 0.65, dt); st.lateral = keep(l0, st.lateral, me, seen); me.s += advance({ ...me, lateral: st.lateral }, o.swerve ? seen : [...pals, ...seen], st.v * pace * dt) * dir; me.lateral = st.lateral;
    } else me.v = 0;
    for (const p of pals) stepTraveller(p, [me, ...pals.filter((x) => x !== p), ...seen], half(p.s), p.want, dt);
    for (const c of T.cars) {
      const x = (c.u - me.s) * dir, was = side.get(c); if (was !== undefined && Math.sign(was) !== Math.sign(x) && Math.abs(x) < 30) { if (c.dir === dir) { if (x > 0) r.passed++; } else r.met++; } side.set(c, x);
      for (const q of [me, ...pals]) { if (touch(T, c, q)) r.bad.push(`from above: ${c.truck ? 'truck' : 'car'} u=${c.u.toFixed(0)} ${c.dir} v ${c.v.toFixed(1)} lat ${c.lateral.toFixed(1)}, bicycle s=${q.s.toFixed(0)} ${q.dir} t=${t.toFixed(1)}`); if (q.s < T.now!.a || q.s > T.now!.b) continue; const g = air(c, q); if (g < 0) r.bad.push(`car (${c.truck ? 'truck' : 'car'} ${c.dir}, lat ${c.lateral.toFixed(2)}, v ${c.v.toFixed(1)}) on ${q === me ? 'player' : 'other'} (lat ${q.lateral.toFixed(2)} ${q.dir}, gap ${((q.s - c.u) * c.dir).toFixed(1)}) t=${t.toFixed(1)} s=${q.s.toFixed(0)}`); if (g < Infinity && c.v > 2) r.tight = Math.min(r.tight, g); }
      for (const d of T.cars) if (d !== c && Math.abs(d.u - c.u) < BODY(c).hl + BODY(d).hl && Math.abs(c.lateral - (c.dir === d.dir ? 1 : -1) * d.lateral) < BODY(c).hw + BODY(d).hw) r.bad.push(`cars at t=${t.toFixed(1)}, ${c.dir}${d.dir} lat ${c.lateral.toFixed(2)} ${d.lateral.toFixed(2)}`);
      const w = c.v < 0.3 ? (still.get(c) ?? 0) + dt : 0; still.set(c, w); r.stuck = Math.max(r.stuck, w); if (c.lateral + BODY(c).hw > spot(R, T.now!, c.u).half + 0.05 || c.lateral - BODY(c).hw < -spot(R, T.now!, c.u).half - 0.05) r.bad.push(`off the road s=${c.u.toFixed(0)} lat ${c.lateral.toFixed(2)}`);
    }
  }
  r.end = Math.abs(me.s - from); return r;
}
