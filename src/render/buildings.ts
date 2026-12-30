import * as THREE from 'three';
import type { Earthworks, Scenery } from '../core/geo';
import { hash2 } from '../core/math';
import { Batch, type Assets } from './assets';
const TYPES = ['a', 'b', 'c', 'd', 'e', 'f'] as const, DIM: Record<string, [number, number, number]> = { a: [11, 8, 7.2], b: [10, 7.4, 7.6], c: [9.5, 8, 6.4], d: [24, 10, 16.6], e: [26, 15, 8.1], f: [4, 3, 2.95] };
/** Every mapped footprint near the route, dressed as a plausible Japanese building of that size. */
export class Buildings {
  readonly group = new THREE.Group(); private near: Batch[]; private far: Batch[]; private y: Float32Array; private kind: Uint8Array; private grid = new Map<number, number[]>(); private last = new THREE.Vector3(1e9, 0, 0);
  constructor(A: Assets, private S: Scenery, private E: Earthworks, private q: { near: number; far: number }) {
    this.y = new Float32Array(S.n).fill(NaN); this.kind = new Uint8Array(S.n); for (let i = 0; i < S.n; i++) { const r = hash2(i, 17), t = S.type[i]; this.kind[i] = t === 0 ? 5 : t === 1 ? (r < 0.46 ? 0 : r < 0.82 ? 1 : 2) : t === 2 ? 3 : r < 0.14 && S.bw[i] < 40 ? 3 : 4; const k = Math.floor(S.bx[i] / 512) * 4096 + Math.floor(S.bz[i] / 512); const g = this.grid.get(k); if (g) g.push(i); else this.grid.set(k, [i]); }
    this.near = TYPES.map((t) => new Batch(A.parts('houses', `house_${t}`), 700, this.group, { cast: true, color: true })); this.far = TYPES.map((t) => new Batch(A.parts('houses', `far_${t}`), t === 'd' ? 3000 : 14000, this.group, { color: true, receive: false }));
  }
  update(c: THREE.Vector3) {
    if (c.distanceTo(this.last) < 40) return; this.last.copy(c); for (const b of [...this.near, ...this.far]) b.reset(); const S = this.S, { near, far } = this.q, R = Math.ceil(far / 512), cx = Math.floor(c.x / 512), cz = Math.floor(c.z / 512);
    for (let r = 0; r <= R; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b += Math.abs(a) === r ? 1 : 2 * r || 1) for (const i of this.grid.get((cx + a) * 4096 + cz + b) ?? []) {
      const d = Math.hypot(S.bx[i] - c.x, S.bz[i] - c.z); if (d > far) continue; if (d > 2600 && S.bw[i] * S.bd[i] < 110 && hash2(i, 5) > 0.55) continue; const k = this.kind[i], D = DIM[TYPES[k]]; let rot = (S.rot[i] / 255) * Math.PI; if (hash2(i, 9) > 0.5) rot += Math.PI;
      if (Number.isNaN(this.y[i])) this.y[i] = d < near * 1.6 ? this.E.height(S.bx[i], S.bz[i]) : NaN; const y = Number.isNaN(this.y[i]) ? this.E.terrain.natural(S.bx[i], S.bz[i]) : this.y[i];
      const house = k < 3, bw = house ? Math.min(S.bw[i], 14.5) : S.bw[i], bd = house ? Math.min(S.bd[i], 10.5) : S.bd[i], sx = Math.max(bw, 2) / D[0], sz = Math.max(bd, 2) / D[1], sy = Math.max(S.bh[i] / 4, 2.4) / D[2], h = hash2(i, 31), t = 0.80 + h * 0.3, w = (hash2(i, 77) - 0.5) * 0.10; (d < near ? this.near : this.far)[k].add(S.bx[i], Math.max(y, 0.8) - 0.15, S.bz[i], rot, sx, sy, sz, t + w, t, t - w);
    }
    for (const b of [...this.near, ...this.far]) b.commit();
  }
}
