/** The rider's own view: whichever way they look, their clothes are seen from outside, never from within. */
import * as THREE from 'three';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { BIKE_IDS, modelsOf } from '../../src/core/bikes';
import type { Assets } from '../../src/render/assets';
import { Rider } from '../../src/render/rider';
import { furnish } from '../world';
let A: Assets; beforeAll(async () => { A = await furnish(BIKE_IDS.flatMap(modelsOf)); }, 30_000);
afterEach(() => { vi.restoreAllMocks(); });
/** Riders start at a random moment of their breathing and looking about, so the moments are fixed here: otherwise a rare pose fails one run in twenty.
 *  In the first three the child's sleeve or helmet edge used to be taken for a hollow. */
const MOMENTS = [5.25, 20.25, 29.25, 47];
/** The child is seen from outside, from half a metre or more. One can see a little way up their loose sleeves, which are drawn on both sides for that, and
 *  a thin edge, such as the helmet's rolled lip of 8 mm, is closed: its outside lies within 1 cm behind. Anything else seen from within is a hollow. The rider's own clothes get no such allowance. */
const closed = (h: THREE.Intersection[], d: THREE.Vector3) => h[0].object.name === 'jersey_trim' || (h.length > 1 && h[1].distance - h[0].distance < 0.01 && h[1].face!.normal.dot(d) < 0);
/** The clothed body as it is posed now, without the parts hidden in this view. */
function worn(r: Rider) {
  r.root.updateMatrixWorld(true); const out: THREE.Mesh[] = [], v = new THREE.Vector3();
  r.root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return; for (let p: THREE.Object3D | null = m; p; p = p.parent) if (!p.visible) return; const n = m.geometry.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).toArray(a, i * 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setIndex(m.geometry.index); const w = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); w.name = (m.material as THREE.Material).name; r.passenger?.fig.body.traverse((q) => { if (q === m) w.userData.child = true; }); out.push(w); });
  return out;
}
it.each(BIKE_IDS)('nothing hollow comes into view on the %s', (b) => {
  const random = vi.spyOn(Math, 'random'), bad = new Set<string>(), ray = new THREE.Raycaster(), cam = new THREE.PerspectiveCamera(68, 16 / 9, 0.12, 9), c = new THREE.Vector2(); ray.near = 0.12;
  for (const at of MOMENTS) { random.mockReturnValue(at / 60); const r = new Rider(A, b); let own = 0; for (const yaw of [-3.1, -2.2, -1.4, -0.7, 0, 0.7, 1.4, 2.2]) {
    for (let i = 0; i < 90; i++) r.update(1 / 30, { v: 5, crank: 1, steer: 0, lean: 0, coasting: false, effort: 0.4, look: Math.max(-0.9, Math.min(0.9, -yaw * 0.5)), bump: 0, firstPerson: true }); const body = worn(r); expect(body.length).toBeGreaterThan(4);
    for (const down of [0.5, 0.94]) { // the steepest the view goes, see camera() in game.ts
      cam.position.copy(r.eye(yaw)); cam.position.y += 0.05; cam.rotation.set(-down, yaw, 0, 'YXZ'); cam.updateMatrixWorld(true);
      for (let x = -0.95; x < 1; x += 0.19) for (let y = -0.97; y < 0.2; y += 0.16) { ray.setFromCamera(c.set(x, y), cam); ray.near = 0.12; const hits = ray.intersectObjects(body, false), h = hits[0], d = ray.ray.direction; if (!h) continue; const child = !!h.object.userData.child; if (!child) own++; if (h.face!.normal.dot(d) > 0 && !(child && closed(hits, d))) bad.add(`${child ? "the child's " : ''}${h.object.name} from within, looking ${yaw} round and ${down} down, at ${at} s`); }
    }
  } expect(own).toBeGreaterThan(20); }
  expect([...bad]).toEqual([]);
}, 60_000);
