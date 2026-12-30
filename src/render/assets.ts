import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
export const url = (p: string) => new URL(p, document.baseURI).href;
export interface Part { geo: THREE.BufferGeometry; mat: THREE.Material }
export class Assets {
  private gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); private mats = new Map<string, THREE.MeshStandardMaterial>(); models = new Map<string, THREE.Group>(); done = 0; total = 0; onProgress: (f: number) => void = () => {};
  async bytes(path: string) { this.total++; const r = await fetch(url(path)); if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`); const b = await r.arrayBuffer(); this.tick(); return b; }
  private tick() { this.done++; this.onProgress(this.done / this.total); }
  async texture(path: string, srgb = true) { this.total++; const t = await new THREE.TextureLoader().loadAsync(url(path)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.tick(); return t; }
  async load(name: string) {
    const hit = this.models.get(name); if (hit) return hit; this.total++; const g = (await this.gl.loadAsync(url(`models/${name}.glb`))).scene; g.updateMatrixWorld(true);
    // one shared material per Blender material name, so draw state and tweaks stay consistent
    g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const src = m.material as THREE.MeshStandardMaterial, vc = !!m.geometry.attributes.color, k = src.name + (vc ? '|c' : '') + '|' + src.color.getHexString(); let t = this.mats.get(k); if (!t) { t = new THREE.MeshStandardMaterial({ name: src.name, color: src.color, roughness: src.roughness, metalness: src.metalness, emissive: src.emissive, emissiveIntensity: 1, vertexColors: vc }); this.mats.set(k, t); } m.material = t; });
    this.models.set(name, g); this.tick(); return g;
  }
  material(name: string) { return [...this.mats.values()].filter((m) => m.name === name); }
  /** Flatten a named node into float geometry per material, ready for instancing. */
  parts(model: string, node: string): Part[] {
    const root = this.models.get(model), o = root?.getObjectByName(node); if (!o) throw new Error(`missing ${model}/${node}`); const out = new Map<THREE.Material, THREE.BufferGeometry[]>();
    o.traverse((c) => { const m = c as THREE.Mesh; if (!m.isMesh) return; const g = floatGeo(m.geometry).applyMatrix4(m.matrixWorld), k = m.material as THREE.Material; out.set(k, [...(out.get(k) ?? []), g]); });
    return [...out].map(([mat, gs]) => ({ mat, geo: gs.length === 1 ? gs[0] : merge(gs) }));
  }
}
export function floatGeo(g: THREE.BufferGeometry) {
  const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { if (k === 'tangent') continue; const s = k === 'color' ? 3 : a.itemSize, f = new Float32Array(a.count * s); for (let i = 0; i < a.count; i++) for (let c = 0; c < s; c++) f[i * s + c] = a.getComponent(i, c); o.setAttribute(k, new THREE.BufferAttribute(f, s)); }
  if (g.index) o.setIndex(Array.from(g.index.array)); return o;
}
export function merge(gs: THREE.BufferGeometry[]) {
  const keys = Object.keys(gs[0].attributes).filter((k) => gs.every((g) => g.attributes[k])), o = new THREE.BufferGeometry(), idx: number[] = []; let base = 0;
  for (const g of gs) { const n = g.attributes.position.count; if (g.index) for (const i of g.index.array as Iterable<number>) idx.push(i + base); else for (let i = 0; i < n; i++) idx.push(i + base); base += n; }
  for (const k of keys) { const s = gs[0].attributes[k].itemSize, f = new Float32Array(base * s); let p = 0; for (const g of gs) { f.set(g.attributes[k].array as Float32Array, p); p += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(f, s)); }
  o.setIndex(idx); return o;
}
/** Growable instanced draw of a set of parts; refill it whenever the neighbourhood changes. */
export class Batch {
  meshes: THREE.InstancedMesh[]; n = 0; private m: Float32Array; private c: Float32Array | null;
  constructor(parts: Part[], public cap: number, parent: THREE.Object3D, opt: { cast?: boolean; receive?: boolean; color?: boolean } = {}) {
    this.m = new Float32Array(cap * 16); this.c = opt.color ? new Float32Array(cap * 3).fill(1) : null;
    this.meshes = parts.map((p) => { const i = new THREE.InstancedMesh(p.geo, p.mat, cap); i.instanceMatrix = new THREE.InstancedBufferAttribute(this.m, 16); i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (this.c) i.instanceColor = new THREE.InstancedBufferAttribute(this.c, 3); i.frustumCulled = false; i.castShadow = !!opt.cast; i.receiveShadow = opt.receive !== false; i.count = 0; parent.add(i); return i; });
  }
  reset() { this.n = 0; }
  /** Yaw + non-uniform scale instance. */
  add(x: number, y: number, z: number, rot: number, sx: number, sy = sx, sz = sx, r = 1, g = 1, b = 1) {
    if (this.n >= this.cap) return; const o = this.n * 16, c = Math.cos(rot), s = Math.sin(rot), m = this.m; m[o] = c * sx; m[o + 1] = 0; m[o + 2] = -s * sx; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = sy; m[o + 6] = 0; m[o + 7] = 0; m[o + 8] = s * sz; m[o + 9] = 0; m[o + 10] = c * sz; m[o + 11] = 0; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    if (this.c) { this.c[this.n * 3] = r; this.c[this.n * 3 + 1] = g; this.c[this.n * 3 + 2] = b; } this.n++;
  }
  matrix(mat: THREE.Matrix4) { if (this.n >= this.cap) return; mat.toArray(this.m, this.n * 16); this.n++; }
  commit() { for (const i of this.meshes) { i.count = this.n; i.visible = this.n > 0; i.instanceMatrix.clearUpdateRanges(); i.instanceMatrix.addUpdateRange(0, this.n * 16); i.instanceMatrix.needsUpdate = true; if (i.instanceColor) i.instanceColor.needsUpdate = true; } }
}
