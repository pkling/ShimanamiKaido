/** The size each mapped building is drawn at, and room between buildings and the cycle path. */
import type { Route, Scenery } from './geo';
import { hash2 } from './math';
/** Model per building: a traditional house, b and c modern houses, d apartments, e works or warehouse, f shed. */
export const TYPES = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
/** Width, depth and height of each model, m. */
export const DIM: Record<string, [number, number, number]> = { a: [11, 8, 7.2], b: [10, 7.4, 7.6], c: [9.5, 8, 6.4], d: [24, 10, 16.6], e: [26, 15, 8.1], f: [4, 3, 2.95] };
/** Eaves beyond the walls, as a share of the size. */
export const EAVES = [0.2, 0.16, 0.08, 0.1, 0.05, 0.2];
/** Least distance from eaves to asphalt, m. */
export const VERGE = 0.7;
export function kindOf(S: Scenery, i: number) { const r = hash2(i, 17), t = S.type[i]; return t === 0 ? 5 : t === 1 ? (r < 0.46 ? 0 : r < 0.82 ? 1 : 2) : t === 2 ? 3 : r < 0.14 && S.bw[i] < 40 ? 3 : 4; }
/** Width and depth as drawn. */
export function footprint(S: Scenery, i: number, k = kindOf(S, i)): [number, number] { const house = k < 3; return [Math.max(house ? Math.min(S.bw[i], 14.5) : S.bw[i], 2), Math.max(house ? Math.min(S.bd[i], 10.5) : S.bd[i], 2)]; }
/** Mapped outlines are simplified to rectangles, and a few of those reach over the road. Move them back, keeping their size where that is enough. Returns how many moved. */
export function settle(S: Scenery, R: Route) {
  const C = 32, cell = new Map<number, number[]>(), key = (x: number, z: number) => Math.floor(x / C) * 65536 + Math.floor(z / C), pts: { x: number; z: number; w: number }[] = []; let moved = 0;
  for (let s = 0; s <= R.length; s += 1) { const p = R.at(s); if (p.flag > 0 && p.flag < 100) continue; const k = key(p.x, p.z), a = cell.get(k); pts.push({ x: p.x, z: p.z, w: R.widthAt(s) / 2 }); if (a) a.push(pts.length - 1); else cell.set(k, [pts.length - 1]); }
  for (let i = 0; i < S.n; i++) {
    const k = kindOf(S, i), a = (S.rot[i] / 255) * Math.PI, c = Math.cos(a), s = Math.sin(a), near: number[] = []; let [w, d] = footprint(S, i, k); const reach = Math.hypot(w, d) / 2 + 8, r = Math.ceil(reach / C), gx = Math.floor(S.bx[i] / C), gz = Math.floor(S.bz[i] / C);
    for (let u = -r; u <= r; u++) for (let v = -r; v <= r; v++) near.push(...(cell.get((gx + u) * 65536 + gz + v) ?? [])); if (!near.length) continue; let touched = false;
    for (let t = 0; t < 40; t++) {
      let worst = 0, ox = 0, oz = 0; const hw = (w / 2) * (1 + EAVES[k]), hd = (d / 2) * (1 + EAVES[k]);
      for (const q of near) { const p = pts[q], dx = p.x - S.bx[i], dz = p.z - S.bz[i], lx = dx * c - dz * s, lz = dx * s + dz * c, ex = Math.max(Math.abs(lx) - hw, 0), ez = Math.max(Math.abs(lz) - hd, 0), need = p.w + VERGE; let deep: number, nx = 0, nz = 0; if (ex || ez) { const l = Math.hypot(ex, ez); deep = need - l; nx = (-Math.sign(lx) * ex) / l; nz = (-Math.sign(lz) * ez) / l; } else if (hw - Math.abs(lx) < hd - Math.abs(lz)) { deep = need + hw - Math.abs(lx); nx = -Math.sign(lx) || 1; } else { deep = need + hd - Math.abs(lz); nz = -Math.sign(lz) || 1; } if (deep > worst) { worst = deep; ox = nx * c + nz * s; oz = -nx * s + nz * c; } }
      if (worst <= 0.01) break; touched = true; if (t > 12) { w *= 0.9; d *= 0.9; S.bw[i] = Math.floor(Math.min(S.bw[i], w)); S.bd[i] = Math.floor(Math.min(S.bd[i], d)); w = Math.max(S.bw[i], 2); d = Math.max(S.bd[i], 2); } S.bx[i] += ox * (worst + 0.02); S.bz[i] += oz * (worst + 0.02);
    }
    if (touched) moved++;
  }
  return moved;
}
/** Type of a building left out because a landmark stands there. */
export const HIDDEN = 255;
/** Leave out the generic buildings whose outlines reach within r of a landmark. */
export function giveWay(S: Scenery, x: number, z: number, r: number) { for (let i = 0; r && i < S.n; i++) if (Math.abs(S.bx[i] - x) < r + 80 && Math.abs(S.bz[i] - z) < r + 80) { const [w, d] = footprint(S, i), a = (S.rot[i] / 255) * Math.PI, c = Math.cos(a), s = Math.sin(a), dx = x - S.bx[i], dz = z - S.bz[i]; if (Math.hypot(Math.max(Math.abs(dx * c - dz * s) - w / 2, 0), Math.max(Math.abs(dx * s + dz * c) - d / 2, 0)) < r) S.type[i] = HIDDEN; } }
