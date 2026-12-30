import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeScenery, Route, Terrain, type WorldInfo } from '../src/core/geo';
const ab = (p: string) => { const b = gunzipSync(readFileSync(p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
export const info = JSON.parse(readFileSync('public/data/world.json', 'utf8')) as WorldInfo;
export const route = Route.decode(ab('public/data/route.bin'));
let t: Terrain | null = null; export const terrain = () => (t ??= Terrain.decode(ab('public/data/terrain.bin'), info.bounds));
export const scenery = () => decodeScenery(ab('public/data/scenery.bin'));
/** WGS84 lon/lat to the game frame (x east, z south): transverse Mercator, written independently of the bake. */
export function project(lon: number, lat: number) {
  const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), ep = e2 / (1 - e2), R = Math.PI / 180, p = lat * R, p0 = 34.23 * R, A = (lon - 133.1) * R * Math.cos(p), T = Math.tan(p) ** 2, C = ep * Math.cos(p) ** 2, N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2);
  const M = (q: number) => a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * q - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * q) + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * q) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * q));
  return { x: N * (A + ((1 - T + C) * A ** 3) / 6), z: -(M(p) - M(p0) + N * Math.tan(p) * (A ** 2 / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24)) };
}
