/** What the rider sees stays put: the ground never drops back to a coarse shape, trees are never left out, nothing hangs in the air. */
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Earthworks } from '../../src/core/geo';
import { footprint, HIDDEN, level, settle, stand } from '../../src/core/plots';
import { PRESETS } from '../../src/core/quality';
import type { Assets } from '../../src/render/assets';
import { Buildings } from '../../src/render/buildings';
import { Scenery } from '../../src/render/scenery';
import { shared } from '../../src/render/shared';
import { TerrainMesh } from '../../src/render/terrain';
import { reachOf, Vegetation } from '../../src/render/vegetation';
import { info, route as R, scenery, terrain } from '../helpers';
import { CarTraffic } from '../../src/core/cars';
import { furnish } from '../world';
const raw = scenery(); settle(raw, R); const T = terrain(), E = new Earthworks(R, T, raw.motorways, raw.roads); let A: Assets, W: Scenery;
beforeAll(async () => { A = await furnish(['trees', 'houses', 'street', 'landmarks', 'boats', ...info.bridges.map((b) => `bridge_${b.id}`)]); W = new Scenery(A, info, E, raw, new CarTraffic(R, [])); }, 60_000);
const cam = new THREE.Vector3(), at = (s: number) => { const p = R.at(s); return cam.set(p.x, p.h + 2, p.z); };
describe('ground', () => {
  it('stays fine under the rider through a minute of riding', () => { // tiles in use used to be thrown away after 900 frames, and a coarse one covered the road until they were back
    const G = new TerrainMesh(T, E, PRESETS.high.detail), s0 = 53400, bad: string[] = []; while (G.update(at(s0), 24)); let last = 1e9;
    for (let f = 0; f < 3600; f++) { G.update(at(s0 - (f * 8.2) / 60), 2); let w = 1e9; for (const m of G.group.children as THREE.Mesh[]) { if (!m.visible) continue; const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox!.max; if (cam.x >= m.position.x && cam.x < m.position.x + b.x && cam.z >= m.position.z && cam.z < m.position.z + b.z) w = Math.min(w, b.x); } if (w > last) bad.push(`frame ${f}: ${last} m tile, then ${w} m`); last = w; }
    expect(last).toBeLessThan(100); expect(bad).toEqual([]); }, 60_000);
});
describe('buildings', () => {
  it('no corner hangs in the air', () => { // walks round every building near the ride, more finely than the code that sets them down
    const near = new Set<string>(); for (let s = 0; s < R.length; s += 60) { const p = R.at(s); for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) near.add(`${Math.floor(p.x / 200) + u}:${Math.floor(p.z / 200) + v}`); } let n = 0; const bad: string[] = [];
    for (let i = 0; i < raw.n; i++) { if (raw.type[i] === HIDDEN || !near.has(`${Math.floor(raw.bx[i] / 200)}:${Math.floor(raw.bz[i] / 200)}`)) continue; n++; const g = stand(raw, i, E), [w, d] = footprint(raw, i), a = (raw.rot[i] / 255) * Math.PI, c = Math.cos(a), s = Math.sin(a); expect(g.floor).toBeGreaterThan(g.foot + 0.5); for (let q = -1; q <= 1; q += 0.1) for (const [u, v] of [[q, -1], [q, 1], [-1, q], [1, q]]) { const x = (u * w) / 2, z = (v * d) / 2; if (E.height(raw.bx[i] + x * c + z * s, raw.bz[i] - x * s + z * c) < g.foot) { bad.push(`building ${i}`); q = 9; break; } } }
    expect(n).toBeGreaterThan(5000); expect(bad).toEqual([]); }, 60_000);
  it('each one drawn nearby has its footing, reaching from the ground to the floor', () => {
    const B = new Buildings(A, raw, E, PRESETS.ultra.town); B.update(at(53600)); const all = B.group.children as THREE.InstancedMesh[], foot = all[all.length - 1], m = new THREE.Matrix4(), tops = new Map<string, number>(); for (let i = 0; i < foot.count; i++) { foot.getMatrixAt(i, m); const e = m.elements; tops.set(`${e[12]}:${e[14]}`, e[13] + e[5]); } expect(foot.count).toBeGreaterThan(50); expect(foot.geometry.attributes.color, 'or it is drawn black').toBeDefined();
    for (const h of all.slice(0, -1)) for (let i = 0; i < h.count; i++) { h.getMatrixAt(i, m); const e = m.elements; if (Math.hypot(e[12] - cam.x, e[14] - cam.z) > 1000) continue; const t = tops.get(`${e[12]}:${e[14]}`); expect(t).toBeDefined(); expect(t! - e[13]).toBeGreaterThan(0); expect(t! - e[13]).toBeLessThan(0.1); } });
  it('landmarks stand on footings too', () => { const f = W.group.children.filter((o) => o.name === 'footing') as THREE.Mesh[]; expect(f.length).toBe(7); expect(f[0].geometry.attributes.color, 'or it is drawn black').toBeDefined(); for (const m of f) { const { width: w, height: h, depth: d } = (m.geometry as THREE.BoxGeometry).parameters, g = level(E, m.position.x, m.position.z, m.rotation.y, w - 0.1, d - 0.1); expect(m.position.y - h / 2).toBeLessThan(g.foot + 0.05); } });
});
describe('trees', () => {
  type Inside = { near: { n: number; meshes: THREE.InstancedMesh[] }[]; mid: { n: number; meshes: THREE.InstancedMesh[] }[]; impA: Float32Array; impB: Float32Array; impGeo: THREE.InstancedBufferGeometry };
  const spots = (V: Vegetation) => { const v = V as unknown as Inside, take = (l: Inside['near']) => new Set(l.flatMap((b) => Array.from({ length: b.n }, (_, i) => { const a = b.meshes[0].instanceMatrix.array; return `${a[i * 16 + 12]}:${a[i * 16 + 14]}`; }))); const far = new Map<string, number>(); for (let i = 0; i < v.impGeo.instanceCount; i++) far.set(`${v.impA[i * 4]}:${v.impA[i * 4 + 2]}`, v.impB[i * 2 + 1]); return { near: take(v.near), mid: take(v.mid), far }; };
  const dist = (k: string) => { const [x, z] = k.split(':').map(Number); return Math.hypot(x - cam.x, z - cam.z); };
  it.each(['low', 'medium', 'high', 'ultra'] as const)('%s: whatever is in sight stays in the lists as the rider moves', (tier) => {
    const q = PRESETS[tier].veg, V = new Vegetation(A, new THREE.Texture(), new THREE.Texture(), {}, E, q); const s0 = 53500; at(s0); for (let i = 0; i < 400; i++) { const c = V.stats.cells; V.update(cam, cam, 60); if (V.stats.cells === c) break; } V.dirty = true; V.update(cam, cam, 60);
    let known = new Map<string, number>(); const lost: string[] = [];
    for (let s = s0; s > s0 - 64; s -= 0.6) {
      at(s); V.update(cam, cam, 20); expect(V.dropped).toBe(0); if (Math.round((s0 - s) / 0.6) % 6) continue; const l = spots(V); expect(shared.uEye.value.distanceTo(cam)).toBe(0);
      // every tree is on the list of each model that is even partly visible at its distance, so no refill can make it appear or vanish
      const now = new Map([...l.far, ...known]); for (const [k, r] of now) { const d = dist(k); if (d < q.far * reachOf(r / 1.0) && d > q.mid * 0.841 && !l.far.has(k)) lost.push(`picture at ${d.toFixed(0)} m`); if (d < q.mid * 0.979 && d > q.near * 0.781 && !l.mid.has(k)) lost.push(`light model at ${d.toFixed(0)} m`); if (d < q.near * 0.999 && !l.near.has(k)) lost.push(`full model at ${d.toFixed(0)} m`); } known = now;
    }
    expect(known.size).toBeGreaterThan(1000); expect(lost.slice(0, 5)).toEqual([]);
  }, 60_000);
  it('has every tree in the same place in both models', () => { const box = (n: string) => { const b = new THREE.Box3(); for (const p of A.parts('trees', n)) if (p.mat.name.startsWith('bark')) { p.geo.computeBoundingBox(); b.union(p.geo.boundingBox!); } return b; }; for (const k of ['broadleaf', 'pine', 'cedar', 'citrus', 'cherry', 'bamboo', 'palm']) { const a = box(`${k}_lod0`), b = box(`${k}_lod1`); expect(a.min.distanceTo(b.min), k).toBeLessThan(0.1); expect(Math.hypot(a.max.x - b.max.x, a.max.z - b.max.z), k).toBeLessThan(0.1); } });
});
