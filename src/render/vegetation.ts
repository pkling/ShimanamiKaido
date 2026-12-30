/** Trees and grass, scattered deterministically from land cover. Meshes nearby, Blender-baked impostors to the horizon line. */
import * as THREE from 'three';
import { LC, type Earthworks } from '../core/geo';
import { hash2, mulberry, vnoise } from '../core/math';
import { shared, patch } from './shared';
import { Batch, type Assets } from './assets';
const KINDS = ['broadleaf', 'pine', 'cedar', 'citrus', 'cherry', 'bamboo', 'palm', 'bush'] as const; const CELL = 96, OW = 8704, OH = 12288 /* 4 m squares over the whole map */;
interface Cell { n: number; d: Float32Array /* x y z scale rot kind tint */ }
const WIND = /* glsl */ `float wph=uTime*1.7+instanceMatrix[3].x*.13+instanceMatrix[3].z*.17; float wh=position.y*position.y*.0016; transformed.x+=(sin(wph)+.4*sin(wph*2.7+position.z))*wh*uWind.x; transformed.z+=cos(wph*.8)*wh*uWind.y; transformed+=vec3(sin(uTime*4.+position.y*3.+position.x*4.),cos(uTime*3.3+position.x*3.),0.)*.012*uWind.x;`;
export class Vegetation {
  readonly group = new THREE.Group(); private cells = new Map<string, Cell>(); private near: Batch[]; private mid: Batch[]; private imp: THREE.Mesh; private impGeo: THREE.InstancedBufferGeometry; private impA: Float32Array; private impB: Float32Array; private grass: Batch; private last = new THREE.Vector3(1e9, 0, 0); private lastG = new THREE.Vector3(1e9, 0, 0); private cap: number; private occ = new Uint8Array((OW * OH) / 8); dirty = false;
  constructor(A: Assets, foliage: THREE.Texture, impostors: THREE.Texture, sizes: Record<string, number>, private E: Earthworks, private q: { near: number; mid: number; far: number; density: number; grass: number }) {
    foliage.generateMipmaps = true; const leaf = (s: THREE.WebGLProgramParametersWithUniforms) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec2 uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND}`);
      // lit from behind, leaves glow
      s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'float aW=diffuseColor.a; { vec2 ts=vec2(2048.,1024.); vec2 dx=dFdx(vMapUv*ts),dy=dFdy(vMapUv*ts); float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); aW*=1.+mip*.28; } if(aW<.42) discard; diffuseColor.a=1.;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n { vec3 vd=normalize(vRel); float tr=pow(max(dot(vd,uSunDir),0.),3.)*.75+.22; reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.05,1.10,.45)*uSunColor*.052*tr*cloudShadowAt(vRel+cameraPosition)*(1.-uNight); }');
    };
    const leafMat = patch(new THREE.MeshStandardMaterial({ map: foliage, side: THREE.DoubleSide, roughness: 0.78, envMapIntensity: 0.5 }), 'leaf', leaf) as THREE.MeshStandardMaterial;
    leafMat.shadowSide = THREE.DoubleSide; const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: foliage, alphaTest: 0.5, side: THREE.DoubleSide });
    const flip = (g: THREE.BufferGeometry) => { const u = g.attributes.uv, a = new Float32Array(u.count * 2), o = g.clone(); for (let i = 0; i < u.count; i++) { a[i * 2] = u.getX(i); a[i * 2 + 1] = 1 - u.getY(i); } o.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return o; }; // glTF puts v = 0 at the top
    const mk = (lod: number, cap: number) => KINDS.map((k) => { const p = A.parts('trees', `${k}_lod${lod}`).map((p) => (p.mat.name === 'foliage' ? { geo: flip(p.geo), mat: leafMat as THREE.Material } : p)); const b = new Batch(p, cap, this.group, { cast: true, color: true }); for (const m of b.meshes) if (m.material === leafMat) m.customDepthMaterial = depth; return b; });
    this.near = mk(0, 260); this.mid = mk(1, 2600); this.cap = Math.min(90000, Math.round(26 * this.q.far * this.q.far * 1e-3 * q.density) + 4000);
    this.impA = new Float32Array(this.cap * 4); this.impB = new Float32Array(this.cap * 2); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(this.impA, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(this.impB, 2).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; this.impGeo = g;
    const im = patch(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.5 }), 'impostor', (s) => {
      s.uniforms.uImp = { value: impostors }; s.uniforms.uSz = { value: KINDS.map((k) => sizes[k]) }; s.uniforms.uRange = { value: new THREE.Vector2(q.mid, q.far) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iA; attribute vec2 iB; uniform float uSz[8]; uniform vec2 uRange; varying vec2 vIuv; varying float vTint; varying vec3 vNr; varying float vFade;')
        .replace('#include <begin_vertex>', 'int kd=int(iB.x+.1); float sz=uSz[kd]*iA.w; vec3 toC=cameraPosition-iA.xyz; float dd=length(toC.xz); vec2 fw=toC.xz/max(dd,.01); vec2 rt=vec2(fw.y,-fw.x); vec3 transformed=iA.xyz+vec3(rt.x*position.x*sz,position.y*sz-.15,rt.y*position.x*sz); float fl=iB.y>.5?-1.:1.; vIuv=vec2((float(kd-4*(kd/4))+.5+position.x*.985*fl)/4., 1.-(float(kd/4)+1.-position.y*.985-.005)/2.); vTint=fract(iB.y*2.); vNr=vec3(rt.x*position.x*1.7+fw.x*.7,.25+position.y*1.1,rt.y*position.x*1.7+fw.y*.7); vFade=smoothstep(uRange.y,uRange.y*.82,dd)*smoothstep(uRange.x*.86,uRange.x*1.02,dd);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uImp; varying vec2 vIuv; varying float vTint; varying vec3 vNr; varying float vFade;').replace('#include <map_fragment>', 'vec4 tx=texture2D(uImp,vIuv); float dz=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); if(tx.a<.4||dz>vFade) discard; diffuseColor.rgb=pow(tx.rgb,vec3(1.75))*mix(vec3(.85,.82,.72),vec3(1.22,1.18,1.0),vTint)*1.25;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(mat3(viewMatrix)*vNr); vec3 nonPerturbedNormal=normal; float faceDirection=1.;');
    });
    this.imp = new THREE.Mesh(g, im); this.imp.frustumCulled = false; this.group.add(this.imp);
    const gm = patch(new THREE.MeshStandardMaterial({ map: foliage, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.4 }), 'grass', (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec2 uWind;').replace('#include <begin_vertex>', '#include <begin_vertex>\n { float ph=uTime*2.2+instanceMatrix[3].x*.7+instanceMatrix[3].z*.5; transformed.x+=sin(ph)*.10*position.y*position.y; transformed.z+=cos(ph*.7)*.06*position.y*position.y; }'); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'if(diffuseColor.a<.38) discard; diffuseColor.a=1.; diffuseColor.rgb*=.72+.55*fract(vMapUv.y*2.);'); });
    const e = 0.006, u0 = 0.75 + e, u1 = 1 - e, v0 = e, v1 = 0.5 - e, gp: number[] = [], gn: number[] = [], gu: number[] = [], gi: number[] = []; for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, b = k * 4; gp.push(-c, -0.05, -s, c, -0.05, s, c, 0.95, s, -c, 0.95, -s); gn.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); gu.push(u0, v0, u1, v0, u1, v1, u0, v1); gi.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(gn, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2)); gg.setIndex(gi); this.grass = new Batch([{ geo: gg, mat: gm }], q.grass, this.group, { color: true }); void shared;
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
    if (T.shore((cx + 0.5) * CELL, (cz + 0.5) * CELL) < -90) return { n: 0, d: new Float32Array(0) };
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
    return { n: out.length / 7, d: new Float32Array(out) };
  }
  update(cam: THREE.Vector3, fwd: THREE.Vector3, budgetMs = 2.5) {
    const far = this.q.far, R = Math.ceil(far / CELL), cx = Math.floor(cam.x / CELL), cz = Math.floor(cam.z / CELL), t0 = performance.now(); let built = false;
    outer: for (let r = 0; r <= R; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b += Math.abs(a) === r ? 1 : 2 * r || 1) { if (a * a + b * b > R * R) continue; const k = `${cx + a}:${cz + b}`; if (!this.cells.has(k)) { this.cells.set(k, this.make(cx + a, cz + b)); built = true; if (performance.now() - t0 > budgetMs) break outer; } }
    if (built) this.dirty = true; const moved = cam.distanceTo(this.last); void fwd;
    if (moved > 14 || (this.dirty && (this.last.x > 1e8 || moved > 5 || !built))) { this.last.copy(cam); this.dirty = false; this.fill(cam); }
    if (cam.distanceTo(this.lastG) > 5 && this.q.grass) { this.lastG.copy(cam); this.fillGrass(cam); }
    if (this.cells.size > 4 * R * R + 500) for (const k of this.cells.keys()) { const [a, b] = k.split(':').map(Number); if (Math.hypot(a - cx, b - cz) > R + 3) this.cells.delete(k); }
  }
  private fill(c: THREE.Vector3) {
    for (const b of [...this.near, ...this.mid]) b.reset(); const { near, mid, far } = this.q, n2 = near * near, m2 = mid * mid, f2 = far * far, i2 = (mid * 0.86) ** 2; let n = 0;
    for (const [k, cell] of this.cells) { const [a, b] = k.split(':').map(Number), dx = (a + 0.5) * CELL - c.x, dz = (b + 0.5) * CELL - c.z; if (dx * dx + dz * dz > (far + 70) ** 2) continue; const d = cell.d; for (let i = 0; i < cell.n; i++) { const o = i * 7, x = d[o] - c.x, z = d[o + 2] - c.z, q = x * x + z * z, t = d[o + 6]; if (q < m2) { const s = d[o + 3], u = 0.82 + t * 0.34; (q < n2 ? this.near : this.mid)[d[o + 5]].add(d[o], d[o + 1], d[o + 2], d[o + 4], s, s, s, u * 1.02, u, u * 0.94); } if (q > i2 && q < f2 && n < this.cap) { this.impA[n * 4] = d[o]; this.impA[n * 4 + 1] = d[o + 1]; this.impA[n * 4 + 2] = d[o + 2]; this.impA[n * 4 + 3] = d[o + 3]; this.impB[n * 2] = d[o + 5]; this.impB[n * 2 + 1] = d[o + 4] / 6.3; n++; } } }
    for (const b of [...this.near, ...this.mid]) b.commit(); this.impGeo.instanceCount = n; for (const a of ['iA', 'iB']) { const t = this.impGeo.attributes[a] as THREE.InstancedBufferAttribute; t.clearUpdateRanges(); t.addUpdateRange(0, n * t.itemSize); t.needsUpdate = true; }
  }
  private fillGrass(c: THREE.Vector3) {
    this.grass.reset(); const G = Math.sqrt(3000 / this.q.grass) * 0.62, R = 34, T = this.E.terrain; for (let a = Math.floor((c.x - R) / G); a < (c.x + R) / G; a++) for (let b = Math.floor((c.z - R) / G); b < (c.z + R) / G; b++) { const r = hash2(a, b), x = (a + r) * G, z = (b + hash2(b, a + 7)) * G, d = Math.hypot(x - c.x, z - c.z); if (d > R || r > 1 - d / R * 0.55) continue; const cv = T.cover(x, z); if (cv === LC.water || cv === LC.sand || cv === LC.rock || this.blocked(x, z)) continue; const e = this.E.nearest(x, z, true), w = e.i >= 0 && this.E.route.path[e.i] ? 1.75 : 3.35; if (e.d2 < w * w || this.E.nearest(x, z, false).d2 < 5) continue; const verge = e.d2 < 64; if (cv === LC.built && !verge && r > 0.42) continue; const y = this.E.height(x, z); if (y < 1.1) continue; const s = (verge ? 0.30 : 0.44) * (0.6 + r * 0.9), t = 0.8 + hash2(a + 3, b) * 0.4; this.grass.add(x, y, z, r * 6.28, s * 1.5, s, s * 1.5, t * 0.80, t * 0.92, t * 0.72); } this.grass.commit();
  }
  get stats() { return { cells: this.cells.size, impostors: this.impGeo.instanceCount, trees: this.near.reduce((s, b) => s + b.n, 0) + this.mid.reduce((s, b) => s + b.n, 0) }; }
}
