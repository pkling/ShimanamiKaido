import { BIKE_IDS, type BikeId } from './bikes';
import type { Lang } from './i18n';
import { clamp } from './math';
/** 'south' = Onomichi to Imabari, 'north' = Imabari to Onomichi. */
export type Direction = 'south' | 'north';
export type Quality = 'auto' | 'low' | 'medium' | 'high' | 'ultra';
export interface Ride { dir: Direction; bike: BikeId; /** metres from the Onomichi end, whichever way you ride */ s: number; hour: number; weather: Weather; odo: number; seconds: number; updated: number; finished: boolean }
export type Weather = 'clear' | 'haze' | 'cloudy';
export interface Settings { quality: Quality; volume: number; music: number; flow: boolean; pace: 1 | 2 | 4; units: 'km' | 'mi'; reducedMotion: boolean; hud: boolean; camera: number; /** null: follow the browser */ lang: Lang | null; muted: boolean }
export interface SaveData { version: 2; current: Direction | null; rides: Partial<Record<Direction, Ride>>; stamps: Record<string, number>; totalKm: number; settings: Settings }
export const SAVE_KEY = 'shimanami-kaido/save';
export const DEFAULT_SETTINGS: Settings = { quality: 'auto', volume: 0.8, music: 0.5, flow: true, pace: 1, units: 'km', reducedMotion: false, hud: true, camera: 0, lang: null, muted: false };
export const emptySave = (): SaveData => ({ version: 2, current: null, rides: {}, stamps: {}, totalKm: 0, settings: { ...DEFAULT_SETTINGS } });
const num = (v: unknown, d: number, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d);
const one = <T>(v: unknown, l: readonly T[], d: T) => (l.includes(v as T) ? (v as T) : d);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function ride(v: unknown, dir: Direction, length: number): Ride | undefined {
  const o = obj(v); if (typeof o.s !== 'number' || !Number.isFinite(o.s)) return undefined;
  return { dir, bike: one(o.bike, BIKE_IDS, 'cross'), s: clamp(o.s, 0, length), hour: num(o.hour, 9, 0, 24), weather: one(o.weather, ['clear', 'haze', 'cloudy'] as const, 'clear'), odo: num(o.odo, 0, 0, 1e9), seconds: num(o.seconds, 0, 0, 1e9), updated: num(o.updated, 0, 0, 1e15), finished: o.finished === true };
}
/** Accept anything storage may contain (old versions, edits, garbage) and return a valid save. */
export function sanitize(raw: unknown, length: number): SaveData {
  const o = obj(raw), out = emptySave(), st = obj(o.settings);
  // v1 kept a single ride under `ride`
  const rides = o.version === 1 ? { [String(obj(o.ride).dir)]: o.ride } : obj(o.rides);
  for (const d of ['south', 'north'] as const) { const r = ride((rides as Record<string, unknown>)[d], d, length); if (r) out.rides[d] = r; }
  const cur = o.version === 1 ? obj(o.ride).dir : o.current; out.current = cur === 'south' || cur === 'north' ? (out.rides[cur] ? cur : null) : null;
  for (const [k, v] of Object.entries(obj(o.stamps))) if (typeof v === 'number' && Number.isFinite(v)) out.stamps[k.slice(0, 80)] = v;
  out.totalKm = num(o.totalKm, 0, 0, 1e9);
  const D = DEFAULT_SETTINGS;
  out.settings = { quality: one(st.quality, ['auto', 'low', 'medium', 'high', 'ultra'] as const, D.quality), volume: num(st.volume, D.volume, 0, 1), music: num(st.music, D.music, 0, 1), flow: typeof st.flow === 'boolean' ? st.flow : D.flow, pace: one(st.pace, [1, 2, 4] as const, D.pace), units: one(st.units, ['km', 'mi'] as const, D.units), reducedMotion: typeof st.reducedMotion === 'boolean' ? st.reducedMotion : D.reducedMotion, hud: typeof st.hud === 'boolean' ? st.hud : D.hud, camera: Math.round(num(st.camera, 0, 0, 3)), lang: one(st.lang, ['en', 'ja', null] as const, null), muted: st.muted === true };
  return out;
}
export class SaveStore {
  data: SaveData; /** false when the browser refuses storage (private mode, quota) */ ok = true; /** nothing usable was stored yet */ readonly fresh: boolean;
  constructor(private store: Pick<Storage, 'getItem' | 'setItem'> | null, readonly length: number) {
    let raw: unknown = null; try { raw = JSON.parse(store?.getItem(SAVE_KEY) ?? 'null'); } catch { /* damaged or blocked: start fresh */ }
    this.data = sanitize(raw, length); this.fresh = raw === null; if (!store) this.ok = false;
  }
  write() { try { if (!this.store) throw new Error('no storage'); this.store.setItem(SAVE_KEY, JSON.stringify(this.data)); this.ok = true; } catch { this.ok = false; } return this.ok; }
  begin(dir: Direction, bike: BikeId, s: number, hour: number, weather: Weather, now = Date.now()) { const r: Ride = { dir, bike, s, hour, weather, odo: 0, seconds: 0, updated: now, finished: false }; this.data.rides[dir] = r; this.data.current = dir; this.write(); return r; }
  get resumable(): Ride | null { const d = this.data, r = d.current ? d.rides[d.current] : undefined; return r && !r.finished ? r : null; }
  /** An unfinished ride in the direction you were not last riding. */
  get other(): Ride | null { const d = this.data, r = this.resumable; return Object.values(d.rides).find((q) => q && !q.finished && q !== r) ?? null; }
  stamp(id: string, now = Date.now()) { if (this.data.stamps[id]) return false; this.data.stamps[id] = now; return true; }
}
export function safeLocalStorage(): Storage | null { try { const s = window.localStorage; const k = '__t'; s.setItem(k, k); s.removeItem(k); return s; } catch { return null; } }
