/** Light traffic on the stretches where the route is an ordinary road. Drivers keep left, wait behind a cyclist until the other side is clear,
 *  then go round with room to spare. They come and go along the mapped side roads, far from the rider. No drawing here: src/render/scenery.ts does that. */
import { SIDE_HALF, type Earthworks, type Lines, type Route } from './geo';
import { clamp, damp, lerp } from './math';
import { LENGTH, type Traveller } from './traffic';
export interface Car { /** metres along the stretch; equal to the route's own metres while on it */ u: number; dir: 1 | -1; v: number; /** metres right of the middle as the driver sees it */ lateral: number; vl: number; want: number; truck: boolean; tint: number; passing: boolean }
/** Half length and half width of the bodies in tools/blender/street.py, m. */
export const BODY = (c: Pick<Car, 'truck'>) => (c.truck ? { hl: 3.9, hw: 1.25 } : { hl: 1.75, hw: 0.75 });
/** Air left between a car and a cyclist's elbow when going past, m; half a bicycle, across and along. */
export const ROOM = 1.2; const ELBOW = 0.32, BIKE = 0.9;
/** How far cars are kept from the rider when they appear or go, ahead (in view) and behind, m. */
const REACH = 700, AHEAD = 260, BEHIND = 130;
/** Mean time between cars, s: from behind and from ahead. */
const EVERY = { same: 70, other: 38 };
interface Way { x: number[]; z: number[]; h: number[]; half: number; length: number }
export interface Stretch { a: number; b: number; /** the side roads that carry on at either end */ ends: [Way | null, Way | null]; u0: number; u1: number }
const STEP = 3;
/** Every length of shared road worth driving on: cars leave the short links between two cycle paths alone. */
export function sharedRuns(R: Route, least = 600) {
  const out: [number, number][] = []; let from = -1;
  for (let i = 0; i <= R.n; i++) { const on = i < R.n && R.shareAt(i * R.step) < 1e-3; if (on && from < 0) from = i; if (!on && from >= 0) { if ((i - 1 - from) * R.step >= least) out.push([from * R.step, (i - 1) * R.step]); from = -1; } }
  return out;
}
/** Where traffic leaves the route near one end of a shared stretch, and the mapped road it goes on by, as a smooth line starting there. The route often turns off
 *  the main road by a small link to a bridge ramp; cars go straight on at that junction and leave the link alone. */
function carryOn(R: Route, E: Earthworks, l: Lines, end: number, dir: 1 | -1, room: number): { at: number; way: Way } | null {
  const [X, , Z] = l.xyz, o = R.at(end), F = 1300, id = new Map<string, number>(), px: number[] = [], pz: number[] = [], half: number[] = [], link: number[][] = [];
  const node = (x: number, z: number, w: number) => { const k = `${Math.round(x)}:${Math.round(z)}`; let n = id.get(k); if (n === undefined) { n = px.length; id.set(k, n); px.push(x); pz.push(z); half.push(w); link.push([]); } return n; };
  for (let k = 0; k < l.count; k++) { if (l.cls[k] < 1 || l.cls[k] > 5) continue; for (let i = l.start[k]; i < l.start[k + 1] - 1; i++) { if (Math.abs(X[i] - o.x) > F || Math.abs(Z[i] - o.z) > F) continue; const w = SIDE_HALF[l.cls[k]], n = Math.max(1, Math.ceil(Math.hypot(X[i + 1] - X[i], Z[i + 1] - Z[i]) / 12)); let a = node(X[i], Z[i], w); for (let q = 1; q <= n; q++) { const b = node(lerp(X[i], X[i + 1], q / n), lerp(Z[i], Z[i + 1], q / n), w); if (a !== b) { link[a].push(b); link[b].push(a); } a = b; } } }
  const onRoute = (x: number, z: number) => { const g = E.nearest(x, z, true); return g.i >= 0 && R.path[g.i] === 0 && g.d2 < 16; };
  let best: { cost: number; line: number[]; at: number } | null = null;
  for (let off = 0; off < Math.min(520, room / 3); off += 8) for (let n = 0, p = R.at(end - dir * off), tx = p.tx * dir, tz = p.tz * dir; n < px.length; n++) {
    const dx = px[n] - p.x, dz = pz[n] - p.z, d = Math.hypot(dx, dz), on = dx * tx + dz * tz; if (d < 6 || d > 45 || on < d * 0.6) continue;
    for (const m of link[n]) { // always the straightest way on
      const line = [n, m]; let len = Math.hypot(px[m] - px[n], pz[m] - pz[n]), turn = 0, ok = ((px[m] - px[n]) * dx + (pz[m] - pz[n]) * dz) / len / d > 0.3; const seen = new Set(line);
      while (ok && len < 700) { const b = line[line.length - 1], a = line[line.length - 2], ux = px[b] - px[a], uz = pz[b] - pz[a], ul = Math.hypot(ux, uz); let c = -1, cos = 0.35; for (const q of link[b]) { if (seen.has(q)) continue; const vx = px[q] - px[b], vz = pz[q] - pz[b], e = (ux * vx + uz * vz) / ul / Math.hypot(vx, vz); if (e > cos) { cos = e; c = q; } } if (c < 0) break; turn += 1 - cos; seen.add(c); line.push(c); len += Math.hypot(px[c] - px[b], pz[c] - pz[b]); if (onRoute(px[c], pz[c])) ok = false; }
      if (!ok || len < 280) continue; const cost = d * 0.5 + off * 0.12 + (1 - on / d) * 60 + turn * 12 - Math.min(len, 500) * 0.12 + half[n] * -14; if (!best || cost < best.cost) best = { cost, line, at: end - dir * off };
    }
  }
  if (!best) return null; const p = R.at(best.at), tx = p.tx * dir, tz = p.tz * dir, L = best.line, w = Math.min(...L.map((n) => half[n])), qx = [p.x], qz = [p.z], n0 = L[0], n1 = L[1], d = Math.hypot(px[n0] - p.x, pz[n0] - p.z), e = Math.hypot(px[n1] - px[n0], pz[n1] - pz[n0]), vx = (px[n1] - px[n0]) / e, vz = (pz[n1] - pz[n0]) / e;
  for (let k = 1, m = Math.ceil(d / STEP); k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = 3 * t2 - 2 * t3, f = t3 - t2; qx.push(a * p.x + b * d * tx + c * px[n0] + f * d * vx); qz.push(a * p.z + b * d * tz + c * pz[n0] + f * d * vz); }
  for (const n of L) { qx.push(px[n]); qz.push(pz[n]); }
  // even steps, corners rounded, the first few metres still in line with the road
  const even = (x: number[], z: number[]) => { const ox = [x[0]], oz = [z[0]]; let need = STEP; for (let i = 1; i < x.length; i++) { let ax = x[i - 1], az = z[i - 1], g = Math.hypot(x[i] - ax, z[i] - az); while (g >= need) { ax += ((x[i] - ax) * need) / g; az += ((z[i] - az) * need) / g; g -= need; ox.push(ax); oz.push(az); need = STEP; } need -= g; } return [ox, oz]; };
  let [x, z] = even(qx, qz); for (let k = 0; k < 8; k++) { const f = (v: number[]) => v.map((o, i) => (i < 2 || i > v.length - 2 ? o : (v[i - 1] + 2 * o + v[i + 1]) / 4)); x = f(x); z = f(z); } [x, z] = even(x, z);
  let h = x.map((v, i) => Math.max(E.paving(v, z[i]), i * STEP < 45 ? (() => { const g = E.nearest(v, z[i], true); return g.i >= 0 && g.d2 < (R.widthAt(g.i * R.step) / 2) ** 2 ? g.h : -99; })() : -99)); h[0] = p.h; for (let k = 0; k < 2; k++) h = h.map((v, i) => (i < 1 || i * STEP > 40 /* beyond the junction, exactly on the road as drawn */ || i > h.length - 2 ? v : (h[i - 1] + 2 * v + h[i + 1]) / 4));
  return { at: best.at, way: { x, z, h, half: w, length: (x.length - 1) * STEP } };
}
export const stretches = (R: Route, E: Earthworks, l: Lines): Stretch[] => sharedRuns(R).map(([a, b]) => { const s = carryOn(R, E, l, a, -1, b - a), e = carryOn(R, E, l, b, 1, b - a), a1 = s?.at ?? a, b1 = e?.at ?? b; return { a: a1, b: b1, ends: [s?.way ?? null, e?.way ?? null], u0: a1 - (s?.way.length ?? 0), u1: b1 + (e?.way.length ?? 0) }; });
export interface Spot { x: number; z: number; h: number; tx: number; tz: number; grade: number; half: number; route: boolean }
/** Where a place on a stretch is. The tangent points towards growing u. */
export function spot(R: Route, S: Stretch, u: number): Spot {
  if (u >= S.a && u <= S.b) { const p = R.at(u); return { x: p.x, z: p.z, h: p.h + 0.015, tx: p.tx, tz: p.tz, grade: p.grade, half: R.widthAt(u) / 2, route: true }; }
  const back = u < S.a, w = S.ends[back ? 0 : 1], q = back ? S.a - u : u - S.b, g = back ? -1 : 1; if (!w) return spot(R, S, clamp(u, S.a, S.b));
  const at = (d: number) => { const i = clamp(Math.floor(d / STEP), 0, w.x.length - 2), t = d / STEP - i; return [lerp(w.x[i], w.x[i + 1], t), lerp(w.z[i], w.z[i + 1], t), lerp(w.h[i], w.h[i + 1], t)]; }, d = clamp(q, 0, w.length), [x, z, h] = at(d), c = at(Math.max(d - 2, 0)), e = at(Math.min(d + 2, w.length)), dx = e[0] - c[0], dz = e[1] - c[1], L = Math.hypot(dx, dz) || 1;
  return { x, z, h: h + 0.015, tx: (dx / L) * g, tz: (dz / L) * g, grade: ((e[2] - c[2]) / L) * g, half: lerp(R.widthAt(back ? S.a : S.b) / 2, w.half, clamp(d / 30, 0, 1)), route: false };
}
/** Middle of a driver's lane. */
export const laneFor = (half: number, hw: number) => Math.max(-0.42 * half, -(half - hw - 0.15));
interface Other { gap: number; same: boolean; v: number; lat: number; reach: number; hw: number; car: boolean }
export class CarTraffic {
  readonly cars: Car[] = []; now: Stretch | null = null; private wait = { same: 6, other: 3 };
  constructor(private R: Route, readonly all: Stretch[], private rnd: () => number = Math.random) {}
  clear() { this.cars.length = 0; this.now = null; }
  private make(u: number, dir: 1 | -1): Car { const truck = this.rnd() < 0.12, want = truck ? 9 + this.rnd() : 9.5 + this.rnd() * 2; return { u, dir, v: want, lateral: laneFor(spot(this.R, this.now!, u).half, BODY({ truck }).hw), vl: 0, want, truck, tint: Math.floor(this.rnd() * 8), passing: false }; }
  private vacant(u: number, d: number) { return this.cars.every((c) => Math.abs(c.u - u) > d); }
  /** Cars come and go out of the rider's sight. `busy`: 1 by day, less at night. */
  private flow(s: number, dir: 1 | -1, busy: number, dt: number, riders: readonly Traveller[]) {
    const S = this.all.find((q) => s > q.a - REACH && s < q.b + REACH) ?? null;
    if (S !== this.now) {
      this.cars.length = 0; this.now = S; if (!S) return; // a stretch is taken up from 700 m away, or on arrival by the map
      for (const g of [1, -1] as const) for (let u = Math.max(S.u0, s - REACH) + this.rnd() * 420; u < Math.min(S.u1, s + REACH); u += 160 + this.rnd() * 560) if (Math.abs(u - s) > 70 && this.vacant(u, 30) && riders.every((r) => Math.abs(r.s - u) > 40) && this.rnd() < busy) this.cars.push(this.make(u, g));
    }
    if (!S) return;
    for (let i = this.cars.length - 1; i >= 0; i--) { const c = this.cars[i]; if (Math.abs(c.u - s) > REACH + 60 || (c.dir > 0 ? c.u >= S.u1 - 1 : c.u <= S.u0 + 1)) this.cars.splice(i, 1); }
    for (const k of ['same', 'other'] as const) {
      this.wait[k] -= dt * busy; if (this.wait[k] > 0) continue; const g = (k === 'same' ? dir : -dir) as 1 | -1, u = clamp(s - g * REACH, S.u0 + 2, S.u1 - 2), ahead = (u - s) * dir > 0;
      if ((s - u) * g < (ahead ? AHEAD : BEHIND) || !this.vacant(u, 45) || riders.some((r) => Math.abs(r.s - u) < 45)) { this.wait[k] = 3; continue; }
      this.cars.push(this.make(u, g)); this.wait[k] = EVERY[k] * (0.35 - Math.log(1 - this.rnd() * 0.93) * 0.65);
    }
  }
  /** One step. `pace` speeds everything over the ground alike, as it does the rider. Riders' speeds are over the ground. */
  step(dt: number, s: number, dir: 1 | -1, riders: readonly Traveller[], pace = 1, busy = 1) {
    this.flow(s, dir, busy, dt, riders); const S = this.now; if (!S) return; const near = riders.filter((r) => r.s > S.a - 90 && r.s < S.b + 90).map((r) => ({ ...r, v: r.v / pace }));
    for (let left = dt * pace; left > 1e-6; left -= 0.05) for (const c of this.cars) this.drive(c, S, near, Math.min(left, 0.05));
  }
  private drive(c: Car, S: Stretch, riders: readonly Traveller[], dt: number) {
    const R = this.R, here = spot(R, S, c.u), { hl, hw } = BODY(c), half = Math.min(here.half, spot(R, S, c.u + 9 * c.dir).half, spot(R, S, c.u + 20 * c.dir).half) /* the road may narrow */, lane = laneFor(half, hw), edge = half - 0.2, d = c.dir;
    const all: Other[] = riders.filter((o) => o.s > S.a - 12 && o.s < S.b + 12).map((o) => ({ gap: (o.s - c.u) * d, same: o.dir === d, v: o.dir === d ? o.v : -o.v, lat: o.dir === d ? o.lateral : -o.lateral, reach: hl + BIKE + (o.long ?? 0), hw: ELBOW, car: false }));
    for (const o of this.cars) if (o !== c) { const b = BODY(o); all.push({ gap: (o.u - c.u) * d, same: o.dir === d, v: o.dir === d ? o.v : -o.v, lat: o.dir === d ? o.lateral : -o.lateral, reach: hl + b.hl, hw: b.hw, car: true }); }
    // round bends no faster than is comfortable, seen from far enough off to slow down
    let cap = c.want; for (const q of [0, 8, 18, 32]) { const a = spot(R, S, c.u + d * (q - 5)), b = spot(R, S, c.u + d * (q + 5)), k = Math.abs(a.tx * b.tz - a.tz * b.tx) / 10, v = Math.max(Math.sqrt(2 / Math.max(k, 1e-4)), 3); cap = Math.min(cap, Math.sqrt(v * v + 2 * 1.5 * q)); }
    const stop = (o: Other, space: number) => { const room = Math.max(o.gap - o.reach - space, 0); return o.same ? o.v + Math.sqrt(3.2 * room) : Math.sqrt(2.2 * room); };
    // cyclists in the way, and the line that goes round all of them
    const ahead = all.filter((o) => !o.car && o.same && o.gap > -(o.reach + 1.5) && o.gap < o.reach + Math.max(14, (c.v - o.v) * 3.4) && o.lat + o.hw + ROOM + hw > lane).sort((a, b) => a.gap - b.gap); let to = lane; const was = c.passing; c.passing = false;
    if (ahead.length) {
      const last = ahead.reduce((m, o) => (o.gap > m.gap ? o : m)), line = Math.max(...ahead.map((o) => o.lat + o.hw + ROOM + hw)), first = ahead[0], beside = was && first.gap < first.reach + 2 && c.lateral - hw > first.lat + first.hw + 0.6;
      const time = Math.max(last.gap + last.reach + 3, 0) / Math.max(c.want - last.v, 0.5) + 1.5, free = line + hw <= edge && c.want > last.v + 1.5 && here.route && (d > 0 ? S.b - c.u : c.u - S.a) > c.want * time + 20;
      const met = all.some((o) => !o.same && o.gap > -o.reach && o.gap < o.reach + 12 + (c.want - o.v) * time && (o.car || o.lat - o.hw - 0.6 < line + hw)), queue = all.some((o) => o.car && o.same && o.gap > 0 && o.gap < last.gap + last.reach + 14);
      if (beside || (free && !met && !queue)) { to = Math.min(line, edge - hw); c.passing = true; }
    }
    for (const o of all) {
      if (o.gap < 0) continue; const clear = o.hw + hw + (o.car ? 0.25 : 0.7);
      if (o.car) { if (o.same) cap = Math.min(cap, stop(o, 5)); else if (Math.abs(o.lat - c.lateral) < clear) cap = Math.min(cap, stop(o, 6)); continue; }
      if (o.same) { if (!c.passing && o.lat + clear > lane && o.lat - clear < lane) cap = Math.min(cap, stop(o, 8)); else if (c.passing && Math.abs(o.lat - c.lateral) < clear) cap = Math.min(cap, stop(o, 1.5)); }
      else if (o.gap < 90 && o.lat - o.hw - ROOM - hw < to) { to = Math.max(Math.min(to, o.lat - o.hw - ROOM - hw), -(half - hw - 0.15)); if (Math.abs(o.lat - to) < clear || Math.abs(o.lat - c.lateral) < clear) cap = Math.min(cap, stop(o, 5)); } // someone out on this side: over to the left, and wait
    }
    cap = Math.min(cap, this.giveWay(c, S, riders));
    c.v = Math.max(cap < c.v ? Math.max(cap, c.v - (c.v - cap > 3 ? 7 : 3) * dt) : Math.min(cap, c.v + 1.3 * dt), 0);
    const pull = Math.min(1.1, c.v * 0.35); c.vl = damp(c.vl, clamp((to - c.lateral) * 1.1, -pull, pull), 5, dt); let side = c.vl * dt;
    // the last resort, should a rider swerve: stop short, and never lean on whoever is alongside
    let ds = c.v * dt; for (const o of all) { const over = Math.abs(o.lat - c.lateral) < o.hw + hw + 0.05; if (over && o.gap > 0 && o.gap - o.reach < ds + 0.4) { ds = Math.max(0, Math.min(ds, o.gap - o.reach - 0.4)); c.v = Math.min(c.v, Math.max(o.v, 0)); } else if (!over && Math.abs(o.gap) < o.reach + 0.3 && Math.abs(o.lat - c.lateral - side) < o.hw + hw + 0.3 && (o.lat - c.lateral) * side > 0) { side = 0; c.vl = 0; } }
    c.lateral += side; c.u += ds * d;
  }
  /** At the junction where cars leave the route and cyclists follow it round, whoever drives across a cyclist's line waits for them. Looked at from above, a few seconds ahead. */
  private giveWay(c: Car, S: Stretch, riders: readonly Traveller[]) {
    const R = this.R, d = c.dir, { hl, hw } = BODY(c), from = c.u; let cap = Infinity;
    for (const J of [S.a, S.b]) {
      if (Math.abs(c.u - J) > 60) continue; const out = J === S.a ? -1 : 1;
      for (const o of riders) {
        if (Math.abs(o.s - J) > 60 + o.v * 5) continue; const line = Array.from({ length: 13 }, (_, k) => { const s = o.s + o.dir * o.v * k * 0.5, p = R.at(s), g = o.lateral * o.dir; return { s, x: p.x - p.tz * g, z: p.z + p.tx * g }; });
        const hit = (u: number, k: number) => { const q = line[k]; if ((u - J) * out <= 0 && (q.s - J) * out <= 0) return false; const p = spot(R, S, u), g = c.lateral * d, dx = q.x - p.x + p.tz * g, dz = q.z - p.z - p.tx * g; return Math.abs(dx * p.tx + dz * p.tz) < hl + 2 && Math.abs(-dx * p.tz + dz * p.tx) < hw + 1; };
        if (line.some((_, k) => hit(from, k))) { if (!hit(from, 0) && [2, 4, 6].some((q) => hit(from + d * q, 0) || hit(from + d * q, 1))) cap = 0; continue; } // in the way already: clear the junction
        for (let q = 2; q < 34; q += 2) if (line.some((_, k) => hit(from + d * q, k) && Math.abs(q / Math.max(c.v, 3) - k * 0.5) < 2.5)) { cap = Math.min(cap, Math.sqrt(4 * Math.max(q - 3, 0))); break; }
      }
    }
    return cap;
  }
  /** The cars as cyclists see them, in their own terms: those on the route, and those still partly on it as they turn off or join. */
  seen(pace = 1): Traveller[] { const S = this.now; if (!S) return []; const out: Traveller[] = [];
    for (const c of this.cars) {
      const b = BODY(c), t: Traveller = { s: c.u, v: c.v * pace, dir: c.dir, lateral: c.lateral, long: b.hl + BIKE + 0.5 - LENGTH + 0.3, wide: b.hw - 0.3 }; if (c.u > S.a && c.u < S.b) { out.push(t); continue; }
      const J = c.u <= S.a ? S.a : S.b; if (Math.abs(c.u - J) > 60) continue; const p = spot(this.R, S, c.u), g = c.lateral * c.dir, x = p.x - p.tz * g, z = p.z + p.tx * g; let s = c.u, near = 1e9; for (let q = J - 70; q <= J + 70; q += 1) { if (q < 0 || q > this.R.length) continue; const r = this.R.at(q), e = (r.x - x) ** 2 + (r.z - z) ** 2; if (e < near) { near = e; s = q; } }
      const r = this.R.at(s), lat = (x - r.x) * -r.tz + (z - r.z) * r.tx, along = (p.tx * r.tx + p.tz * r.tz) * c.dir, skew = Math.sqrt(Math.max(0, 1 - along * along)), dir = along < 0 ? -1 : 1, hw = b.hw + (b.hl - b.hw) * skew; if (Math.sqrt(near) < this.R.widthAt(s) / 2 + hw && Math.abs(r.h - p.h) < 2) out.push({ ...t, s, dir, v: t.v * Math.abs(along), lateral: lat * dir, wide: hw - 0.3 });
    }
    return out;
  }
}
