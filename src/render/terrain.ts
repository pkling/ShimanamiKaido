/** Quadtree terrain. Chunks are built on the CPU so that everything (trees, houses, wheels) agrees on the ground. */
import * as THREE from 'three';
import { LC, type Earthworks, type Terrain } from '../core/geo';
import { patch } from './shared';
const N = 32; // quads per chunk side
interface Chunk { mesh: THREE.Mesh | null; used: number }

export class TerrainMesh {
  readonly group = new THREE.Group(); readonly material: THREE.MeshStandardMaterial; readonly heightTex: THREE.DataTexture; readonly coastTex: THREE.DataTexture; private chunks = new Map<string, Chunk>(); private index: THREE.BufferAttribute; private frame = 0; pending = 0; canopyStart = 900;
  constructor(readonly T: Terrain, readonly E: Earthworks, private detail: number) {
    const hf = new Uint16Array(T.nw * T.nh); for (let i = 0; i < hf.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(T.h[i] + (T.h[i] > 3 ? 5 : 0));
    this.heightTex = new THREE.DataTexture(hf, T.nw, T.nh, THREE.RedFormat, THREE.HalfFloatType); this.heightTex.magFilter = this.heightTex.minFilter = THREE.LinearFilter; this.heightTex.needsUpdate = true;
    this.coastTex = new THREE.DataTexture(T.coast, T.cw, T.ch, THREE.RedFormat); this.coastTex.magFilter = this.coastTex.minFilter = THREE.LinearFilter; this.coastTex.unpackAlignment = 1; this.coastTex.needsUpdate = true;
    // land-cover weights: r forest, g fields, b built, a sand / rock; grass is the remainder
    const w = new Uint8Array(T.cw * T.ch * 4), W: Record<number, number[]> = { [LC.water]: [0, 0, 0, 160], [LC.forest]: [255, 0, 0, 0], [LC.shrub]: [120, 0, 0, 0], [LC.grass]: [0, 30, 0, 0], [LC.crop]: [0, 235, 0, 0], [LC.built]: [0, 0, 215, 0], [LC.rock]: [0, 0, 40, 230], [LC.sand]: [0, 0, 0, 255], [LC.orchard]: [95, 90, 0, 0], [LC.wetland]: [0, 60, 0, 120] };
    for (let i = 0; i < T.lc.length; i++) w.set(W[T.lc[i]], i * 4);
    const cover = new THREE.DataTexture(w, T.cw, T.ch, THREE.RGBAFormat); cover.magFilter = THREE.LinearFilter; cover.minFilter = THREE.LinearMipmapLinearFilter; cover.generateMipmaps = true; cover.anisotropy = 4; cover.needsUpdate = true;
    const U = { uCover: { value: cover }, uBounds: { value: new THREE.Vector4(T.W, T.N, T.cw * T.GC, T.ch * T.GC) }, uCanopy: this.canopyU };
    this.material = patch(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), 'terrain', (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN; uniform sampler2D uCover; uniform vec4 uBounds; uniform float uCanopy;')
        .replace('#include <begin_vertex>', 'vec3 transformed = position; vec3 w0 = (modelMatrix*vec4(position,1.)).xyz; { vec2 cuv=(w0.xz-uBounds.xy)/uBounds.zw; float fr=textureLod(uCover,cuv,1.).r; float ds=distance(w0.xz,cameraPosition.xz); transformed.y += 7.*smoothstep(.55,.95,fr)*smoothstep(uCanopy*.8,uCanopy*1.15,ds)*smoothstep(1.,6.,w0.y); } vW = w0; vN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW; varying vec3 vN; uniform sampler2D uCover; uniform vec4 uBounds; uniform float uCanopy; float gRough; vec3 gBump;`)
        .replace('#include <map_fragment>', /* glsl */ `
{ vec2 p=vW.xz; float dist=length(vRel); float gr0=texture2D(uNoise,p/1.9).g*.6+texture2D(uNoise,p*1.3).a*.4; vec4 n1=texture2D(uNoise,p/210.), n2=texture2D(uNoise,p/37.), n3=texture2D(uNoise,p/6.3); float macro=texture2D(uNoise,p/2300.).r;
  vec2 cuv=(p+(n1.rg-.5)*46.+(n2.rg-.5)*13.-uBounds.xy)/uBounds.zw; vec4 c=texture2D(uCover,cuv); float grass=clamp(1.-dot(c,vec4(1.)),0.,1.); vec3 N=normalize(vN); float steep=1.-N.y;
  float near=1.-smoothstep(60.,420.,dist); float canopy=smoothstep(uCanopy*.65,uCanopy*1.05,dist);
  // forest: leaf litter under the trees up close, a carpet of crowns from afar
  vec4 cr=texture2D(uNoise,p/300.); vec4 cr2=texture2D(uNoise,p/205.+.37); float crown=mix(cr.b,cr2.b,.45); vec3 fg=mix(vec3(.034,.060,.018),vec3(.086,.118,.034),crown*.9+(macro-.5)*.5); fg=mix(fg,vec3(.100,.108,.030),smoothstep(.56,.8,n1.r)*.5); fg=mix(fg,vec3(.030,.062,.028),smoothstep(.55,.75,macro)*.45); fg=mix(fg,vec3(.42,.27,.29),smoothstep(.79,.86,cr.a*.5+cr2.b*.5)*.35);
  vec3 litter=mix(vec3(.085,.062,.036),vec3(.055,.070,.026),n2.g); vec3 forest=mix(litter,fg,canopy);
  vec3 gr=mix(vec3(.070,.118,.026),vec3(.128,.162,.042),n2.g*.7+n3.g*.3); gr=mix(gr,vec3(.19,.165,.085),smoothstep(.60,.9,n1.g)*.35);
  float rowA=floor(texture2D(uNoise,floor(p/85.)/64.+.01).r*4.)*.7854; float row=.5+.5*sin(dot(p,vec2(cos(rowA),sin(rowA)))*4.2); vec3 fld=mix(vec3(.110,.082,.050),vec3(.100,.135,.034),mix(.55,row,near)*.8+n2.g*.25); fld=mix(fld,vec3(.33,.27,.04),step(.80,texture2D(uNoise,floor(p/85.)/64.+.31).g)*.6);
  vec3 blt=mix(vec3(.155,.148,.135),vec3(.084,.112,.040),smoothstep(.30,.52,n1.g+n2.g*.25-.12)); blt*=.8+.4*n3.g;
  vec3 snd=mix(vec3(.46,.385,.265),vec3(.36,.31,.225),n2.g); vec3 rock=mix(vec3(.155,.140,.118),vec3(.27,.245,.20),n2.g*.6+n3.g*.4);
  float sandy=smoothstep(5.5,2.5,vW.y); vec3 col=forest*c.r+fld*c.g+blt*c.b+mix(rock,snd,sandy)*c.a+gr*grass;
  col=mix(col,rock*.9,smoothstep(.34,.62,steep+(n2.g-.5)*.22)*(1.-.75*canopy*c.r)); float wet=smoothstep(1.3,.25,vW.y); col=mix(col,mix(rock,snd,.35)*.55,wet*(1.-c.a*.6));
  col*=mix(1.,.72+.56*n3.g,near)*mix(1.,.62+.76*gr0,1.-smoothstep(8.,70.,dist))*(.9+.2*macro); diffuseColor.rgb=col; gRough=mix(.96,.42,wet); 
  float e=1.2; float amp=canopy*c.r; vec2 q=p/300.; float s=1./512.; float cx=texture2D(uNoise,q+vec2(s*1.5,0.)).b-texture2D(uNoise,q-vec2(s*1.5,0.)).b, cz=texture2D(uNoise,q+vec2(0.,s*1.5)).b-texture2D(uNoise,q-vec2(0.,s*1.5)).b; float fx=texture2D(uNoise,p/6.3+vec2(s*3.,0.)).g-n3.g, fz=texture2D(uNoise,p/6.3+vec2(0.,s*3.)).g-n3.g; float far=1./(1.+dist*dist*2.2e-8);
  gBump=vec3(-cx,0.,-cz)*2.6*amp*far+vec3(-fx,0.,-fz)*1.6*near; }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix)*gBump);');
    }) as THREE.MeshStandardMaterial;
    const idx: number[] = [], R = N + 3; for (let z = 0; z < R - 1; z++) for (let x = 0; x < R - 1; x++) { const a = z * R + x; idx.push(a, a + R, a + 1, a + 1, a + R, a + R + 1); }
    this.index = new THREE.BufferAttribute(new Uint16Array(idx), 1);
  }
  readonly canopyU = { value: 900 };
  private build(x0: number, z0: number, size: number) {
    const R = N + 3, st = size / N, near = this.E.touches(x0, z0, x0 + size, z0 + size) && st < 26, h = new Float32Array((R + 2) * (R + 2)); let hi = -99;
    const c = this.T.shore(x0 + size / 2, z0 + size / 2); if (c < -(size * 0.71 + 40) && c > -9000 && size < 1200) return null; // open water
    for (let j = 0; j < R + 2; j++) for (let i = 0; i < R + 2; i++) { const v = this.E.height(x0 + (i - 2) * st, z0 + (j - 2) * st, near); h[j * (R + 2) + i] = v; if (v > hi) hi = v; }
    if (hi < -2.5) return null;
    const p = new Float32Array(R * R * 3), n = new Float32Array(R * R * 3); const skirt = Math.max(1.5, st * 0.9);
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
      const k = (j * R + i) * 3, q = (j + 1) * (R + 2) + i + 1, edge = i === 0 || j === 0 || i === R - 1 || j === R - 1; const ci = Math.min(Math.max(i, 1), R - 2), cj = Math.min(Math.max(j, 1), R - 2), cq = (cj + 1) * (R + 2) + ci + 1;
      p[k] = (ci - 1) * st; p[k + 2] = (cj - 1) * st; p[k + 1] = edge ? h[cq] - skirt : h[q]; const nx = h[cq - 1] - h[cq + 1], nz = h[cq - R - 2] - h[cq + R + 2], ny = 2 * st, l = Math.hypot(nx, ny, nz); n[k] = nx / l; n[k + 1] = ny / l; n[k + 2] = nz / l;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(this.index); g.computeBoundingSphere(); g.boundingSphere!.radius += 10;
    const m = new THREE.Mesh(g, this.material); m.position.set(x0, 0, z0); m.receiveShadow = st < 9; m.matrixAutoUpdate = false; m.updateMatrix(); this.group.add(m); return m;
  }
  /** Refine around the camera. `budget` limits new chunks per call. */
  update(cam: THREE.Vector3, budget = 3) {
    this.frame++; const want: { k: string; x: number; z: number; s: number; d: number }[] = [], root = 49152, visible = new Set<string>();
    const have = (k: string) => { const c = this.chunks.get(k); if (c) c.used = this.frame; return !!c; }; // looked at is in use: a tile whose finer ones are drawn must stay, or its own parent is drawn in its place until it is built again
    const visit = (x: number, z: number, s: number, lvl: number): void => {
      const dx = Math.max(x - cam.x, 0, cam.x - x - s), dz = Math.max(z - cam.z, 0, cam.z - z - s), d = Math.hypot(dx, dz, cam.y * 0.5);
      if (s > 96 && d < s * this.detail) {
        const h = s / 2, kids: [number, number][] = [[x, z], [x + h, z], [x, z + h], [x + h, z + h]]; let ok = true;
        for (const [a, b] of kids) if (!have(`${h}:${a}:${b}`)) { ok = false; const ex = Math.max(a - cam.x, 0, cam.x - a - h), ez = Math.max(b - cam.z, 0, cam.z - b - h); want.push({ k: `${h}:${a}:${b}`, x: a, z: b, s: h, d: Math.hypot(ex, ez) / h - lvl * 0.01 }); }
        if (ok) { for (const [a, b] of kids) visit(a, b, h, lvl + 1); return; }
      }
      const k = `${s}:${x}:${z}`; if (!have(k)) want.push({ k, x, z, s, d: -99 }); visible.add(k);
    };
    visit(-24576, -24576, root, 0); want.sort((a, b) => a.d - b.d); const missing = want.length;
    for (const w of want.slice(0, budget)) if (!this.chunks.has(w.k)) this.chunks.set(w.k, { mesh: this.build(w.x, w.z, w.s), used: this.frame });
    for (const [k, c] of this.chunks) { const v = visible.has(k); if (c.mesh) c.mesh.visible = v; if (!v && this.frame - c.used > 900 && +k.split(':')[0] < 6000) { if (c.mesh) { this.group.remove(c.mesh); c.mesh.geometry.dispose(); } this.chunks.delete(k); } }
    this.pending = missing; return missing;
  }
}
