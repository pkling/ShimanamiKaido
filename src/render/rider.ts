/** Bicycle and rider. The rider is a skinned person whose rest shape is the riding pose on this very bicycle; every frame
 *  the hips, spine and head move a little, and two-bone IK keeps hands on the bars and feet on the pedals. */
import * as THREE from 'three';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BIKES, type BikeId } from '../core/bikes';
import { clamp, damp } from '../core/math';
import { REACH } from './close-shadow';
import type { Assets } from './assets';
export interface RiderPose { v: number; crank: number; steer: number; lean: number; coasting: boolean; effort: number; look: number; bump: number; firstPerson: boolean }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), SIDES = ['L', 'R'] as const;
export const RIG_BONES = ['hips', 'waist', 'chest', 'neck', 'head', 'tail', ...SIDES.flatMap((s) => ['clav', 'uarm', 'farm', 'hand', 'thigh', 'shin', 'foot'].map((n) => n + s))];
/** Right-handed frame running from a to b with its z axis turned toward `pole`. */
function frame(a: THREE.Vector3, b: THREE.Vector3, pole: THREE.Vector3, out: THREE.Matrix4) { const y = V().subVectors(b, a).normalize(), z = V().copy(pole).addScaledVector(y, -pole.dot(y)).normalize(), x = V().crossVectors(y, z); return out.makeBasis(x, y, z).setPosition(a); }
/** Where a tyre meets the road little light gets in, whatever the weather: a soft dark patch, darkest at the point of contact. */
let patchMat: THREE.MeshBasicMaterial | undefined; const PATCH = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function contact() { if (patchMat) return patchMat; const n = 64, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = Math.hypot((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2; d[(y * n + x) * 4 + 3] = 255 * Math.max(0, 1 - u) ** 2; } const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return (patchMat = new THREE.MeshBasicMaterial({ map: t, color: 0, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -7 })); }
/** How much of the head's turn the tips of long hair sit out (tools/blender/rider.py leaves room for just that). */
const DRAG = 0.7;
interface Limb { a: string; b: string; end: string; la: number; lb: number; pole: THREE.Vector3; invA: THREE.Matrix4; invB: THREE.Matrix4 }
/** A skinned person whose joints can be turned: the rider, or a child who rides along. */
class Figure {
  readonly bones = new Map<string, { o: THREE.Object3D; rest: THREE.Matrix4 }>(); readonly J: Record<string, THREE.Vector3> = {}; readonly T: Record<string, THREE.Matrix4> = {}; readonly arms: Limb[]; readonly legs: Limb[]; readonly face: THREE.Object3D | undefined; readonly k: number; readonly dims: Record<string, number[] | number>;
  private tail = V(); private tailV = V();
  constructor(readonly body: THREE.Object3D, private label: string) {
    body.updateMatrixWorld(true); const inv = body.matrixWorld.clone().invert(); body.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = false; });
    this.face = this.meshRoot(body, 'head'); const e = body.getObjectByName('dims'); if (!e) throw new Error(`rig node dims missing on ${label}`); const d = (this.dims = e.userData as Record<string, number[] | number>); this.k = d.k as number;
    for (const n of RIG_BONES) { const o = this.bone(body, n); o.matrixAutoUpdate = false; this.bones.set(n, { o, rest: inv.clone().multiply(o.matrixWorld) }); this.J[n] = V(...(d[`j_${n}`] as [number, number, number])); this.T[n] = new THREE.Matrix4(); }
    this.J.eye = V(...(d.eye as [number, number, number]));
    const limb = (a: string, b: string, end: string, pole: number[]): Limb => { const p = V(...(pole as [number, number, number])), [A0, B0, C0] = [this.J[a], this.J[b], this.J[end]]; return { a, b, end, la: A0.distanceTo(B0), lb: B0.distanceTo(C0), pole: p, invA: frame(A0, B0, p, new THREE.Matrix4()).invert(), invB: frame(B0, C0, p, new THREE.Matrix4()).invert() }; };
    this.arms = SIDES.map((s) => limb('uarm' + s, 'farm' + s, 'hand' + s, d['pole_arm' + s] as number[])); this.legs = SIDES.map((s) => limb('thigh' + s, 'shin' + s, 'foot' + s, d['pole_leg' + s] as number[]));
  }
  private bone(body: THREE.Object3D, n: string) { let r: THREE.Object3D | undefined; body.traverse((o) => { if ((o as THREE.Bone).isBone && (o.name === n || o.name === `${n}_1`)) r = o; }); if (!r) throw new Error(`bone ${n} missing on ${this.label}`); return r; }
  private meshRoot(body: THREE.Object3D, n: string) { let r: THREE.Object3D | undefined; body.traverse((o) => { if (!(o as THREE.Bone).isBone && (o.name === n || o.name === `${n}_1`) && !r) r = o; }); return r; }
  private m = new THREE.Matrix4(); private e = new THREE.Euler();
  /** T[name] = parent's motion, then a small turn about the joint. */
  turn(name: string, parent: string | null, x: number, y: number, z: number, shift?: THREE.Vector3) { const j = this.J[name], T = this.T[name]; T.makeRotationFromEuler(this.e.set(x, y, z, 'YXZ')); const p = V().copy(j).applyMatrix4(T); T.setPosition(j.x - p.x, j.y - p.y, j.z - p.z); if (shift) T.premultiply(this.m.makeTranslation(shift)); if (parent) T.premultiply(this.T[parent]); }
  /** Bend a limb so its end reaches t; the joint keeps to the side it was modelled on. */
  solve(l: Limb, a: THREE.Vector3, t: THREE.Vector3, pole: THREE.Vector3) { const d = V().subVectors(t, a); let L = d.length(); const mx = (l.la + l.lb) * 0.9985; if (L > mx) { d.multiplyScalar(mx / L); L = mx; } d.normalize(); const c = clamp((l.la * l.la + L * L - l.lb * l.lb) / (2 * l.la * L), -1, 1), p = V().copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), k = V().copy(a).addScaledVector(d, l.la * c).addScaledVector(p, l.la * Math.sqrt(1 - c * c)), e = V().copy(a).addScaledVector(d, L); frame(a, k, p, this.T[l.a]).multiply(l.invA); frame(k, e, p, this.T[l.b]).multiply(l.invB); return e; }
  /** Where the hands, feet and joints are now, in the bicycle's own space (used by the tests). */
  joint(n: string) { return V().copy(this.J[n]).applyMatrix4(this.T[n]); }
  /** Hair on a soft spring: lifted by the wind; the tips lie on the shoulders and drag behind when the head turns. */
  swing(dt: number, x: number, y: number, z: number) { const h = Math.min(dt, 0.04); this.tailV.addScaledVector(V(x, y, z).sub(this.tail), 60 * h).multiplyScalar(Math.exp(-6 * h)); this.tail.addScaledVector(this.tailV, h); this.turn('tail', 'head', -this.tail.x, this.tail.y, this.tail.z); }
  apply() { for (const [n, b] of this.bones) { b.o.matrix.multiplyMatrices(this.T[n], b.rest); b.o.matrixWorldNeedsUpdate = true; } }
}
/** The child in the seat or the box. Hands and feet stay where they rest; the rest of them breathes, rocks with the road and looks about. */
class Passenger {
  readonly fig: Figure; private t = Math.random() * 60;
  constructor(body: THREE.Object3D, label: string) { this.fig = new Figure(body, label); }
  update(dt: number, s: RiderPose) {
    const f = this.fig, t = (this.t += dt), breath = Math.sin(t * 1.7) * 0.008, look = Math.sin(t * 0.23) * 0.42 + Math.sin(t * 0.61 + 1) * 0.16;
    f.turn('hips', null, 0, 0, -s.lean * 0.08, V(0, Math.max(0, s.bump) * 0.4, 0)); f.turn('waist', 'hips', breath * 0.5, 0, -s.lean * 0.08); f.turn('chest', 'waist', -breath, -look * 0.06, -s.lean * 0.08);
    f.turn('neck', 'chest', breath * 0.5 + 0.02 * look * look, -look * 0.4, -s.lean * 0.1); f.turn('head', 'neck', Math.sin(t * 0.37) * 0.05 - s.bump * 2, -look * 0.6, -s.lean * 0.15 + look * 0.05); f.swing(dt, Math.min(0.04, s.v * 0.005) + Math.sin(t * 4.3) * 0.008 * Math.min(1, s.v / 4), look * DRAG, (s.lean * 0.25 - look * 0.05) * DRAG + Math.sin(t * 2.9) * 0.01);
    f.arms.forEach((l, i) => { const C = 'clav' + SIDES[i]; f.turn(C, 'chest', 0, 0, (i ? 1 : -1) * breath * 0.4); this.hold(l, C); }); f.legs.forEach((l) => this.hold(l, 'hips')); f.apply();
  }
  private hold(l: Limb, from: string) { const f = this.fig, to = f.J[l.end], e = f.solve(l, V().copy(f.J[l.a]).applyMatrix4(f.T[from]), to, l.pole); f.T[l.end].makeTranslation(e.x - to.x, e.y - to.y, e.z - to.z); }
}
export class Rider {
  readonly root = new THREE.Group(); readonly headWorld = V();
  private bike: THREE.Object3D; private n: Record<'steer' | 'wheelF' | 'wheelR' | 'crank' | 'pedalL' | 'pedalR', THREE.Object3D>; private axis: THREE.Vector3; private steerQ: THREE.Quaternion;
  private fig: Figure; /** the child who rides along */ readonly passenger: Passenger | null = null; private fork: { o: THREE.Object3D; axis: THREE.Vector3; rest: THREE.Quaternion } | null = null; private pedalUp: THREE.Vector3[]; private pedalAt = [V(), V()];
  private ground = new THREE.Group(); private wheelA = 0; private steerA = 0; private look = 0; private wave = 0; private t = Math.random() * 60; private effort = 0; private coast = 0;
  constructor(A: Assets, readonly id: BikeId, tint?: number) {
    const shade = (g: THREE.Object3D) => { g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; }, get = (o: THREE.Object3D, n: string) => { const r = o.getObjectByName(n); if (!r) throw new Error(`rig node ${n} missing on ${id}`); return r; };
    this.bike = shade(A.models.get(`bike_${id}`)!.clone(true)); this.root.add(this.bike); const f = (n: string) => get(this.bike, n); this.n = { steer: f('steer'), wheelF: f('wheelF'), wheelR: f('wheelR'), crank: f('crank'), pedalL: f('pedalL'), pedalR: f('pedalR') };
    this.bike.updateMatrixWorld(true); for (const w of [this.n.wheelF, this.n.wheelR]) { const p = w.getWorldPosition(V()), m = new THREE.Mesh(PATCH, contact()); m.name = 'contact'; m.scale.set(0.05 + p.y * 0.4, 1, p.y * 1.5); m.position.set(0, 0.004, p.z); m.renderOrder = 7; this.ground.add(m); } this.root.add(this.ground);
    const ax = (this.n.steer.userData.axis as [number, number, number] | undefined) ?? [0, 0.94, 0.33]; this.axis = V(...ax).normalize(); this.steerQ = this.n.steer.quaternion.clone();
    const body = shade(cloneRig(A.models.get(`rider_${id}`)!)); this.root.add(body);
    body.traverse((o) => { const m = o as THREE.SkinnedMesh; if (!m.isMesh) return; const mat = m.material as THREE.MeshStandardMaterial; if (tint !== undefined && (mat.name === 'jersey' || mat.name === 'helmet')) { m.material = mat.clone(); (m.material as THREE.MeshStandardMaterial).color.setHex(tint); if (mat.name === 'helmet') (m.material as THREE.MeshStandardMaterial).color.lerp(new THREE.Color(0xf2f0ea), 0.75); } });
    this.fig = new Figure(body, id); const { J, dims: d } = this.fig;
    const fk = this.bike.getObjectByName('fork'); if (fk) this.fork = { o: fk, axis: V(...(fk.userData.axis as [number, number, number])).normalize(), rest: fk.quaternion.clone() }; // a long bicycle: the bars turn the wheel through a rod
    this.root.userData.reach = REACH * Math.max(1, BIKES[id].view);
    if (BIKES[id].passenger) { const p = shade(cloneRig(A.models.get(`passenger_${id}`)!)); this.root.add(p); this.passenger = new Passenger(p, `passenger of ${id}`); }
    this.pedalUp = SIDES.map((s) => J['foot' + s].clone().sub(V(...(d['pedal' + s] as [number, number, number]))));
  }
  /** Where the hands, feet and joints are now, in the bicycle's own space (used by the tests). */
  joint(n: string) { return this.fig.joint(n); }
  /** Where the rider's eye is, in the bicycle's own space, when they look `yaw` radians to the left. The eye goes round the neck as the head turns, so it
   *  stays ahead of the open collar whichever way they look. Turning the view alone looked down into the empty shirt. */
  eye(yaw: number, out = V()) { return out.subVectors(this.fig.J.eye, this.fig.J.neck).applyAxisAngle(this.up, yaw).add(this.joint('neck')).addScaledVector(this.up, 0.07 * (1 - Math.cos(yaw))); } // up a little to look back, over whatever is on the shoulders
  private up = V(0, 1, 0); private m = new THREE.Matrix4(); private m2 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler();
  pedal(i: 0 | 1) { return this.pedalAt[i]; }
  ringBell() { this.wave = 1; }
  update(dt: number, s: RiderPose) {
    const N = this.n, F0 = this.fig, { k, J, T } = F0; this.t += dt; this.wheelA -= (s.v / BIKES[this.id].wheel) * dt; this.steerA = damp(this.steerA, clamp(s.steer, -0.6, 0.6), 9, dt); this.look = damp(this.look, s.look, 3, dt); this.effort = damp(this.effort, s.effort, 1.5, dt); this.coast = damp(this.coast, s.coasting ? 1 : 0, 3, dt); this.wave = Math.max(0, this.wave - dt * 0.8);
    this.ground.rotation.z = s.lean; /* the road does not lean with the bicycle */ N.wheelF.rotation.x = this.wheelA * (BIKES[this.id].wheel / (BIKES[this.id].wheelF ?? BIKES[this.id].wheel)); N.wheelR.rotation.x = this.wheelA; N.steer.quaternion.copy(this.steerQ).premultiply(this.q.setFromAxisAngle(this.axis, -this.steerA)); if (this.fork) this.fork.o.quaternion.copy(this.fork.rest).premultiply(this.q.setFromAxisAngle(this.fork.axis, -this.steerA)); N.crank.rotation.x = -s.crank; N.pedalL.rotation.x = s.crank; N.pedalR.rotation.x = s.crank;
    // hips rock with the pedals, the chest answers, everything breathes
    const go = 1 - this.coast, push = (0.35 + this.effort) * go, sn = Math.sin(s.crank), breath = Math.sin(this.t * (1.5 + this.effort * 1.8)) * (0.006 + 0.008 * this.effort), hands = this.wave > 0 ? Math.sin(this.wave * Math.PI) : 0;
    F0.turn('hips', null, 0, sn * 0.022 * push, sn * 0.03 * push - s.lean * 0.12, V(sn * 0.007 * push * k, s.bump * 0.6, 0));
    F0.turn('waist', 'hips', -0.012 * this.effort + breath * 0.6, -sn * 0.012 * push, -sn * 0.022 * push - s.lean * 0.1); F0.turn('chest', 'waist', -0.02 * this.effort - breath, -sn * 0.018 * push - this.steerA * 0.12 - hands * 0.1, -sn * 0.012 * push - s.lean * 0.08);
    F0.turn('neck', 'chest', 0.016 * this.effort + breath * 0.5 + 0.02 * this.look * this.look, -this.look * 0.42 + this.steerA * 0.06, sn * 0.004 * push - s.lean * 0.12); F0.turn('head', 'neck', 0.016 * this.effort - s.bump * 1.5, -this.look * 0.58, -s.lean * 0.2 + this.look * 0.05); this.headWorld.copy(J.eye).applyMatrix4(T.head); if (F0.face) F0.face.visible = !s.firstPerson;
    F0.swing(dt, Math.min(0.55, s.v * 0.035) + Math.sin(this.t * 5.1) * 0.02 * Math.min(1, s.v / 4), this.look * DRAG, (s.lean * 0.32 - this.look * 0.05) * DRAG + sn * 0.03 * push + Math.sin(this.t * 3.3) * 0.015);
    // hands move with the bars
    const S = this.m2.makeRotationAxis(this.axis, -this.steerA), piv = N.steer.position, o = V().copy(piv).applyMatrix4(S); S.setPosition(piv.x - o.x, piv.y - o.y, piv.z - o.z);
    F0.arms.forEach((l, i) => {
      const sd = i ? 1 : -1, C = 'clav' + SIDES[i], H = T[l.end], up = i ? hands : 0; F0.turn(C, 'chest', 0, 0, -sd * breath * 0.4); H.copy(S); const w = V().copy(J[l.end]).applyMatrix4(H), sh = V().copy(J[l.a]).applyMatrix4(T[C]), pole = V().copy(l.pole);
      if (up > 0) { w.lerp(V(sh.x + 0.2 * k, sh.y + 0.17 * k, sh.z - 0.2 * k + Math.sin(this.wave * 19) * 0.035 * up), up); pole.lerp(V(0.9, -0.7, 0.2), up); }
      const e = F0.solve(l, sh, w, pole); if (up > 0) { this.q.setFromEuler(this.e.set(1.7 * up, 0.5 * up, Math.sin(this.wave * 19) * 0.25 * up)); H.makeRotationFromQuaternion(this.q); } const p = V().copy(J[l.end]).applyMatrix4(H); H.premultiply(this.m.makeTranslation(e.x - p.x, e.y - p.y, e.z - p.z));
    });
    // feet stay on the pedals, heel dropping through the push and rising behind
    F0.legs.forEach((l, i) => {
      const a = -s.crank + (i ? 0 : Math.PI), c = N.crank.position, r = N.pedalR.position, pd = this.pedalAt[i].set(c.x + (i ? 1 : -1) * Math.abs(r.x), c.y + r.y * Math.cos(a) - r.z * Math.sin(a), c.z + r.y * Math.sin(a) + r.z * Math.cos(a)), fwd = (c.z - pd.z) / Math.max(0.05, Math.hypot(r.y, r.z)), low = (c.y - pd.y) / Math.max(0.05, Math.hypot(r.y, r.z)), tip = -0.05 + go * (0.10 * fwd - 0.09 * low - 0.05);
      const F = T[l.end].makeRotationX(tip), ank = V().copy(this.pedalUp[i]).applyMatrix4(F).add(pd), hp = V().copy(J[l.a]).applyMatrix4(T.hips), e = F0.solve(l, hp, ank, l.pole), p = V().copy(J[l.end]).applyMatrix4(F); F.premultiply(this.m.makeTranslation(e.x - p.x, e.y - p.y, e.z - p.z));
    });
    F0.apply(); this.passenger?.update(dt, s);
  }
}
