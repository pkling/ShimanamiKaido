/** Shade of the great bridges far beyond the sun's own shadow map, which reaches 60 to 130 m. Without it every beam of a deck overhead snapped
 *  from sunlit to shaded as the rider came near. It holds the bridges alone and is drawn again only after some way or when the sun has moved. */
import * as THREE from 'three';
import { lightFrame } from './close-shadow';
import { shared } from './shared';
/** Half the width of the map, m. */
export const FAR_REACH = 420;
const MOVE = 60, TURN = Math.cos(0.004);
export class FarShadow {
  private rt: THREE.WebGLRenderTarget; private cam = new THREE.OrthographicCamera(-FAR_REACH, FAR_REACH, FAR_REACH, -FAR_REACH, 0, 2 * FAR_REACH); private scene = new THREE.Scene(); private at = new THREE.Vector3(1e9, 0, 0); private sun = new THREE.Vector3(); drawn = 0;
  constructor(private r: THREE.WebGLRenderer, private bridges: THREE.Object3D[], private size: number) {
    const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; this.rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: d }); r.initRenderTarget(this.rt); shared.uFar.value = d;
    this.scene.overrideMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }); this.cam.matrixAutoUpdate = false;
  }
  render(focus: THREE.Vector3, sun: THREE.Vector3, camera: THREE.Vector3) {
    if (this.at.distanceTo(focus) > MOVE || this.sun.dot(sun) < TURN) {
      this.sun.copy(sun); const f = lightFrame(focus, sun, camera, FAR_REACH), px = (2 * FAR_REACH) / this.size, u = Math.round(focus.dot(f.x) / px) * px, v = Math.round(focus.dot(f.y) / px) * px; this.at.set(0, 0, 0).addScaledVector(f.x, u).addScaledVector(f.y, v).addScaledVector(sun, focus.dot(sun)); // whole pixels, so shade does not crawl
      this.cam.matrix.makeBasis(f.x, f.y, sun).setPosition(this.at.clone().addScaledVector(sun, FAR_REACH)); this.cam.matrixWorldNeedsUpdate = true; this.scene.children = this.bridges; const r = this.r, old = r.getRenderTarget(); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam); r.setRenderTarget(old); this.scene.children = []; this.drawn++;
    }
    shared.uFarM.value.copy(lightFrame(this.at, this.sun, camera, FAR_REACH).toMap); shared.uFarOn.value = 1;
  }
}
