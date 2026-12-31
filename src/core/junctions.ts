/** Where side roads meet the route: the openings in its edge, the rounded corners and the stop lines. Shapes only; src/render/road.ts draws them. */
import type { Earthworks, Route } from './geo';
import { clamp, lerp } from './math';
/** An opening in one edge of the route, -1 left or 1 right southbound, from s0 to s1; `x`, `z`: unit direction of the road leading away. */
export interface Mouth { side: -1 | 1; s0: number; s1: number; x: number; z: number; half: number; /** the route is an ordinary road here, not a cycle path */ road: boolean; /** how far each corner is rounded back, m */ r0: number; r1: number }
const STEP = 1, OUT = 0.35;
export type Point = [number, number, number];
/** Corner of an opening: a point on the edge of the route, southbound left or right. */
const edge = (R: Route, s: number, side: number, out = 0) => { const p = R.at(s), l = (R.widthAt(s) / 2 + out) * side; return { x: p.x - p.tz * l, z: p.z + p.tx * l, h: p.h + 0.015 - l * l * 0.0035, tx: p.tx, tz: p.tz }; };
export function mouths(R: Route, E: Earthworks, from: number, to: number): Mouth[] {
  const out: Mouth[] = []; from = Math.max(0, Math.floor(from / STEP) * STEP); to = Math.min(R.length, to);
  for (const side of [-1, 1] as const) {
    const joined = (s: number) => { if (s > to || s < from || R.flag[R.index(s)]) return false; const p = edge(R, s, side, OUT); return E.sideRoad(p.x, p.z, 0) !== null; }, limit = (off: number, on: number) => { for (let k = 0; k < 5; k++) { const m = (off + on) / 2; if (joined(m)) on = m; else off = m; } return on; };
    let a = -1; for (let s = from; s <= to + STEP; s += STEP) {
      const on = joined(s); if (on && a < 0) a = limit(s - STEP, s); if (on || a < 0) continue;
      const s0 = a, s1 = limit(s, s - STEP), on1 = [(s0 + s1) / 2, s0 + 0.2, s1 - 0.2].map((q) => edge(R, q, side, OUT)).find((q) => E.sideRoad(q.x, q.z, 0)) /* two roads close together count as one opening */, m = on1 ?? edge(R, s0, side, OUT), w = E.sideRoad(m.x, m.z, 0); a = -1; if (!w || s1 - s0 < 1) continue;
      const nx = -m.tz * side, nz = m.tx * side, g = w.x * nx + w.z * nz < 0 ? -1 : 1, x = w.x * g, z = w.z * g, along = x * m.tx + z * m.tz, road = R.shareAt(s0) < 0.01 && R.shareAt(s1) < 0.01;
      // rounded like a kerb: further back at a sharp corner, not at all where a road runs in almost alongside
      const back = (c: number) => { if (!road || Math.abs(along) > 0.9) return 0; const t = (w.half > 2.5 ? 4 : w.half > 1.7 ? 2.8 : 1.6) * Math.sqrt((1 + c) / (1 - c)); return clamp(t, 1.2, 6); };
      out.push({ side, s0, s1, x, z, half: w.half, road, r0: back(-along), r1: back(along) });
    }
  }
  return out;
}
/** How open the edge is at s: 1 in an opening, corners included. */
export const openAt = (M: readonly Mouth[], s: number, side: number) => M.some((m) => m.side === side && s >= m.s0 - m.r0 && s <= m.s1 + m.r1);
/** The asphalt that rounds off the corners, as triangles. */
export function corners(R: Route, E: Earthworks, m: Mouth): Point[][] {
  const out: Point[][] = [];
  for (const [s, full, g] of [[m.s0, m.r0, -1], [m.s1, m.r1, 1]] as const) for (const r of [full, full * 0.6, full * 0.3]) { // a tighter corner where the side road climbs or drops steeply
    if (!r) break; const c = edge(R, s, m.side, -0.12), N = 7, tip = Array.from({ length: N + 1 }, (_, k): Point => { const t = k / N, a = edge(R, clamp(s + g * r, 0, R.length), m.side, -0.02), bx = c.x + m.x * r, bz = c.z + m.z * r, u = (1 - t) ** 2, v = 2 * t * (1 - t), w = t * t, x = u * a.x + v * c.x + w * bx, z = u * a.z + v * c.z + w * bz; return [x, lerp(a.h, E.paving(x, z), clamp(t * 1.5, 0, 1)) + 0.004, z]; }), hub: Point = [c.x - m.x * 0.2 - c.tx * g * 0.7, c.h + 0.002, c.z - m.z * 0.2 - c.tz * g * 0.7];
    const hs = [hub, ...tip].map((q) => q[1]); if (Math.max(...hs) - Math.min(...hs) > 0.7) continue;
    for (let k = 0; k < N; k++) { const [a, b] = [tip[k], tip[k + 1]], up = (a[2] - hub[2]) * (b[0] - hub[0]) - (a[0] - hub[0]) * (b[2] - hub[2]) > 0; out.push(up ? [hub, a, b] : [hub, b, a]); } break;
  }
  return out;
}
/** The white bar where traffic coming out of a side road waits: across its left half, behind the rounded corners. Four corners, or null for a lane too small to have one. */
export function stopLine(R: Route, E: Earthworks, m: Mouth): Point[] | null {
  if (!m.road || m.half < 1.8 || !m.r0 || !m.r1) return null; const p = edge(R, (m.s0 + m.s1) / 2, m.side), c = E.sideRoad(p.x + m.x, p.z + m.z, 0.2); if (!c) return null;
  const lx = -m.z, lz = m.x, off = (p.x - c.cx) * lx + (p.z - c.cz) * lz, d = Math.max(m.r0, m.r1) + 0.5, at = (a: number, q: number): Point => { const x = p.x + m.x * a + lx * (q - off), z = p.z + m.z * a + lz * (q - off); return [x, E.paving(x, z) + 0.012, z]; };
  // the left of somebody driving towards the route is the right of the way leading out
  const mid = at(d + 0.2, m.half / 2), w = E.sideRoad(mid[0], mid[2], 0); if (!w || Math.abs(w.x * m.x + w.z * m.z) < 0.9 || (mid[0] - w.cx) * lx + (mid[2] - w.cz) * lz < 0.2) return null; // the road bends away at once, or meets another
  const q0 = 0.1, q1 = m.half - 0.3, out = [at(d, q0), at(d, q1), at(d + 0.4, q1), at(d + 0.4, q0)]; return out.every(([x, , z]) => E.sideRoad(x, z, 0.3)) ? out : null;
}
