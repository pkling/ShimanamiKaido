import { RIG_BONES } from '../../src/render/rider';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { NodeIO, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import validator from 'gltf-validator';
import { beforeAll, describe, expect, it } from 'vitest';
import { BIKE_IDS } from '../../src/core/bikes';
import { info } from '../helpers';
const dir = 'public/models', files = readdirSync(dir).filter((f) => f.endsWith('.glb')), docs = new Map<string, Document>();
beforeAll(async () => { await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }); for (const f of files) docs.set(f.slice(0, -4), await io.read(`${dir}/${f}`)); });
const nodes = (m: string) => docs.get(m)!.getRoot().listNodes().map((n) => n.getName());
const tris = (m: string) => docs.get(m)!.getRoot().listMeshes().flatMap((q) => q.listPrimitives()).reduce((s, p) => s + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION')!.getCount()) / 3, 0);
describe('models', () => {
  it('has one for every bridge, bicycle and rider', () => { for (const m of [...info.bridges.map((b) => `bridge_${b.id}`), ...BIKE_IDS.map((b) => `bike_${b}`), ...BIKE_IDS.map((b) => `rider_${b}`), 'trees', 'houses', 'landmarks', 'boats', 'street']) expect(files).toContain(`${m}.glb`); });
  it.each(files)('%s is valid glTF', async (f) => { const r = await validator.validateBytes(new Uint8Array(readFileSync(`${dir}/${f}`)), { maxIssues: 50 }); expect(r.issues.messages.filter((m: { severity: number }) => m.severity === 0)).toEqual([]); });
  it.each(files)('%s has finite geometry with normals', (f) => { for (const m of docs.get(f.slice(0, -4))!.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION')!, v = [0, 0, 0]; expect(p.getAttribute('NORMAL'), m.getName()).toBeTruthy(); for (let i = 0; i < a.getCount(); i += 7) expect(a.getElement(i, v).every(Number.isFinite), m.getName()).toBe(true); } });
  it.each(BIKE_IDS)('%s has the full rig', (b) => { for (const n of ['steer', 'wheelF', 'wheelR', 'crank', 'pedalL', 'pedalR', 'hip', 'gripL', 'gripR']) expect(nodes(`bike_${b}`)).toContain(n); });
  it.each(BIKE_IDS)('the %s rider has every bone and joint', (b) => { for (const n of ['dims', 'head', 'body', 'rig', ...RIG_BONES]) expect(nodes(`rider_${b}`)).toContain(n); });
  it('trees keep the texture coordinates their leaves need', () => { for (const m of docs.get('trees')!.getRoot().listMeshes()) for (const p of m.listPrimitives()) if (p.getMaterial()?.getName() === 'foliage') expect(p.getAttribute('TEXCOORD_0'), m.getName()).toBeTruthy(); });
  it.each(['bridge_', 'bike_', 'rider_'])('%s* stays within its triangle budget', (p) => { const max = { bridge_: 260000, bike_: 60000, rider_: 30000 }[p]!; for (const f of files.filter((q) => q.startsWith(p))) expect(tris(f.slice(0, -4)), f).toBeLessThan(max); });
  it('bridges are as long as the real ones', () => { for (const b of info.bridges) { let lo = 1e9, hi = -1e9; for (const n of docs.get(`bridge_${b.id}`)!.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; const w = n.getWorldMatrix(); for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION')!, v = [0, 0, 0]; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); const x = w[0] * v[0] + w[4] * v[1] + w[8] * v[2] + w[12]; const z = w[2] * v[0] + w[6] * v[1] + w[10] * v[2] + w[14]; const q = Math.abs(x) > Math.abs(z) ? x : z; lo = Math.min(lo, q); hi = Math.max(hi, q); } } } const len = b.spans.reduce((s, c) => s + c); expect(hi - lo, b.id).toBeGreaterThan(len - 5); expect(hi - lo, b.id).toBeLessThan(len * 1.35 + 60); } });
});
describe('type', () => {
  const css = readFileSync('src/ui/fonts.css', 'utf8'), ranges = [...css.matchAll(/unicode-range:([^;}]+)/gi)].flatMap((m) => m[1].split(',')).map((r) => r.trim().replace(/^U\+/i, '').split('-').map((h) => parseInt(h, 16))).map(([a, b]) => [a, b ?? a]);
  it('has a glyph for every Japanese character on screen', () => { const text = [readFileSync('src/ui/ui.ts', 'utf8'), readFileSync('src/core/journey.ts', 'utf8'), readFileSync('src/core/bikes.ts', 'utf8'), JSON.stringify(info.landmarks), info.bridges.map((b) => b.jp).join('')].join(''); const missing = [...new Set(text)].filter((c) => /[\u3040-\u30ff\u3400-\u9fff]/.test(c) && !ranges.some(([a, b]) => c.codePointAt(0)! >= a && c.codePointAt(0)! <= b)); expect(missing).toEqual([]); });
  it('ships every font file the stylesheet names', () => { for (const [, u] of css.matchAll(/url\(['"]?([^'")]+)/g)) expect(statSync(`public/fonts/${u.split('/').pop()}`).size).toBeGreaterThan(500); });
});
