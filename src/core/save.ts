import { BIKE_IDS, type BikeId } from './bikes';
import type { Lang } from './i18n';
import { clamp } from './math';
/** 'south' = Onomichi to Imabari, 'north' = Imabari to Onomichi. */
export type Direction = 'south' | 'north';
export type Quality = 'auto' | 'low' | 'medium' | 'high' | 'ultra';
export interface Ride { dir: Direction; bike: BikeId; /** metres from the Onomichi end, whichever way you ride */ s: number; hour: number; weather: Weather; odo: number; seconds: number; updated: number; finished: boolean }
export type Weather = 'clear' | 'haze' | 'cloudy';
export interface Settings { quality: Quality; volume: number; music: number; flow: boolean; pace: 1 | 2 | 4; units: 'km' | 'mi'; reducedMotion: boolean; hud: boolean; camera: number; /** null: follow the browser */ lang: Lang | null; muted: boolean }
/** `route` is the length of the route the rides were saved on, metres, so that places can be found again after the map changes. */
export interface SaveData { version: typeof SAVE_VERSION; route: number; current: Direction | null; rides: Partial<Record<Direction, Ride>>; stamps: Record<string, number>; totalKm: number; settings: Settings }
export const SAVE_KEY = 'shimanami-kaido/save';
/** The last save written by another version of the game, or one too damaged to read, exactly as it was found. */
export const BACKUP_KEY = 'shimanami-kaido/save.backup';
/** Goes up by one whenever the meaning or shape of the save changes. Each time, add a step to UPGRADES and a file to tests/fixtures/saves. A new optional setting needs neither. */
export const SAVE_VERSION = 3;
type Raw = Record<string, unknown>;
/** Length of the route up to save version 2, which did not record it. */
const OLD_ROUTE = 74144;
/** UPGRADES[n] turns a save of version n into version n + 1. Never edit a step once released: old saves still depend on it. */
export const UPGRADES: Record<number, (o: Raw) => Raw> = {
  1: ({ ride: r, ...o }) => { const d = obj(r).dir; return { ...o, current: d, rides: { [String(d)]: r } }; }, // one ride became one for each direction
  2: (o) => ({ ...o, route: OLD_ROUTE }), // places are tied to the route they were saved on
};
/** Landmarks that have been renamed since someone may have stamped them: old name to new. */
export const RENAMED: Record<string, string> = {};
/** Walk an old save up to today's version, one step at a time. A save from a newer game is left as it is, and read as far as it makes sense. */
export function upgrade(raw: unknown): Raw { let o = obj(raw); for (let v = typeof o.version === 'number' ? o.version : SAVE_VERSION; v < SAVE_VERSION; v++) { const f = UPGRADES[v]; if (!f) break; o = { ...f(o), version: v + 1 }; } return o; }
export const DEFAULT_SETTINGS: Settings = { quality: 'auto', volume: 0.8, music: 0.5, flow: true, pace: 1, units: 'km', reducedMotion: false, hud: true, camera: 0, lang: null, muted: false };
export const emptySave = (): SaveData => ({ version: SAVE_VERSION, route: OLD_ROUTE, current: null, rides: {}, stamps: {}, totalKm: 0, settings: { ...DEFAULT_SETTINGS } });
const num = (v: unknown, d: number, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d);
const one = <T>(v: unknown, l: readonly T[], d: T) => (l.includes(v as T) ? (v as T) : d);
function obj(v: unknown): Raw { return v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {}; }

function ride(v: unknown, dir: Direction, length: number): Ride | undefined {
  const o = obj(v); if (typeof o.s !== 'number' || !Number.isFinite(o.s)) return undefined;
  return { dir, bike: one(o.bike, BIKE_IDS, 'cross'), s: clamp(o.s, 0, length), hour: num(o.hour, 9, 0, 24), weather: one(o.weather, ['clear', 'haze', 'cloudy'] as const, 'clear'), odo: num(o.odo, 0, 0, 1e9), seconds: num(o.seconds, 0, 0, 1e9), updated: num(o.updated, 0, 0, 1e15), finished: o.finished === true };
}
/** Accept anything storage may contain (old versions, edits, garbage) and return a valid save. */
export function sanitize(raw: unknown, length: number): SaveData {
  const o = upgrade(raw), out = emptySave(), st = obj(o.settings), was = num(o.route, length, 1000, 1e6);
  // the same share of the way, should the route have been re-traced since
  for (const d of ['south', 'north'] as const) { const r = ride(obj(o.rides)[d], d, was); if (r) { r.s = moved(r.s, was, length); out.rides[d] = r; } }
  out.route = length; const cur = o.current; out.current = cur === 'south' || cur === 'north' ? (out.rides[cur] ? cur : null) : null;
  for (const [k, v] of Object.entries(obj(o.stamps))) if (typeof v === 'number' && Number.isFinite(v)) { const n = Object.hasOwn(RENAMED, k) ? RENAMED[k] : k.slice(0, 80); out.stamps[n] = Math.min(v, out.stamps[n] ?? v); }
  out.totalKm = num(o.totalKm, 0, 0, 1e9);
  const D = DEFAULT_SETTINGS;
  out.settings = { quality: one(st.quality, ['auto', 'low', 'medium', 'high', 'ultra'] as const, D.quality), volume: num(st.volume, D.volume, 0, 1), music: num(st.music, D.music, 0, 1), flow: typeof st.flow === 'boolean' ? st.flow : D.flow, pace: one(st.pace, [1, 2, 4] as const, D.pace), units: one(st.units, ['km', 'mi'] as const, D.units), reducedMotion: typeof st.reducedMotion === 'boolean' ? st.reducedMotion : D.reducedMotion, hud: typeof st.hud === 'boolean' ? st.hud : D.hud, camera: Math.round(num(st.camera, 0, 0, 3)), lang: one(st.lang, ['en', 'ja', null] as const, null), muted: st.muted === true };
  return out;
}
const moved = (s: number, from: number, to: number) => (from === to ? s : (s / from) * to);
export class SaveStore {
  data: SaveData; /** false when the browser refuses storage (private mode, quota) */ ok = true; /** nothing usable was stored yet */ readonly fresh: boolean;
  constructor(private store: Pick<Storage, 'getItem' | 'setItem'> | null, public length: number) {
    let raw: unknown = null, text: string | null = null; try { text = store?.getItem(SAVE_KEY) ?? null; raw = JSON.parse(text ?? 'null'); } catch { /* damaged or blocked: start fresh */ }
    if (text !== null && obj(raw).version !== SAVE_VERSION) try { store!.setItem(BACKUP_KEY, text); } catch { /* full or blocked: carry on without a copy */ }
    this.data = sanitize(raw, length); this.fresh = raw === null; if (!store) this.ok = false;
  }
  /** The map has loaded and says how long the route really is. */
  fit(length: number) { for (const r of Object.values(this.data.rides)) r.s = clamp(moved(r.s, this.length, length), 0, length); this.length = this.data.route = length; }
  write() { try { if (!this.store) throw new Error('no storage'); this.store.setItem(SAVE_KEY, JSON.stringify(this.data)); this.ok = true; } catch { this.ok = false; } return this.ok; }
  begin(dir: Direction, bike: BikeId, s: number, hour: number, weather: Weather, now = Date.now()) { const r: Ride = { dir, bike, s, hour, weather, odo: 0, seconds: 0, updated: now, finished: false }; this.data.rides[dir] = r; this.data.current = dir; this.write(); return r; }
  get resumable(): Ride | null { const d = this.data, r = d.current ? d.rides[d.current] : undefined; return r && !r.finished ? r : null; }
  /** An unfinished ride in the direction you were not last riding. */
  get other(): Ride | null { const d = this.data, r = this.resumable; return Object.values(d.rides).find((q) => q && !q.finished && q !== r) ?? null; }
  stamp(id: string, now = Date.now()) { if (this.data.stamps[id]) return false; this.data.stamps[id] = now; return true; }
}
export function safeLocalStorage(): Storage | null { try { const s = window.localStorage; const k = '__t'; s.setItem(k, k); s.removeItem(k); return s; } catch { return null; } }
