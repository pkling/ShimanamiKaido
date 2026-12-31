/** What a player keeps when the game updates. The files in tests/fixtures/saves are saves as each version wrote them: add to them, never edit them. */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BACKUP_KEY, DEFAULT_SETTINGS, RENAMED, sanitize, SAVE_KEY, SAVE_VERSION, SaveStore, upgrade, UPGRADES } from '../../src/core/save';
import { info, route } from '../helpers';
const L = route.length, file = (v: number | string) => `tests/fixtures/saves/${v}.json`, text = (v: number) => readFileSync(file(`v${v}`), 'utf8'), versions = Array.from({ length: SAVE_VERSION }, (_, i) => i + 1);
const mem = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
describe('the versioning scheme', () => {
  it('has a step up from every version, and an example save of each', () => { for (const v of versions) { expect(existsSync(file(`v${v}`)), `tests/fixtures/saves/v${v}.json`).toBe(true); expect(JSON.parse(text(v)).version).toBe(v); if (v < SAVE_VERSION) expect(UPGRADES[v], `UPGRADES[${v}]`).toBeTypeOf('function'); } expect(Object.keys(UPGRADES)).toHaveLength(SAVE_VERSION - 1); });
  it('walks every step in turn, and leaves the original alone', () => { const raw = JSON.parse(text(1)), before = structuredClone(raw), o = upgrade(raw); expect(o.version).toBe(SAVE_VERSION); expect(raw).toEqual(before); });
});
describe.each(versions)('an update finds a save of version %i', (v) => {
  const m = mem({ [SAVE_KEY]: text(v) }), s = new SaveStore(m, L);
  it('keeps the ride', () => { expect(s.resumable).toMatchObject({ dir: 'north', bike: 'mamachari', s: 36200.5, hour: 14.5, weather: 'haze', odo: 12345.6, seconds: 4321, finished: false }); if (v > 1) expect(s.other).toMatchObject({ dir: 'south', bike: 'kids', s: 61000 }); expect(s.fresh).toBe(false); });
  it('keeps the stamps, the distance and the settings, and fills in new settings', () => { expect(s.data.stamps).toEqual({ 'Innoshima Bridge': 1767000000001, 'Tatara Bridge': 1767000000002 }); expect(s.data.totalKm).toBe(12.3456); const was = JSON.parse(text(v)).settings; expect(s.data.settings).toEqual({ ...DEFAULT_SETTINGS, ...was }); });
  it('writes it back in today’s version, once, and it stays the same after that', () => { expect(s.write()).toBe(true); const now = m.m.get(SAVE_KEY)!; expect(JSON.parse(now)).toMatchObject({ version: SAVE_VERSION, route: L }); const again = new SaveStore(m, L); again.write(); expect(m.m.get(SAVE_KEY)).toBe(now); });
  it('keeps a copy of a save it had to convert', () => { expect(m.m.get(BACKUP_KEY)).toBe(v === SAVE_VERSION ? undefined : text(v)); });
});
describe('an older game finds a save from a newer one, as after a rollback', () => {
  const newer = JSON.stringify({ ...JSON.parse(text(SAVE_VERSION)), version: SAVE_VERSION + 1, gears: 21 }), m = mem({ [SAVE_KEY]: newer }), s = new SaveStore(m, L);
  it('uses what it understands', () => { expect(s.resumable?.s).toBe(36200.5); expect(Object.keys(s.data.stamps)).toHaveLength(2); expect(s.data.settings.units).toBe('mi'); });
  it('does not destroy the rest', () => { s.write(); expect(m.m.get(BACKUP_KEY)).toBe(newer); });
});
it('a damaged save is set aside, not thrown away', () => { const m = mem({ [SAVE_KEY]: '{"version":2,"ri' }), s = new SaveStore(m, L); expect(s.resumable).toBeNull(); s.write(); expect(m.m.get(BACKUP_KEY)).toBe('{"version":2,"ri'); });
it('starts even when there is no room for the copy', () => { const s = new SaveStore({ getItem: () => text(1), setItem: () => { throw new Error('QuotaExceededError'); } }, L); expect(s.resumable?.s).toBe(36200.5); });
describe('the map changes between versions', () => {
  it('a longer or shorter route keeps your share of the way', () => { for (const k of [0.9, 1.07]) { const d = sanitize(JSON.parse(text(SAVE_VERSION)), L * k); expect(d.rides.north!.s / (L * k)).toBeCloseTo(36200.5 / L, 9); expect(d.route).toBe(L * k); } });
  it('a ride near the end of a longer route is not cut short', () => { const s = new SaveStore(mem({ [SAVE_KEY]: JSON.stringify({ version: 3, route: 80000, current: 'south', rides: { south: { s: 79000 } } }) }), L); s.fit(80000); expect(s.length).toBe(80000); expect(s.data.rides.south!.s).toBeCloseTo(79000, 6); });
  it('does not move anyone when the route is the same', () => { const s = new SaveStore(mem({ [SAVE_KEY]: text(3) }), L); s.fit(L); expect(s.data.rides.north!.s).toBe(36200.5); });
  it('every stamp ever given still belongs to a place in the book', () => { const ever = JSON.parse(readFileSync(file('stamps'), 'utf8')) as string[], now = info.landmarks.map((l) => l.en); for (const n of ever) expect(now, `${n}: renamed or removed? Add it to RENAMED in src/core/save.ts`).toContain(RENAMED[n] ?? n); for (const n of now) expect(ever, `${n}: add new places to tests/fixtures/saves/stamps.json`).toContain(n); });
  it('carries a stamp over to a new name, keeping the earliest date', () => { RENAMED.Old = 'New'; try { expect(sanitize({ version: 3, stamps: { New: 9, Old: 5 } }, L).stamps).toEqual({ New: 5 }); } finally { delete RENAMED.Old; } });
});
