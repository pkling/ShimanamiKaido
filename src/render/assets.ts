import { FACES } from '../core/bikes';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
/** Content hash of every file in public/, from vite.config.ts. */
declare const __FILES__: Record<string, string>;
/** Address of a public file. It changes when the file does, so a browser never mixes a saved old model with new ones. */
export const url = (p: string) => { const v = __FILES__[p]; return new URL(v ? `${p}?v=${v}` : p, document.baseURI).href; };
export interface Part { geo: THREE.BufferGeometry; mat: THREE.Material }
/** Garments that keep the body's texture layout, so a cloth pattern runs true over them. */
const CLOTH = new Set(['jersey', 'jersey_trim', 'shorts', 'polo', 'trousers', 'sock', 'glove']);
let cloth: THREE.DataTexture | undefined;
/** Tiling normal map for clothes: a fine, even weave. The hang of the cloth is in the model. */
function weave() {
  if (cloth) return cloth; const n = 256, h = new Float32Array(n * n), T = Math.PI * 2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = 0.16 * Math.sin((T * x * 64) / n) * Math.sin((T * y * 64) / n);
  const d = new Uint8Array(n * n * 4), at = (x: number, y: number) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = at(x - 1, y) - at(x + 1, y), dy = at(x, y - 1) - at(x, y + 1), l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4; d[i] = 127.5 + (127.5 * dx) / l; d[i + 1] = 127.5 + (127.5 * dy) / l; d[i + 2] = 127.5 + 127.5 / l; d[i + 3] = 255; }
  cloth = new THREE.DataTexture(d, n, n); cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping; cloth.repeat.set(6, 6); cloth.magFilter = THREE.LinearFilter; cloth.minFilter = THREE.LinearMipmapLinearFilter; cloth.generateMipmaps = true; cloth.anisotropy = 8; cloth.needsUpdate = true; return cloth;
}
const faceOf = (model: string): string | undefined => (model.startsWith('passenger_') ? FACES.passenger : (FACES as Record<string, string>)[model]);
export class Assets {
  private gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); private mats = new Map<string, THREE.MeshStandardMaterial>(); models = new Map<string, THREE.Group>(); done = 0; total = 0; onProgress: (f: number) => void = () => {};
  async bytes(path: string) { this.total++; const r = await fetch(url(path)); if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`); const b = await r.arrayBuffer(); this.tick(); return b; }
  private tick() { this.done++; this.onProgress(this.done / this.total); }
  async texture(path: string, srgb = true) { this.total++; const t = await new THREE.TextureLoader().loadAsync(url(path)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.tick(); return t; }
  private faces = new Map<string, Promise<THREE.Texture>>(); private face(who: string) { let t = this.faces.get(who); if (!t) { t = this.texture(`textures/face_${who}.webp`).then((q) => { q.flipY = false; return q; }); this.faces.set(who, t); } return t; }
  async load(name: string) {
    const hit = this.models.get(name); if (hit) return hit; this.total++; const who = faceOf(name), skin = who ? await this.face(who) : null; this.adopt(name, (await this.gl.loadAsync(url(`models/${name}.glb`))).scene, skin); this.tick(); return this.models.get(name)!;
  }
  /** Take in a parsed model. Apart from loading, so that tests can furnish the world from disk. */
  adopt(name: string, g: THREE.Group, skin: THREE.Texture | null = null) {
    g.updateMatrixWorld(true);
    // one shared material per Blender material name, so draw state and tweaks stay consistent
    g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const src = m.material as THREE.MeshStandardMaterial, vc = !!m.geometry.attributes.color, k = src.name + (vc ? '|c' : '') + '|' + src.color.getHexString() + (src.name === 'face' ? (faceOf(name) ?? name) : ''); let t = this.mats.get(k); if (!t) { t = new THREE.MeshStandardMaterial({ name: src.name, color: src.color, roughness: src.roughness, metalness: src.metalness, emissive: src.emissive, emissiveIntensity: 1, vertexColors: vc }); if (skin && src.name === 'face') t.map = skin; if (src.name === 'rubber') { t.polygonOffset = true; t.polygonOffsetFactor = -4; t.polygonOffsetUnits = -8; } // the road is drawn with an offset too; keep tyres on top of it
      if (CLOTH.has(src.name)) { t.normalMap = weave(); t.normalScale.set(0.34, 0.34); t.side = THREE.DoubleSide; t.shadowSide = THREE.BackSide; /* one can look up a loose sleeve; its shadow stays as it was */ } this.mats.set(k, t); } m.material = t; });
    this.models.set(name, g);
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
/** A plain block to go with the Blender models: their materials multiply by vertex colours, so without any it would be black. */
export function block(w: number, h: number, d: number) { const g = new THREE.BoxGeometry(w, h, d); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; }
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
  matrix(mat: THREE.Matrix4, r = 1, g = 1, b = 1) { if (this.n >= this.cap) return; mat.toArray(this.m, this.n * 16); if (this.c) { this.c[this.n * 3] = r; this.c[this.n * 3 + 1] = g; this.c[this.n * 3 + 2] = b; } this.n++; }
  commit() { for (const i of this.meshes) { i.count = this.n; i.visible = this.n > 0; i.instanceMatrix.clearUpdateRanges(); i.instanceMatrix.addUpdateRange(0, this.n * 16); i.instanceMatrix.needsUpdate = true; if (i.instanceColor) i.instanceColor.needsUpdate = true; } }
}
