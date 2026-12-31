/** The route itself: asphalt with the blue line, viaducts, railings, guard rails, distance markers, side roads. */
import * as THREE from 'three';
import { SIDE_HALF, type BridgeInfo, type Earthworks, type Lines, type Route, type Scenery } from '../core/geo';
import { viaductPiers } from '../core/piers';
import { patch } from './shared';
import { Batch, type Assets, type Part } from './assets';
import type { Direction } from '../core/save';
const CH = 96;
export { SIDE_HALF };
export class Road {
  readonly group = new THREE.Group(); private chunks = new Map<number, THREE.Object3D>(); private mat: THREE.MeshStandardMaterial; readonly side: THREE.MeshStandardMaterial; readonly conc = new THREE.MeshStandardMaterial({ color: 0xa9a69c, roughness: 0.92 }); private rail: Batch; private railFar: Batch; private guard: Batch; private sideRail: Int8Array; private guardL: Uint8Array; private guardR: Uint8Array; private last = -1e9; private tiles = new Map<string, number[]>(); private tileMesh = new Map<string, THREE.Mesh | null>(); private markers = new Map<number, THREE.Mesh>(); dir: Direction = 'south';
  private piers: Part[][]; private kept = new Set<THREE.BufferGeometry>();
  constructor(A: Assets, private R: Route, private E: Earthworks, bridges: BridgeInfo[], private S: Scenery) {
    const markings = (main: boolean) => (s: THREE.WebGLProgramParametersWithUniforms) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR; varying vec4 vR; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vR=aR; vWp=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vR; varying vec3 vWp; float gWet; float band(float x,float c,float w){ float d=abs(x-c)-w*.5; float a=max(fwidth(x),1e-4); return 1.-smoothstep(-a*.6,a*.6,d); }`)
        .replace('#include <map_fragment>', /* glsl */ `{ vec4 n=texture2D(uNoise,vWp.xz/3.1), m=texture2D(uNoise,vWp.xz/41.); float g=texture2D(uNoise,vWp.xz*1.9).a; float dist=length(vRel); float x=vR.x, s=vR.y, hw=vR.z, path=vR.w;
          vec3 asp=mix(vec3(.105,.106,.110),vec3(.160,.158,.152),m.g*.8+(n.g-.5)*.5); asp*=.84+.32*mix(.5,g,1./(1.+dist*.06)); asp=mix(asp,asp*vec3(.80,.80,.82),smoothstep(.60,.72,m.r)*.8); float edge=smoothstep(hw,hw-.5,abs(x)); asp=mix(vec3(.12,.112,.07),asp,max(path,smoothstep(.0,.6,edge+(n.g-.5)*.5)));
          float wear=.62+.38*smoothstep(.25,.6,n.g+.25*g); vec3 c=asp;
          ${main ? `float white=0.; white=max(white,(1.-path)*band(abs(x),hw-.62,.13)); white=max(white,band(x,0.,.12)*step(fract(s/(path>.5?5.:10.)),.5)); float blue=band(abs(x),hw-mix(.36,.24,path),mix(.17,.13,path));
          c=mix(c,vec3(.62,.62,.59),white*wear); c=mix(c,vec3(.020,.145,.44),blue*mix(wear,1.,.5));` : 'float white=band(abs(x),hw-.35,.12)*step(2.4,hw)+band(x,0.,.12)*step(fract(s/10.),.5)*step(2.9,hw); c=mix(c,vec3(.58,.58,.55),min(white,1.)*wear*.85);'}
          diffuseColor.rgb=c; gWet=.80+.16*n.g; }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gWet;').replace('#include <normal_fragment_maps>', '{ float e=1./512.; vec2 u=vWp.xz*.9; float a=texture2D(uNoise,u).g; vec3 b=vec3(a-texture2D(uNoise,u+vec2(e*2.,0.)).g,0.,a-texture2D(uNoise,u+vec2(0.,e*2.)).g); normal=normalize(normal+mat3(viewMatrix)*b*.7/(1.+length(vRel)*.08)); }');
    };
    this.mat = patch(new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'road', markings(true)) as THREE.MeshStandardMaterial; this.side = patch(new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: THREE.DoubleSide }), 'sideroad', markings(false)) as THREE.MeshStandardMaterial;
    // which side of a main bridge is open air
    this.sideRail = new Int8Array(R.n); for (let i = 0; i < R.n; i++) { const f = R.flag[i]; if (f === 100) this.sideRail[i] = 2; else if (f > 0) { const b = bridges[f - 1], p = R.at(i * R.step); if (b.lower) this.sideRail[i] = 2; else { const ax = p.x - b.mid[0], az = p.z + b.mid[1], nx = -b.u[1], nz = -b.u[0], lat = ax * nx + az * nz; this.sideRail[i] = Math.sign(lat * (nx * -p.tz + nz * p.tx)) || 1; } } }
    this.guardL = new Uint8Array(R.n); this.guardR = new Uint8Array(R.n);
    for (let i = 2; i < R.n - 2; i++) { if (R.flag[i]) continue; const p = R.at(i * R.step), w = R.widthAt(i * R.step) / 2; for (const sd of [-1, 1]) { const q = w + 7, x = p.x - p.tz * q * sd, z = p.z + p.tx * q * sd, sh = E.terrain.shore(x, z), dr = p.h - E.terrain.natural(x, z); if (sh < 3 || dr > 2.4) (sd < 0 ? this.guardL : this.guardR)[i] = 1; } }
    for (const g of [this.guardL, this.guardR]) for (let i = 3; i < R.n - 3; i++) if (g[i] && !(g[i - 1] || g[i + 1])) g[i] = 0; // no orphans
    // two-metre modules from tools/blender/street.py
    this.rail = new Batch(A.parts('street', 'rail'), 560, this.group, { cast: true }); this.railFar = new Batch(A.parts('street', 'rail_far'), 2000, this.group, {}); this.guard = new Batch(A.parts('street', 'guardrail'), 1000, this.group, { cast: true });
    this.piers = ['pier', 'pier_cap'].map((n) => A.parts('street', n)); for (const p of this.piers.flat()) this.kept.add(p.geo);
    this.index(S.roads);
  }
  private index(l: Lines) { const [x, , z] = l.xyz; for (let i = 0; i < l.count; i++) { const a = l.start[i], b = l.start[i + 1], m = (a + b) >> 1, k = `${Math.floor(x[m] / 512)}:${Math.floor(z[m] / 512)}`; const t = this.tiles.get(k); if (t) t.push(i); else this.tiles.set(k, [i]); } }
  private buildChunk(c: number) {
    const R = this.R, s0 = c * CH, s1 = Math.min(R.length, s0 + CH), at = stations(R, s0, s1), n = at.length - 1, g = new THREE.Group(), o = R.at(s0), pos: number[] = [], nor: number[] = [], ar: number[] = [], idx: number[] = [], C = 4, dp: number[] = [], di: number[] = [];     for (let i = 0; i <= n; i++) { const s = at[i], p = R.at(s), w = R.widthAt(s) / 2 + 0.1; for (let j = 0; j <= C; j++) { const x = (j / C - 0.5) * 2 * w; pos.push(p.x - p.tz * x - o.x, p.h + 0.015 - (x * x) * 0.0035 - o.h, p.z + p.tx * x - o.z); const l = Math.hypot(p.grade, 1); nor.push((-p.tx * p.grade) / l, 1 / l, (-p.tz * p.grade) / l); ar.push(x, s, w - 0.1, R.shareAt(s)); if (i < n && j < C) { const a = i * (C + 1) + j; idx.push(a, a + 1, a + C + 1, a + 1, a + C + 2, a + C + 1); } }
      const v = p.flag === 100; for (const [x, y] of [[-w - 0.25, 0], [w + 0.25, 0], [w + 0.25, -0.7], [-w - 0.25, -0.7]]) dp.push(p.x - p.tz * x - o.x, p.h + y - 0.03 - o.h, p.z + p.tx * x - o.z); if (v && i < n) { const a = i * 4; for (let k = 0; k < 4; k++) { const e = (k + 1) % 4; di.push(a + k, a + e, a + 4 + k, a + e, a + 4 + e, a + 4 + k); } } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 4)); geo.setIndex(idx); const m = new THREE.Mesh(geo, this.mat); m.receiveShadow = true; g.add(m);
    if (di.length) { const d = new THREE.BufferGeometry(); d.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); d.setIndex(di); const e = d.toNonIndexed(); e.computeVertexNormals(); const q = new THREE.Mesh(e, this.conc); (q.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; q.castShadow = q.receiveShadow = true; g.add(q);
      for (const c of viaductPiers(this.E, s0, s1)) { for (const [k, y, h] of [[0, (c.y0 + c.y1) / 2, c.y1 - c.y0], [1, c.y1, 1]]) for (const p of this.piers[k]) { const b = new THREE.Mesh(p.geo, p.mat); b.scale.set(1, h, 1); b.position.set(c.x - o.x, y - o.h, c.z - o.z); b.rotation.y = Math.atan2(c.tx, c.tz); b.castShadow = b.receiveShadow = true; g.add(b); } } }
    g.position.set(o.x, o.h, o.z); return g;
  }
  private buildTile(k: string) {
    const l = this.S.roads, [X, , Z] = l.xyz, pos: number[] = [], nor: number[] = [], ar: number[] = [], idx: number[] = [], [tx0, tz0] = k.split(':').map((v) => +v * 512);
    for (const i of this.tiles.get(k) ?? []) { const w = SIDE_HALF[l.cls[i]] ?? 2, a = l.start[i], b = l.start[i + 1]; let s = 0, prev = -1; for (let j = a; j < b - 1; j++) { const dx = X[j + 1] - X[j], dz = Z[j + 1] - Z[j], L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / 7)); if (L < 0.01) continue; for (let q = j === a ? 0 : 1; q <= n; q++) { const x = X[j] + (dx * q) / n, z = Z[j] + (dz * q) / n; let ux = dx / L, uz = dz / L; if (q === n && j < b - 2) { const ex = X[j + 2] - X[j + 1], ez = Z[j + 2] - Z[j + 1], el = Math.hypot(ex, ez) || 1; ux += ex / el; uz += ez / el; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul; } const base = pos.length / 3; for (const sd of [-1, 0, 1]) { const px = x - uz * w * sd, pz = z + ux * w * sd; pos.push(px - tx0, this.E.paving(px, pz), pz - tz0); nor.push(0, 1, 0); ar.push(sd * w, s + (L * q) / n, w, 0); } if (prev >= 0) idx.push(prev, prev + 1, base, prev + 1, base + 1, base, prev + 1, prev + 2, base + 1, prev + 2, base + 2, base + 1); prev = base; } s += L; } }
    if (!idx.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 4)); g.setIndex(idx); const m = new THREE.Mesh(g, this.side); m.position.set(tx0, 0, tz0); m.receiveShadow = true; return m;
  }
  setDirection(d: Direction) { this.dir = d; for (const m of this.markers.values()) this.scrub(m); this.markers.clear(); }
  private scrub(m: THREE.Mesh) { this.group.remove(m); (m.material as THREE.MeshStandardMaterial).map?.dispose(); (m.material as THREE.Material).dispose(); }
  /** Painted on the road: destination and kilometres to go, as on the real blue line. */
  private marker(km: number) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d')!, south = this.dir === 'south', togo = south ? this.R.length / 1000 - km : km; x.fillStyle = '#e9e9e2'; x.textAlign = 'center'; x.font = '700 92px "Zen Kaku Gothic New", sans-serif'; x.fillText(south ? '今治' : '尾道', 128, 330); x.font = '700 100px "Zen Kaku Gothic New", sans-serif'; x.fillText(String(Math.round(togo)), 100, 450); x.font = '700 54px "Zen Kaku Gothic New", sans-serif'; x.fillText('km', 200, 450); x.fillStyle = '#2f73c8'; x.beginPath(); x.moveTo(128, 20); x.lineTo(196, 116); x.lineTo(150, 116); x.lineTo(150, 220); x.lineTo(106, 220); x.lineTo(106, 116); x.lineTo(60, 116); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(MARK, new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.86, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -6, depthWrite: false })); const p = this.R.at(km * 1000), sg = south ? 1 : -1, w = this.R.widthAt(km * 1000) / 2, lat = -sg * Math.max(0.75, w - 1.75), tx = p.tx * sg, tz = p.tz * sg; m.position.set(p.x - p.tz * lat, p.h + 0.027 - lat * lat * 0.0035 /* barely above the asphalt: higher paint would be drawn over passing tyres */, p.z + p.tx * lat); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-tz, 0, tx), new THREE.Vector3(-tx * p.grade * sg, 1, -tz * p.grade * sg).normalize(), new THREE.Vector3(-tx, -p.grade * sg, -tz))); m.receiveShadow = true; m.renderOrder = 6; this.group.add(m); return m;
  }
  update(s: number, cam: THREE.Vector3, view: number, budget = 2) {
    const c = Math.floor(s / CH), r = Math.ceil(view / CH); for (let d = 0, b = budget; d <= r && b > 0; d++) for (const k of d ? [c + d, c - d] : [c]) if (k >= 0 && k * CH < this.R.length - 1 && !this.chunks.has(k)) { const g = this.buildChunk(k); this.chunks.set(k, g); this.group.add(g); b--; }
    for (const [k, g] of this.chunks) if (Math.abs(k - c) > r + 2) { this.group.remove(g); g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !this.kept.has(m.geometry)) m.geometry.dispose(); }); this.chunks.delete(k); }
    const tx = Math.floor(cam.x / 512), tz = Math.floor(cam.z / 512); let tb = budget > 9 ? 99 : 1; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const k = `${tx + a}:${tz + b}`; if (tb > 0 && !this.tileMesh.has(k)) { const m = this.tiles.has(k) ? this.buildTile(k) : null; this.tileMesh.set(k, m); if (m) { this.group.add(m); tb--; } } }
    for (const [k, m] of this.tileMesh) { const [a, b] = k.split(':').map(Number); if (Math.max(Math.abs(a - tx), Math.abs(b - tz)) > 4) { if (m) { this.group.remove(m); m.geometry.dispose(); } this.tileMesh.delete(k); } }
    const km = Math.round(s / 1000); for (const k of [km - 1, km, km + 1]) if (k > 0 && k * 1000 < this.R.length && !this.markers.has(k)) this.markers.set(k, this.marker(k)); for (const [k, m] of this.markers) if (Math.abs(k - km) > 2) { this.scrub(m); this.markers.delete(k); }
    if (Math.abs(s - this.last) > 20) { this.last = s; this.fence(s); }
  }
  /** Is there a railing or guard rail on the right of the southbound path anywhere between two places? */
  railed(s0: number, s1: number) { for (let i = this.R.index(s0); i <= this.R.index(s1) + 1; i++) if (this.sideRail[i] > 0 || this.guardR[i]) return true; return false; }
  /** Railings and guard rails near the rider, one module every two metres; each module's road side is its own -X. */
  private fence(s: number) {
    const R = this.R, i0 = Math.floor(s / 4), M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(); this.rail.reset(); this.railFar.reset(); this.guard.reset();
    for (let i = Math.max(1, i0 - 250); i < Math.min(R.n - 2, i0 + 250); i++) { const far = Math.abs(i - i0), el = this.sideRail[i]; if (!el && !(far < 90 && (this.guardL[i] || this.guardR[i]))) continue; const B = el ? (far < 60 ? this.rail : this.railFar) : this.guard;
      for (const s of [i * 4, i * 4 + 2]) { const p = R.at(s), q = R.at(s + 2), w0 = R.widthAt(s) / 2 + (el ? 0.2 : 0.45), w1 = R.widthAt(s + 2) / 2 + (el ? 0.2 : 0.45);
        for (const sd of [-1, 1]) { if (el ? el !== 2 && el !== sd : !(sd < 0 ? this.guardL[i] : this.guardR[i])) continue; const a = [p.x - p.tz * w0 * sd, p.h, p.z + p.tx * w0 * sd], b = [q.x - q.tz * w1 * sd, q.h, q.z + q.tx * w1 * sd], [u, v] = sd > 0 ? [b, a] : [a, b]; Z.set(v[0] - u[0], v[1] - u[1], v[2] - u[2]); const L = Z.length(); X.crossVectors(Y, Z).normalize(); M.makeBasis(X, Y, Z.multiplyScalar(1 / 2)); if (L < 0.3) continue; M.setPosition(u[0], u[1], u[2]); B.matrix(M); } } }
    this.rail.commit(); this.railFar.commit(); this.guard.commit();
  }
}
/** Where the road is cut into strips: every 3 m on a straight, down to a third of a metre in a tight bend, so that lines stay round. */
export function stations(R: Route, s0: number, s1: number) {
  const out = [s0]; let s = s0; while (s1 - s > 0.4) { let d = 3; const a = R.at(s); for (; d > 0.3; d /= 1.5) { const b = R.at(Math.min(s1, s + d)); if (a.tx * b.tx + a.tz * b.tz > 0.9965) break; } s = Math.min(s1, s + Math.max(d, 0.3)); if (s1 - s <= 0.4) s = s1; out.push(s); }
  if (out[out.length - 1] !== s1) out.push(s1); return out;
}
const MARK = new THREE.PlaneGeometry(1.25, 3.4).rotateX(-Math.PI / 2);
