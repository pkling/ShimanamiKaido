import { describe, expect, it } from 'vitest';
import { BIKE_IDS, BIKES } from '../../src/core/bikes';
import { Earthworks } from '../../src/core/geo';
import { islandAt, ISLANDS } from '../../src/core/journey';
import { cruisePedal, newRide, stepRide } from '../../src/core/physics';
import { info, project, route as R, scenery, terrain } from '../helpers';
const bridge = (id: string) => info.bridges.find((b) => b.id === id)!;
describe('route', () => {
  it('is about as long as the real ride (roughly 70 km plus the station leg)', () => { expect(R.length).toBeCloseTo(info.length, 0); expect(R.length / 1000).toBeGreaterThan(70); expect(R.length / 1000).toBeLessThan(78); });
  it('starts at the Mukaishima ferry pier and ends at Imabari Station', () => { const a = project(133.1985, 34.4005), b = project(132.9937, 34.0664); expect(Math.hypot(R.x[0] - a.x, R.z[0] - a.z)).toBeLessThan(700); expect(Math.hypot(R.x[R.n - 1] - b.x, R.z[R.n - 1] - b.z)).toBeLessThan(80); });
  it('is evenly sampled, with no jumps or hairpins on the spot', () => { let turn = 0; for (let i = 1; i < R.n; i++) { const d = Math.hypot(R.x[i] - R.x[i - 1], R.z[i] - R.z[i - 1]); expect(Math.abs(d - R.step)).toBeLessThan(R.step * 0.1); if (i > 1) { const a = R.at((i - 1) * R.step), b = R.at(i * R.step); turn = Math.max(turn, Math.acos(Math.min(1, a.tx * b.tx + a.tz * b.tz))); } } expect(turn).toBeLessThan(1); });
  it('never doubles back on itself', () => { for (let i = 0; i < R.n - 12; i++) for (let k = 5; k <= 12; k++) expect(Math.hypot(R.x[i + k] - R.x[i], R.z[i + k] - R.z[i]), `s=${i * R.step}`).toBeGreaterThan(4); });
  it('has rideable gradients', () => { let g = 0; for (let s = 20; s < R.length - 20; s += 10) g = Math.max(g, Math.abs(R.gradeAt(s))); expect(g).toBeLessThan(0.12); expect(g).toBeGreaterThan(0.04); });
  it('never leaves dry land except on a bridge or viaduct', () => { const T = terrain(); let wet = 0; for (let i = 0; i < R.n; i++) if (R.flag[i] === 0 && T.shore(R.x[i], R.z[i]) < -14) wet++; expect(wet).toBe(0); for (let i = 0; i < R.n; i++) expect(R.h[i]).toBeGreaterThan(1.2); });
  it('climbs to every bridge from near sea level', () => { for (const b of info.bridges.filter((q) => !['hakata', 'kurushima2', 'kurushima3'].includes(q.id))) { let lo = 99; for (let s = Math.max(0, b.s[0] - 4000); s < b.s[0]; s += 20) lo = Math.min(lo, R.at(s).h); expect(lo, b.id).toBeLessThan(12); expect(R.at((b.s[0] + b.s[1]) / 2).h, b.id).toBeGreaterThan(27); } });
});
describe('bridges match published figures', () => {
  // main span (m), opening year, type
  it.each([['innoshima', 770, 1983, 'suspension'], ['ikuchi', 490, 1991, 'cable-stayed'], ['tatara', 890, 1999, 'cable-stayed'], ['omishima', 297, 1979, 'arch'], ['hakata', 145, 1988, 'girder'], ['oshima', 560, 1988, 'suspension'], ['kurushima1', 600, 1999, 'suspension'], ['kurushima2', 1020, 1999, 'suspension'], ['kurushima3', 1030, 1999, 'suspension']])('%s', (id, span, year, kind) => { const b = bridge(id); expect(Math.max(...b.spans)).toBe(span); expect(b.year).toBe(year); expect(b.kind).toBe(kind); });
  it('Tatara: 1,480 m long with 226 m towers', () => { expect(bridge('tatara').spans.reduce((a, b) => a + b)).toBe(1480); expect(bridge('tatara').top).toBe(226); });
  it('Kurushima: 184 m towers on the two long bridges', () => { expect(bridge('kurushima2').top).toBe(184); expect(bridge('kurushima3').top).toBe(184); });
  it('come in the right order, and the ride follows each deck', () => { expect(info.bridges.map((b) => b.id)).toEqual(['innoshima', 'ikuchi', 'tatara', 'omishima', 'hakata', 'oshima', 'kurushima1', 'kurushima2', 'kurushima3']); let p = 0; for (const b of info.bridges) { expect(b.s[0]).toBeGreaterThanOrEqual(p); p = b.s[1]; const len = b.spans.reduce((a, c) => a + c); expect(Math.abs(b.s[1] - b.s[0] - len), b.id).toBeLessThan(b.id === 'kurushima3' ? 80 : 20); /* cyclists leave the last one early, on the Itoyama ramp */ for (let s = b.s[0] + 20; s < b.s[1] - 20; s += 40) { const q = R.at(s); expect(Math.abs(Math.abs(q.tx * b.u[0] - q.tz * b.u[1])), b.id).toBeGreaterThan(0.995); } } });
  it('towers stand where the map says: main spans cross open water', () => { const T = terrain(); for (const b of info.bridges) { const s = (b.s[0] + b.s[1]) / 2, q = R.at(s); expect(T.shore(q.x, q.z), b.id).toBeLessThan(0); } });
  it('only Innoshima puts bicycles below the cars', () => expect(info.bridges.filter((b) => b.lower).map((b) => b.id)).toEqual(['innoshima']));
  it('islands change over in the middle of a bridge', () => { for (const i of ISLANDS.slice(1)) expect(info.bridges.some((b) => i.from > b.s[0] && i.from < b.s[1]), i.en).toBe(true); expect(islandAt(R.length).en).toBe('Imabari'); });
});
describe('landmarks and land', () => {
  it('are projected correctly from longitude and latitude', () => { for (const l of info.landmarks) { const p = project(l.lon, l.lat); expect(Math.hypot(p.x - l.x, p.z + l.y), l.en).toBeLessThan(1.5); } });
  it('are ordered along the ride with unique names', () => { expect(new Set(info.landmarks.map((l) => l.en)).size).toBe(info.landmarks.length); info.landmarks.reduce((p, l) => { expect(l.s).toBeGreaterThanOrEqual(p); return l.s; }, 0); });
  it('stand on land (bridges aside)', () => { const T = terrain(); for (const l of info.landmarks.filter((q) => q.kind !== 'bridge')) expect(T.shore(l.x, -l.y), l.en).toBeGreaterThan(-60); });
  // Summit heights as published by the Geospatial Information Authority of Japan, rounded; GLO-30 clips peaks a little.
  it.each([['Kirōsan', 133.0335, 34.12, 308], ['Shirataki', 133.158, 34.3446, 227]])('%s has its height', (_n, lon, lat, h) => { const T = terrain(), p = project(lon, lat); let m = 0; for (let a = -500; a <= 500; a += 25) for (let b = -500; b <= 500; b += 25) m = Math.max(m, T.base(p.x + a, p.z + b)); expect(m).toBeGreaterThan(h - 40); expect(m).toBeLessThan(h + 25); });
  it('sea stays at sea level, off Kurushima and off Setoda', () => { const T = terrain(); for (const [x, z] of [[-10000, 11300], [-3900, -5600]]) { expect(T.shore(x, z)).toBeLessThan(-60); expect(T.natural(x, z)).toBeLessThan(0); } });
  it('ground meets the road with no steps under the tyres', () => { const E = new Earthworks(R, terrain()), near = (i: number) => { for (let k = -5; k <= 5; k++) if (R.flag[i + k]) return true; return false; }; for (let i = 0; i < R.n; i++) if (!R.flag[i]) { const d = R.h[i] - E.height(R.x[i], R.z[i]); expect(d, `s=${i * R.step}`).toBeGreaterThan(-0.05); expect(d, `s=${i * R.step}`).toBeLessThan(near(i) ? 1.6 : 0.3); } /* under a bridge end the ground is cut 1.2 m to clear the deck */ });
  it('keeps the towns and roads', () => { const s = scenery(); expect(s.n).toBeGreaterThan(50000); expect(s.roads.count).toBeGreaterThan(8000); expect(s.sea.count).toBeGreaterThan(100); for (let i = 0; i < s.n; i += 97) expect(Number.isFinite(s.bx[i] + s.bz[i])).toBe(true); });
});
describe('the whole ride can be ridden', () => {
  it.each(BIKE_IDS.flatMap((b) => [[b, 1], [b, -1]] as const))('%s, direction %i', (id, dir) => { const b = BIKES[id], r = newRide(); let s = dir > 0 ? 2 : R.length - 2, t = 0, slow = 99; const dt = 0.1; while (s > 1 && s < R.length - 1 && t < 12 * 3600) { const g = R.gradeAt(s) * dir; stepRide(r, b, { pedal: cruisePedal(b, r.v, g), brake: 0, steer: 0 }, g, 0, -1, 1, dt); s += r.v * dir * dt; t += dt; if (t > 20) slow = Math.min(slow, r.v); } expect(s <= 1 || s >= R.length - 1).toBe(true); expect(slow).toBeGreaterThan(0.8); const hours = t / 3600; expect(hours).toBeGreaterThan(2.5); expect(hours).toBeLessThan(8); });
});
