import { BIKE_IDS, BIKES, modelsOf } from '../core/bikes';
import * as THREE from 'three';
import { decodeScenery, Earthworks, gunzip, Route, Terrain, type WorldInfo } from '../core/geo';
import type { Preset } from '../core/quality';
import { Assets } from './assets';
import { Buildings } from './buildings';
import { CarTraffic, stretches } from '../core/cars';
import { settle } from '../core/plots';
import { Expressway } from './expressway';
import { CloseShadow } from './close-shadow';
import { FarShadow } from './far-shadow';
import { Post } from './post';
import { Road } from './road';
import { Scenery } from './scenery';
import { installChunks, makeNoise, shared } from './shared';
import { Sky } from './sky';
import { TerrainMesh } from './terrain';
import { Vegetation } from './vegetation';
import { Water } from './water';

export class World {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(55, 1, 0.12, 70000); route!: Route; info!: WorldInfo; terrain!: Terrain; earth!: Earthworks; sky!: Sky; road!: Road; private ground!: TerrainMesh; private water!: Water; private veg!: Vegetation; private town!: Buildings; private motorway!: Expressway; private things!: Scenery; /** cars on the shared roads */ traffic!: CarTraffic; readonly post: Post; private close: CloseShadow; private far!: FarShadow; private rider: THREE.Object3D | null = null; time = 0; scale = 1;
  constructor(readonly r: THREE.WebGLRenderer, readonly assets: Assets, readonly q: Preset) { installChunks(); this.post = new Post(r, q.msaa, q.bloom); this.scene.fog = new THREE.Fog(0xffffff, 1, 2); r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; this.close = new CloseShadow(r, Math.min(1024, q.shadow)); }
  /** Put the player's rider in the world, in place of any other. Its shadow comes from its own map, not the sun's coarse one. */
  setRider(o: THREE.Object3D | null) { if (this.rider) this.scene.remove(this.rider); this.rider = o; if (o) { o.traverse((m) => { m.castShadow = false; }); this.scene.add(o); } }
  async load() {
    const A = this.assets, [wi, sizes] = await Promise.all([A.bytes('data/world.json'), A.bytes('textures/impostors.json')]).then((b) => b.map((x) => JSON.parse(new TextDecoder().decode(x)))); this.info = wi as WorldInfo;
    const [tb, rb, sb, foliage, imp] = await Promise.all([A.bytes('data/terrain.bin').then(gunzip), A.bytes('data/route.bin').then(gunzip), A.bytes('data/scenery.bin').then(gunzip), A.texture('textures/foliage.png'), A.texture('textures/impostors.png', false), ...['trees', 'houses', 'landmarks', 'boats', 'street', ...BIKE_IDS.filter((b) => !BIKES[b].hidden).flatMap(modelsOf), ...this.info.bridges.map((b) => `bridge_${b.id}`)].map((m) => A.load(m))]);
    this.terrain = Terrain.decode(tb as ArrayBuffer, this.info.bounds); this.route = Route.decode(rb as ArrayBuffer); const raw = decodeScenery(sb as ArrayBuffer), q = this.q; settle(raw, this.route); this.earth = new Earthworks(this.route, this.terrain, raw.motorways, raw.roads); shared.uNoise.value = makeNoise();
    this.sky = new Sky(this.r, this.scene, q); this.ground = new TerrainMesh(this.terrain, this.earth, q.detail); this.ground.canopyU.value = q.veg.far; this.water = new Water(this.terrain, this.ground.heightTex, this.ground.coastTex, this.sky, q.march); this.road = new Road(A, this.route, this.earth, this.info.bridges, raw);
    this.veg = new Vegetation(A, foliage as THREE.Texture, imp as THREE.Texture, sizes as Record<string, number>, this.earth, q.veg); for (let i = 0; i < raw.n; i++) this.veg.block(raw.bx[i], raw.bz[i], raw.bw[i], raw.bd[i], (raw.rot[i] / 255) * Math.PI); { const l = raw.roads, [X, , Z] = l.xyz; for (let k = 0; k < l.count; k++) if (l.cls[k] < 7) for (let i = l.start[k]; i < l.start[k + 1] - 1; i++) { const d = Math.hypot(X[i + 1] - X[i], Z[i + 1] - Z[i]), n = Math.ceil(d / 4); for (let j = 0; j <= n; j++) this.veg.block(X[i] + ((X[i + 1] - X[i]) * j) / n, Z[i] + ((Z[i + 1] - Z[i]) * j) / n, 4.4, 4.4); } }
    { const l = raw.motorways, [X, , Z] = l.xyz; for (let k = 0; k < l.count; k++) for (let i = l.start[k]; i < l.start[k + 1] - 1; i++) for (const t of [0, 0.5]) this.veg.block(X[i] + (X[i + 1] - X[i]) * t, Z[i] + (Z[i + 1] - Z[i]) * t, 13, 13); } this.motorway = new Expressway(A, this.earth, raw.motorways, this.road.side, this.road.conc);
    this.town = new Buildings(A, raw, this.earth, q.town); this.traffic = new CarTraffic(this.route, stretches(this.route, this.earth, raw.roads)); this.things = new Scenery(A, this.info, this.earth, raw, this.traffic); this.far = new FarShadow(this.r, [...this.things.bridges.values()], Math.min(2048, 2 * q.shadow)); this.scene.add(this.ground.group, this.water.mesh, this.road.group, this.motorway.group, this.veg.group, this.town.group, this.things.group);
    const L = this.sky.sun; L.castShadow = true; L.shadow.mapSize.set(q.shadow, q.shadow); const c = L.shadow.camera, R = q.shadowR; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 900; L.shadow.bias = -0.00025; L.shadow.normalBias = 0.05; L.shadow.radius = 1.6;
  }
  resize(w: number, h: number, dpr: number) { this.r.setPixelRatio(1); const k = Math.min(dpr, this.q.dpr) * this.scale; this.r.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)), false); this.post.resize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))); this.camera.aspect = w / Math.max(h, 1); this.camera.updateProjectionMatrix(); }
  /** Build everything around a spot. Yields between slices so the page stays alive. */
  async warm(s: number, cam: THREE.Vector3, hour: number, progress: (f: number) => void = () => {}) { this.sky.update(1, hour, this.time, true); this.road.update(s, cam, this.q.road, 99); let first = 0; const T = performance.now(); for (let i = 0; i < 400; i++) { const n = this.ground.update(cam, 24); first = Math.max(first, n); progress(i / 40 > 1 ? 1 : i / 40); if (!n) break; if (i % 3 === 2) await new Promise((f) => setTimeout(f)); if (performance.now() - T > 25000) break; } this.town.update(cam); for (let i = 0; i < 60; i++) { const c = this.veg.stats.cells; this.veg.update(cam, cam, 40); if (this.veg.stats.cells === c) break; await new Promise((f) => setTimeout(f)); } this.veg.dirty = true; this.veg.update(cam, cam, 40); progress(1); }
  private f = new THREE.Vector3();
  update(dt: number, s: number, focus: THREE.Vector3, hour: number) {
    this.time += dt; const cam = this.camera.position; shared.uWind.value.set(1 + 0.4 * Math.sin(this.time * 0.13), 0.35); this.sky.update(dt, hour, this.time); this.ground.update(cam, 2); this.water.update(cam); this.road.update(s, cam, this.q.road); this.motorway.update(cam); this.veg.update(cam, this.f); this.town.update(cam); this.things.update(dt, this.time, s, cam, shared.uNight.value, shared.uSunColor.value);
    // stable shadow frustum: follow the rider, snapped to texels
    const L = this.sky.sun, d = this.sky.sunDirForLight, R = this.q.shadowR, tx = (2 * R) / this.q.shadow; this.camera.getWorldDirection(this.f); const c = focus.clone().addScaledVector(this.f.setY(0).normalize(), R * 0.42); const up = Math.abs(d.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), x = new THREE.Vector3().crossVectors(up, d).normalize(), y = new THREE.Vector3().crossVectors(d, x); const u = Math.round(c.dot(x) / tx) * tx, v = Math.round(c.dot(y) / tx) * tx, w = c.dot(d); c.copy(x).multiplyScalar(u).addScaledVector(y, v).addScaledVector(d, w); L.target.position.copy(c); L.position.copy(c).addScaledVector(d, 450); L.target.updateMatrixWorld(); this.post.exposure = this.sky.exposure;
  }
  render() { this.close.render(this.rider, this.sky.sunDirForLight, this.camera.position); this.far.render(this.sky.sun.target.position, this.sky.sunDirForLight, this.camera.position); const c = this.camera, sd = shared.uSunDir.value, h = this.terrain.base(c.position.x + sd.x * 900, c.position.z + sd.z * 900), vis = c.position.y + sd.y * 900 > h ? 1 : 0; this.post.render(this.scene, c, vis * THREE.MathUtils.smoothstep(sd.y, -0.02, 0.05)); const n = this.r.info.render; this.drawn.calls = n.calls; this.drawn.tris = n.triangles; this.r.info.reset(); }
  /** What the last frame drawn cost, with the sky's own passes since the frame before it. */
  private drawn = { calls: 0, tris: 0 };
  get stats() { return { ...this.drawn, chunks: this.ground.pending, ...this.veg.stats }; }
}
