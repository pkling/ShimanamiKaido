/** Courses that ships sail. The lines come from tools/geo/lanes.py, which finds them over mapped water. */
import { clamp } from './math';
/** `loop`: ends where it began. `shuttle`: there and back, with a rest at each quay. Neither: from one edge of the sea to the other. */
export interface Lane { model: string; path: number[][]; v: number; size: number; start: number; scale: number; loop?: boolean; shuttle?: boolean }
const REST = 50;
export class Course {
  private pts: [number, number][] = []; private len = [0]; readonly total: number;
  constructor(readonly l: Lane) {
    const P = l.path, n = P.length, N = 12; // a smooth curve through the points, measured so that ships keep an even speed
    for (let i = 1; i < n; i++) { const p1 = P[i - 1], p2 = P[i], p0 = P[i > 1 ? i - 2 : l.loop ? n - 2 : 0], p3 = P[i + 1 < n ? i + 1 : l.loop ? 1 : n - 1], f = (k: 0 | 1, t: number) => p1[k] + 0.5 * t * (p2[k] - p0[k] + t * (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k] + t * (3 * (p1[k] - p2[k]) + p3[k] - p0[k]))); for (let j = i > 1 ? 1 : 0; j <= N; j++) this.pts.push([f(0, j / N), f(1, j / N)]); }
    for (let i = 1; i < this.pts.length; i++) this.len.push(this.len[i - 1] + Math.hypot(this.pts[i][0] - this.pts[i - 1][0], this.pts[i][1] - this.pts[i - 1][1])); this.total = this.len[this.len.length - 1];
  }
  /** A point on the smooth line, `s` metres along it. */
  point(s: number): [number, number] { const L = this.len; let a = 0, b = L.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= s) a = m; else b = m; } const t = clamp((s - L[a]) / (L[b] - L[a] || 1), 0, 1), p = this.pts[a], q = this.pts[b]; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }
  /** Position, heading and way on the ship at a time in seconds. A double-ended ferry never turns round. */
  at(time: number, turns = this.l.model !== 'ferry') {
    const { v, shuttle, start } = this.l, T = this.total / v; let s: number, back = false, swing = 0, way = 1;
    if (shuttle) { const c = (time + start * T) % (2 * (T + REST)), q = c % (T + REST); back = c >= T + REST; s = Math.min(q, T) * v; way = clamp(Math.min(q, T - q) / 15, 0, 1); if (q > T) swing = clamp((q - T - 15) / 30, 0, 1); if (back) s = this.total - s; } else s = (time * v + start * this.total) % this.total;
    const e = Math.min(8, this.total / 8), a = this.point(Math.max(0, s - e)), b = this.point(Math.min(this.total, s + e)), [x, z] = this.point(s); return { x, z, way, yaw: Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])) + (turns ? (back ? Math.PI : 0) + swing * swing * (3 - 2 * swing) * Math.PI : 0) };
  }
}
