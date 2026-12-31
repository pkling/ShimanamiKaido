/** Trees and grass, scattered deterministically from land cover. Meshes nearby, Blender-baked impostors to the horizon line. */
import * as THREE from 'three';
import { LC, type Earthworks } from '../core/geo';
import { hash2, mulberry, vnoise } from '../core/math';
import { shared, patch } from './shared';
import { Batch, type Assets } from './assets';
const KINDS = ['broadleaf', 'pine', 'cedar', 'citrus', 'cherry', 'bamboo', 'palm', 'bush'] as const; const CELL = 96, OW = 8704, OH = 12288 /* 4 m squares over the whole map */;
interface Cell { x: number; z: number; n: number; d: Float32Array /* x y z scale rot kind tint */ }
interface Turf { x: number; z: number; n: number; m: Float32Array; c: Float32Array; far: Float32Array }
/** Trees change model twice on the way in: picture to light mesh to full mesh. Each change is a slow blend, not a swap: over a stretch of the ride both
 *  models are drawn, and every pixel belongs to one of them. The stretches, as shares of `near` and `mid`, and the slack in the lists (they are refilled every 14 or 28 m). */
const SWAP = [0.78, 1], FADE = [0.84, 0.98], SLACK = 16, SLACK_FAR = 32;
/** Far away the woods thin out: beyond THIN of the reach fewer and fewer trees are drawn, down to LEAST of them at the edge. Which ones is a matter of their
 *  own size, never of the order they were planted in, so that none comes and goes as the rider moves. */
const THIN = 0.6, LEAST = 0.15;
/** How far away a tree is still drawn, as a share of the reach. r: its size, 0 to 1. */
export const reachOf = (r: number) => 1 - (Math.max(0, 1 - r - LEAST) * (1 - THIN)) / (1 - LEAST);
/** Trees in a square metre of the thickest wood at density 1. */
const THICK = 0.93 / 7.2 ** 2;
const DITHER = /* glsl */ `float speck(vec2 p){ return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715)))); }`;
const TURF = 8, HEAD = 6 /* metres of slack, so that a refill always happens before a tuft is due */;
const WIND = /* glsl */ `float wph=uTime*1.7+instanceMatrix[3].x*.13+instanceMatrix[3].z*.17; float wh=position.y*position.y*.0016; transformed.x+=(sin(wph)+.4*sin(wph*2.7+position.z))*wh*uWind.x; transformed.z+=cos(wph*.8)*wh*uWind.y; transformed+=vec3(sin(uTime*4.+position.y*3.+position.x*4.),cos(uTime*3.3+position.x*3.),0.)*.012*uWind.x;`;
export class Vegetation {
  readonly group = new THREE.Group(); private cells = new Map<string, Cell>(); private near: Batch[]; private mid: Batch[]; private imp: THREE.Mesh; private impGeo: THREE.InstancedBufferGeometry; private impA: Float32Array; private impB: Float32Array; private gm: THREE.InstancedMesh; private gFar: THREE.InstancedBufferAttribute; private turf = new Map<number, Turf>(); private pitch: number; private turfDirty = false; private lastI = new THREE.Vector3(1e9, 0, 0); private last = new THREE.Vector3(1e9, 0, 0); private lastG = new THREE.Vector3(1e9, 0, 0); readonly cap: number; private occ = new Uint8Array((OW * OH) / 8); dirty = false;
  constructor(A: Assets, foliage: THREE.Texture, impostors: THREE.Texture, sizes: Record<string, number>, private E: Earthworks, private q: { near: number; mid: number; far: number; density: number; grass: number; grassR: number }) {
    foliage.generateMipmaps = true; const leaf = (s: THREE.WebGLProgramParametersWithUniforms) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec2 uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND}`);
      // lit from behind, leaves glow
      s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'float aW=diffuseColor.a; { vec2 ts=vec2(2048.,1024.); vec2 dx=dFdx(vMapUv*ts),dy=dFdy(vMapUv*ts); float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); aW*=1.+mip*.28; } if(aW<.42) discard; diffuseColor.a=1.;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n { vec3 vd=normalize(vRel); float tr=pow(max(dot(vd,uSunDir),0.),3.)*.75+.22; reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.05,1.10,.45)*uSunColor*.052*tr*cloudShadowAt(vRel+cameraPosition)*(1.-uNight); }');
    };
    // x, y: where the model comes in on the way out; z, w: where it goes out
    const blend = (m: THREE.Material, key: string, band: THREE.Vector4, more?: (s: THREE.WebGLProgramParametersWithUniforms) => void) => patch(m, key, (s) => {
      more?.(s); s.uniforms.uBand = { value: band }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uEye; uniform vec4 uBand; varying vec2 vBand;').replace('#include <begin_vertex>', '#include <begin_vertex>\n { float bd=distance(instanceMatrix[3].xz,uEye.xz); vBand=vec2(smoothstep(uBand.x,uBand.y,bd),smoothstep(uBand.z,uBand.w,bd)); }');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vBand; ${DITHER}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n { float sp=speck(gl_FragCoord.xy); if(sp<1.-vBand.x||sp>=1.-vBand.y) discard; }');
    });
    const kinds = [new THREE.Vector4(-2, -1, q.near * SWAP[0], q.near * SWAP[1]), new THREE.Vector4(q.near * SWAP[0], q.near * SWAP[1], q.mid * FADE[0], q.mid * FADE[1])].map((band) => {
      const mat = blend(new THREE.MeshStandardMaterial({ map: foliage, side: THREE.DoubleSide, roughness: 0.78, envMapIntensity: 0.5 }), 'leaf', band, leaf) as THREE.MeshStandardMaterial; mat.shadowSide = THREE.DoubleSide; const barks = new Map<THREE.Material, THREE.Material>();
      return { mat, bark: (m: THREE.Material) => { let b = barks.get(m); if (!b) barks.set(m, (b = blend(m.clone(), 'bark', band))); return b; }, leafShade: blend(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: foliage, alphaTest: 0.5, side: THREE.DoubleSide }), 'leaf shade', band), barkShade: blend(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'bark shade', band) };
    });
    const flip = (g: THREE.BufferGeometry) => { const u = g.attributes.uv, a = new Float32Array(u.count * 2), o = g.clone(); for (let i = 0; i < u.count; i++) { a[i * 2] = u.getX(i); a[i * 2 + 1] = 1 - u.getY(i); } o.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return o; }; // glTF puts v = 0 at the top
    const mk = (lod: number, cap: number) => KINDS.map((k) => { const p = A.parts('trees', `${k}_lod${lod}`).map((p) => (p.mat.name === 'foliage' ? { geo: flip(p.geo), mat: kinds[lod].mat as THREE.Material } : { geo: p.geo, mat: kinds[lod].bark(p.mat) })); const b = new Batch(p, cap, this.group, { cast: true, color: true }); for (const m of b.meshes) m.customDepthMaterial = m.material === kinds[lod].mat ? kinds[lod].leafShade : kinds[lod].barkShade; return b; });
    const most = (r: number) => Math.ceil(Math.PI * r * r * THICK * q.density * 1.05) + 60; this.near = mk(0, most(q.near + SLACK)); this.mid = mk(1, most(q.mid + SLACK)); let share = 0; for (let i = 0; i < 100; i++) share += (reachOf((i + 0.5) / 100) + SLACK_FAR / q.far) ** 2 / 100; this.cap = Math.min(most(q.far) * share, 4e5) | 0; // room for the thickest wood all round, so nothing is ever left out
    this.impA = new Float32Array(this.cap * 4); this.impB = new Float32Array(this.cap * 2); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(this.impA, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(this.impB, 2).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; this.impGeo = g;
    const im = patch(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.5 }), 'impostor', (s) => {
      s.uniforms.uImp = { value: impostors }; s.uniforms.uSz = { value: KINDS.map((k) => sizes[k]) }; s.uniforms.uRange = { value: new THREE.Vector4(q.mid * FADE[0], q.mid * FADE[1], q.far, 0) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iA; attribute vec2 iB; uniform float uSz[8]; uniform vec4 uRange; uniform vec3 uEye; varying vec2 vIuv; varying float vTint; varying vec3 vNr; varying vec2 vFade;')
        .replace('#include <begin_vertex>', `int kd=int(iB.x+.1); float sz=uSz[kd]*iA.w; vec3 toC=cameraPosition-iA.xyz; float dd=length(toC.xz); vec2 fw=toC.xz/max(dd,.01); vec2 rt=vec2(fw.y,-fw.x); vec3 transformed=iA.xyz+vec3(rt.x*position.x*sz,position.y*sz-.15,rt.y*position.x*sz); float fl=iB.y>.5?-1.:1.; vIuv=vec2((float(kd-4*(kd/4))+.5+position.x*.985*fl)/4., 1.-(float(kd/4)+1.-position.y*.985-.005)/2.); vTint=fract(iB.y*2.); vNr=vec3(rt.x*position.x*1.7+fw.x*.7,.25+position.y*1.1,rt.y*position.x*1.7+fw.y*.7); { float rf=uRange.z*(1.-max(0.,1.-iB.y-${LEAST.toFixed(3)})*${((1 - THIN) / (1 - LEAST)).toFixed(5)}); vFade=vec2(smoothstep(uRange.x,uRange.y,distance(iA.xz,uEye.xz)),smoothstep(rf,rf*.86,dd)); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uImp; varying vec2 vIuv; varying float vTint; varying vec3 vNr; varying vec2 vFade; ' + DITHER).replace('#include <map_fragment>', 'vec4 tx=texture2D(uImp,vIuv); float dz=speck(gl_FragCoord.xy); if(tx.a<.4||dz<1.-vFade.x||dz>=vFade.y) discard; diffuseColor.rgb=pow(tx.rgb,vec3(1.75))*mix(vec3(.85,.82,.72),vec3(1.22,1.18,1.0),vTint)*1.25;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(mat3(viewMatrix)*vNr); vec3 nonPerturbedNormal=normal; float faceDirection=1.;');
    });
    this.imp = new THREE.Mesh(g, im); this.imp.frustumCulled = false; this.group.add(this.imp);
    const gm = patch(new THREE.MeshStandardMaterial({ map: foliage, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.4 }), 'grass', (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec2 uWind; attribute float aFar;').replace('#include <begin_vertex>', '#include <begin_vertex>\n { float gd=distance(instanceMatrix[3].xz,cameraPosition.xz); transformed*=1.-smoothstep(aFar*.62,aFar,gd); } { float ph=uTime*2.2+instanceMatrix[3].x*.7+instanceMatrix[3].z*.5; transformed.x+=sin(ph)*.10*position.y*position.y; transformed.z+=cos(ph*.7)*.06*position.y*position.y; }'); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'if(diffuseColor.a<.38) discard; diffuseColor.a=1.; diffuseColor.rgb*=.72+.55*fract(vMapUv.y*2.);'); });
    const e = 0.006, u0 = 0.75 + e, u1 = 1 - e, v0 = e, v1 = 0.5 - e, gp: number[] = [], gn: number[] = [], gu: number[] = [], gi: number[] = []; for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, b = k * 4; gp.push(-c, -0.05, -s, c, -0.05, s, c, 0.95, s, -c, 0.95, -s); gn.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); gu.push(u0, v0, u1, v0, u1, v1, u0, v1); gi.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(gn, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2)); gg.setIndex(gi); this.gFar = new THREE.InstancedBufferAttribute(new Float32Array(q.grass), 1).setUsage(THREE.DynamicDrawUsage); gg.setAttribute('aFar', this.gFar); this.gm = new THREE.InstancedMesh(gg, gm, q.grass); this.gm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.gm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(q.grass * 3), 3).setUsage(THREE.DynamicDrawUsage); this.gm.count = 0; this.gm.frustumCulled = false; this.gm.receiveShadow = true; this.group.add(this.gm); void shared;
    let a = 0; for (let d = 0.5; d < q.grassR; d++) a += 6.283 * d * (1 - this.reachInv(d)); this.pitch = Math.sqrt(a / (q.grass * 0.92)); // as dense as the budget allows
  }
  /** Mark a rectangle that plants must keep clear of (a building's footprint, a stretch of side road), in 4 m squares. */
  block(x: number, z: number, w: number, d: number, rot = 0, pad = 0.6) {
    const c = Math.cos(rot), s = Math.sin(rot), a = w / 2 + pad, b = d / 2 + pad, na = Math.max(1, Math.ceil(a / 1.5)), nb = Math.max(1, Math.ceil(b / 1.5));
    for (let i = -na; i <= na; i++) for (let j = -nb; j <= nb; j++) { const u = (a * i) / na, v = (b * j) / nb, k = this.cell(x + u * c + v * s, z - u * s + v * c); if (k >= 0) this.occ[k >> 3] |= 1 << (k & 7); }
  }
  private cell(x: number, z: number) { const i = Math.floor((x - this.E.terrain.W) / 4), j = Math.floor((z - this.E.terrain.N) / 4); return i < 0 || j < 0 || i >= OW || j >= OH ? -1 : j * OW + i; }
  blocked(x: number, z: number) { const k = this.cell(x, z); return k >= 0 && (this.occ[k >> 3] & (1 << (k & 7))) !== 0; }
  private make(cx: number, cz: number): Cell {
    const rnd = mulberry((cx * 73856093) ^ (cz * 19349663)), T = this.E.terrain, out: number[] = [], sp = 7.2 / Math.sqrt(this.q.density), m = Math.floor(CELL / sp), near = this.E.touches(cx * CELL, cz * CELL, (cx + 1) * CELL, (cz + 1) * CELL);
    if (T.shore((cx + 0.5) * CELL, (cz + 0.5) * CELL) < -90) return { x: cx, z: cz, n: 0, d: new Float32Array(0) };
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const x = (cx + (i + rnd()) / m) * CELL, z = (cz + (j + rnd()) / m) * CELL, r = rnd(), r2 = rnd(), r3 = rnd(), c = T.cover(x, z); if (c === LC.water || T.shore(x, z) < 7) continue; let k: number, sc = 1; const v = vnoise(x / 260, z / 260), h = T.base(x, z);
      if (c === LC.forest) { if (r > 0.93) continue; k = v > 0.42 && r2 < 0.75 && h < 110 ? 5 : v < -0.38 && r2 < 0.8 ? 2 : r2 < 0.24 ? 1 : r2 > 0.968 ? 4 : r2 > 0.9 ? 7 : 0; sc = 0.72 + r3 * 0.6; }
      else if (c === LC.orchard) { k = 3; if (r > 0.86) continue; sc = 0.85 + r3 * 0.4; }
      else if (c === LC.shrub) { if (r > 0.6) continue; k = r2 < 0.7 ? 7 : 1; sc = 0.7 + r3 * 0.5; }
      else if (c === LC.grass) { if (r > 0.09) continue; k = r2 < 0.4 ? 4 : r2 < 0.7 ? 0 : 7; sc = 0.6 + r3 * 0.4; }
      else if (c === LC.crop) { if (r > 0.05) continue; k = r2 < 0.6 ? 3 : 7; }
      else if (c === LC.built) { if (r > 0.26) continue; k = r2 < 0.16 ? 4 : r2 < 0.36 ? 1 : r2 < 0.42 ? 6 : r2 < 0.80 ? 7 : r2 < 0.90 ? 3 : 0; sc = 0.42 + r3 * 0.33; }
      else if (c === LC.sand) { if (r > 0.10 || h < 1) continue; k = r2 < 0.6 ? 1 : 6; sc = 0.7 + r3 * 0.4; } else continue;
      if (this.blocked(x, z)) continue; if (near) { const R = k === 3 || k === 7 ? 4.4 : 6.2, a = this.E.nearest(x, z, true), b = this.E.nearest(x, z, false); if (a.d2 < (R + (this.E.route.path[Math.max(a.i, 0)] ? 0 : 1.6)) ** 2) continue; if (b.d2 < (this.E.route.flag[Math.max(b.i, 0)] === 100 ? 90 : 750)) continue; }
      const y = near ? this.E.height(x, z) : T.natural(x, z); if (y < 1.0) continue; out.push(x, y, z, sc, r3 * 6.283, k, r);
    }
    return { x: cx, z: cz, n: out.length / 7, d: new Float32Array(out) };
  }
  update(cam: THREE.Vector3, fwd: THREE.Vector3, budgetMs = 2.5) {
    shared.uEye.value.copy(cam); const far = this.q.far, R = Math.ceil((far + SLACK_FAR) / CELL + 1.42) /* from any corner of the rider's square to any corner of a tree's */, cx = Math.floor(cam.x / CELL), cz = Math.floor(cam.z / CELL), t0 = performance.now(); let built = false;
    outer: for (let r = 0; r <= R; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b += Math.abs(a) === r ? 1 : 2 * r || 1) { if (a * a + b * b > R * R) continue; const k = `${cx + a}:${cz + b}`; if (!this.cells.has(k)) { this.cells.set(k, this.make(cx + a, cz + b)); built = true; if (performance.now() - t0 > budgetMs) break outer; } }
    if (built) this.dirty = true; const moved = cam.distanceTo(this.last); void fwd;
    if (moved > 14 || (this.dirty && (this.last.x > 1e8 || moved > 5 || !built))) { this.last.copy(cam); this.fill(cam); if (this.dirty || cam.distanceTo(this.lastI) > 28) { this.lastI.copy(cam); this.fillImpostors(cam); } this.dirty = false; }
    else if (!built) this.lawn(cam, 1); // never in the same frame as the trees
    if (budgetMs > 9 && !built) this.lawn(cam, 1e3); // behind the loading screen there is time for all of it
    if (this.cells.size > 4 * R * R + 500) for (const k of this.cells.keys()) { const [a, b] = k.split(':').map(Number); if (Math.hypot(a - cx, b - cz) > R + 3) this.cells.delete(k); }
  }
  private fill(c: THREE.Vector3) {
    for (const b of [...this.near, ...this.mid]) b.reset(); const n2 = (this.q.near * SWAP[1] + SLACK) ** 2, i2 = Math.max(0, this.q.near * SWAP[0] - SLACK) ** 2, m2 = (this.q.mid * FADE[1] + SLACK) ** 2, cx = Math.floor(c.x / CELL), cz = Math.floor(c.z / CELL), r = Math.ceil((this.q.mid * FADE[1] + SLACK) / CELL);
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const cell = this.cells.get(`${cx + a}:${cz + b}`); if (!cell) continue; const d = cell.d; for (let o = 0; o < d.length; o += 7) { const x = d[o] - c.x, z = d[o + 2] - c.z, q = x * x + z * z; if (q >= m2) continue; const s = d[o + 3], u = 0.82 + d[o + 6] * 0.34; if (q < n2) this.near[d[o + 5]].add(d[o], d[o + 1], d[o + 2], d[o + 4], s, s, s, u * 1.02, u, u * 0.94); if (q > i2) this.mid[d[o + 5]].add(d[o], d[o + 1], d[o + 2], d[o + 4], s, s, s, u * 1.02, u, u * 0.94); } }
    for (const b of [...this.near, ...this.mid]) b.commit();
  }
  /** Distant trees fade in the shader, so this list only has to be roughly right and is rebuilt less often. */
  private fillImpostors(c: THREE.Vector3) {
    const { mid, far } = this.q, i2 = Math.max(0, mid * FADE[0] - SLACK_FAR) ** 2, A = this.impA, B = this.impB; let n = 0;
    for (const cell of this.cells.values()) { const dx = (cell.x + 0.5) * CELL - c.x, dz = (cell.z + 0.5) * CELL - c.z; if (!cell.n || dx * dx + dz * dz > (far + 70) ** 2) continue; const d = cell.d; for (let o = 0; o < d.length && n < this.cap; o += 7) { const x = d[o] - c.x, z = d[o + 2] - c.z, q = x * x + z * z; if (q <= i2 || q >= (far * reachOf(d[o + 4] / 6.3) + SLACK_FAR) ** 2) continue; const p = n * 4; A[p] = d[o]; A[p + 1] = d[o + 1]; A[p + 2] = d[o + 2]; A[p + 3] = d[o + 3]; B[n * 2] = d[o + 5]; B[n * 2 + 1] = d[o + 4] / 6.3; n++; } }
    this.impGeo.instanceCount = n; for (const a of ['iA', 'iB']) { const t = this.impGeo.attributes[a] as THREE.InstancedBufferAttribute; t.clearUpdateRanges(); t.addUpdateRange(0, n * t.itemSize); t.needsUpdate = true; }
  }
  // ---- grass. Each tuft has its own reach: all of them stand close by, fewer and fewer further out, and the shader
  // grows each one out of the ground as it comes within reach. Squares of turf are planted once, a few per frame, ahead of need.
  private reachInv(d: number) { return Math.pow(Math.max(0, (d - 16) / (this.q.grassR - 16)), 0.5); }
  private plant(tx: number, tz: number): Turf {
    const G = this.pitch, T = this.E.terrain, m: number[] = [], c: number[] = [], far: number[] = [], x0 = tx * TURF, z0 = tz * TURF;
    for (let a = Math.floor(x0 / G); a < (x0 + TURF) / G; a++) for (let b = Math.floor(z0 / G); b < (z0 + TURF) / G; b++) {
      const r = hash2(a, b), x = (a + r) * G, z = (b + hash2(b, a + 7)) * G; if (x < x0 || z < z0 || x >= x0 + TURF || z >= z0 + TURF) continue;
      const cv = T.cover(x, z); if (cv === LC.water || cv === LC.sand || cv === LC.rock || this.blocked(x, z)) continue; const e = this.E.nearest(x, z, true), w = e.i >= 0 && this.E.route.path[e.i] ? 1.75 : 3.35; if (e.d2 < w * w || this.E.nearest(x, z, false).d2 < 5) continue;
      const verge = e.d2 < 64; if (cv === LC.built && !verge && r > 0.42) continue; const y = this.E.height(x, z); if (y < 1.1) continue; const s = (verge ? 0.3 : 0.44) * (0.6 + r * 0.9), t = 0.8 + hash2(a + 3, b) * 0.4, q = r * 6.28, h = s * 1.5, u = hash2(a + 11, b + 5);
      m.push(Math.cos(q) * h, 0, -Math.sin(q) * h, 0, 0, s, 0, 0, Math.sin(q) * h, 0, Math.cos(q) * h, 0, x, y, z, 1); c.push(t * 0.8, t * 0.92, t * 0.72); far.push(16 + (this.q.grassR - 16) * u * u);
    }
    return { x: x0 + TURF / 2, z: z0 + TURF / 2, n: far.length, m: new Float32Array(m), c: new Float32Array(c), far: new Float32Array(far) };
  }
  private lawn(cam: THREE.Vector3, budgetMs: number) {
    const R = this.q.grassR + HEAD, r = Math.ceil(R / TURF) + 1, cx = Math.floor(cam.x / TURF), cz = Math.floor(cam.z / TURF), t0 = performance.now(); let full = true;
    grow: for (let k = 0; k <= r; k++) for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b += Math.abs(a) === k ? 1 : 2 * k || 1) { const id = (cx + a) * 65536 + cz + b; if (this.turf.has(id) || a * a + b * b > r * r) continue; this.turf.set(id, this.plant(cx + a, cz + b)); this.turfDirty = true; if (performance.now() - t0 > budgetMs) { full = false; break grow; } }
    const moved = cam.distanceTo(this.lastG); if (moved < HEAD * 0.6 && !(this.turfDirty && full && moved > 1)) return; if (!full && moved < HEAD * 0.9 && budgetMs < 9) return; this.lastG.copy(cam); this.turfDirty = false;
    const M = this.gm.instanceMatrix.array as Float32Array, C = this.gm.instanceColor!.array as Float32Array, F = this.gFar.array as Float32Array, cap = this.q.grass; let n = 0;
    for (const [id, t] of this.turf) { const d = Math.hypot(t.x - cam.x, t.z - cam.z); if (d > R + 40) { this.turf.delete(id); continue; } const lo = d - TURF * 0.71 - HEAD; if (lo > this.q.grassR) continue;
      if (lo <= 16) { const k = Math.min(t.n, cap - n); M.set(k === t.n ? t.m : t.m.subarray(0, k * 16), n * 16); C.set(k === t.n ? t.c : t.c.subarray(0, k * 3), n * 3); F.set(k === t.n ? t.far : t.far.subarray(0, k), n); n += k; continue; }
      for (let i = 0; i < t.n && n < cap; i++) if (t.far[i] > lo) { const p = n * 16, q = i * 16; for (let j = 0; j < 16; j++) M[p + j] = t.m[q + j]; C[n * 3] = t.c[i * 3]; C[n * 3 + 1] = t.c[i * 3 + 1]; C[n * 3 + 2] = t.c[i * 3 + 2]; F[n++] = t.far[i]; } }
    this.gm.count = n; for (const a of [this.gm.instanceMatrix, this.gm.instanceColor!, this.gFar]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
  /** Trees left out for want of room. Must stay at nothing: what is left out changes from one refill to the next. */
  get dropped() { return (this.impGeo.instanceCount >= this.cap ? 1 : 0) + [...this.near, ...this.mid].filter((b) => b.n >= b.cap).length; }
  get stats() { return { cells: this.cells.size, grass: this.gm.count, impostors: this.impGeo.instanceCount, trees: this.near.reduce((s, b) => s + b.n, 0) + this.mid.reduce((s, b) => s + b.n, 0) }; }
}
