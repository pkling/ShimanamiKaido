import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { BIKE_IDS, BIKES, modelsOf, type BikeId } from '../../src/core/bikes';
import type { Assets } from '../../src/render/assets';
import { lightFrame } from '../../src/render/close-shadow';
import { Rider, type RiderPose } from '../../src/render/rider';
const models = new Map<string, THREE.Group>(), gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const still: RiderPose = { v: 5, crank: 0, steer: 0, lean: 0, coasting: false, effort: 0.6, look: 0, bump: 0, firstPerson: false };
const make = (b: BikeId) => new Rider({ models } as unknown as Assets, b);
beforeAll(async () => { (globalThis as { self?: unknown }).self ??= globalThis; for (const b of BIKE_IDS) for (const m of modelsOf(b)) { const f = readFileSync(`public/models/${m}.glb`); models.set(m, (await gl.parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length) as ArrayBuffer, '')).scene); } }, 30000);
describe.each(BIKE_IDS)('rider on the %s', (b) => {
  it('keeps both hands on the grips and both feet on the pedals through every turn of the cranks', () => {
    const r = make(b), grip = ['gripL', 'gripR'].map((n) => r.root.getObjectByName(n)!), hand0 = [0, 0], foot0 = [0, 0];
    for (let i = 0; i <= 96; i++) { const t = i / 48; r.update(1 / 60, { ...still, crank: t * Math.PI, steer: i > 48 ? Math.sin(t * 6) * 0.4 : 0, look: Math.sin(t * 3) * 0.8, lean: Math.sin(t * 2) * 0.15 }); r.root.updateMatrixWorld(true);
      for (const k of [0, 1] as const) { const g = grip[k].getWorldPosition(new THREE.Vector3()).distanceTo(r.joint(k ? 'handR' : 'handL')), f = r.joint(k ? 'footR' : 'footL').distanceTo(r.pedal(k)); if (!i) { hand0[k] = g; foot0[k] = f; } expect(Math.abs(g - hand0[k])).toBeLessThan(0.012); expect(Math.abs(f - foot0[k])).toBeLessThan(0.012); expect(g).toBeLessThan(0.14); }
      const pedal = ['pedalL', 'pedalR'].map((n) => r.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3())); for (const k of [0, 1] as const) expect(pedal[k].distanceTo(r.pedal(k))).toBeLessThan(1e-3); }
  });
  it('rolls on its tyres: they touch the road all the way round and never sink into it', () => {
    const r = make(b), p = new THREE.Vector3(); for (let i = 0; i < 12; i++) { r.update(1 / 60, still); r.root.updateMatrixWorld(true); for (const n of ['wheelF', 'wheelR']) { let low = 1; r.root.getObjectByName(n)!.traverse((o) => { const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (g) for (let k = 0; k < g.attributes.position.count; k++) low = Math.min(low, p.fromBufferAttribute(g.attributes.position, k).applyMatrix4(o.matrixWorld).y); }); expect(low, n).toBeGreaterThan(-0.001); expect(low, n).toBeLessThan(0.004); } }
  });
  it('fits in its own shadow map wherever the sun stands, and the shadow starts at the tyres', () => {
    const r = make(b), p = new THREE.Vector3(), eye = new THREE.Vector3(31003, 9, -8002); r.root.position.set(31000, 5, -8000); r.update(1 / 60, still); r.root.updateMatrixWorld(true);
    for (const [az, el] of [[0.4, 0.05], [2, 0.6], [4, 1.1], [1, 1.55]]) { const sun = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), { toMap } = lightFrame(r.root.position.clone().add(new THREE.Vector3(0, 0.85, 0)), sun, eye, r.root.userData.reach);
      r.root.getObjectByName('steer')!.parent!.traverse((o) => { const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (g) for (let k = 0; k < g.attributes.position.count; k += 3) { p.fromBufferAttribute(g.attributes.position, k).applyMatrix4(o.matrixWorld); if (p.y > 6.3) continue; /* tip of the flag */ p.sub(eye).applyMatrix4(toMap); expect(Math.min(p.x, p.y, p.z)).toBeGreaterThan(0); expect(Math.max(p.x, p.y, p.z)).toBeLessThan(1); } });
      for (const n of ['wheelF', 'wheelR']) { const c = r.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()).setY(5).sub(eye), q = c.clone().applyMatrix4(toMap), t = c.addScaledVector(sun, 0.03).applyMatrix4(toMap); expect(Math.hypot(t.x - q.x, t.y - q.y)).toBeLessThan(1e-5); expect((q.z - t.z) * 2 * r.root.userData.reach, 'tyre is nearer the sun').toBeCloseTo(0.03, 5); } }
    const spots = r.root.getObjectsByProperty('name', 'contact'); expect(spots.length).toBe(2); r.update(1 / 60, { ...still, lean: 0.3 }); r.root.rotation.set(0, 0, -0.3, 'YXZ'); r.root.updateMatrixWorld(true); for (const m of spots) expect(new THREE.Vector3(0, 1, 0).transformDirection(m.matrixWorld).y, 'lies flat while the bicycle leans').toBeCloseTo(1, 5);
  });
  it('moves without a jerk: joints glide from one frame to the next', () => {
    const r = make(b), names = ['shinL', 'shinR', 'footL', 'footR', 'farmL', 'farmR', 'chest', 'head']; let last: THREE.Vector3[] | null = null, dLast: THREE.Vector3[] | null = null; const w = 7.5 / 120;
    for (let i = 0; i < 400; i++) { r.update(1 / 120, { ...still, crank: i * w }); const p = names.map((n) => r.joint(n)); if (last) { const d = p.map((q, k) => q.clone().sub(last![k])); if (dLast && i > 60) d.forEach((q, k) => expect(q.distanceTo(dLast![k]), `${names[k]} at frame ${i}`).toBeLessThan(0.0035)); dLast = d; } last = p; }
  });
  it('sits like a person: knees ahead of the hips, elbows below the shoulders, eyes on the road', () => {
    const r = make(b); r.update(1 / 60, still); for (const s of ['L', 'R']) { expect(r.joint('shin' + s).z).toBeLessThan(r.joint('thigh' + s).z - 0.1); expect(r.joint('farm' + s).y).toBeLessThan(r.joint('uarm' + s).y); } expect(r.headWorld.y).toBeGreaterThan(r.joint('chest').y); expect(r.headWorld.z).toBeLessThan(r.joint('hips').z);
  });
  it('waves with the right hand when the bell rings, then takes hold again', () => {
    const r = make(b); r.update(1 / 60, still); const y0 = r.joint('handR').y, l0 = r.joint('handL'); r.ringBell(); let top = 0; for (let i = 0; i < 90; i++) { r.update(1 / 60, still); top = Math.max(top, r.joint('handR').y); } expect(top).toBeGreaterThan(y0 + 0.2 * (b === 'kids' ? 0.6 : 1)); expect(r.joint('handR').y).toBeCloseTo(y0, 1); expect(r.joint('handL').distanceTo(l0)).toBeLessThan(0.01);
  });
});
describe.each(BIKE_IDS.filter((b) => BIKES[b].passenger))('the child on the %s', (b) => {
  const vertices = (o: THREE.Object3D, only: RegExp) => { const out: THREE.Vector3[] = []; o.updateMatrixWorld(true); o.traverse((q) => { const m = q as THREE.SkinnedMesh; if (!m.isSkinnedMesh || !only.test((m.material as THREE.Material).name)) return; for (let i = 0; i < m.geometry.attributes.position.count; i++) out.push(m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld)); }); return out; };
  it('sits facing forward, strapped into the seat, whatever the road does', () => {
    const r = make(b), f = r.passenger!.fig, at = (n: string) => r.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < 400; i++) { r.update(1 / 30, { ...still, crank: i / 5, lean: Math.sin(i / 20) * 0.3, bump: Math.sin(i) * 0.006 }); r.root.updateMatrixWorld(true); expect(f.joint('hips').distanceTo(at('seat2'))).toBeLessThan(0.02); expect(f.joint('chest').z, 'leans on the backrest, looking ahead').toBeGreaterThan(f.joint('shinL').z + 0.1); expect(f.J.eye.clone().applyMatrix4(f.T.head).z).toBeLessThan(f.joint('neck').z); for (const s of ['L', 'R']) { expect(f.joint('hand' + s).distanceTo(at('hold2' + s))).toBeLessThan(0.13); expect(f.joint('foot' + s).distanceTo(at('foot2' + s))).toBeLessThan(0.13); } }
  });
  it('has room: child and grown-up do not run into each other', () => {
    const r = make(b); r.update(1 / 60, still); const kid = vertices(r.passenger!.fig.body, /./), body = r.root.children.find((o) => o !== r.passenger!.fig.body && o.getObjectByName('dims'))!, cloth = new THREE.Box3().setFromPoints(vertices(body, /./)); const near = kid.filter((p) => cloth.containsPoint(p)), other = vertices(body, /trousers|jersey/); expect(other.length).toBeGreaterThan(1000);
    let close = 0; for (const p of near) if (other.some((q) => q.distanceToSquared(p) < 0.006 ** 2)) close++; expect(close / kid.length).toBeLessThan(0.004);
  });
});
