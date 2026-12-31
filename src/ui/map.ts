import type { Route, Terrain, WorldInfo } from '../core/geo';
import type { Direction } from '../core/save';
/** `dir` turns on the travel arrows along what is left of the ride; `start` and `finish` name its two ends; `phase` (seconds) makes the arrows drift. */
export interface View { cx: number; cz: number; mpp: number; s: number; heading?: number; labels?: boolean; dir?: Direction; start?: string; finish?: string; phase?: number }
/** Chevrons along the rest of the route, evenly spaced on screen, pointing the way you will ride and drifting that way as `phase` grows. */
export function chevrons(R: Route, o: Pick<View, 'dir' | 's' | 'mpp' | 'phase'>, X: (p: number) => number, Y: (p: number) => number) {
  const g = o.dir === 'south' ? 1 : -1, end = o.dir === 'south' ? R.length : 0, gap = 46, step = 4, out: { s: number; x: number; y: number; angle: number }[] = [];
  let d = gap * (0.65 - (((o.phase ?? 0) * 0.28) % 1)), px = NaN, py = NaN;   // less of a head start as time passes, so each arrow sits further along the ride
  for (let s = o.s; (end - s) * g > 0; s += g * step * o.mpp * 0.5) {
    const p = R.at(s), a = X(p.x), b = Y(p.z); if (!Number.isNaN(px)) d += Math.hypot(a - px, b - py); px = a; py = b; if (d < gap) continue; d -= gap;
    const q = R.at(Math.max(0, Math.min(R.length, s + g * 9 * o.mpp))); if (Math.min(Math.abs(s - o.s), Math.abs(end - s)) / o.mpp > 20) out.push({ s, x: a, y: b, angle: Math.atan2(Y(q.z) - b, X(q.x) - a) });
  }
  return out;
}
/** Colours of the ride on the chart: road shared with cars, and cycle path. The key in the planner uses them too. */
export const ROAD = '#1f6fd0', PATH = '#12a27c';
/** A quiet chart of the islands, drawn once from the same data the terrain uses. */
export class Chart {
  readonly base: HTMLCanvasElement; readonly k = 1 / 32;
  constructor(readonly T: Terrain, readonly R: Route, readonly W: WorldInfo) {
    const c = (this.base = document.createElement('canvas')); c.width = T.nw; c.height = T.nh; const x = c.getContext('2d')!, im = x.createImageData(T.nw, T.nh), H = T.h, w = T.nw; for (let j = 0; j < T.nh; j++) for (let i = 0; i < w; i++) { const k = j * w + i, h = H[k], land = h > 0; const s = land ? (H[Math.max(k - 1, 0)] - H[Math.min(k + 1, H.length - 1)] + (H[Math.max(k - w, 0)] - H[Math.min(k + w, H.length - 1)])) * 0.9 : 0; const c0 = land ? [226, 222, 204] : [58, 104, 118], d = land ? -Math.min(h, 300) * 0.09 : Math.max(-26, h) * 0.7; const e = Math.min(1, Math.min(i, j, w - 1 - i, T.nh - 1 - j) / 70), m = e * e * (3 - 2 * e) /* fade into the surrounding sea */; im.data[k * 4] = 40 + (c0[0] + s + d - 40) * m; im.data[k * 4 + 1] = 93 + (c0[1] + s + d * 0.6 - 93) * m; im.data[k * 4 + 2] = 103 + (c0[2] + s + d * 0.8 - 103) * m; im.data[k * 4 + 3] = 255; } x.putImageData(im, 0, 0);
  }
  xy(px: number, pz: number): [number, number] { return [(px - this.T.W) * this.k, (pz - this.T.N) * this.k]; }
  /** Metres per pixel that fit the whole route on a canvas. */
  fit(cv: HTMLCanvasElement) { return Math.max(42500 / Math.max(cv.clientHeight, 1), 25500 / Math.max(cv.clientWidth, 1)); }
  draw(cv: HTMLCanvasElement, o: View) {
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); } const x = cv.getContext('2d')!; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = '#285d67'; x.fillRect(0, 0, w, h); const z = 32 / o.mpp, X = (px: number) => w / 2 + (px - o.cx) / o.mpp, Y = (pz: number) => h / 2 + (pz - o.cz) / o.mpp; x.imageSmoothingQuality = 'high'; x.drawImage(this.base, X(this.T.W), Y(this.T.N), this.T.nw * z, this.T.nh * z);
    const R = this.R, st = Math.max(1, Math.floor(o.mpp / 3)), line = (a: number, b: number, c: string, lw: number) => { x.beginPath(); for (let i = a; i < b; i += st) x.lineTo(X(R.x[i]), Y(R.z[i])); x.lineTo(X(R.x[Math.min(b, R.n - 1)]), Y(R.z[Math.min(b, R.n - 1)])); x.strokeStyle = c; x.lineWidth = lw; x.lineJoin = 'round'; x.stroke(); }; if (o.dir) { const i = R.index(o.s), [a, b] = o.dir === 'south' ? [i, R.n - 1] : [0, i]; line(0, R.n - 1, 'rgba(255,255,255,.7)', 5); line(0, R.n - 1, '#7d8f94', 2.6); line(a, b, 'rgba(255,255,255,.95)', 7.5); line(a, b, ROAD, 4.5); for (const [p, q] of this.paths) if (Math.max(p, a) < Math.min(q, b)) line(Math.max(p, a), Math.min(q, b), PATH, 4.5); } else { line(0, R.n - 1, 'rgba(255,255,255,.9)', 5); line(0, R.n - 1, '#1f6fd0', 2.6); }
    for (const l of this.W.landmarks) { const a = X(l.x), b = Y(-l.y); if (a < -20 || b < -20 || a > w + 20 || b > h + 20) continue; x.beginPath(); x.arc(a, b, o.labels ? 4 : 3, 0, 7); x.fillStyle = l.kind === 'bridge' ? '#fff' : '#c8452f'; x.fill(); x.strokeStyle = 'rgba(20,34,40,.7)'; x.lineWidth = 1; x.stroke(); }
    if (o.dir) this.arrows(o, x, X, Y);
    const p = R.at(o.s), a = X(p.x), b = Y(p.z), hd = o.heading ?? (o.dir ? this.course(o.s, o.dir) : undefined), big = o.dir ? 1.45 : 1; x.save(); x.translate(a, b); if (hd !== undefined) x.rotate(hd); x.scale(big, big); x.beginPath(); x.moveTo(0, -9); x.lineTo(6.5, 7); x.lineTo(0, 3.5); x.lineTo(-6.5, 7); x.closePath(); x.fillStyle = '#ffd84a'; x.strokeStyle = '#17282f'; x.lineWidth = 2; x.stroke(); x.fill(); x.restore();
    if (o.dir) { const e = R.at(o.dir === 'south' ? R.length : 0), ex = X(e.x), ey = Y(e.z); x.beginPath(); x.arc(ex, ey, 8, 0, 7); x.fillStyle = '#17282f'; x.fill(); x.beginPath(); x.arc(ex, ey, 5, 0, 7); x.fillStyle = '#ffd84a'; x.fill(); const near = Math.abs(ey - b) < 34; if (o.finish) this.tag(x, o.finish, ex, ey + (near ? (ey > b ? 24 : -24) : 0), w, h, false); if (o.start) this.tag(x, o.start, a, b, w, h, true); }
  }
  /** The stretches that are cycle path or bridge, as index ranges along the route. */
  private get paths() { if (!this.runs) { const P = this.R.path, out: [number, number][] = []; for (let i = 0, a = -1; i <= P.length; i++) { const on = i < P.length && P[i] === 1; if (on && a < 0) a = i; if (!on && a >= 0) { out.push([a, i - 1]); a = -1; } } this.runs = out; } return this.runs; }
  private runs: [number, number][] | null = null;
  /** Compass course (radians clockwise from north) over the next kilometre and a half of the ride. */
  course(s: number, dir: Direction) { const R = this.R, g = dir === 'south' ? 1 : -1, a = R.at(s), b = R.at(Math.max(0, Math.min(R.length, s + g * 1500))), c = Math.hypot(b.x - a.x, b.z - a.z) > 1 ? b : R.at(s - g * 1500), k = c === b ? 1 : -1; return Math.atan2((c.x - a.x) * k, -(c.z - a.z) * k); }
  private arrows(o: View, x: CanvasRenderingContext2D, X: (p: number) => number, Y: (p: number) => number) {
    x.lineCap = 'round'; x.lineJoin = 'round';
    for (const c of chevrons(this.R, o, X, Y)) { x.save(); x.translate(c.x, c.y); x.rotate(c.angle); for (const [col, lw] of [['#17282f', 6.5], ['#ffd84a', 3.2]] as const) { x.beginPath(); x.moveTo(-4.5, -7); x.lineTo(4, 0); x.lineTo(-4.5, 7); x.strokeStyle = col; x.lineWidth = lw; x.stroke(); } x.restore(); }
  }
  private tag(x: CanvasRenderingContext2D, text: string, a: number, b: number, w: number, h: number, bold: boolean) { x.font = `700 15px "Zen Kaku Gothic New", sans-serif`; const tw = x.measureText(text).width + 20, right = a + 18 + tw < w - 6, l = right ? a + 18 : Math.max(6, a - 18 - tw), t = Math.max(6, Math.min(h - 34, b - 14)); x.beginPath(); x.roundRect(l, t, tw, 28, 6); x.fillStyle = bold ? '#ffd84a' : '#f4f1e8'; x.shadowColor = 'rgba(8,24,30,.55)'; x.shadowBlur = 10; x.fill(); x.shadowBlur = 0; x.fillStyle = '#12272e'; x.textBaseline = 'middle'; x.fillText(text, l + 10, t + 15); }
  /** Hills along the ride. `to` is a place being chosen by dragging: the yellow line goes there and a faint one stays with the rider. */
  profile(cv: HTMLCanvasElement, s: number, flip: boolean, to = s) { const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w) return; if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); } const x = cv.getContext('2d')!; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); const R = this.R, px = (q: number) => (flip ? 1 - q / R.length : q / R.length) * w, py = (v: number) => h - 2 - (v / 82) * (h - 5); const shape = (c: string, a: number, b: number) => { x.save(); x.beginPath(); x.rect(a, 0, b - a, h); x.clip(); x.beginPath(); x.moveTo(px(0), h); for (let i = 0; i < R.n; i += 24) x.lineTo(px(i * R.step), py(R.h[i])); x.lineTo(px(R.length), h); x.closePath(); x.fillStyle = c; x.fill(); x.restore(); }; const at = px(to); shape('rgba(255,255,255,.34)', at, w); shape('rgba(255,255,255,.92)', 0, at); if (to !== s) { x.fillStyle = 'rgba(255,216,74,.55)'; x.fillRect(px(s) - 1, 0, 2, h); } x.fillStyle = '#ffd84a'; x.fillRect(at - 1, 0, 2, h); }
}
