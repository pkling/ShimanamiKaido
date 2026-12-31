import * as THREE from 'three';
import type { Earthworks, Scenery } from '../core/geo';
import { hash2 } from '../core/math';
import { DIM, footprint, HIDDEN, kindOf, stand, TYPES } from '../core/plots';
import { Batch, block, type Assets } from './assets';
import { patch } from './shared';
/** Boards, corrugated sheet and roof tiles, drawn in the shader so that large walls are never bare. */
function dress(name: string, m: THREE.Material, kind: string) {
  const sheet = name === 'tin' || name === 'metal', roof = name === 'kawara', wall = ['plaster', 'plaster2', 'white', 'conc'].includes(name); if (!sheet && !roof && !wall) return m;
  return patch(m.clone(), `wall ${sheet ? 'sheet' : roof ? 'roof' : 'board'} ${kind === 'e'}`, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBp, vBn, vBo, vBs;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vBs=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vBo=position*vBs; vBp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz; vBn=normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBp, vBn, vBo, vBs; float gRib;\nfloat ruled(float x,float w){ float f=max(fwidth(x),1e-4), d=abs(fract(x)-.5); return smoothstep(.5-w-f,.5-w+f,d)*clamp(1.-f*1.6,0.,1.); }')
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
      { bool side=abs(vBn.x)>abs(vBn.z); float u=side?vBo.z:vBo.x, y=vBo.y, up=1.-smoothstep(.25,.6,abs(vBn.y)); vec4 n=texture2D(uNoise,vBp.xz/37.+vBp.y/53.), q=texture2D(uNoise,vec2(u*.31,y*.035)+vBp.xz*1e-3); gRib=0.; vec3 k=diffuseColor.rgb;
        ${sheet ? 'float f=clamp(1.-fwidth(u/.2)*1.7,0.,1.); gRib=cos(u*31.416)*f; k*=1.+.09*sin(u*31.416)*f; k*=1.-.30*up*ruled(y/2.4,.012); k=mix(k,k*vec3(.78,.66,.56),up*smoothstep(.60,.82,q.r)*.55);' : ''}
        ${roof ? 'float sl=side?vBo.x:vBo.z, f=clamp(1.-fwidth(u/.28)*1.7,0.,1.); gRib=cos(u*22.44)*f*(1.-up); k*=1.-(1.-up)*(.34*ruled(sl/.26,.08)+.10*f*(1.-sin(u*22.44)));' : ''}
        ${wall ? 'k*=1.-up*(.16*ruled(y/.46,.03)+.12*ruled(u/3.03,.006)); k*=1.-up*.16*smoothstep(.45,.8,q.r);' : ''}
        k*=1.-up*.22*smoothstep(.9,.0,y+(n.g-.5)*1.2); k*=.93+.14*n.r;
        ${kind === 'e' && name === 'tin' ? `// high windows on the sides that have none in the model
        if(vBn.z<.5&&up>.9){ float len=side?vBs.z*7.5:vBs.x*13., c=fract(u/3.6), top=vBs.y*5.55, in1=step(.12,c)*step(c,.88)*step(top-1.,y)*step(y,top)*step(abs(u),len-1.2), fr=max(ruled(c*3.95/1.0+.5,.05),max(step(top-.07,y),step(y,top-.93))); k=mix(k,mix(vec3(.05,.075,.09)*(1.+n.g),vec3(.42,.44,.44),clamp(fr,0.,1.)),in1); gRib*=1.-in1; }` : ''}
        diffuseColor.rgb=k; }`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(gRib!=0.) normal=normalize(normal+(viewMatrix*vec4(normalize(cross(inverseTransformDirection(normal,viewMatrix),vec3(0.,1.,.001))+1e-5),0.)).xyz*gRib*.28);');
  });
}
/** Footings are drawn this far, m. Beyond it they are smaller than a pixel. */
const FOOTINGS = 1500;
/** Every mapped footprint near the route, dressed as a plausible Japanese building of that size. */
export class Buildings {
  readonly group = new THREE.Group(); private near: Batch[]; private far: Batch[]; private footing: Batch; private y: Float32Array; private foot: Float32Array; private kind: Uint8Array; private grid = new Map<number, number[]>(); private last = new THREE.Vector3(1e9, 0, 0);
  constructor(A: Assets, private S: Scenery, private E: Earthworks, private q: { near: number; far: number }) {
    this.y = new Float32Array(S.n).fill(NaN); this.foot = new Float32Array(S.n); this.kind = new Uint8Array(S.n); for (let i = 0; i < S.n; i++) { this.kind[i] = kindOf(S, i); const k = Math.floor(S.bx[i] / 512) * 4096 + Math.floor(S.bz[i] / 512); const g = this.grid.get(k); if (g) g.push(i); else this.grid.set(k, [i]); }
    this.near = TYPES.map((t) => new Batch(A.parts('houses', `house_${t}`).map((p) => ({ geo: p.geo, mat: dress(p.mat.name, p.mat, t) })), 700, this.group, { cast: true, color: true })); this.far = TYPES.map((t) => new Batch(A.parts('houses', `far_${t}`), t === 'd' ? 3000 : 14000, this.group, { color: true, receive: false }));
    const conc = A.parts('houses', 'house_b').find((p) => p.mat.name === 'conc')!.mat; this.footing = new Batch([{ geo: block(1, 1, 1).translate(0, 0.5, 0), mat: dress('conc', conc, 'footing') }], 8000, this.group, { cast: true, color: true });
  }
  update(c: THREE.Vector3) {
    if (c.distanceTo(this.last) < 40) return; this.last.copy(c); for (const b of [...this.near, ...this.far, this.footing]) b.reset(); const S = this.S, { near, far } = this.q, R = Math.ceil(far / 512), cx = Math.floor(c.x / 512), cz = Math.floor(c.z / 512);
    for (let r = 0; r <= R; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b += Math.abs(a) === r ? 1 : 2 * r || 1) for (const i of this.grid.get((cx + a) * 4096 + cz + b) ?? []) {
      const d = Math.hypot(S.bx[i] - c.x, S.bz[i] - c.z); if (d > far || S.type[i] === HIDDEN) continue; if (d > 2600 && S.bw[i] * S.bd[i] < 110 && hash2(i, 5) > 0.55) continue; const k = this.kind[i], D = DIM[TYPES[k]]; let rot = (S.rot[i] / 255) * Math.PI; if (hash2(i, 9) > 0.5) rot += Math.PI;
      if (Number.isNaN(this.y[i])) { const g = stand(S, i, this.E); this.y[i] = g.floor; this.foot[i] = g.foot; } const y = this.y[i];
      const [bw, bd] = footprint(S, i, k), sx = bw / D[0], sz = bd / D[1], sy = Math.max(S.bh[i] / 4, 2.4) / D[2], h = hash2(i, 31), t = 0.80 + h * 0.3, w = (hash2(i, 77) - 0.5) * 0.10; (d < near ? this.near : this.far)[k].add(S.bx[i], y, S.bz[i], rot, sx, sy, sz, t + w, t, t - w);
      if (d < FOOTINGS) this.footing.add(S.bx[i], this.foot[i], S.bz[i], rot, bw + 0.12, y + 0.06 - this.foot[i], bd + 0.12, t * 0.74, t * 0.73, t * 0.7); // on a slope it shows as the low retaining wall that houses there stand on
    }
    for (const b of [...this.near, ...this.far, this.footing]) b.commit();
  }
}
