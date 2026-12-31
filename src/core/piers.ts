/** Where viaduct columns stand. Decks pass over the cycle route in many places, so every column is checked against it. */
import type { Earthworks, Lines, Route } from './geo';
import { lerp } from './math';
/** One column: centre, foot and top heights, and the deck's direction there. */
export interface Pier { x: number; z: number; y0: number; y1: number; tx: number; tz: number }
/** Gap kept between a column's face and the edge of the asphalt, metres. */
export const MARGIN = 1;
/** True when a column of radius r, reaching up to `top`, would stand on or tight against the ridden road below it. */
export function blocksRoute(R: Route, x: number, z: number, top: number, r: number, near: (x: number, z: number) => boolean = () => true) {
  if (!near(x, z)) return false;
  for (let i = 0; i < R.n - 1; i++) {
    const ax = R.x[i] - x, az = R.z[i] - z; if (ax * ax + az * az > 400 || R.h[i] > top - 0.2) continue; // the deck this column carries
    for (let k = 0; k < 4; k++) { const s = (i + k / 4) * R.step, p = R.at(s); if (Math.hypot(p.x - x, p.z - z) < R.widthAt(s) / 2 + r + MARGIN) return true; }
  }
  return false;
}
const near = (E: Earthworks) => (x: number, z: number) => E.touches(x, z, x, z);
/** Slide away from the wished-for spot, nearest first, until the road below is clear; no column at all if nothing is. */
const slide = (reach: number) => { const o = [0]; for (let d = 2; d <= reach; d += 2) o.push(d, -d); return o; };
/** Columns under the route's own viaducts. The wish is one every 24 m. */
export function viaductPiers(E: Earthworks, s0: number, s1: number): Pier[] {
  const R = E.route, out: Pier[] = [];
  for (let s = Math.ceil(s0 / 24) * 24; s < s1; s += 24) for (const d of R.at(s).flag === 100 ? slide(10) : []) {
    const p = R.at(s + d); if (p.flag !== 100) continue; const y = Math.max(E.height(p.x, p.z), -6) - 2, top = p.h - 0.7; if (top - y < 3.5) break;
    if (blocksRoute(R, p.x, p.z, top, 1, near(E)) || E.onSideRoad(p.x, p.z, 1.2)) continue; out.push({ x: p.x, z: p.z, y0: y, y1: top, tx: p.tx, tz: p.tz }); break;
  }
  return out;
}
/** Columns under the expressway and its ramps. */
export function motorwayPiers(E: Earthworks, l: Lines): Pier[] {
  const out: Pier[] = [], [X, Y, Z] = l.xyz;
  for (let k = 0; k < l.count; k++) {
    const a = l.start[k], b = l.start[k + 1], len = [0]; for (let i = a + 1; i < b; i++) len.push(len[i - a - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]));
    const at = (s: number) => { let i = 1; while (i < len.length - 1 && len[i] < s) i++; const q = a + i, d = len[i] - len[i - 1] || 1, t = (s - len[i - 1]) / d; return { x: lerp(X[q - 1], X[q], t), y: lerp(Y[q - 1], Y[q], t), z: lerp(Z[q - 1], Z[q], t), tx: (X[q] - X[q - 1]) / d, tz: (Z[q] - Z[q - 1]) / d }; };
    for (let i = 2; i < b - a; i += 5) for (const d of slide(24)) {
      const s = len[i] + d; if (s < 0 || s > len[len.length - 1]) continue; const p = at(s), y = E.height(p.x, p.z), top = p.y - 1.6; if (top - y <= 3) { if (d === 0) break; continue; }
      if (blocksRoute(E.route, p.x, p.z, top, 1.9, near(E))) continue; out.push({ x: p.x, z: p.z, y0: y - 2, y1: top, tx: p.tx, tz: p.tz }); break;
    }
  }
  return out;
}
