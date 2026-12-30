import type { BikeSpec } from './bikes';
import { clamp, damp } from './math';
const G = 9.81, RHO = 1.2, ETA = 0.95;

/** Legal e-bike assist ratio in Japan: 2:1 up to 10 km/h, tapering linearly to nothing at 24 km/h. */
export function assistRatio(v: number) { const k = v * 3.6; return k <= 10 ? 2 : k >= 24 ? 0 : (2 * (24 - k)) / 14; }

export interface RideInput { /** 0..1 pedal effort */ pedal: number; /** 0..1 */ brake: number; /** -1..1, right positive */ steer: number }
export interface RideState { v: number; lateral: number; /** lateral velocity */ vl: number; crank: number; cadence: number; power: number; motor: number; gear: number; coasting: boolean; lean: number }
export const newRide = (lateral = 0): RideState => ({ v: 0, lateral, vl: 0, crank: 0, cadence: 0, power: 0, motor: 0, gear: 0, coasting: true, lean: 0 });

export const resist = (b: BikeSpec, v: number, grade: number) => b.mass * G * (Math.sin(Math.atan(grade)) + b.crr) + 0.5 * RHO * b.cda * v * v;

/** Advance the ride. Never stalls uphill, never runs away downhill: the rider feathers the brakes for you. */
export function stepRide(r: RideState, b: BikeSpec, input: RideInput, grade: number, curvature: number, minLat: number, maxLat: number, dt: number) {
  const pedal = clamp(input.pedal, 0, 1), brake = clamp(input.brake, 0, 1);
  const want = pedal > 0.02 && !(brake > 0) ? (pedal <= 0.6 ? (b.easy * pedal) / 0.6 : b.easy + ((b.push - b.easy) * (pedal - 0.6)) / 0.4) : 0;
  const steep = 1 + clamp(grade, 0, 0.1) * 7; // people push a little harder uphill
  const tooFast = clamp((b.maxSpeed * 0.78 - r.v) / (b.maxSpeed * 0.12), 0, 1); // spun out: stop pedalling
  r.power = damp(r.power, want * steep * tooFast, 5, dt); if (r.power < 0.5) r.power = 0; // legs take a moment to change their mind
  r.motor = b.assist ? Math.min(r.power * assistRatio(r.v), 250) : 0;
  const drive = ((r.power + r.motor) * ETA) / Math.max(r.v, 1.1);
  let a = (drive - (r.v > 0.05 || grade < 0 ? resist(b, r.v, grade) : Math.min(drive, resist(b, r.v, grade)))) / (b.mass * 1.02);
  a = clamp(a, -2.2, pedal > 0.02 ? 1.1 : 2);
  // gentle speed governor for descents and bends
  const bend = Math.sqrt(2.6 / Math.max(Math.abs(curvature), 1e-3)), limit = Math.min(b.maxSpeed, Math.max(bend, 2.6));
  if (r.v > limit) a = Math.min(a, -(r.v - limit) * 1.4);
  if (brake > 0) a -= brake * 3.4;
  r.v = Math.max(0, r.v + a * dt);
  if (pedal > 0.3 && brake === 0) r.v = Math.max(r.v, Math.min(1.35 * (b.wheel / 0.34), r.v + 0.6 * dt)); // nobody has to get off and push
  if (brake > 0 && r.v < 0.15) r.v = 0;
  if (pedal < 0.02 && r.v < 0.25 && Math.abs(grade) < 0.012) r.v = 0;
  // steering: ease across the lane, a soft shoulder at each side
  const target = clamp(input.steer, -1, 1) * Math.min(1.5, 0.25 + r.v * 0.28); r.vl = damp(r.vl, target, 4.5, dt);
  r.lateral += r.vl * dt * Math.min(1, r.v);
  if (r.lateral < minLat) { r.lateral = damp(r.lateral, minLat, 6, dt); r.vl = Math.max(r.vl, 0); } else if (r.lateral > maxLat) { r.lateral = damp(r.lateral, maxLat, 6, dt); r.vl = Math.min(r.vl, 0); }
  const leanT = clamp(Math.atan((r.v * r.v * curvature) / G) * 0.9 + r.vl * 0.085, -0.38, 0.38); r.lean = damp(r.lean, leanT, 5, dt);
  // drivetrain
  r.coasting = r.power < (r.coasting ? b.easy * 0.22 : b.easy * 0.06); // two thresholds, so the feet don't flutter between pedalling and freewheeling
  const rev = r.v / (2 * Math.PI * b.wheel), ideal = 1.12; let g = 0; for (let i = 0; i < b.gears.length; i++) if (Math.abs(rev / b.gears[i] - ideal) < Math.abs(rev / b.gears[g] - ideal)) g = i;
  if (Math.abs(rev / b.gears[r.gear] - ideal) > Math.abs(rev / b.gears[g] - ideal) + 0.12) r.gear = g;
  r.cadence = damp(r.cadence, r.coasting ? 0 : rev / b.gears[r.gear], 6, dt); r.crank = (r.crank + r.cadence * 2 * Math.PI * dt) % (Math.PI * 2);
  return r;
}

/** Effort that holds the bike's natural cruising pace: used by "relax" (auto-ride). */
export function cruisePedal(b: BikeSpec, v: number, grade: number) {
  const target = b.cruise * clamp(1 - grade * 9, 0.42, 1.25), k = clamp(0.6 + (target - v) * 0.5 + clamp(grade, 0, 0.1) * 5, 0, 1);
  return k * clamp((target * 1.24 - v) / (target * 0.18), 0, 1); // eases off, never snaps off
}
