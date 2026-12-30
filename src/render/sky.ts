/** Physically-based sky: single scattering + multiple-scattering approximation into a lookup table, and
 *  raymarched cumulus baked progressively into a dome map so they cost almost nothing per frame. */
import * as THREE from 'three';
import { shared, SKY_GLSL } from './shared';
import { clamp, lerp, mulberry, smoothstep } from '../core/math';
import type { Weather } from '../core/save';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }';
const SCATTER = /* glsl */ `
precision highp float; varying vec2 vUv; uniform vec3 uSun; uniform float uTurb; uniform float uNightK;
const float RE=6371e3, RA=6451e3; const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6); const vec3 BO=vec3(.65e-6,1.88e-6,.085e-6);
float ray(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; return h<0. ? -1. : -b+sqrt(h); }
vec2 dens(float h){ return vec2(exp(-h/8000.), exp(-h/1200.)); }
vec3 ext(vec3 od, float bm){ return exp(-(BR*od.x + bm*1.11*od.y + BO*od.z)); }
vec3 od(vec3 p, vec3 d, float t){ vec3 s=vec3(0.); float dt=t/7.; for(int i=0;i<7;i++){ float h=length(p+d*(float(i)+.5)*dt)-RE; vec2 q=dens(h); s+=vec3(q, max(0.,1.-abs(h-25e3)/15e3))*dt; } return s; }
void main(){
  float e=(vUv.y-.5)*2.; e=sign(e)*e*e*1.5707963; float a=(vUv.x-.5)*6.2831853; vec3 d=vec3(cos(e)*cos(a),sin(max(e,-.02)),cos(e)*sin(a)); d=normalize(d);
  vec3 o=vec3(0.,RE+30.,0.); float t=ray(o,d,RA); float g=-1.; { float b=dot(o,d), c=dot(o,o)-RE*RE, h=b*b-c; if(h>0.&&-b-sqrt(h)>0.) g=-b-sqrt(h); } if(g>0.) t=max(g,25e3);
  float bm=uTurb*4.2e-6, mu=dot(d,uSun); float pr=.0596831*(1.+mu*mu); const float G=.78; float pm=.1193662*(1.-G*G)*(1.+mu*mu)/((2.+G*G)*pow(1.+G*G-2.*G*mu,1.5));
  vec3 L=vec3(0.), M=vec3(0.), acc=vec3(0.); float prev=0.;
  for(int i=0;i<28;i++){ float x=(float(i)+1.)/28.; float ti=t*x*x; float dt=ti-prev; vec3 p=o+d*(prev+dt*.5); prev=ti; float h=length(p)-RE; vec2 q=dens(h)*dt; acc+=vec3(q,max(0.,1.-abs(h-25e3)/15e3)*dt); float tl=ray(p,uSun,RA); vec3 up=normalize(p); float sh=smoothstep(-.10,.02,dot(up,uSun)+.0*h); vec3 T=ext(acc+od(p,uSun,tl),bm)*sh; L+=T*(BR*q.x*pr + bm*q.y*pm); M+=ext(acc,bm)*(BR*q.x+bm*q.y); }
  float day=smoothstep(-.12,.25,uSun.y); vec3 amb=mix(vec3(.004,.007,.016),vec3(.036,.050,.070),day)*day; 
  vec3 c=L*20.+M*amb*8.5; c+=vec3(.0042,.0078,.0165)*uNightK*(.6+.4*smoothstep(0.,.5,1.-d.y));
  if(d.y<0.) c*=mix(1.,.55,smoothstep(0.,-.3,d.y));
  gl_FragColor=vec4(max(c,0.),1.); }`;
const CLOUDS = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D uNoise; uniform highp sampler3D uBillow; ${SKY_GLSL} uniform vec2 uOff; uniform float uCover; uniform float uT; uniform float uHigh; uniform vec3 uAmb;
const float H0=1250., H1=2350.;
float cov(vec3 p){ vec2 q=(p.xz+uOff)/9000.; return textureLod(uNoise,q,3.5).r-(1.-uCover)+.02; }
// Flat base, domed top (height falls off as the square), then rounded lobes bitten out by inverted Worley noise.
float body(float c,float h){ return c*5.2*smoothstep(0.,.07,h)-h*h*1.25; }
float shape(vec3 p, bool fine){ float c=cov(p); if(c<=0.) return 0.; float h=clamp((p.y-H0)/(H1-H0),0.,1.); float d=body(c,h); if(d<=0.) return 0.;
  vec3 r=vec3(p.x+uOff.x,p.y,p.z+uOff.y)/3100.; float w=textureLod(uBillow,r,0.).r; d-=(1.-w)*.62; if(fine){ vec2 k=textureLod(uBillow,r*2.9+.31,0.).rg; d-=(1.-k.x)*.40+(1.-k.y)*.16; d+=.10; } return clamp(d*3.2,0.,1.); }
float hg(float m,float g){ return .0795775*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5); }
void main(){
  float v=vUv.y; float e=v*v*1.5707963; float a=(vUv.x-.5)*6.2831853; vec3 d=vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a));
  vec4 o=vec4(0.,0.,0.,1.); float mu=dot(d,uSunDir);
  // cirrus
  vec2 cq=(d.xz/max(d.y,.05)*7000.+uOff*1.6)/52000.; float ci=textureLod(uNoise,vec2(cq.x*1.1,cq.y*3.4),0.).r*.6+textureLod(uNoise,vec2(cq.x*3.,cq.y*9.),0.).g*.4; ci=smoothstep(.52,.86,ci)*uHigh*smoothstep(.03,.2,d.y); vec3 cl=uSunColor*(.10+.5*hg(mu,.6))+uAmb*.9;
  if(d.y>.012){
    float R=6371e3; float t0=(sqrt(R*R*d.y*d.y+2.*R*H0+H0*H0)-R*d.y), t1=(sqrt(R*R*d.y*d.y+2.*R*H1+H1*H1)-R*d.y); t1=min(t1,t0+9000.); 
    float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float dt=(t1-t0)/float(STEPS); float t=t0+dt*jit; float T=1.; vec3 L=vec3(0.); float ph=mix(hg(mu,.62),hg(mu,-.18),.42); float depth=0.,wsum=0.;
    for(int i=0;i<STEPS;i++){ vec3 p=d*t; p.y=length(vec3(p.x,p.y+R,p.z))-R; if(cov(p)<=0.){ t+=dt; continue; } float k=shape(p,true);
      if(k>.004){ float s=0.; for(int j=1;j<=5;j++){ float q=float(j); s+=shape(p+uSunDir*q*q*26.,j<3)*q*52.; } float h=clamp((p.y-H0)/(H1-H0),0.,1.);
        float bl=exp(-s*.0125)+.42*exp(-s*.0032); float pw=1.-exp(-k*4.5); vec3 S=uSunColor*(bl*ph*2.9*mix(1.,pw,.45))+uAmb*(.42+.78*h); float ex=k*.019*dt; float tr=exp(-ex); L+=T*(1.-tr)*S; float w=T*(1.-tr); depth+=t*w; wsum+=w; T*=tr; if(T<.01) break; }
      t+=dt; }
    if(wsum>0.){ vec3 A=vec3(1.)-exp(-uHaze.rgb*(depth/wsum)*.30); L=L*(1.-A)+skyLUT(normalize(vec3(d.x,max(d.y,.04),d.z)))*A*wsum; }
    float f=smoothstep(.012,.05,d.y); o=vec4(L*f, mix(1.,T,f)); }
  o.rgb+=cl*ci*.55*o.a; o.a*=1.-ci*.42;
  gl_FragColor=o; }`;
const DOME_FS = /* glsl */ `
varying vec3 vDir; uniform sampler2D uC0, uC1; uniform float uMix; uniform float uTime; uniform float uStars; uniform vec3 uMoon; ${SKY_GLSL}
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
void main(){ vec3 d=normalize(vDir); vec3 c=skyLUT(d);
  if(uStars>.01&&d.y>0.){ vec3 q=d*210.; vec3 i=floor(q); float r=h31(i); vec3 f=fract(q)-.5; float s=smoothstep(.988,1.,r)*smoothstep(.28,.0,length(f)); c+=s*uStars*vec3(.8,.9,1.)*(.10+.30*h31(i+7.))*(.8+.2*sin(uTime*2.+r*900.))*smoothstep(0.,.2,d.y); float m=dot(d,uMoon); c+=vec3(1.,.96,.88)*smoothstep(.99994,.99996,m)*.9*uStars+vec3(.2,.25,.35)*.05*pow(max(m,0.),900.)*uStars; }
  float mu=dot(d,uSunDir); c+=uSunColor*(smoothstep(.999955,.99998,mu)*90.+ .22*pow(max(mu,0.),2600.))*smoothstep(-.012,.004,d.y);
  float e=asin(clamp(d.y,0.,1.))/1.5707963; vec2 u=vec2(atan(d.z,d.x)*.15915494+.5,sqrt(e)); vec2 tx=.65/vec2(textureSize(uC0,0)); vec4 k=vec4(0.); for(int i=0;i<4;i++){ vec2 q=u+vec2(i<2?-tx.x:tx.x,(i==0||i==2)?-tx.y:tx.y); k+=mix(textureLod(uC0,q,0.),textureLod(uC1,q,0.),uMix)*.25; } if(d.y>0.) c=c*k.a+k.rgb; gl_FragColor=vec4(c,1.); }`;
export const CLOUDMAP_GLSL = /* glsl */ `uniform sampler2D uC0,uC1; uniform float uMix; vec4 cloudMap(vec3 d){ float e=asin(clamp(d.y,0.,1.))/1.5707963; vec2 u=vec2(atan(d.z,d.x)*.15915494+.5,sqrt(e)); return mix(textureLod(uC0,u,0.),textureLod(uC1,u,0.),uMix); }`;

/** Tiling 3D inverted Worley noise (two octave bands), the lobes of a cumulus. */
export function makeBillow(n = 64) {
  const band = (cells: number, seed: number) => { const rnd = mulberry(seed), f = Float32Array.from({ length: cells ** 3 * 3 }, () => rnd()); return (x: number, y: number, z: number) => { const a = (x / n) * cells, b = (y / n) * cells, c = (z / n) * cells, i = Math.floor(a), j = Math.floor(b), k = Math.floor(c); let m = 9; for (let r = -1; r <= 1; r++) for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const o = (((k + r + cells) % cells) * cells * cells + ((j + q + cells) % cells) * cells + ((i + p + cells) % cells)) * 3, dx = i + p + f[o] - a, dy = j + q + f[o + 1] - b, dz = k + r + f[o + 2] - c, e = dx * dx + dy * dy + dz * dz; if (e < m) m = e; } return Math.max(0, 1 - m * 1.15); }; };
  const A = band(6, 3), B = band(12, 9), d = new Uint8Array(n * n * n * 2); let o = 0; for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const b = B(x, y, z); d[o++] = 255 * (A(x, y, z) * 0.72 + b * 0.28); d[o++] = 255 * b; }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RGFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
export class Sky {
  readonly dome: THREE.Mesh; readonly sun = new THREE.DirectionalLight(0xffffff, 1); readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); exposure = 1; hour = 9; weather: Weather = 'clear';
  readonly cloudU = { uC0: { value: null as THREE.Texture | null }, uC1: { value: null as THREE.Texture | null }, uMix: { value: 0 } };
  private lut: THREE.WebGLRenderTarget; private cl: THREE.WebGLRenderTarget[]; private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad: THREE.Mesh; private qs = new THREE.Scene(); private lutM: THREE.ShaderMaterial; private clM: THREE.ShaderMaterial;
  private tiles: number; private tile = 0; private front = 0; private lastLut = -99; private pmrem: THREE.PMREMGenerator; private envRT: THREE.WebGLRenderTarget | null = null; private lastEnv = -99; private envScene = new THREE.Scene(); private cover = 0.4; private haze = 1; private ready = false; private amb = new THREE.Vector3();
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene, q: { cloudW: number; cloudSteps: number; cloudTiles: number }) {
    const rt = (w: number, h: number) => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.texture.wrapS = THREE.RepeatWrapping; return t; };
    this.lut = rt(256, 256); this.cl = [0, 1, 2].map(() => rt(q.cloudW, q.cloudW / 4)); this.tiles = q.cloudTiles; shared.uSkyLUT.value = this.lut.texture;
    this.lutM = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: SCATTER, uniforms: { uSun: shared.uSunDir, uTurb: { value: 1 }, uNightK: shared.uNight }, depthTest: false, depthWrite: false });
    this.clM = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: CLOUDS, defines: { STEPS: q.cloudSteps }, uniforms: { ...shared, uOff: { value: new THREE.Vector2() }, uCover: { value: 0.4 }, uT: { value: 0 }, uHigh: { value: 0.6 }, uBillow: { value: makeBillow() }, uAmb: { value: this.amb } }, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.lutM); this.quad.frustumCulled = false; this.qs.add(this.quad);
    const dm = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { ...shared, ...this.cloudU, uStars: shared.uNight, uMoon: { value: new THREE.Vector3(-0.42, 0.46, 0.55).normalize() } }, vertexShader: 'varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; gl_Position.z=p.w*.999999; }', fragmentShader: DOME_FS });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), dm); this.dome.frustumCulled = false; this.dome.renderOrder = 10; scene.add(this.dome, this.sun, this.sun.target, this.hemi);
    const ed = new THREE.Mesh(this.dome.geometry, dm); ed.frustumCulled = false; this.envScene.add(ed); this.pmrem = new THREE.PMREMGenerator(r);
  }
  private pass(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget, tile = -1) { const r = this.r, p = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; if (tile >= 0) { const w = Math.ceil(t.width / this.tiles); t.scissorTest = true; t.scissor.set(tile * w, 0, w, t.height); } else t.scissorTest = false; this.quad.material = m; r.setRenderTarget(t); r.render(this.qs, this.cam); r.setRenderTarget(p); r.autoClear = ac; }
  /** Sun position for early April at 34.2 N. */
  static sunAt(hour: number, out: THREE.Vector3) { const lat = 0.597, dec = 0.105, H = ((hour - 12.1) / 12) * Math.PI, y = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H), east = -Math.cos(dec) * Math.sin(H), north = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H); return out.set(east, y, -north).normalize(); }
  setWeather(w: Weather) { this.weather = w; }
  update(dt: number, hour: number, time: number, force = false) {
    this.hour = hour; const S = shared, sd = Sky.sunAt(hour, S.uSunDir.value), y = sd.y;
    const tc = { clear: 0.4, haze: 0.34, cloudy: 0.6 }[this.weather], th = { clear: 0.62, haze: 2.1, cloudy: 1.15 }[this.weather], k = force ? 1 : 1 - Math.exp(-dt * 0.4); this.cover = lerp(this.cover, tc, k); this.haze = lerp(this.haze, th, k);
    const day = smoothstep(-0.15, 0.13, y), night = 1 - smoothstep(-0.16, -0.02, y); S.uNight.value = night;
    // transmittance towards the sun gives the light its colour
    const am = 1 / (Math.max(y, 0) + 0.15 * Math.pow(93.9 - Math.min(90, 90 - (Math.asin(clamp(y, -0.02, 1)) * 180) / Math.PI), -1.253)), tb = 0.05 + 0.06 * this.haze, T = [0.045, 0.108, 0.26].map((b, i) => Math.exp(-(b + tb * [0.8, 1, 1.25][i]) * am)), fade = smoothstep(-0.035, 0.05, y);
    S.uSunColor.value.setRGB(T[0] * 20 * fade, T[1] * 20 * fade, T[2] * 20 * fade);
    const b = 1.9e-5 * this.haze; S.uHaze.value.set(b * 0.72 + 3.5e-6, b * 0.92 + 9.5e-6, b * 1.06 + 2.3e-5, 1 / 1500); S.uCloudCover.value = this.cover; S.uCloudShadow.value = 0.62 * fade * smoothstep(0.02, 0.2, y); S.uTime.value = time; S.uCloudOff.value.set(-time * 7, -time * 2.4);
    this.lutM.uniforms.uTurb.value = 0.6 + this.haze * 1.5;
    if (force || Math.abs(hour - this.lastLut) > 0.012) { this.pass(this.lutM, this.lut); this.lastLut = hour; }
    const moon = night * 0.24; this.sun.color.setRGB(T[0] * fade + 0.55 * moon, T[1] * fade + 0.72 * moon, T[2] * fade + moon); this.sun.intensity = 4.6; if (night > 0.6) this.sunDirForLight.set(-0.42, 0.46, 0.55).normalize(); else this.sunDirForLight.copy(sd).setY(Math.max(sd.y, 0.03)).normalize();
    const h = lerp(0.020, 0.40, day); this.hemi.color.setRGB(h * 0.92, h * 1.0, h * 1.14); this.hemi.groundColor.setRGB(h * 0.42, h * 0.4, h * 0.34); this.hemi.intensity = 0.55;
    this.amb.set(0.14, 0.18, 0.25).multiplyScalar(day * 4.2).addScalar(0.010).add(new THREE.Vector3(T[0], T[1], T[2]).multiplyScalar(0.55 * fade));
    this.exposure = lerp(lerp(4.6, 1.4, smoothstep(-0.12, 0.13, y)), 0.84, smoothstep(0.12, 0.5, y));
    const u = this.clM.uniforms;
    if (this.tile === 0 || force) { (u.uOff.value as THREE.Vector2).copy(S.uCloudOff.value); u.uCover.value = this.cover; u.uT.value = time; u.uHigh.value = { clear: 0.75, haze: 0.4, cloudy: 0.8 }[this.weather]; }
    if (!this.ready || force) { for (const t of this.cl) this.pass(this.clM, t); this.ready = true; this.tile = 0; this.cloudU.uC0.value = this.cl[this.front].texture; this.cloudU.uC1.value = this.cl[(this.front + 1) % 3].texture; }
    else { this.pass(this.clM, this.cl[(this.front + 2) % 3], this.tile); this.tile++; this.cloudU.uMix.value = this.tile / this.tiles; if (this.tile >= this.tiles) { this.tile = 0; this.front = (this.front + 1) % 3; this.cloudU.uC0.value = this.cl[this.front].texture; this.cloudU.uC1.value = this.cl[(this.front + 1) % 3].texture; this.cloudU.uMix.value = 0; } }
    if (force || Math.abs(hour - this.lastEnv) > 0.12) { this.lastEnv = hour; const old = this.envRT; this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 100, { size: 128 }); this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = 0.62; old?.dispose(); }
  }
  readonly sunDirForLight = new THREE.Vector3(0, 1, 0);
}
