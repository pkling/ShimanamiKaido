import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, emptySave, sanitize, SAVE_KEY, SAVE_VERSION, SaveStore } from '../../src/core/save';
const L = 74144, mem = (init?: string) => { const m = new Map<string, string>(); if (init !== undefined) m.set(SAVE_KEY, init); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };
describe('picking up where you left off', () => {
  it('a new visitor has nothing to resume', () => { const s = new SaveStore(mem(), L); expect(s.resumable).toBeNull(); expect(s.fresh).toBe(true); });
  it('survives a round trip', () => { const m = mem(), a = new SaveStore(m, L), r = a.begin('north', 'kids', 41234.5, 15.25, 'haze', 1000); r.odo = 900; r.seconds = 321; a.stamp('Tatara Bridge', 5); a.data.settings.units = 'mi'; a.write(); const b = new SaveStore(m, L); expect(b.resumable).toEqual(r); expect(b.data).toEqual(a.data); expect(b.fresh).toBe(false); });
  it('keeps one ride per direction, and offers the other one too', () => { const m = mem(), a = new SaveStore(m, L); a.begin('south', 'cross', 100, 9, 'clear'); a.begin('north', 'ebike', 70000, 9, 'clear'); const b = new SaveStore(m, L); expect(b.resumable?.dir).toBe('north'); expect(b.other?.dir).toBe('south'); expect(b.other?.s).toBe(100); });
  it('does not resume a finished ride', () => { const a = new SaveStore(mem(), L); a.begin('south', 'cross', 100, 9, 'clear').finished = true; expect(a.resumable).toBeNull(); expect(a.other).toBeNull(); });
  it('stamps count once', () => { const a = new SaveStore(mem(), L); expect(a.stamp('x', 1)).toBe(true); expect(a.stamp('x', 2)).toBe(false); expect(a.data.stamps.x).toBe(1); });
});
describe('whatever storage contains, the game starts', () => {
  it.each([['not json', '{oops'], ['null', 'null'], ['array', '[1,2]'], ['string', '"hi"'], ['number', '7'], ['nested junk', '{"version":2,"rides":{"south":[1]},"settings":"no","stamps":null}']])('%s', (_n, raw) => { const s = new SaveStore(mem(raw), L); expect(s.resumable).toBeNull(); expect(s.data.settings).toEqual(DEFAULT_SETTINGS); });
  it('clamps impossible values', () => { const d = sanitize({ version: 2, current: 'south', rides: { south: { bike: 'tank', s: 1e12, hour: -4, odo: Infinity, weather: 'typhoon' } }, settings: { volume: 9, pace: 3, camera: 77, quality: 'cinema' } }, L); expect(d.rides.south).toMatchObject({ bike: 'cross', s: L, hour: 0, odo: 0, weather: 'clear' }); expect(d.settings).toMatchObject({ volume: 1, pace: 1, camera: 3, quality: 'auto' }); });
  it('rejects a ride with no usable position', () => { for (const s of [NaN, null, '12', undefined]) expect(sanitize({ version: 2, current: 'south', rides: { south: { s } } }, L).current).toBeNull(); });
  it('migrates version 1 saves', () => { const d = sanitize({ version: 1, ride: { dir: 'north', bike: 'mamachari', s: 5000 }, stamps: { a: 1 } }, L); expect(d.version).toBe(SAVE_VERSION); expect(d.current).toBe('north'); expect(d.rides.north).toMatchObject({ bike: 'mamachari', s: 5000 }); expect(d.stamps.a).toBe(1); });
  it('ignores prototype tricks', () => { sanitize(JSON.parse('{"__proto__":{"polluted":1},"stamps":{"__proto__":{"polluted":1}}}'), L); expect(({} as Record<string, unknown>).polluted).toBeUndefined(); });
});
describe('blocked storage', () => {
  it('no storage at all', () => { const s = new SaveStore(null, L); expect(s.ok).toBe(false); expect(s.write()).toBe(false); s.begin('south', 'cross', 5, 9, 'clear'); expect(s.resumable?.s).toBe(5); });
  it('quota errors do not throw, and recover', () => { let full = true; const s = new SaveStore({ getItem: () => null, setItem: () => { if (full) throw new Error('QuotaExceededError'); } }, L); expect(s.write()).toBe(false); full = false; expect(s.write()).toBe(true); });
  it('reading may throw', () => { expect(new SaveStore({ getItem: () => { throw new Error('SecurityError'); }, setItem: () => {} }, L).data).toEqual(emptySave()); });
});
