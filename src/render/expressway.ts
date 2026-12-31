/** The Nishiseto Expressway and its ramps between the great bridges: asphalt, barriers, columns, tunnel mouths. */
import * as THREE from 'three';
import type { Earthworks, Lines } from '../core/geo';
import { motorwayPiers, type Pier } from '../core/piers';
import { Batch, type Assets } from './assets';
/** Half the paved width of one carriageway, m. */
export const HALF = 5.2;
const RUN = 48, FAR = 6500, COLUMNS = 2400, CAPS = 700;
export class Expressway {
  readonly group = new THREE.Group(); private tiles: { o: THREE.Object3D; x: number; z: number }[] = []; private piers: Pier[]; private shaft: Batch; private cap: Batch; private last = new THREE.Vector3(1e9, 0, 0);
  constructor(A: Assets, E: Earthworks, private l: Lines, asphalt: THREE.Material, conc: THREE.Material) {
    const near = this.neighbours(); for (let k = 0; k < l.count; k++) { let s = 0; for (let a = l.start[k]; a < l.start[k + 1] - 1; a += RUN) s = this.run(k, a, Math.min(a + RUN, l.start[k + 1] - 1), s, near, asphalt, conc); }
    this.piers = motorwayPiers(E, l); this.shaft = new Batch(A.parts('street', 'pier'), 2400, this.group, { cast: true }); this.cap = new Batch(A.parts('street', 'pier_cap'), 700, this.group, { cast: true });
    const [X, Y, Z] = l.xyz, m = new Batch(A.parts('street', 'portal'), 60, this.group, { cast: true }); for (let k = 0; k < l.count; k++) for (const [bit, i, j] of [[2, l.start[k], l.start[k] + 1], [4, l.start[k + 1] - 1, l.start[k + 1] - 2]] as const) if (l.cls[k] & bit) m.add(X[i], Y[i], Z[i], Math.atan2(X[j] - X[i], Z[j] - Z[i]), 1); m.commit();
  }
  /** Is there another carriageway at about this height within reach? There, roads merge and no barrier stands between them. */
  private neighbours() {
    const l = this.l, [X, Y, Z] = l.xyz, C = 24, cell = new Map<string, [number, number][]>(); for (let k = 0; k < l.count; k++) for (let i = l.start[k]; i < l.start[k + 1]; i++) { const q = `${Math.floor(X[i] / C)}:${Math.floor(Z[i] / C)}`, a = cell.get(q); if (a) a.push([k, i]); else cell.set(q, [[k, i]]); }
    return (k: number, x: number, y: number, z: number) => { const a = Math.floor(x / C), b = Math.floor(z / C); for (let p = a - 1; p <= a + 1; p++) for (let q = b - 1; q <= b + 1; q++) for (const [o, i] of cell.get(`${p}:${q}`) ?? []) { if (o === k || Math.abs(Y[i] - y) > 2) continue; for (const j of [i - 1, i + 1]) { if (j < l.start[o] || j >= l.start[o + 1]) continue; const dx = X[j] - X[i], dz = Z[j] - Z[i], t = Math.min(1, Math.max(0, ((x - X[i]) * dx + (z - Z[i]) * dz) / (dx * dx + dz * dz || 1))); if (t > 0 && t < 1 && Math.hypot(x - X[i] - dx * t, z - Z[i] - dz * t) < HALF - 0.4) return true; } } return false; };
  }
  private run(k: number, a: number, b: number, s0: number, near: ReturnType<Expressway['neighbours']>, asphalt: THREE.Material, conc: THREE.Material) {
    const l = this.l, [X, Y, Z] = l.xyz, m = (a + b) >> 1, ox = X[m], oy = Y[m], oz = Z[m], pos: number[] = [], ar: number[] = [], idx: number[] = [], cp: number[] = [], ci: number[] = []; let s = s0;
    const open: boolean[][] = [];
    for (let i = a; i <= b; i++) {
      const p = Math.max(l.start[k], i - 1), q = Math.min(l.start[k + 1] - 1, i + 1), n = Math.hypot(X[q] - X[p], Z[q] - Z[p]) || 1, tx = (X[q] - X[p]) / n, tz = (Z[q] - Z[p]) / n, at = (x: number, y: number) => [X[i] - tz * x - ox, Y[i] + y - oy, Z[i] + tx * x - oz]; if (i > a) s += Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
      for (const x of [-HALF, 0, HALF]) { pos.push(...at(x, 0.02 - Math.abs(x) * 0.012)); ar.push(x, s, HALF, 0); } open.push([-1, 1].map((sd) => near(k, X[i] - tz * sd * (HALF + 0.2), Y[i], Z[i] + tx * sd * (HALF + 0.2))));
      const o = (i - a) * 3; if (i < b) idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o + 1, o + 2, o + 4, o + 2, o + 5, o + 4);
      const r = open[i - a].map((v) => (v ? 0 : 0.92)), W = HALF; for (const [x, y] of [[-W, r[0]], [-W + 0.02, -0.05], [W - 0.02, -0.05], [W, r[1]], [W + 0.28, r[1]], [W + 0.38, -0.5], [W - 1.6, -1.6], [-W + 1.6, -1.6], [-W - 0.38, -0.5], [-W - 0.28, r[0]]] as const) cp.push(...at(x, y));
      if (i < b) for (let u = 0; u < 10; u++) { const v = (u + 1) % 10, e = (i - a) * 10; if (u !== 1) ci.push(e + u, e + v, e + 10 + u, e + v, e + 10 + v, e + 10 + u); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 4)); g.setIndex(idx); g.computeVertexNormals(); const road = new THREE.Mesh(g, asphalt); road.receiveShadow = true;
    const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); c.setIndex(ci); const f = c.toNonIndexed(); f.computeVertexNormals(); const slab = new THREE.Mesh(f, conc); slab.receiveShadow = slab.castShadow = true;
    const o = new THREE.Group(); o.add(road, slab); o.position.set(ox, oy, oz); this.group.add(o); this.tiles.push({ o, x: ox, z: oz }); return s;
  }
  update(cam: THREE.Vector3) {
    if (this.last.distanceToSquared(cam) < 3600) return; this.last.copy(cam); for (const t of this.tiles) t.o.visible = Math.hypot(t.x - cam.x, t.z - cam.z) < FAR;
    this.shaft.reset(); this.cap.reset(); for (const p of this.piers) { const d = Math.hypot(p.x - cam.x, p.z - cam.z); if (d > COLUMNS) continue; const yaw = Math.atan2(p.tx, p.tz), h = p.y1 - p.y0; this.shaft.add(p.x, (p.y0 + p.y1) / 2, p.z, yaw, 1.3, h, 1.5); if (d < CAPS) this.cap.add(p.x, p.y1, p.z, yaw, 2.3, 1.2, 1.4); } this.shaft.commit(); this.cap.commit();
  }
}
