/** Decoders for the baked world data. Frame: x = east, z = south (metres), origin 34.23 N 133.10 E. */
import { clamp, lerp, smoothstep, vnoise } from './math';

export interface BridgeInfo { id: string; en: string; jp: string; kind: 'suspension' | 'cable-stayed' | 'arch' | 'girder'; year: number; mid: [number, number]; u: [number, number]; spans: number[]; A: number; off: number; width: number; z0: number; zm: number; z1: number; top: number; lower?: boolean; s: [number, number] }
export interface Landmark { kind: string; en: string; jp: string; note: string; lon: number; lat: number; x: number; y: number; s: number; d: number }
export interface WorldInfo { bounds: [number, number, number, number]; length: number; bridges: BridgeInfo[]; landmarks: Landmark[] }

export const LC = { water: 0, forest: 1, shrub: 2, grass: 3, crop: 4, built: 5, rock: 6, sand: 7, orchard: 8, wetland: 9 } as const;

export async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const h = new Uint8Array(buf, 0, 2);
  if (h[0] !== 0x1f || h[1] !== 0x8b) return buf; // a server or proxy already decoded it
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export class Route {
  readonly n: number; readonly step: number; readonly length: number; private share: Float32Array;
  /** flag: 0 ground, 1..9 bridge index + 1, 100 viaduct. path: 1 = dedicated cycle path, 0 = shared road. */
  constructor(readonly x: Float32Array, readonly z: Float32Array, readonly h: Float32Array, readonly flag: Uint8Array, readonly path: Uint8Array, step: number) {
    this.n = x.length; this.step = step; this.length = (this.n - 1) * step;
    let a = Float32Array.from(path); for (let k = 0; k < 2; k++) { const b = a; a = b.map((_, i) => { let v = 0; for (let j = -3; j <= 3; j++) v += b[clamp(i + j, 0, this.n - 1)]; return v / 7; }); } this.share = a;
  }
  static decode(buf: ArrayBuffer) {
    const [n, step] = new Float32Array(buf, 0, 2), f = new Float32Array(buf, 8, n * 3), z = f.slice(n, 2 * n).map((v) => -v), o = 8 + 12 * n;
    return new Route(f.slice(0, n), z, f.slice(2 * n), new Uint8Array(buf, o, n), new Uint8Array(buf, o + n, n), step);
  }
  private cat(a: Float32Array, i: number, t: number) {
    const m = this.n - 1, p0 = a[Math.max(i - 1, 0)], p1 = a[i], p2 = a[Math.min(i + 1, m)], p3 = a[Math.min(i + 2, m)];
    return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  }
  index(s: number) { return clamp(Math.floor(s / this.step), 0, this.n - 2); }
  /** Position on the centreline, plus unit tangent (southbound) and gradient. */
  at(s: number) {
    s = clamp(s, 0, this.length); const i = this.index(s), t = s / this.step - i, e = 0.25;
    const x = this.cat(this.x, i, t), z = this.cat(this.z, i, t), h = this.cat(this.h, i, t);
    const s1 = Math.min(s + e * this.step, this.length), s0 = Math.max(s - e * this.step, 0), i1 = this.index(s1), i0 = this.index(s0);
    let tx = this.cat(this.x, i1, s1 / this.step - i1) - this.cat(this.x, i0, s0 / this.step - i0), tz = this.cat(this.z, i1, s1 / this.step - i1) - this.cat(this.z, i0, s0 / this.step - i0);
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const grade = (this.cat(this.h, i1, s1 / this.step - i1) - this.cat(this.h, i0, s0 / this.step - i0)) / (s1 - s0);
    return { x, z, h, tx, tz, grade, flag: this.flag[i], path: this.path[i] };
  }
  /** Smoothed gradient the legs feel, over about a bicycle and a half. */
  gradeAt(s: number) { const a = this.at(s - 10), b = this.at(s + 10); return (b.h - a.h) / Math.max(1, Math.min(s + 10, this.length) - Math.max(s - 10, 0)); }
  /** How much of a dedicated cycle path this is: 1 path, 0 shared road, eased from one to the other over 48 m. */
  shareAt(s: number) { s = clamp(s, 0, this.length); const i = this.index(s); return clamp(this.cat(this.share, i, s / this.step - i), 0, 1); }
  /** 3 m of cycle path; 7 m of road: two 2.75 m lanes and 0.75 m either side, as in Japan's Road Structure Ordinance for a minor two-lane road. */
  widthAt(s: number) { return 7 - 4 * this.shareAt(s); }
}

export class Terrain {
  readonly GH = 32; readonly GC = 16; readonly W: number; readonly N: number;
  constructor(readonly nw: number, readonly nh: number, readonly h: Float32Array, readonly cw: number, readonly ch: number, readonly coast: Uint8Array, readonly lc: Uint8Array, bounds: number[]) { this.W = bounds[0]; this.N = -bounds[3]; }
  static decode(buf: ArrayBuffer, bounds: number[]) {
    const [nw, nh, cw, ch] = new Int32Array(buf, 0, 4), n = nw * nh, b = new Uint8Array(buf, 16), h = new Float32Array(n), coast = new Uint8Array(cw * ch);
    for (let r = 0; r < nh; r++) { let v = 0; for (let c = 0; c < nw; c++) { const i = r * nw + c; v = ((v + (b[i] | (b[n + i] << 8))) << 16) >> 16; h[i] = v / 10; } }
    for (let r = 0, o = 2 * n; r < ch; r++) { let v = 0; for (let c = 0; c < cw; c++) { const i = r * cw + c; v = (v + b[o + i]) & 255; coast[i] = v; } }
    return new Terrain(nw, nh, h, cw, ch, coast, new Uint8Array(buf, 16 + 2 * n + cw * ch, cw * ch), bounds);
  }
  /** Bicubic height of the 32 m ground grid. */
  base(x: number, z: number) {
    const u = (x - this.W) / this.GH - 0.5, v = (z - this.N) / this.GH - 0.5, nw = this.nw, nh = this.nh, H = this.h;
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; let out = 0;
    const wx0 = a * (-0.5 + a * (1 - 0.5 * a)), wx1 = 1 + a * a * (1.5 * a - 2.5), wx2 = a * (0.5 + a * (2 - 1.5 * a)), wx3 = a * a * (0.5 * a - 0.5);
    const c0 = clamp(i - 1, 0, nw - 1), c1 = clamp(i, 0, nw - 1), c2 = clamp(i + 1, 0, nw - 1), c3 = clamp(i + 2, 0, nw - 1);
    const wy = [b * (-0.5 + b * (1 - 0.5 * b)), 1 + b * b * (1.5 * b - 2.5), b * (0.5 + b * (2 - 1.5 * b)), b * b * (0.5 * b - 0.5)];
    for (let k = 0; k < 4; k++) { const r = clamp(j - 1 + k, 0, nh - 1) * nw; out += wy[k] * (H[r + c0] * wx0 + H[r + c1] * wx1 + H[r + c2] * wx2 + H[r + c3] * wx3); }
    return out;
  }
  /** Signed distance to the shoreline in metres, positive on land. */
  shore(x: number, z: number) {
    const u = clamp((x - this.W) / this.GC - 0.5, 0, this.cw - 1.001), v = clamp((z - this.N) / this.GC - 0.5, 0, this.ch - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * this.cw + i, C = this.coast;
    const q = (lerp(lerp(C[k], C[k + 1], a), lerp(C[k + this.cw], C[k + this.cw + 1], a), b) - 128) / 127, m = Math.min(Math.abs(q), 0.995);
    return Math.sign(q) * (100 * m) / (1 - m);
  }
  cover(x: number, z: number) { const c = clamp(Math.floor((x - this.W) / this.GC), 0, this.cw - 1), r = clamp(Math.floor((z - this.N) / this.GC), 0, this.ch - 1); return this.lc[r * this.cw + c]; }
  /** Ground before road earthworks. */
  natural(x: number, z: number) {
    const sd = this.shore(x, z);
    if (sd < -90) return -Math.min(38, 0.4 - sd * 0.085);
    let h = this.base(x, z); const forest = this.cover(x, z) === LC.forest ? 1 : 0.18;
    h += forest * clamp(h * 0.12, 0, 1) * (vnoise(x / 23, z / 23) * 1.3 + vnoise(x / 9, z / 9) * 0.45);
    if (sd > 60) return Math.max(h, 1.6);
    const land = Math.max(h, 0.9 + Math.max(0, sd) * 0.03), sea = -0.5 - Math.max(0, -sd) * 0.085, soft = this.cover(x, z) === LC.sand ? 26 : 4;
    return lerp(sea, land, smoothstep(-soft, soft * 0.6, sd));
  }
}

/** Half width of a side road by map class, m. */
export const SIDE_HALF = [0, 3.4, 3.1, 2.8, 2.2, 1.9, 1.6, 1.3];
const BED = 24;
/** Fast nearest-point lookups on the route, and the cut-and-fill they impose on the ground. */
export class Earthworks {
  private cells = new Map<number, number[]>(); private C = 48;
  private wide = new Map<number, number[]>(); // expressway segments
  private beds = new Map<number, number[]>(); private bed: number[] = []; // side roads near the route: x, z, height at both ends, half width
  constructor(readonly route: Route, readonly terrain: Terrain, private motorways: Lines | null = null, roads: Lines | null = null) {
    const put = (m: Map<number, number[]>, x: number, z: number, i: number) => { const k = this.key(x, z), a = m.get(k); if (!a) m.set(k, [i]); else if (a[a.length - 1] !== i) a.push(i); }; for (let i = 0; i < route.n; i++) put(this.cells, route.x[i], route.z[i], i);
    if (motorways) { const [X, , Z] = motorways.xyz; for (let k = 0; k < motorways.count; k++) for (let i = motorways.start[k]; i < motorways.start[k + 1] - 1; i++) { put(this.wide, X[i], Z[i], i); put(this.wide, X[i + 1], Z[i + 1], i); } }
    if (roads) this.layBeds(roads);
  }
  /** Side roads near the route get a level bed of their own instead of lying on the slope: ground heights along each, eased, and tied to the cycle path where one runs right beside it. */
  private layBeds(l: Lines) {
    const [X, , Z] = l.xyz, id = new Map<string, number>(), px: number[] = [], pz: number[] = [], aim: number[] = [], hold: number[] = [], link: number[][] = [], segs: [number, number, number][] = [];
    const node = (x: number, z: number, tx: number, tz: number, half: number) => {
      const name = `${Math.round(x * 10)}:${Math.round(z * 10)}`; let n = id.get(name); if (n !== undefined) return n; n = px.length; id.set(name, n); px.push(x); pz.push(z); link.push([]);
      const g = this.nearest(x, z, true), at = (o: number) => this.height(x - tz * o, z + tx * o), own = (at(-half) + at(0) + at(half)) / 3; let y = own, w = 1;
      if (g.i >= 0) { const gap = Math.sqrt(g.d2) - half - (this.route.path[g.i] ? 1.5 : 3.5), R = this.route, ax = R.x[g.i + 1] - R.x[g.i], az = R.z[g.i + 1] - R.z[g.i], along = Math.abs(ax * tx + az * tz) / Math.hypot(ax, az), k = 1 + 2 * smoothstep(0.85, 0.95, along) * (1 - smoothstep(1.5, 4, gap)) /* side by side: one level, however steep the slope */, beside = (1 - smoothstep(1.5, 10, gap)) * (1 - smoothstep(4 * k, 7 * k, Math.abs(this.terrain.natural(x, z) - g.h))); y = lerp(own, g.h - 0.12, beside); w = 1 + 30 * beside; } aim.push(y); hold.push(w); return n;
    };
    for (let k = 0; k < l.count; k++) for (let i = l.start[k], half = SIDE_HALF[l.cls[k]] ?? 2; i < l.start[k + 1] - 1; i++) {
      const dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i], L = Math.hypot(dx, dz); if (L < 0.01) continue; const n = Math.ceil(L / 6), on = (q: number) => [true, false].some((g) => this.nearest(X[i] + (dx * q) / n, Z[i] + (dz * q) / n, g).d2 < (g ? 3600 : 900)); let last = on(0);
      for (let q = 0; q < n; q++) { const next = on(q + 1); if (last || next) { const a = node(X[i] + (dx * q) / n, Z[i] + (dz * q) / n, dx / L, dz / L, half), b = node(X[i] + (dx * (q + 1)) / n, Z[i] + (dz * (q + 1)) / n, dx / L, dz / L, half); if (a !== b) { link[a].push(b); link[b].push(a); segs.push([a, b, half]); } } last = next; }
    }
    for (const [a, b, half] of segs) { const o = this.bed.length; this.bed.push(px[a], pz[a], 0, px[b], pz[b], 0, half); const r = 20, C = BED; for (let u = Math.floor((Math.min(px[a], px[b]) - r) / C); u <= Math.floor((Math.max(px[a], px[b]) + r) / C); u++) for (let v = Math.floor((Math.min(pz[a], pz[b]) - r) / C); v <= Math.floor((Math.max(pz[a], pz[b]) + r) / C); v++) { const k = u * 100003 + v, c = this.beds.get(k); if (c) c.push(o); else this.beds.set(k, [o]); } }
    // a road that ends on another one arrives at its height
    const meets: [number, number, number, number][] = [], S = this.bed; for (let n = 0; n < px.length; n++) if (link[n].length === 1) { let best = 1, m: [number, number, number, number] | null = null; for (const o of this.beds.get(Math.floor(px[n] / BED) * 100003 + Math.floor(pz[n] / BED)) ?? []) { const [a, b] = segs[o / 7]; if (a === n || b === n) continue; const dx = S[o + 3] - S[o], dz = S[o + 4] - S[o + 1], t = clamp(((px[n] - S[o]) * dx + (pz[n] - S[o + 1]) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(px[n] - S[o] - dx * t, pz[n] - S[o + 1] - dz * t) / S[o + 6]; if (d < best) { best = d; m = [n, a, b, t]; } } if (m) meets.push(m); }
    const y = Float64Array.from(aim); for (let t = 0; t < 60; t++) { for (let n = 0; n < y.length; n++) { let v = 0; for (const m of link[n]) v += y[m]; if (link[n].length) y[n] = ((8 * v) / link[n].length + hold[n] * aim[n]) / (8 + hold[n]); } for (const [n, a, b, u] of meets) y[n] = lerp(y[a], y[b], u); }
    segs.forEach(([a, b], k) => { S[k * 7 + 2] = y[a]; S[k * 7 + 5] = y[b]; });
  }
  /** Would something of radius r stand on a side road near the route? */
  onSideRoad(x: number, z: number, r: number) { const S = this.bed; return (this.beds.get(Math.floor(x / BED) * 100003 + Math.floor(z / BED)) ?? []).some((o) => { const dx = S[o + 3] - S[o], dz = S[o + 4] - S[o + 1], t = clamp(((x - S[o]) * dx + (z - S[o + 1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - S[o] - dx * t, z - S[o + 1] - dz * t) < S[o + 6] + r; }); }
  /** The side road (near the route) that covers a point, widest first: its direction, half width and the nearest point of its middle. `not`: leave out roads running this way. */
  sideRoad(x: number, z: number, r: number, not?: [number, number]) {
    const S = this.bed; let best: { x: number; z: number; half: number; cx: number; cz: number } | null = null, near = Infinity;
    for (const o of this.beds.get(Math.floor(x / BED) * 100003 + Math.floor(z / BED)) ?? []) { const dx = S[o + 3] - S[o], dz = S[o + 4] - S[o + 1], L = Math.hypot(dx, dz), t = clamp(((x - S[o]) * dx + (z - S[o + 1]) * dz) / (L * L), 0, 1), cx = S[o] + dx * t, cz = S[o + 1] + dz * t, d = Math.hypot(x - cx, z - cz), half = S[o + 6]; if (d > half + r || (best && (half < best.half || (half === best.half && d >= near)))) continue; if (not && Math.abs(dx * not[0] + dz * not[1]) > 0.9 * L) continue; best = { x: dx / L, z: dz / L, half, cx, cz }; near = d; }
    return best;
  }
  /** Ground cut or filled to the side roads nearby; `d`: distance to the route, beyond which the beds fade out. */
  private bedded(h: number, x: number, z: number, d: number) {
    const c = this.beds.get(Math.floor(x / BED) * 100003 + Math.floor(z / BED)); if (!c || d > 46) return h; const S = this.bed; let sum = 0, y = 0, out = Infinity;
    for (const o of c) { const dx = S[o + 3] - S[o], dz = S[o + 4] - S[o + 1], t = clamp(((x - S[o]) * dx + (z - S[o + 1]) * dz) / (dx * dx + dz * dz), 0, 1), r = Math.hypot(x - S[o] - dx * t, z - S[o + 1] - dz * t), e = Math.max(r - S[o + 6] - 1.5, 0); if (e > 14) continue; const w = S[o + 6] ** 8 /* at a junction the wider road sets the level */ / ((e + 0.1) ** 2 * (1 + r)); sum += w; y += w * lerp(S[o + 2], S[o + 5], t); out = Math.min(out, e); }
    if (!sum) return h; y /= sum; return lerp(h, lerp(y, h, smoothstep(0, clamp(3 + Math.abs(h - y) * 1.7, 4, 14), out)), 1 - smoothstep(30, 46, d));
  }
  private key(x: number, z: number) { return Math.floor(x / this.C) * 100003 + Math.floor(z / this.C); }
  /** Is any part of the route within one cell (48 m) of this box? */
  touches(x0: number, z0: number, x1: number, z1: number) { for (let a = Math.floor(x0 / this.C) - 1; a <= Math.floor(x1 / this.C) + 1; a++) for (let b = Math.floor(z0 / this.C) - 1; b <= Math.floor(z1 / this.C) + 1; b++) if (this.cells.has(a * 100003 + b) || this.wide.has(a * 100003 + b)) return true; return false; }
  /** Nearest route segments; `ground` skips bridges. Returns squared distance Infinity when nothing is close. */
  nearest(x: number, z: number, wantGround: boolean) {
    const R = this.route, a = Math.floor(x / this.C), b = Math.floor(z / this.C); let bd = Infinity, bi = -1, bt = 0;
    for (let p = a - 1; p <= a + 1; p++) for (let q = b - 1; q <= b + 1; q++) {
      const l = this.cells.get(p * 100003 + q); if (!l) continue;
      for (const i of l) {
        if (i >= R.n - 1 || (R.flag[i] === 0) !== wantGround) continue;
        const dx = R.x[i + 1] - R.x[i], dz = R.z[i + 1] - R.z[i], px = x - R.x[i], pz = z - R.z[i], t = clamp((px * dx + pz * dz) / (dx * dx + dz * dz), 0, 1), ex = px - dx * t, ez = pz - dz * t, d = ex * ex + ez * ez;
        if (d < bd) { bd = d; bi = i; bt = t; }
      }
    }
    return { d2: bd, i: bi, h: bi < 0 ? 0 : lerp(R.h[bi], R.h[bi + 1], bt) };
  }
  /** Ground beside an expressway: hillsides are cut back to its level, low banks filled up to it. Beyond a tunnel mouth the hill stays whole. */
  private benched(h: number, x: number, z: number) {
    const L = this.motorways!, [X, Y, Z] = L.xyz, a = Math.floor(x / this.C), b = Math.floor(z / this.C); let cut = Infinity, fill = -Infinity;
    for (let p = a - 1; p <= a + 1; p++) for (let q = b - 1; q <= b + 1; q++) for (const i of this.wide.get(p * 100003 + q) ?? []) {
      const dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i], u = ((x - X[i]) * dx + (z - Z[i]) * dz) / (dx * dx + dz * dz || 1), t = clamp(u, 0, 1), d = Math.hypot(x - X[i] - dx * t, z - Z[i] - dz * t); if (d > 48) continue;
      if (u !== t) { const k = this.lineAt(i); if ((u < 0 && L.cls[k] & 2 && i === L.start[k]) || (u > 1 && L.cls[k] & 4 && i === L.start[k + 1] - 2)) continue; } // inside the tunnel
      const y = lerp(Y[i], Y[i + 1], t) - 0.3, out = Math.max(d - 7.5, 0); cut = Math.min(cut, y + out * 1.1); const gap = y - h; if (gap > 0 && gap < 5) fill = Math.max(fill, lerp(y - out * 0.6, h, smoothstep(2.6, 5, gap)));
    }
    return Math.min(Math.max(h, fill), cut);
  }
  private lineAt(i: number) { const s = this.motorways!.start; let a = 0, b = s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (s[m] <= i) a = m; else b = m; } return a; }
  /** Surface of a side road: a little above the ground, but just under the cycle path where the two meet, so that wheels stay in sight. */
  paving(x: number, z: number) { return this.height(x, z, true, 0.2) + 0.16; }
  /** `under`: how far below the route the ground beside it is levelled. */
  height(x: number, z: number, near = true, under = 0.12) {
    let h = this.terrain.natural(x, z); if (!near) return h; if (this.wide.size) h = this.benched(h, x, z);
    const g = this.nearest(x, z, true); if (this.beds.size) h = this.bedded(h, x, z, Math.sqrt(g.d2));
    if (g.d2 < 2304) { const d = Math.sqrt(g.d2), half = this.route.path[g.i] ? 2.6 : 4.4, dh = Math.abs(h - g.h), w = clamp(3 + dh * 1.7, 5, 40); h = lerp(g.h - under, h, smoothstep(half, half + w, d)); }
    const v = this.nearest(x, z, false);
    if (v.d2 < 400) h = Math.min(h, v.h - 1.2 + Math.max(0, Math.sqrt(v.d2) - 7) * 0.9);
    return h;
  }
}

export interface Lines { cls: Uint8Array; start: Uint32Array; xyz: Float32Array[]; count: number }
export interface Scenery { n: number; bx: Float32Array; bz: Float32Array; bw: Uint8Array; bd: Uint8Array; rot: Uint8Array; bh: Uint8Array; type: Uint8Array; roads: Lines; motorways: Lines; rails: Lines; sea: Lines; pylons: Float32Array }
export function decodeScenery(buf: ArrayBuffer): Scenery {
  const dv = new DataView(buf); let o = 0; const i32 = () => { const v = dv.getInt32(o, true); o += 4; return v; }, u8 = (n: number) => { const a = new Uint8Array(buf, o, n); o += n; return a; }, f32 = (n: number) => { const a = new Float32Array(buf.slice(o, o + 4 * n)); o += 4 * n; return a; };
  const n = i32(), bx = f32(n), bz = f32(n).map((v) => -v), [bw, bd, rot, bh, type] = [0, 0, 0, 0, 0].map(() => u8(n));
  const lines = (): Lines => { const c = i32(), cls = u8(c), cnt = new Uint16Array(buf.slice(o, o + 2 * c)); o += 2 * c; const start = new Uint32Array(c + 1); for (let i = 0; i < c; i++) start[i + 1] = start[i] + cnt[i]; const m = start[c], x = f32(m), y = f32(m), h = f32(m); return { cls, start, count: c, xyz: [x, h, y.map((v) => -v)] }; };
  const roads = lines(), motorways = lines(), rails = lines(), sea = lines(), np = i32(), px = f32(np), py = f32(np), pylons = new Float32Array(np * 2);
  for (let i = 0; i < np; i++) { pylons[2 * i] = px[i]; pylons[2 * i + 1] = -py[i]; }
  return { n, bx, bz, bw, bd, rot, bh, type, roads, motorways, rails, sea, pylons };
}
