/** The rider's own shadow. The sun's shadow map spans up to 180 m, so its pixels are wider than a tyre and its bias parts thin things
 *  from their shadows by some 20 cm. This one holds the bicycle and rider alone, a few millimetres to the pixel; every lit material reads it. */
import * as THREE from 'three';
import { shared } from './shared';
/** Half the width of the map, m: enough for an ordinary bicycle and the tallest rider. A longer one says so in `userData.reach`. */
export const REACH = 1.3;
const MID = new THREE.Vector3(0, 0.85, 0);
/** Light axes with z toward the sun, and the matrix from camera-relative positions to shadow map coordinates (z: depth). */
export function lightFrame(centre: THREE.Vector3, sun: THREE.Vector3, camera: THREE.Vector3, reach = REACH) {
  const up = Math.abs(sun.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), x = new THREE.Vector3().crossVectors(up, sun).normalize(), y = new THREE.Vector3().crossVectors(sun, x), c = centre.clone().sub(camera), k = 0.5 / reach;
  return { x, y, toMap: new THREE.Matrix4().set(x.x * k, x.y * k, x.z * k, 0.5 - x.dot(c) * k, y.x * k, y.y * k, y.z * k, 0.5 - y.dot(c) * k, -sun.x * k, -sun.y * k, -sun.z * k, 0.5 + sun.dot(c) * k, 0, 0, 0, 1) };
}
export class CloseShadow {
  private rt: THREE.WebGLRenderTarget; private cam = new THREE.OrthographicCamera(-REACH, REACH, REACH, -REACH, 0, 2 * REACH); private scene = new THREE.Scene();
  constructor(private r: THREE.WebGLRenderer, size: number) {
    const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; this.rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: d }); r.initRenderTarget(this.rt); shared.uClose.value = d;
    this.scene.overrideMaterial = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false }); this.cam.matrixAutoUpdate = false; // far sides cast, so that lit skin and cloth do not shade themselves in stripes
  }
  render(rider: THREE.Object3D | null, sun: THREE.Vector3, camera: THREE.Vector3) {
    shared.uCloseOn.value = rider ? 1 : 0; if (!rider) return; const c = rider.position.clone().add(MID), reach = (rider.userData.reach as number | undefined) ?? REACH, f = lightFrame(c, sun, camera, reach); if (this.cam.right !== reach) { this.cam.left = this.cam.bottom = -reach; this.cam.right = this.cam.top = reach; this.cam.far = 2 * reach; this.cam.updateProjectionMatrix(); } shared.uCloseM.value.copy(f.toMap);
    this.cam.matrix.makeBasis(f.x, f.y, sun).setPosition(c.addScaledVector(sun, reach)); this.cam.matrixWorldNeedsUpdate = true; this.scene.children = [rider]; // lent, not moved: it stays in the world's scene
    const r = this.r, old = r.getRenderTarget(); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam); r.setRenderTarget(old); this.scene.children = [];
  }
}
