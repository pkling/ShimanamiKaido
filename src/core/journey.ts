import type { Landmark } from './geo';
import { T } from './i18n';
import type { Direction } from './save';
/** Place names along the route by distance from the Onomichi end (metres). Island changes sit mid-bridge. */
export const ISLANDS: { from: number; en: string; jp: string }[] = [
  { from: 0, en: 'Mukaishima', jp: '向島' }, { from: 9884, en: 'Innoshima', jp: '因島' }, { from: 21048, en: 'Ikuchijima', jp: '生口島' }, { from: 36238, en: 'Ōmishima', jp: '大三島' }, { from: 43948, en: 'Hakatajima', jp: '伯方島' }, { from: 48968, en: 'Ōshima', jp: '大島' }, { from: 66682, en: 'Imabari', jp: '今治' },
];
export const islandAt = (s: number) => { let r = ISLANDS[0]; for (const i of ISLANDS) if (s >= i.from) r = i; return r; };
export const progress = (s: number, length: number, d: Direction) => (d === 'south' ? s : length - s) / length;
export const startOf = (length: number, d: Direction) => (d === 'south' ? 2 : length - 2);
/** Where along the route a share of the ride (0 to 1, from its start) falls. Stops just short of the finish, so that arriving is always ridden. */
export const placeAt = (f: number, length: number, d: Direction) => { const p = Math.max(2, Math.min(length - 60, f * length)); return d === 'south' ? p : length - p; };
/** Next landmark ahead, within a sensible detour of the road. */
export function nextLandmark(l: Landmark[], s: number, d: Direction) { const a = l.filter((m) => (d === 'south' ? m.s > s + 15 : m.s < s - 15)); return (d === 'south' ? a[0] : a[a.length - 1]) ?? null; }
export const fmtDist = (m: number, u: 'km' | 'mi') => (u === 'km' ? (m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`) : m < 300 ? `${Math.round((m * 3.281) / 50) * 50} ft` : `${(m / 1609.34).toFixed(1)} mi`);
export const fmtSpeed = (v: number, u: 'km' | 'mi') => Math.round(v * (u === 'km' ? 3.6 : 2.23694));
export const fmtTime = (h: number) => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const fmtDuration = (s: number) => { const m = Math.floor(s / 60); return T().hours(Math.floor(m / 60), m % 60); };
