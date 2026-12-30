/** The Inland Sea: sky, cloud and island reflections, depth-tinted shallows, shoreline foam, tidal streaks. */
import * as THREE from 'three';
import type { Terrain } from '../core/geo';
import { shared, SKY_GLSL, NOISE_GLSL } from './shared';
import { CLOUDMAP_GLSL, type Sky } from './sky';
export class Water {
  readonly mesh: THREE.Mesh; readonly material: THREE.ShaderMaterial;
  constructor(T: Terrain, height: THREE.Texture, coast: THREE.Texture, sky: Sky, marchSteps: number) {
    const g = new THREE.RingGeometry(0.5, 60000, 96, 40); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)), k = Math.pow(r / 60000, 2.6) * 60000 / Math.max(r, 1e-3); p.setXYZ(i, p.getX(i) * k, 0, p.getZ(i) * k); }
    this.material = new THREE.ShaderMaterial({ defines: { MARCH: marchSteps }, uniforms: { ...shared, ...sky.cloudU, uH: { value: height }, uCoast: { value: coast }, uBounds: { value: new THREE.Vector4(T.W, T.N, T.cw * T.GC, T.ch * T.GC) } },
      vertexShader: 'varying vec3 vRel; varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vRel=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */ `precision highp float; varying vec3 vRel; varying vec3 vP; uniform float uTime, uNight; uniform vec2 uWind; uniform sampler2D uH, uCoast; uniform vec4 uBounds; ${SKY_GLSL} ${NOISE_GLSL} ${CLOUDMAP_GLSL}
vec2 buv(vec2 p){ return (p-uBounds.xy)/uBounds.zw; }
float shoreD(vec2 p){ vec2 u=buv(p); if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))) return -900.; float q=(texture2D(uCoast,u).r*255.-128.)/127.; float m=min(abs(q),.995); return sign(q)*100.*m/(1.-m); }
vec2 slope(vec2 p,float s,vec2 v){ vec2 u=p/s+v*uTime; const float e=1./512.; float a=texture2D(uNoise,u,1.7).g; return 1.5*vec2(texture2D(uNoise,u+vec2(e*4.,0.),1.7).g-a, texture2D(uNoise,u+vec2(0.,e*4.),1.7).g-a); }
void main(){
  float dist=length(vRel); vec3 V=-vRel/dist; vec2 p=vP.xz; float sd=shoreD(p); float depth=max(0.,.4-sd*.085);
  // tidal race around the Kurushima strait
  float kr=smoothstep(2600.,500.,distance(p,vec2(-9300.,12050.))); vec2 fl=vec2(.42,-.9); vec2 warp=(texture2D(uNoise,p/900.+uTime*.0012).rg-.5)*kr*120.; vec2 pw=p+warp;
  float f1=1./(1.+pow(dist/55.,1.6)), f2=1./(1.+pow(dist/420.,1.4)), f3=1./(1.+pow(dist/3000.,1.2));
  vec2 n=slope(pw,13.,vec2(.021,.012))*f1*.55+slope(pw*1.03,31.,vec2(-.012,.015))*f1*.9+slope(pw,120.,vec2(.0052,-.0036))*f2*1.15+slope(pw,460.,vec2(-.0016,.0021))*f3*1.1;
  float gust=.55+.9*texture2D(uNoise,p/2600.+uTime*.0011).r; n*=gust*(1.+kr*1.3); 
  vec3 N=normalize(vec3(-n.x*1.55,1.,-n.y*1.55)); float nv=max(dot(N,V),.02); float F=.02+.98*pow(1.-nv,5.)/(1.+2.2*pow(1.-nv,6.)*(1.-smoothstep(1500.,9000.,dist))); F=mix(F,F*.72,smoothstep(500.,6000.,dist)*.5);
  vec3 R=reflect(-V,N); R.y=abs(R.y)+.004+.075*smoothstep(150.,5000.,dist); R=normalize(R);
  vec3 refl=skyLUT(R); // a rough sea averages the sky over a wide lobe: clouds go through a calmer normal, smeared towards the viewer
  vec3 Nc=normalize(vec3(-n.x*.34,1.,-n.y*.34)), Rc=reflect(-V,Nc); Rc.y=abs(Rc.y)+.02; vec4 ck=vec4(0.); for(int i=0;i<4;i++) ck+=cloudMap(normalize(Rc+vec3(0.,float(i)*.07,0.)))*.25; refl=mix(refl,refl*ck.a+ck.rgb,.62);
  // islands mirrored by marching the height map
  float hit=0.; float t=26.; float hd=0.; vec3 rr=normalize(vec3(R.x,max(R.y,.012),R.z)); for(int i=0;i<MARCH;i++){ vec3 q=vP+rr*t; vec2 u=buv(q.xz); float h=texture2D(uH,u).r; if(h>q.y&&all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.)))){ hit=smoothstep(0.,9.,h-q.y+3.); hd=t; break; } t*=STEPK; }
  if(hit>0.){ float day=clamp(uSunColor.g/14.,0.,1.); vec3 ic=vec3(.030,.043,.020)*(.35+2.1*day*(.45+.55*max(uSunDir.y,0.))); ic=aerial(ic,vRel+rr*hd,cameraPosition.y); refl=mix(refl,ic,hit*.86); }
  float sh=cloudShadowAt(vP); vec3 sunL=uSunColor*sh; vec3 skyA=skyLUT(vec3(0.,1.,0.))*1.2+skyLUT(normalize(vec3(uSunDir.x,.35,uSunDir.z)))*.35;
  float sun=max(uSunDir.y,0.); vec3 ext=vec3(.42,.072,.060); vec3 bed=vec3(.36,.33,.24)*exp(-ext*depth*2.1); vec3 body=mix(vec3(.0050,.040,.046),vec3(.0040,.030,.042),smoothstep(3.,26.,depth)); vec3 lit=(sunL*sun*.32+skyA*1.15);
  vec3 under=lit*(body*(1.-exp(-ext.g*depth*3.))+bed*.42); 
  vec3 H=normalize(V+uSunDir); float nh=max(dot(N,H),0.); float rough=.0160+.060*smoothstep(20.,1600.,dist); float D=rough/(3.14159*pow(nh*nh*(rough-1.)+1.,2.)); vec3 spec=sunL*D*.25*(.02+.98*pow(1.-max(dot(V,H),0.),5.))*smoothstep(-.02,.05,uSunDir.y)*1.0; spec=min(spec,vec3(14.));
  vec3 col=mix(under,refl,F)+spec*.20;
  // foam: lapping shoreline, race streaks
  float w=texture2D(uNoise,p/19.+uTime*.006).g*.6+texture2D(uNoise,p/6.-uTime*.011).g*.4; float lap=sd+3.2*sin(uTime*.55+texture2D(uNoise,p/160.).r*14.)-1.; float foam=smoothstep(-7.,-1.5,lap)*smoothstep(.44,.66,w)*step(sd,6.)*.75;
  float st=texture2D(uNoise,vec2(dot(pw,fl)/340.+uTime*.004,dot(pw,vec2(-fl.y,fl.x))/46.)).g; foam+=kr*smoothstep(.62,.80,st)*smoothstep(.46,.62,w)*.55*f3;
  foam+=smoothstep(.71,.86,texture2D(uNoise,pw/27.+uTime*.004).g*gust)*.10*f1; col=mix(col,(sunL*(.25+.75*sun)*.26+skyA*.75)*.82,clamp(foam,0.,.9));
  col=aerial(col,vRel,cameraPosition.y); gl_FragColor=vec4(col,1.); }`.replace('STEPK', (Math.pow(9000 / 26, 1 / marchSteps)).toFixed(4)) });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  update(cam: THREE.Vector3) { this.mesh.position.set(cam.x, 0, cam.z); }
}
