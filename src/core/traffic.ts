/** Sharing the path. Everyone keeps left; a slower rider is passed on the right with room to spare, but only when nobody is coming the other
 *  way for long enough, and otherwise followed at a distance. The player's relax mode and all other riders go by the same rules. */
import { clamp, damp } from './math';
/** One rider: metres along the route, speed over the ground, way along the route, metres right of the middle as they see it. */
export interface Traveller { s: number; v: number; dir: 1 | -1; lateral: number; /** how much longer than an ordinary bicycle, m, counted from the middle */ long?: number }
/** Bicycle length with a little air, m, and how far apart two riders' lines have to be to go past each other. */
export const LENGTH = 2.3, CLEAR = 0.8;
const GAP = 1.15, PUSH = 1.4;
export const laneOf = (half: number) => -(half - 1.15);
export interface Plan { /** where to ride, m right of the middle */ lateral: number; /** highest speed that is safe behind whoever is in the way */ cap: number; /** going round someone */ passing: boolean }
/** What a sensible rider does next. `brakes`: comfortable braking, m/s². */
export function plan(me: Traveller, others: readonly Traveller[], half: number, want: number, brakes = 1.6): Plan {
  const lane = laneOf(half), left = Math.min(lane, -(half - 0.6)), right = half - 0.7, out: Plan = { lateral: lane, cap: Infinity, passing: false }; let away = false, hold = false;
  const rel = others.map((o) => ({ gap: (o.s - me.s) * me.dir, same: o.dir === me.dir, v: o.dir === me.dir ? o.v : -o.v, lat: o.dir === me.dir ? o.lateral : -o.lateral, len: LENGTH + (o.long ?? 0) + (me.long ?? 0) }));
  for (const o of rel) if (!o.same && o.gap > -o.len && o.gap < 12 + (me.v - o.v) * 3) away = true; // someone is coming: give them the other half
  for (const o of rel) {
    if (!o.same || o.gap > 14 + Math.max(want - o.v, 0) * 4 || o.gap < -(o.len + 1.5)) continue; const beside = Math.abs(o.gap) < o.len; if (!beside && o.gap > 0 && want < o.v + 0.25) continue; if (!beside && o.gap < 0 && me.v < o.v) continue; // they are the faster one
    const line = Math.min(o.lat + GAP, right), time = (Math.max(o.gap, 0) + o.len + 4) / Math.max(want - o.v, PUSH) + 2;
    const met = rel.some((q) => !q.same && q.gap > -q.len && q.gap - (Math.max(me.v, want) - q.v) * time < 6);
    if (beside ? me.lateral > o.lat : line - o.lat >= CLEAR && !met) { out.lateral = Math.max(out.lateral, line); out.passing = true; }
  }
  if (away && !out.passing) out.lateral = left;
  if (out.passing && me.lateral < lane + 0.5 && rel.some((o) => o.same && o.gap < 0 && o.gap > -14 && o.v > me.v + 0.4 && o.lat > lane + 0.4)) { out.passing = false; out.lateral = left; } // let a faster one by before pulling out
  for (const o of rel) if (Math.abs(o.gap) < o.len + 0.4) out.lateral = o.lat > me.lateral ? Math.min(out.lateral, Math.max(o.lat - CLEAR, left)) : Math.max(out.lateral, Math.min(o.lat + CLEAR, half - 0.65)); // never lean on a neighbour
  for (const o of rel) { // nobody rides into anybody: without room beside them, now or where this is heading, stay behind
    const now = Math.abs(o.lat - me.lateral) < CLEAR, soon = !out.passing && Math.abs(o.lat - out.lateral) < CLEAR; if (o.gap <= 0 || o.gap > 40 + me.v * 2 || !(now || (soon && o.same))) continue;
    const room = Math.max(o.gap - o.len - 0.9, 0), stop = o.same ? o.v + Math.sqrt(2 * brakes * room) : Math.sqrt(brakes * room); out.cap = Math.min(out.cap, stop); if (!now && me.v > stop + 0.3) hold = true;
  }
  if (hold) out.lateral = me.lateral; // too fast to tuck in yet: slow down first
  return out;
}
/** Is someone going by, or about to, on this rider's right? Then keep left and let them. */
export const beingPassed = (me: Traveller, others: readonly Traveller[]) => others.some((o) => { const g = (o.s - me.s) * me.dir; return o.dir === me.dir && o.lateral > me.lateral + 0.3 && o.v > me.v - 0.3 && g < LENGTH && g > -7; });
/** The part of a step forward that does not end in the back of another rider: the last resort, for when somebody swerves. */
export function advance(me: Traveller, others: readonly Traveller[], ds: number) { for (const o of others) { const g = (o.s - me.s) * me.dir; if (g > 0 && Math.abs((o.dir === me.dir ? o.lateral : -o.lateral) - me.lateral) < 0.7) ds = Math.min(ds, Math.max(g - 1.95 - (o.long ?? 0) - (me.long ?? 0), 0)); } return ds; }
/** Move one of the other riders on. `want` is the pace they would keep alone. */
export function stepTraveller(p: Traveller, others: readonly Traveller[], half: number, want: number, dt: number) {
  const q = plan(p, others, half, want), passed = !q.passing && beingPassed(p, others), v = Math.min(q.passing ? want + 0.5 : passed ? want * 0.85 : want, q.cap);
  p.v = q.cap < p.v ? Math.max(q.cap, p.v - 5 * dt) : damp(p.v, v, 1.2, dt); const to = passed ? -(half - 0.6) : q.lateral; p.lateral += clamp(to - p.lateral, -0.8 * dt, 0.8 * dt); p.s += advance(p, others, p.v * dt) * p.dir; return q;
}
/** Relax mode's hands on the bars: steering and brakes that follow a plan. `pace` is the setting that speeds the ride over the ground. */
export const follow = (q: Plan, lateral: number, v: number, pace: number) => ({ steer: clamp((q.lateral - lateral) * 1.3, -0.75, 0.75), brake: v * pace > q.cap ? clamp((v * pace - q.cap) * 0.8, 0.05, 1) : 0, push: q.passing });
