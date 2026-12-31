import * as THREE from 'three';
import { Sound } from './audio/audio';
import { BIKES, modelsOf, type BikeId } from './core/bikes';
import { LC } from './core/geo';
import { nextLandmark, startOf } from './core/journey';
import { clamp, damp, lerp, smoothstep, vnoise, wrapAngle } from './core/math';
import { cruisePedal, newRide, stepRide, type RideState } from './core/physics';
import { autoQuality, PRESETS } from './core/quality';
import { advance, laneOf, relax, stepTraveller, wander, type Traveller } from './core/traffic';
import { safeLocalStorage, SaveStore, type Quality, type Ride } from './core/save';
import { Assets } from './render/assets';
import { Rider } from './render/rider';
import { T, guessLang, setLang, type Lang } from './core/i18n';
import { shared } from './render/shared';
import { World } from './render/world';
import { Chart } from './ui/map';
import { UI } from './ui/ui';
type Mode = 'boot' | 'title' | 'garage' | 'ride' | 'photo' | 'arrived';
/** The modes in which `hour` is the time of day of the ride in `cur`. */
const RIDING: ReadonlySet<Mode> = new Set<Mode>(['title', 'ride', 'photo', 'arrived']);
const FLOW = 6; // game hours pass six times faster than real ones
interface Pal extends Traveller { rider: Rider; want: number; st: RideState; waved: boolean }

/** Where the bicycles are shown: they ride along the shore of Ōmishima from here, with the sea and islands behind them. */
const SHOWN_AT = 40950;
export class Game {
  mode: Mode = 'boot'; ui!: UI; store!: SaveStore; world!: World; private assets = new Assets(); private sound = new Sound(); private rider: Rider | null = null; private cur: Ride | null = null; private st = newRide(); /** how the resting ride stood before the bicycle screen borrowed `st` */ private held = { st: newRide(), auto: true }; /** a saved ride has been laid out, but not yet ridden on */ private greet = false; auto = true; /** relax mode is over to the right, going round someone */ private out = false; private keys = new Set<string>(); private look = { x: 0, y: 0, idle: 9, down: false, steer: 0, id: -1, sx: 0 }; private camP = new THREE.Vector3(); private camT = new THREE.Vector3(); private snapCam = true; private hour = 16.6; private saveT = 0; private photo = { yaw: 0.6, pitch: 0.12, r: 4.2, fov: 40 }; private title = { s: 36644, t: 0 }; private garageYaw = 0; private shown = SHOWN_AT; private tuck = 0; private avg = 16; private slowT = 0; private pals: Pal[] = []; private bike: BikeId = 'cross'; private raf = 0; private busy = false; frames = 0; /** Tests of behaviour draw one frame in so many: the ride goes on, but software rendering is slow. */ private paint = 1; private hudOn = true; readonly params = new URLSearchParams(location.search);
  constructor(private canvas: HTMLCanvasElement) {}
  async boot() {
    let gl: THREE.WebGLRenderer; const len0 = 74144;
    this.store = new SaveStore(safeLocalStorage(), len0); this.speak(this.lang0()); this.ui = new UI({ resume: (r) => void this.resume(r), garage: () => void this.garage(), pickBike: (b) => void this.choose(b), rideOn: (b) => void this.rideOn(b), fetchBike: (b) => void this.ready(b), start: (o) => void this.start(o), title: () => void this.toTitle(), unpause: () => this.unpause(), pause: () => this.pause(), settings: (s) => this.settings(s), auto: () => this.toggleAuto(), camera: () => this.nextCam(), bell: () => this.bell(), photo: (on) => this.photoMode(on), snap: () => this.snap(), environment: () => {}, language: (l) => { this.store.data.settings.lang = l; this.store.write(); this.speak(l); this.ui.relabel(); }, sound: () => this.toggleSound(), travel: (s) => void this.travel(s) }, this.store); this.ui.loading(0.02);
    try { gl = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); } catch { this.ui.error(T().error.gl, T().error.glNote); return; }
    const dbg = gl.getContext().getExtension('WEBGL_debug_renderer_info'), gpu = dbg ? String(gl.getContext().getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '', want = (this.params.get('quality') as Quality | null) ?? this.store.data.settings.quality, tier = want !== 'auto' && want in PRESETS ? want : autoQuality(gpu, navigator.hardwareConcurrency || 4, matchMedia('(pointer: coarse)').matches);
    const preset = { ...PRESETS[tier as keyof typeof PRESETS] }; this.world = new World(gl, this.assets, preset); this.assets.onProgress = (f) => this.ui.loading(0.05 + f * 0.6);
    await this.world.load(); this.assets.onProgress = () => {}; /* what is fetched later must not bring the loading screen back */ this.store.fit(this.world.route.length); this.ui.chart = new Chart(this.world.terrain, this.world.route, this.world.info); void document.fonts?.load('700 40px "Zen Kaku Gothic New"', '今治尾道'); this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.persist(); this.ui.error(T().error.lost, T().error.lostNote); });
    if (this.params.has('test') && this.params.has('res')) this.world.scale = clamp(+this.params.get('res')!, 0.1, 1); if (this.params.has('test')) this.paint = Math.max(1, Math.round(+(this.params.get('paint') ?? 1)) || 1); this.input(); addEventListener('resize', () => this.resize()); this.resize(); for (const e of ['visibilitychange', 'pagehide'] as const) addEventListener(e, () => { if (e === 'pagehide' || document.hidden) { this.persist(); if (this.mode === 'ride' && !this.params.has('test')) this.pause(); this.sound.suspend(); } else this.sound.resume(); }, true);
    if (this.store.fresh && matchMedia('(prefers-reduced-motion: reduce)').matches) this.store.data.settings.reducedMotion = true;
    if (this.params.has('hour')) this.hour = +this.params.get('hour')!; await this.toTitle(true); this.wakeSound(); let last = performance.now(), smooth = 1 / 60; const loop = (now: number) => { this.raf = requestAnimationFrame(loop); const dt = clamp((now - last) / 1000, 0, 0.1); /* a frame can be stamped earlier than the slow work before it; time must not run backwards */ last = now; smooth += (dt - smooth) * 0.25; /* frame times jitter by a millisecond or two even when frames are evenly shown; this keeps the total and drops the jitter */ if (!this.busy && !document.hidden) this.frame(smooth); }; this.raf = requestAnimationFrame(loop);
  }
  private lang0(): Lang { const q = this.params.get('lang'); return q === 'en' || q === 'ja' ? q : (this.store.data.settings.lang ?? guessLang(navigator.languages)); }
  private speak(l: Lang) { setLang(l); document.documentElement.lang = l; document.title = T().title; }
  /** Browsers stay silent until the first touch, so the title music begins with it. */
  private wakeSound() { const s = this.store.data.settings; this.sound.onstate = () => this.soundLabel(); this.sound.volume(s.muted ? 0 : s.volume, s.music); this.sound.start(); this.soundLabel(); const go = (e: Event) => { if (this.sound.running) { off(); return; } if (!(e.target as HTMLElement).closest?.('[data-testid=sound]')) this.sound.start(); }, evs = ['pointerup', 'keydown', 'touchend', 'click'], off = () => { for (const n of evs) removeEventListener(n, go, true); }; for (const n of evs) addEventListener(n, go, true); }
  private soundLabel() { const s = this.store.data.settings; this.ui.soundState(s.muted || s.volume === 0 ? false : this.sound.running ? true : null); }
  private toggleSound() { const s = this.store.data.settings; if (!this.sound.running) { s.muted = false; } else s.muted = !(s.muted || s.volume === 0); if (!s.muted && s.volume === 0) s.volume = 0.8; if (!s.muted && s.music === 0 && this.mode !== 'ride') s.music = 0.5; this.store.write(); this.sound.volume(s.muted ? 0 : s.volume, s.music); this.sound.start(); this.soundLabel(); }
  private resize() { this.world.resize(innerWidth, innerHeight, devicePixelRatio || 1); }
  // ------------------------------------------------------------------ screens
  private async at(s: number, hour: number, cam: THREE.Vector3) { this.busy = true; this.ui.loading(0.66, T().load.hills); await new Promise((f) => setTimeout(f, 30)); this.world.camera.position.copy(cam); await this.world.warm(s, cam, hour, (f) => this.ui.loading(0.66 + f * 0.32)); this.busy = false; this.snapCam = true; }
  /** The ride that rests behind the menu and the bicycle screen, if there is one. */
  private get resting() { return this.cur && !this.cur.finished ? this.cur : null; }
  /** The one menu, for opening the game and for a rest along the way. It lies over the ride where it stands, or over the view of Tatara Bridge when there is none. */
  async toTitle(first = false) {
    if (this.busy) return; const was = this.mode, here = this.resting; this.persist();
    if (here && was === 'garage') { await this.remount(here); this.mode = 'title'; this.frame(0); this.ui.title(here); this.ui.loaded(); return; }
    if (was === 'title' || here) { this.mode = 'title'; this.ui.title(here); return; }
    const r = this.store.resumable ?? this.store.other; this.mode = 'title'; this.cur = null;
    if (r && (await this.ready(r.bike))) { this.greet = true; await this.settle(r); }
    else { this.dropRider(); this.clearPals(); if (!first || !this.params.has('hour')) this.hour = 16.9; this.title.t = 0; this.world.sky.setWeather('clear'); this.titleCam(0); await this.at(this.title.s, this.hour, this.world.camera.position.clone()); }
    if (this.mode !== 'title') return; this.frame(0); this.ui.title(this.cur); this.ui.loaded();
  }
  private titleCam(dt: number) { this.title.t += dt * (this.store.data.settings.reducedMotion ? 0 : 1); const p = this.world.route.at(this.title.s), t = this.title.t * 0.012, c = this.world.camera; c.fov = 42; c.position.set(p.x + 620 - t * 60, 58 + Math.sin(t) * 5, p.z + 520 + t * 40); c.up.set(0, 1, 0); c.lookAt(p.x + 420, 74, p.z - 420); c.updateProjectionMatrix(); }
  /** The one bicycle screen, for a new ride and along the way: the bicycles ride along the shore, while a resting ride waits where it stands. */
  async garage() {
    if (this.busy) return; this.sound.start(); if (this.mode === 'garage') { this.ui.garage(this.wanted, !!this.resting); return; } /* back from the planner */
    const was = this.mode, r = this.resting; let b = r?.bike ?? this.cur?.bike ?? this.store.data.rides.south?.bike ?? this.bike; if (!(await this.ready(b))) b = 'cross'; if (this.busy || this.mode !== was) return;
    this.persist(); if (r) this.held = { st: this.st, auto: this.auto }; this.mode = 'garage'; this.clearPals(); this.bike = this.wanted = b; this.hour = 9.2; this.tuck = 0; this.world.sky.setWeather('clear'); this.world.road.setDirection('south');
    const s = (this.shown = SHOWN_AT), p = this.world.route.at(s); await this.at(s, this.hour, new THREE.Vector3(p.x, p.h + 2, p.z)); this.st = { ...newRide(this.lane(s)), v: BIKES[b].cruise }; this.swap(b); this.ui.garage(b, !!r); this.ui.loaded();
  }
  /** Back from the bicycle screen to the ride as it stood; on another bicycle it sets off from rest. */
  private async remount(r: Ride, b = r.bike) { const { st, auto } = this.held, same = b === r.bike; r.bike = b; await this.settle(r); this.st = same ? st : newRide(st.lateral); this.auto = auto; }
  /** Go on with the same ride on the bicycle chosen. */
  private async rideOn(b: BikeId) { const r = this.resting; if (!r || !(await this.ready(b)) || this.busy || this.mode !== 'garage') return; await this.remount(r, b); this.mode = 'title'; await this.resume(r); }
  private dropRider() { this.world?.setRider(null); this.rider = null; }
  /** Fetch whatever a bicycle still needs: the hidden one is not loaded with the rest. False, and a word to the player, if it can't be had. */
  private async ready(b: BikeId) { try { await Promise.all(modelsOf(b).map((m) => this.assets.load(m))); return true; } catch { this.ui.toast(`${T().error.load}. ${T().error.loadNote}`, 6); return false; } }
  private wanted: BikeId = 'cross';
  private async choose(b: BikeId) { this.wanted = b; if ((await this.ready(b)) && this.mode === 'garage' && this.wanted === b) this.swap(b); }
  private pick(b: BikeId) { this.bike = b; this.dropRider(); this.rider = new Rider(this.assets, b); this.world.setRider(this.rider.root); }
  /** Another bicycle takes over on the move. It has gears of its own, and its rider is already pedalling. */
  private swap(b: BikeId) { const { v, lateral, crank } = this.st; this.st = { ...newRide(lateral), v, crank, power: BIKES[b].easy, coasting: false }; this.pick(b); }
  async start(o: { dir: Ride['dir']; bike: BikeId; s: number; hour: number; weather: Ride['weather'] }) { const r = this.store.begin(o.dir, o.bike, clamp(o.s, 2, this.world.route.length - 2), o.hour, o.weather); if (r.s < 1 || r.s > this.world.route.length - 1) r.s = startOf(this.world.route.length, r.dir); await this.resume(r, true); }
  /** Lay out a ride where it was left: scenery, light, bicycle and rider. */
  private async settle(r: Ride) { this.cur = r; this.store.data.current = r.dir; this.hour = r.hour; this.world.sky.setWeather(r.weather); this.world.road.setDirection(r.dir); this.st = newRide(this.lane(r.s)); this.pick(r.bike); const p = this.world.route.at(r.s); await this.at(r.s, r.hour, new THREE.Vector3(p.x, p.h + 2, p.z)); this.clearPals(); this.auto = true; this.look.x = this.look.y = 0; }
  async resume(r: Ride, fresh = false) {
    if (this.busy || !(await this.ready(r.bike)) || this.busy) return; const there = this.mode === 'title' && r === this.cur, back = !there || this.greet;
    this.sound.start(); if (!there) await this.settle(r); this.greet = false; this.mode = 'ride'; this.ui.clearCard(); this.ui.riding(); this.ui.toggleHud((this.hudOn = this.store.data.settings.hud)); this.ui.loaded(); const v = this.store.data.settings; this.sound.volume(v.muted ? 0 : v.volume, v.music);
    if (back) this.ui.toast(fresh ? (matchMedia('(pointer: coarse)').matches ? T().toast.touch : T().toast.keys) : T().toast.back, 6); this.persist();
  }
  /** Move the ride along the route, forwards or back. The distance skipped is not counted as ridden, and the clock stays as it was. */
  private async travel(s: number) {
    const r = this.cur; if (this.mode !== 'ride' || !r) return; r.s = clamp(s, 2, this.world.route.length - 2); this.persist(); this.mode = 'boot'; this.keys.clear(); const v = this.st.v; this.st = { ...newRide(this.lane(r.s)), v }; const p = this.world.route.at(r.s);
    await this.at(r.s, this.hour, new THREE.Vector3(p.x, p.h + 2, p.z)); this.clearPals(); this.mode = 'ride'; this.ui.loaded();
  }
  pause() { if (this.mode === 'photo') this.photoMode(false); if (this.mode === 'ride' || this.mode === 'title') void this.toTitle(); }
  unpause() { if (this.mode === 'title' && this.cur) void this.resume(this.cur); }
  private photoMode(on: boolean) { if (on && this.mode === 'ride') { this.mode = 'photo'; this.photo = { yaw: 2.4, pitch: 0.1, r: 4.4 * (this.cur ? BIKES[this.cur.bike].view : 1), fov: 40 }; this.ui.photo(true); } else if (!on && this.mode === 'photo') { this.mode = 'ride'; this.ui.photo(false); } }
  private snap() { this.world.render(); this.canvas.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `shimanami-${Math.round((this.cur?.s ?? 0) / 100) / 10}km.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); this.ui.toast(T().photo.saved); }, 'image/png'); }
  private settings(s: SaveStore['data']['settings']) { const old = this.store.data.settings; this.store.data.settings = s; this.store.write(); this.sound.volume(s.muted ? 0 : s.volume, s.music); if (s.quality !== old.quality) { this.persist(); this.ui.loading(0.02, T().load.quality); setTimeout(() => location.reload(), 350); } }
  private toggleAuto() { this.auto = !this.auto; this.ui.toast(this.auto ? T().toast.relax : T().toast.yours, 2.2); }
  private nextCam() { const s = this.store.data.settings; s.camera = (s.camera + 1) % 4; this.snapCam = s.camera !== 3; this.ui.toast(T().toast.cams[s.camera], 1.6); }
  private bell() { this.sound.bell(); this.rider?.ringBell(); for (const p of this.pals) p.rider.ringBell(); }
  /** Never from the view of Tatara Bridge (no ride in `cur`) or the bicycle screen, which have a light or a bicycle of their own. */
  private persist() { const r = this.cur; if (r && RIDING.has(this.mode)) { r.hour = this.hour; r.updated = Date.now(); this.store.write(); } }
  // ------------------------------------------------------------------ input
  private input() {
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.code, tag = (e.target as HTMLElement).tagName; if (tag === 'SELECT' || tag === 'INPUT') return; if (this.mode === 'ride' && ['Space', 'ArrowUp', 'ArrowDown'].includes(k)) e.preventDefault(); if (e.repeat) return; this.keys.add(k); if (this.mode === 'ride') { if (k === 'Space') this.toggleAuto(); else if (k === 'KeyC') this.nextCam(); else if (k === 'KeyB') this.bell(); else if (k === 'KeyP') this.photoMode(true); else if (k === 'KeyM') this.ui.map(); else if (k === 'KeyH') { this.hudOn = !this.hudOn; this.store.data.settings.hud = this.hudOn; this.ui.toggleHud(this.hudOn); } else if (k === 'Escape' && !this.ui.seekCancel()) this.pause(); } else if (k === 'Escape') { if (this.mode === 'title') this.unpause(); else if (this.mode === 'photo') this.photoMode(false); } });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear()); const c = this.canvas, L = this.look;
    c.addEventListener('pointerdown', (e) => { L.down = true; L.id = e.pointerId; L.sx = e.clientX; try { c.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ } }); const up = () => { L.down = false; L.steer = 0; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('pointermove', (e) => { if (!L.down || e.pointerId !== L.id) return; const dx = e.movementX || 0, dy = e.movementY || 0; if (this.mode === 'photo') { this.photo.yaw -= dx * 0.006; this.photo.pitch = clamp(this.photo.pitch + dy * 0.004, -0.12, 1.3); return; } if (this.mode === 'garage') { this.garageYaw += dx * 0.008; return; } if (e.pointerType === 'touch' && e.clientY > innerHeight * 0.45) { L.steer = clamp((e.clientX - L.sx) / 70, -1, 1); return; } L.idle = 0; L.x = wrapAngle(L.x - dx * 0.0042); L.y = clamp(L.y + dy * 0.003, -0.35, 0.9); });
    c.addEventListener('wheel', (e) => { if (this.mode === 'photo') { this.photo.r = clamp(this.photo.r * (1 + e.deltaY * 0.001), 1.6, 60); } e.preventDefault(); }, { passive: false });
  }
  private controls() { const K = this.keys, on = (...k: string[]) => k.some((q) => K.has(q)); let steer = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) + this.look.steer, pedal = on('KeyW', 'ArrowUp') || this.ui.held.pedal ? 1 : 0, brake = on('KeyS', 'ArrowDown') || this.ui.held.brake ? 1 : 0; const g = navigator.getGamepads?.().find((q) => q?.connected); if (g) { const dz = (v: number) => (Math.abs(v) < 0.14 ? 0 : v); steer += dz(g.axes[0] ?? 0); pedal = Math.max(pedal, g.buttons[7]?.value ?? 0); brake = Math.max(brake, g.buttons[6]?.value ?? 0); const lx = dz(g.axes[2] ?? 0), ly = dz(g.axes[3] ?? 0); if (lx || ly) { this.look.x -= lx * 0.04; this.look.y = clamp(this.look.y + ly * 0.02, -0.35, 0.9); this.look.idle = 0; } } return { steer: clamp(steer, -1, 1), pedal, brake }; }
  // ------------------------------------------------------------------ frame
  private lane(s: number) { return laneOf(this.world.route.widthAt(s) / 2); }
  /** Rider pose on the road: position, heading and tilt from the route. */
  private place(root: THREE.Object3D, s: number, lat: number, dir: 1 | -1, lean: number, yaw = 0) { const p = this.world.route.at(s), tx = p.tx * dir, tz = p.tz * dir; root.position.set(p.x - tz * lat, p.h + 0.015 - lat * lat * 0.0035, p.z + tx * lat); root.rotation.set(Math.atan(p.grade * dir), Math.atan2(-tx, -tz) - yaw, -lean, 'YXZ'); return { p, tx, tz }; }
  frame(dt: number) {
    this.frames++; const W = this.world, S = this.store.data.settings; let s = this.title.s; const focus = new THREE.Vector3();
    if (this.mode === 'title' && !this.cur) { this.titleCam(dt); focus.copy(W.camera.position); } else if (this.mode === 'garage') { s = this.showRide(dt); this.garageCam(dt, focus, s); } else if (this.cur) { s = this.ride(dt, focus, this.mode === 'ride'); }
    if (this.mode === 'ride' && S.flow) { const nightK = shared.uNight.value > 0.7 ? 3 : 1; this.hour = (this.hour + (dt * FLOW * nightK) / 3600) % 24; }
    if (this.mode === 'title' || this.mode === 'garage' || this.mode === 'arrived') this.sound.rest(dt, this.mode === 'garage' ? 'garden' : 'shore');
    W.update(dt, s, focus, this.hour); if (this.frames % this.paint === 0) W.render(); this.adapt(dt);
  }
  private adapt(dt: number) { if (this.params.has('test')) return; this.avg = lerp(this.avg, dt * 1000, 0.04); this.slowT += dt; if (this.slowT < 4) return; const w = this.world; if (this.avg > 27 && w.scale > 0.55) { w.scale = Math.max(0.55, w.scale - 0.12); this.slowT = 0; this.resize(); } else if (this.avg < 15 && w.scale < 1) { w.scale = Math.min(1, w.scale + 0.06); this.slowT = -8; this.resize(); } }
  /** How sharply the route bends for somebody riding it, right positive. */
  private bend(s: number, dir: 1 | -1) { const a0 = this.world.route.at(s - 6), a1 = this.world.route.at(s + 6); return clamp((wrapAngle(Math.atan2(a1.tz, a1.tx) - Math.atan2(a0.tz, a0.tx)) / 12) * dir, -0.25, 0.25); }
  /** The bicycle on show rides as it would in relax mode, so that wheels, pedals and road agree. Whoever watches for hours sees it stop at the end of the route. */
  private showRide(dt: number) {
    const R = this.world.route, st = this.st, b = BIKES[this.bike], s = this.shown, grade = R.gradeAt(s), half = R.widthAt(s) / 2, end = R.length - s < 60;
    if (this.rider) { st.lateral = damp(st.lateral, this.lane(s), 0.3, dt); stepRide(st, b, { pedal: end ? 0 : cruisePedal(b, st.v, grade), brake: end ? 0.5 : 0, steer: 0 }, grade, this.bend(s, 1), -(half - 0.5), half - 0.65, dt); this.shown = Math.min(s + st.v * dt, R.length - 1); }
    return this.shown;
  }
  private garageCam(dt: number, focus: THREE.Vector3, s: number) { const r = this.rider; if (!r) return; this.garageYaw += dt * (this.store.data.settings.reducedMotion ? 0 : 0.10); const a = this.place(r.root, s, this.st.lateral, 1, this.st.lean); r.update(dt, { v: this.st.v, crank: this.st.crank, steer: this.bend(s, 1) * 1.1, lean: this.st.lean, coasting: this.st.coasting, effort: clamp(this.st.power / BIKES[this.bike].push, 0, 1), look: 0.25, bump: 0, firstPerson: false }); focus.copy(r.root.position); const c = this.world.camera, k = BIKES[this.bike].view, asp = innerWidth / innerHeight, R = (asp < 1 ? 5.4 : 4.1) * k, wide = 0.9 + Math.sin(this.garageYaw * 0.8) * 1.1;
    /* beside a railing the camera swings in behind the bicycle and stays on the path, so that nothing is ever in the way */ const behind = Math.asin(clamp((this.world.route.widthAt(s) / 2 - 0.3 - this.st.lateral) / R, 0, 1)); this.tuck = damp(this.tuck, this.world.road.railed(s - 10, s + 4 + this.st.v * 5) ? 1 : 0, 1.1, dt); const y = Math.atan2(-a.tx, -a.tz) + lerp(wide, Math.min(wide, behind), this.tuck);
    c.fov = 36; c.up.set(0, 1, 0); c.position.set(focus.x + Math.sin(y) * R, focus.y + 1.25 * k, focus.z + Math.cos(y) * R); const g = this.world.earth.height(c.position.x, c.position.z); c.position.y = Math.max(c.position.y, g + 0.5); const rt = asp < 1 ? 0 : 0.62 * k; c.lookAt(focus.x - Math.cos(y) * rt, focus.y + (asp < 1 ? 0.7 : 0.82) * k, focus.z + Math.sin(y) * rt); c.updateProjectionMatrix(); }
  private ride(dt: number, focus: THREE.Vector3, live: boolean) {
    const W = this.world, R = W.route, r = this.cur!, dir = r.dir === 'south' ? 1 : -1, b = BIKES[r.bike], S = this.store.data.settings, now = W.time; const curv = this.bend(r.s, dir), grade = R.gradeAt(r.s) * dir, half = R.widthAt(r.s) / 2;
    if (live) {
      const c = this.controls(), pace = S.pace, me: Traveller = { s: r.s, v: this.st.v * pace, dir, lateral: this.st.lateral, long: b.long }; if (this.auto && !c.pedal && !c.brake) this.out = relax(c, this.st, b, me, this.pals, half, grade, pace, this.out, dt); else { this.out = false; if (!c.steer) wander(this.st, half, dt); } stepRide(this.st, b, c, grade, curv, -(half - 0.5), half - 0.65, dt); const ds = this.auto ? advance({ ...me, lateral: this.st.lateral }, this.pals, this.st.v * pace * dt) : this.st.v * pace * dt; r.s = clamp(r.s + ds * dir, 1, R.length - 1); r.odo += ds; r.seconds += dt; this.store.data.totalKm += ds / 1000; this.saveT += dt; if (this.saveT > 4) { this.saveT = 0; this.persist(); } this.passing(r); if (dir > 0 ? r.s > R.length - 6 : r.s < 6) { r.finished = true; this.mode = 'arrived'; this.persist(); this.sound.stamp(); this.ui.arrived(r); }
    }
    /* bumps move the rider, never the wheels, which stay on the road */ const rider = this.rider!, st = this.st, bump = S.reducedMotion ? 0 : (vnoise(r.s * 0.7, 3) * 0.7 + vnoise(r.s * 1.9, 9) * 0.3) * 0.006 * clamp(st.v / 5, 0, 1.4), yaw = clamp(st.vl / Math.max(st.v, 1.5), -0.35, 0.35), { p, tx, tz } = this.place(rider.root, r.s, st.lateral, dir, st.lean, yaw); const S2 = this.photo; void S2; const cam1 = S.camera === 1 && this.mode !== 'photo';
    /* behind the menu the wheels stand still, but the rider breathes and looks about */ const rest = this.mode === 'title'; rider.update(live || rest ? dt : 0, { v: rest ? 0 : st.v, crank: st.crank, steer: curv * 1.1 + yaw * 0.6, lean: st.lean, coasting: rest || st.coasting, effort: rest ? 0 : clamp(st.power / b.push, 0, 1), look: clamp(-this.look.x * 0.5 + Math.sin(now * 0.17) * 0.22 * smoothstep(0.2, 0.9, Math.sin(now * 0.05)), -0.9, 0.9), bump, firstPerson: cam1 }); focus.copy(rider.root.position); this.palsUpdate(live ? dt : 0, r, dir); this.camera(dt, r, dir, tx, tz, p.grade * dir, focus, half);
    const E = W.terrain; if (this.mode !== 'arrived' && this.mode !== 'title') this.sound.update(dt, { speed: live ? st.v : 0, coasting: st.coasting && live, shore: E.shore(focus.x, focus.z), height: Math.max(0, focus.y - Math.max(0, E.base(focus.x, focus.z))), forest: E.cover(focus.x + 20, focus.z) === LC.forest || E.cover(focus.x - 30, focus.z + 30) === LC.forest ? 1 : 0.3, town: 0, night: shared.uNight.value, bridge: p.flag > 0 && p.flag < 100, morning: 0, wheelRev: st.v / (6.283 * b.wheel) });
    this.ui.update(dt, { s: r.s, v: st.v, dir: r.dir, hour: this.hour, auto: this.auto, x: focus.x, z: focus.z, heading: Math.atan2(tx, -tz), next: nextLandmark(W.info.landmarks.filter((l) => l.d < 700), r.s, r.dir) }); return r.s;
  }
  private camera(dt: number, r: Ride, dir: 1 | -1, tx: number, tz: number, grade: number, f: THREE.Vector3, half: number) {
    const c = this.world.camera, S = this.store.data.settings, L = this.look, k = BIKES[r.bike].view, base = Math.atan2(-tx, -tz), R = this.world.route; L.idle += dt; if (!L.down && L.idle > 3.5) { L.x = damp(L.x, 0, 0.9, dt); L.y = damp(L.y, 0, 0.9, dt); } let mode = S.camera; c.up.set(0, 1, 0); let fov: number, hard = false; const P = new THREE.Vector3(), T = new THREE.Vector3(), dirv = (y: number, p: number) => new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
    if (this.mode === 'photo') { const o = this.photo; P.copy(f).add(dirv(base + o.yaw, o.pitch).multiplyScalar(o.r)); P.y += 0.95 * k; T.copy(f).setY(f.y + 0.95 * k); fov = o.fov; hard = true; }
    else if (mode === 1) { this.rider!.root.updateMatrixWorld(true); this.rider!.eye(L.x, P).applyMatrix4(this.rider!.root.matrixWorld); P.y += 0.05; const ah = R.at(r.s + dir * 14); T.copy(P).add(dirv(Math.atan2(-(ah.x - f.x), -(ah.z - f.z)) + Math.PI + L.x, Math.atan(grade) * 0.7 - 0.13 - L.y * 0.9).multiplyScalar(10)); T.set(P.x + (T.x - P.x), T.y, P.z + (T.z - P.z)); fov = 68; hard = true; }
    else if (mode === 2) { const y = base + 1.35 + L.x; P.copy(f).add(dirv(y, 0.07 + L.y).multiplyScalar(4.0 * k)); P.y += 0.75 * k; T.copy(f).add(new THREE.Vector3(tx, 0, tz).multiplyScalar(0.5)); T.y += 0.95 * k; fov = 46; }
    else if (mode === 3) { const t = this.world.time * 0.045, y = base + 0.5 + Math.sin(t) * 1.7 + L.x, h = 0.16 + 0.15 * Math.sin(t * 1.7) + L.y, d = 9 + 5.5 * Math.sin(t * 0.73); P.copy(f).add(dirv(y, h).multiplyScalar(d)); P.y += 1.3; T.copy(f).setY(f.y + 1.2); fov = 44; }
    else { mode = 0; const y = base + L.x * 1; P.copy(f).add(dirv(y, 0.20 + L.y - Math.atan(grade) * 0.6).multiplyScalar(4.7 * k)); P.y += 0.95 * k; const ah = R.at(r.s + dir * 9); T.copy(f).lerp(new THREE.Vector3(ah.x, ah.h, ah.z), Math.max(0, Math.cos(L.x)) * 0.55); T.y += 1.3 * k; fov = 56 + clamp(this.st.v, 0, 12) * 0.5; }
    if (c.aspect < 1) fov *= 1.18; const e = this.world.earth, fl = R.flag[R.index(r.s)]; if (mode !== 1 || this.mode === 'photo') { const g = e.height(P.x, P.z) + 0.55; if (P.y < g) P.y = g; if (fl && P.y < f.y + 0.5) P.y = f.y + 0.5; if (fl === 1) { P.y = Math.min(P.y, f.y + 4.2); const o = R.at(r.s), lat = (P.x - o.x) * -o.tz + (P.z - o.z) * o.tx, m = clamp(lat, -9, 9) - lat; P.x += -o.tz * m; P.z += o.tx * m; } } void half;
    if (this.snapCam || hard) { this.camP.copy(P); this.camT.copy(T); this.snapCam = false; } else { const q = 1 - Math.exp(-dt * (L.idle < 0.3 ? 16 : 6.5)); const mv = this.st.v * S.pace * dt; this.camP.add(new THREE.Vector3(tx, grade, tz).multiplyScalar(this.mode === 'ride' ? mv : 0)); this.camT.add(new THREE.Vector3(tx, grade, tz).multiplyScalar(this.mode === 'ride' ? mv : 0)); this.camP.lerp(P, q); this.camT.lerp(T, q); if (this.camP.distanceTo(P) > 40) this.camP.copy(P); } c.position.copy(this.camP); c.lookAt(this.camT); if (mode === 1 && !S.reducedMotion && this.mode !== 'photo') c.rotateZ(-this.st.lean * 0.35); if (Math.abs(c.fov - fov) > 0.02) { c.fov = this.snapCam ? fov : damp(c.fov, fov, 4, Math.max(dt, 0.016)); c.updateProjectionMatrix(); }
  }
  private passing(r: Ride) { if (this.ui.cardShowing) return; /* one card at a time; a neighbour gets its turn when this one fades */ for (const l of this.world.info.landmarks) { if (this.store.data.stamps[l.en]) continue; if (Math.abs(l.s - r.s) < (l.d > 500 ? 60 : 45)) { if (this.store.stamp(l.en)) { this.ui.card(l); this.sound.stamp(); this.store.write(); } break; } } }
  // other riders, out for the day like you
  private clearPals() { for (const p of this.pals) this.world.scene.remove(p.rider.root); this.pals = []; }
  private palsUpdate(dt: number, r: Ride, dir: 1 | -1) {
    const R = this.world.route; if (this.pals.length < 2 && !this.params.has('nopals') && shared.uNight.value < 0.5) { const ids: BikeId[] = ['cross', 'mamachari', 'ebike', 'cross'], id = ids[Math.floor(Math.random() * ids.length)], on = this.pals.length === 0, tint = [0xd9583b, 0x4f8f6b, 0xe3b341, 0x5b7fb5, 0xf0ede4][Math.floor(Math.random() * 5)], p: Pal = { rider: new Rider(this.assets, id, tint), s: clamp(r.s + dir * (on ? 240 + Math.random() * 400 : 90 + Math.random() * 120), 5, R.length - 5), v: 5, want: on ? 5.2 + Math.random() : BIKES[r.bike].cruise * (0.68 + Math.random() * 0.14), lateral: 0, dir: on ? (-dir as 1 | -1) : dir, st: newRide(), waved: false }; p.lateral = this.lane(p.s); if (this.pals.every((q) => Math.abs(q.s - p.s) > 9)) { this.world.scene.add(p.rider.root); this.pals.push(p); } }
    const you: Traveller = { s: r.s, v: this.st.v * this.store.data.settings.pace, dir, lateral: this.st.lateral, long: BIKES[r.bike].long };
    for (const p of [...this.pals]) { const g = R.gradeAt(p.s) * p.dir, k = this.store.data.settings.pace > 1 ? 1.5 : 1, rel = (p.s - r.s) * dir; stepTraveller(p, [you, ...this.pals.filter((q) => q !== p)], R.widthAt(p.s) / 2, p.want * k * clamp(1 - g * 6, 0.5, 1.3), dt); const v = p.v / k; if (Math.abs(rel) > 700 || rel < -160 || p.s < 4 || p.s > R.length - 4) { this.world.scene.remove(p.rider.root); this.pals.splice(this.pals.indexOf(p), 1); continue; } p.st.crank = (p.st.crank + v * dt * 1.05) % 6.283; this.place(p.rider.root, p.s, p.lateral, p.dir, 0); if (p.dir !== dir && Math.abs(rel) < 26 && !p.waved) { p.waved = true; p.rider.ringBell(); this.sound.bell(); } const vis = Math.abs(rel) < 400; p.rider.root.visible = vis; if (vis) p.rider.update(dt, { v, crank: p.st.crank, steer: 0, lean: 0, coasting: false, effort: 0.4, look: p.waved ? -0.4 : 0, bump: 0, firstPerson: false }); }
  }
  /** For tests and screenshots: jump somewhere and settle, without the interface. */
  async debugGo(o: { s: number; hour?: number; dir?: Ride['dir']; bike?: BikeId; camera?: number; weather?: Ride['weather']; yaw?: number; pitch?: number }) { if (o.camera !== undefined) this.store.data.settings.camera = o.camera; await this.start({ dir: o.dir ?? 'south', bike: o.bike ?? 'cross', s: o.s, hour: o.hour ?? 9, weather: o.weather ?? 'clear' }); this.look.x = o.yaw ?? 0; this.look.y = o.pitch ?? 0; this.look.idle = -1e6; this.snapCam = true; }
  state() { return { mode: this.mode, s: this.mode === 'garage' ? this.shown : (this.cur?.s ?? null), v: this.st.v, lateral: this.st.lateral, dir: this.cur?.dir ?? null, bike: this.cur?.bike ?? null, hour: this.hour, frames: this.frames, auto: this.auto, stats: this.world?.stats, save: this.store.data }; }
  stop() { cancelAnimationFrame(this.raf); }
}
