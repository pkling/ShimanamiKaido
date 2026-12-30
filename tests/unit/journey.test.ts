import { describe, expect, it } from 'vitest';
import { fmtDist, fmtDuration, fmtSpeed, fmtTime, islandAt, ISLANDS, nextLandmark, placeAt, progress, startOf } from '../../src/core/journey';
import { damp, hash2, mulberry, smoothstep, vnoise, wrapAngle } from '../../src/core/math';
import { autoQuality, PRESETS } from '../../src/core/quality';
describe('journey', () => {
  it('visits the islands in their real order', () => expect(ISLANDS.map((i) => i.jp)).toEqual(['向島', '因島', '生口島', '大三島', '伯方島', '大島', '今治']));
  it('names both ends', () => { expect(islandAt(0).en).toBe('Mukaishima'); expect(islandAt(74600).en).toBe('Imabari'); expect(islandAt(-5).en).toBe('Mukaishima'); });
  it('counts progress in both directions', () => { expect(progress(25, 100, 'south')).toBe(0.25); expect(progress(25, 100, 'north')).toBe(0.75); expect(startOf(100, 'south')).toBe(2); expect(startOf(100, 'north')).toBe(98); });
  it('finds the place for a share of the ride, never past the finish', () => { for (const d of ['south', 'north'] as const) { expect(progress(placeAt(0.25, 74000, d), 74000, d)).toBeCloseTo(0.25); expect(progress(placeAt(-1, 74000, d), 74000, d) * 74000).toBeCloseTo(2); expect(progress(placeAt(2, 74000, d), 74000, d) * 74000).toBeCloseTo(73940); } });
  it('looks ahead for landmarks, whichever way you ride', () => { const l = [100, 200, 300].map((s) => ({ s, en: String(s) })) as never; expect(nextLandmark(l, 150, 'south')?.en).toBe('200'); expect(nextLandmark(l, 150, 'north')?.en).toBe('100'); expect(nextLandmark(l, 50, 'north')).toBeNull(); expect(nextLandmark(l, 400, 'south')).toBeNull(); });
  it('formats', () => { expect(fmtDist(420, 'km')).toBe('420 m'); expect(fmtDist(12340, 'km')).toBe('12.3 km'); expect(fmtDist(16093.4, 'mi')).toBe('10.0 mi'); expect(fmtSpeed(5, 'km')).toBe(18); expect(fmtTime(8.5)).toBe('08:30'); expect(fmtTime(23.999)).toBe('00:00'); expect(fmtDuration(3900)).toBe('1 h 05 min'); });
});
describe('quality', () => {
  it('starts low on software and weak phones, high on strong graphics', () => { expect(autoQuality('Google SwiftShader', 16, false)).toBe('low'); expect(autoQuality('Mali-G52', 8, true)).toBe('low'); expect(autoQuality('Apple GPU', 6, true)).toBe('medium'); expect(autoQuality('ANGLE (Intel UHD 620)', 8, false)).toBe('medium'); expect(autoQuality('ANGLE (Apple, Apple M2)', 8, false)).toBe('high'); expect(autoQuality('NVIDIA GeForce RTX 4070', 16, false)).toBe('ultra'); });
  it('each tier asks for at least as much as the last', () => { const t = [PRESETS.low, PRESETS.medium, PRESETS.high, PRESETS.ultra]; for (let i = 1; i < 4; i++) for (const k of ['dpr', 'shadow', 'detail', 'cloudSteps', 'march', 'road'] as const) expect(t[i][k], k).toBeGreaterThanOrEqual(t[i - 1][k]); });
});
describe('math', () => {
  it('damp does not depend on frame rate', () => { let a = 0, b = 0; for (let i = 0; i < 30; i++) a = damp(a, 1, 3, 1 / 30); for (let i = 0; i < 120; i++) b = damp(b, 1, 3, 1 / 120); expect(a).toBeCloseTo(b, 9); });
  it('wraps angles', () => { expect(wrapAngle(3 * Math.PI + 0.1)).toBeCloseTo(-Math.PI + 0.1); expect(wrapAngle(-0.2)).toBeCloseTo(-0.2); });
  it('is deterministic, so everyone sees the same trees', () => { const a = mulberry(5), b = mulberry(5); expect([a(), a()]).toEqual([b(), b()]); expect(hash2(3, 9)).toBe(hash2(3, 9)); for (let i = 0; i < 500; i++) expect(Math.abs(vnoise(i * 1.37, -i * 0.71))).toBeLessThanOrEqual(1); expect(smoothstep(0, 1, 0.5)).toBe(0.5); });
});
