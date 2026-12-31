import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { describe, expect, it } from 'vitest';
import { Earthworks, SIDE_HALF } from '../../src/core/geo';
import { motorwayPiers, viaductPiers } from '../../src/core/piers';
import { info, route as R, scenery, terrain } from '../helpers';
// Checked with its own distance search, not the one that places the columns.
const E = new Earthworks(R, terrain(), scenery().motorways, scenery().roads), line: { s: number; x: number; z: number; h: number; w: number }[] = []; for (let s = 0; s < R.length; s += 0.5) { const p = R.at(s); line.push({ s, x: p.x, z: p.z, h: p.h, w: R.widthAt(s) / 2 }); }
const hits = (l: { x: number; z: number; y0: number; y1: number }[], r: number) => l.flatMap((c) => { const q = line.find((p) => Math.abs(p.x - c.x) < 9 && Math.hypot(p.x - c.x, p.z - c.z) < p.w + r && c.y0 < p.h + 2.5 && c.y1 > p.h + 0.3); return q ? [`s=${q.s.toFixed(0)}`] : []; });
describe('nothing stands on the road', () => {
  it('expressway columns', () => { const p = motorwayPiers(E, scenery().motorways); expect(p.length).toBeGreaterThan(250); expect(hits(p, 1.3)).toEqual([]); });
  it('viaduct columns, also where the route loops under itself', () => { const p = viaductPiers(E, 0, R.length); expect(p.length).toBeGreaterThan(20); expect(hits(p, 0.6)).toEqual([]); });
  it('viaduct columns keep off the side roads that pass beneath', () => { const l = scenery().roads, [X, , Z] = l.xyz, bad: string[] = []; for (const c of viaductPiers(E, 0, R.length)) for (let k = 0; k < l.count; k++) for (let i = l.start[k]; i < l.start[k + 1] - 1; i++) { if (Math.abs(X[i] - c.x) > 400) continue; const dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i], t = Math.min(1, Math.max(0, ((c.x - X[i]) * dx + (c.z - Z[i]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(c.x - X[i] - dx * t, c.z - Z[i] - dz * t); if (d < SIDE_HALF[l.cls[k]] + 0.6) bad.push(`${c.x.toFixed(0)}, ${c.z.toFixed(0)}: ${d.toFixed(1)} m from class ${l.cls[k]}`); } expect(bad).toEqual([]); });
  it('bridge models: no steel or concrete within the space a rider moves through', async () => {
    await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }), bad = new Set<string>();
    for (const b of info.bridges) {
      const doc = await io.read(`public/models/bridge_${b.id}.glb`), yaw = Math.atan2(-b.u[0], b.u[1]), c = Math.cos(yaw), s = Math.sin(yaw), near = line.filter((p) => Math.abs(p.x - b.mid[0]) < 4000 && Math.abs(p.z + b.mid[1]) < 4000);
      // rider's box, sampled as points; a triangle blocks it when a vertical line through a point meets it between knee and head height
      const cell = new Map<string, typeof near>(), hs = near.map((p) => p.h), lo = Math.min(...hs) + 0.5, hi = Math.max(...hs) + 2.1; for (const p of near) for (const off of [-0.7, 0, 0.7]) { const t = R.at(p.s), q = { ...p, x: p.x - t.tz * (p.w - 1.15) * Math.sign(off) + 0, z: p.z + t.tx * (p.w - 1.15) * Math.sign(off) }, k = `${Math.floor(q.x)}:${Math.floor(q.z)}`; cell.set(k, [...(cell.get(k) ?? []), q]); }
      for (const n of doc.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; const w = n.getWorldMatrix(); for (const pr of m.listPrimitives()) { const a = pr.getAttribute('POSITION')!, ix = pr.getIndices()!, v = [0, 0, 0], P: number[][] = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); const x = w[0] * v[0] + w[4] * v[1] + w[8] * v[2] + w[12], y = w[1] * v[0] + w[5] * v[1] + w[9] * v[2] + w[13], z = w[2] * v[0] + w[6] * v[1] + w[10] * v[2] + w[14]; P.push([b.mid[0] + c * x + s * z, y, -b.mid[1] - s * x + c * z]); }
        for (let i = 0; i < ix.getCount(); i += 3) { const T = [0, 1, 2].map((k) => P[ix.getScalar(i + k)]); if (Math.max(T[0][1], T[1][1], T[2][1]) < lo || Math.min(T[0][1], T[1][1], T[2][1]) > hi) continue; const L = Math.max(...[0, 1, 2].map((k) => Math.hypot(...T[k].map((q, j) => q - T[(k + 1) % 3][j])))), N = Math.min(60, Math.ceil(L / 0.6)); for (let u = 0; u <= N; u++) for (let q = 0; q <= N - u; q++) { const [x, y, z] = [0, 1, 2].map((j) => T[0][j] + ((T[1][j] - T[0][j]) * u + (T[2][j] - T[0][j]) * q) / N); for (const p of cell.get(`${Math.floor(x)}:${Math.floor(z)}`) ?? []) if (Math.hypot(p.x - x, p.z - z) < 0.5 && y > p.h + 0.5 && y < p.h + 2.1) bad.add(`${b.id} s=${Math.round(p.s / 10) * 10}`); } } } }
    }
    expect([...bad]).toEqual([]);
  }, 120_000);
});
