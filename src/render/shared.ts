/** Uniforms and shader chunks shared by every material: aerial perspective, cloud shadows, wind. */
import * as THREE from 'three';
export const shared = {
  uSkyLUT: { value: null as THREE.Texture | null }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) },
  uHaze: { value: new THREE.Vector4(1, 1, 1, 1) }, // rgb: extinction per metre, a: inverse scale height
  uTime: { value: 0 }, uWind: { value: new THREE.Vector2(1, 0.3) }, uNoise: { value: null as THREE.Texture | null }, uCloudShadow: { value: 0.5 }, uCloudOff: { value: new THREE.Vector2() }, uCloudCover: { value: 0.4 }, uNight: { value: 0 },
  uEye: { value: new THREE.Vector3() }, // the camera, also while shadows are drawn from the sun
  uClose: { value: null as THREE.DepthTexture | null }, uCloseM: { value: new THREE.Matrix4() }, uCloseOn: { value: 0 }, // the rider's own shadow, see close-shadow.ts
  uFar: { value: null as THREE.DepthTexture | null }, uFarM: { value: new THREE.Matrix4() }, uFarOn: { value: 0 }, // bridges' shade in the distance, see far-shadow.ts
};
export type Shared = typeof shared;

/** Sky lookup: azimuth across, elevation up with extra resolution at the horizon. */
export const SKY_GLSL = /* glsl */ `
#ifndef SKY_LUT_DEFINED
#define SKY_LUT_DEFINED
uniform sampler2D uSkyLUT; uniform vec4 uHaze; uniform vec3 uSunDir; uniform vec3 uSunColor;
vec2 skyUV(vec3 d){ float e = asin(clamp(d.y,-1.,1.))/1.5707963; return vec2(atan(d.z,d.x)*.15915494+.5, .5+.5*sign(e)*sqrt(abs(e))); }
vec3 skyLUT(vec3 d){ return textureLod(uSkyLUT, skyUV(d), 0.).rgb; }
vec3 aerial(vec3 col, vec3 rel, float camY){
  float dist = length(rel); vec3 dir = rel/max(dist,1e-3); float y1 = camY+rel.y, k = uHaze.a, dy = rel.y*k;
  float od = dist*exp(-max(camY,0.)*k)*(abs(dy)>1e-3 ? (1.-exp(-dy))/dy : 1.); od = max(od,0.);
  vec3 T = exp(-uHaze.rgb*od); vec3 d2 = normalize(vec3(dir.x, max(dir.y,0.)*.6+.035, dir.z));
  vec3 L = skyLUT(d2); float mu = max(dot(dir,uSunDir),0.); L += uSunColor*.018*pow(mu,8.);
  return col*T + L*(1.-T);
}
#endif
`;
export const NOISE_GLSL = /* glsl */ `
#ifndef CLOUD_SH_DEFINED
#define CLOUD_SH_DEFINED
uniform sampler2D uNoise; uniform float uCloudShadow; uniform vec2 uCloudOff; uniform float uCloudCover;
float cloudShadowAt(vec3 wp){ vec2 p = (wp.xz + uSunDir.xz/max(uSunDir.y,.12)*(1300.-wp.y) + uCloudOff)/9000.; float n = textureLod(uNoise,p,3.5).r+texture2D(uNoise,p*3.7).g*.06; return 1.-uCloudShadow*smoothstep(1.-uCloudCover+.02,1.-uCloudCover+.16,n); }
#endif
`;
/** Rider's shadow at a camera-relative point. Its edge softens with distance as the sun's disc makes it (half a degree across). */
const CLOSE_GLSL = /* glsl */ `
uniform sampler2DShadow uClose; uniform mat4 uCloseM; uniform float uCloseOn;
float closeShadow(vec3 rel, vec3 n){
  if(uCloseOn<.5) return 1.; vec3 p=(uCloseM*vec4(rel+n*.008,1.)).xyz; if(p.x<=0.||p.x>=1.||p.y<=0.||p.y>=1.||p.z<=0.) return 1.;
  float r=.0022+.0045*max(p.z-.5,0.), z=min(p.z-.002,.9999), a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853, s=0.;
  for(int i=0;i<12;i++){ float q=sqrt((float(i)+.5)/12.)*r, t=float(i)*2.3999632+a; s+=texture(uClose,vec3(p.xy+vec2(cos(t),sin(t))*q,z)); }
  return mix(s/12.,1.,smoothstep(12.,30.,p.z));
}
/** How far out in the sun's shadow map a point is: 0 well inside, 1 beyond its edge, where the distant shade takes over. */
float shadowEdge(vec4 c){ vec2 e=abs(c.xy/c.w-.5)*2.; return smoothstep(.72,.98,max(e.x,e.y)); }
uniform sampler2DShadow uFar; uniform mat4 uFarM; uniform float uFarOn;
float farShadow(vec3 rel, vec3 n, float w){
  if(uFarOn*w<.01) return 1.; vec3 p=(uFarM*vec4(rel+n*.35,1.)).xyz; vec2 q=abs(p.xy-.5)*2.; float m=max(q.x,q.y); if(m>=1.||p.z<=0.||p.z>=1.) return 1.;
  float z=p.z-.0007, r=1./float(textureSize(uFar,0).x), s=0.; for(int i=0;i<4;i++) s+=texture(uFar,vec3(p.xy+(vec2(float(i&1),float(i>>1))-.5)*r,z)); return mix(1.,s*.25,w*(1.-smoothstep(.85,1.,m)));
}`;
let installed = false;
export function installChunks() {
  if (installed) return; installed = true; const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vRel;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vRel = transpose(mat3(viewMatrix))*mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vRel;\n uniform float uNight;\n ${SKY_GLSL}\n ${NOISE_GLSL}\n ${CLOSE_GLSL}\n#endif`;
  C.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = aerial(gl_FragColor.rgb, vRel, cameraPosition.y);\n#endif';
  const own = /directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \].*?vDirectionalShadowCoord\[ i \] \)) : 1\.0;/; if (!own.test(C.lights_fragment_begin)) throw new Error('three.js changed how it shades'); // the near map fades out at its edge instead of ending
  C.lights_fragment_begin = C.lights_fragment_begin.replace(own, '\n#ifdef USE_FOG\n directLight.color *= mix($1 : 1.0, 1.0, shadowEdge(vDirectionalShadowCoord[ i ]))*farShadow(vRel,transpose(mat3(viewMatrix))*geometryNormal,shadowEdge(vDirectionalShadowCoord[ i ]));\n#else\n directLight.color *= $1 : 1.0;\n#endif\n')
    .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#ifdef USE_FOG\n directLight.color *= cloudShadowAt(vRel+cameraPosition)*closeShadow(vRel,transpose(mat3(viewMatrix))*geometryNormal);\n#endif');
  // every built-in material picks the shared uniforms up without further ceremony
  THREE.Material.prototype.onBeforeCompile = function (s) { Object.assign(s.uniforms, shared); };
}
/** Attach the shared uniforms and run extra edits on a built-in material. */
export function patch(m: THREE.Material, key: string, fn: (s: THREE.WebGLProgramParametersWithUniforms) => void) { m.onBeforeCompile = (s) => { Object.assign(s.uniforms, shared); fn(s); }; m.customProgramCacheKey = () => key; return m; }

/** Tiling noise. r: billow fbm, g: fine fbm, b: cells (tree crowns), a: white-ish grain. */
export function makeNoise(size = 512) {
  const d = new Uint8Array(size * size * 4), grid = (n: number, seed: number) => { const g = new Float32Array(n * n); let s = seed; for (let i = 0; i < g.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; g[i] = s / 4294967296; } return g; };
  const layer = (n: number, seed: number) => { const g = grid(n, seed); return (x: number, y: number) => { const u = (x / size) * n, v = (y / size) * n, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, sa = a * a * (3 - 2 * a), sb = b * b * (3 - 2 * b), q = (p: number, r: number) => g[(r % n) * n + (p % n)]; return (q(i, j) * (1 - sa) + q(i + 1, j) * sa) * (1 - sb) + (q(i, j + 1) * (1 - sa) + q(i + 1, j + 1) * sa) * sb; }; };
  const fbm = (n0: number, o: number, seed: number) => { const l = Array.from({ length: o }, (_, i) => layer(Math.min(size, n0 << i), seed + i * 77)); let w = 0; const ws = l.map((_, i) => { const a = 0.55 ** i; w += a; return a; }); return (x: number, y: number) => { let s = 0; for (let i = 0; i < o; i++) s += ws[i] * l[i](x, y); return s / w; }; };
  const A = fbm(4, 7, 11), B = fbm(16, 6, 901), W = layer(size, 5), cn = 32, cx = grid(cn, 77), cy = grid(cn, 991), ch = grid(cn, 313), cs = size / cn;
  let lo = 1, hi = 0; const a = new Float32Array(size * size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const v = A(x, y); a[y * size + x] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = (y * size + x) * 4, gx = Math.floor(x / cs), gy = Math.floor(y / cs); let m = 9, id = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = ((gy + q + cn) % cn) * cn + ((gx + p + cn) % cn), dx = gx + p + cx[c] - x / cs, dy = gy + q + cy[c] - y / cs, e = dx * dx + dy * dy; if (e < m) { m = e; id = ch[c]; } }
    d[k] = 255 * ((a[k / 4] - lo) / (hi - lo)); d[k + 1] = 255 * Math.min(1, Math.max(0, (B(x, y) - 0.5) * 1.7 + 0.5)); d[k + 2] = 255 * Math.max(0, 1 - Math.sqrt(m) * 1.05) * (0.7 + 0.3 * id); d[k + 3] = 255 * W(x, y);
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
