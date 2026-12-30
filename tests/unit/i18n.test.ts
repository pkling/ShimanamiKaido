import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { NOTES_JA, T, WORDS, guessLang, placeName, placeNote, setLang } from '../../src/core/i18n';
import { fmtDuration, islandAt } from '../../src/core/journey';
const info = JSON.parse(readFileSync('public/data/world.json', 'utf8')) as { landmarks: { en: string; jp: string; note: string }[] }, JP = /[\u3040-\u30ff\u3400-\u9fff]/;
type Leaf = [string, string];
const leaves = (o: unknown, path = ''): Leaf[] => typeof o === 'string' ? [[path, o]] : typeof o === 'function' ? [[path, ['south', 'north'].map((d) => String((o as (...a: unknown[]) => unknown)(...(path.endsWith('hours') ? [2, 5] : path.endsWith('some') ? [3, 26] : path.endsWith('.lead') ? [74] : path.endsWith('.goNote') ? ['P', '3 km', d, 'B'] : path.endsWith('.option') ? ['Tatara', '多々羅'] : [d, '4 km', '5'])))).join('|')]] : Object.entries(o as object).flatMap(([k, v]) => leaves(v, `${path}.${k}`));
afterEach(() => setLang('en'));
describe('languages', () => {
  const en = leaves(WORDS.en), ja = leaves(WORDS.ja);
  it('has the same lines in both, none empty', () => { expect(ja.map((l) => l[0])).toEqual(en.map((l) => l[0])); for (const [k, v] of [...en, ...ja]) expect(v.trim(), k).not.toBe(''); });
  it('Japanese is in Japanese', () => { const same = new Set(['.lang', '.hud.kmh', '.hud.mph']); for (const [k, v] of ja) if (!same.has(k)) expect(v, k).toMatch(JP); });
  it('English has no stray Japanese', () => { for (const [k, v] of en) if (!k.endsWith('.option')) expect(v, k).not.toMatch(JP); });
  it('credits the same sources in both', () => { for (const w of ['Copernicus', 'ESA WorldCover', '{osm}', '{overture}', 'MakeHuman', '{odbl}', '{ccby}', '{notices}', 'produced using Copernicus WorldDEM-30 ©', 'do not incur any liability for any use of the Copernicus WorldDEM-30']) for (const l of ['en', 'ja'] as const) expect(WORDS[l].about.join(' '), `${l} ${w}`).toContain(w); });
  it('tells every landmark’s story in Japanese, and no others', () => { expect(Object.keys(NOTES_JA).sort()).toEqual(info.landmarks.map((l) => l.en).sort()); for (const n of Object.values(NOTES_JA)) expect(n).toMatch(JP); });
  it('gives the same figures in both languages', () => { const nums = (s: string) => new Set((s.replace(/,/g, '').match(/\d{3,}/g) ?? [])); for (const l of info.landmarks) for (const n of nums(l.note)) if (n !== '1000') expect(NOTES_JA[l.en], `${l.en} ${n}`).toContain(n); });
  it('names places and times in the language chosen', () => { const l = info.landmarks.find((q) => q.en === 'Tatara Bridge')!; expect(placeName(l)).toBe('Tatara Bridge'); expect(placeNote(l)).toBe(l.note); setLang('ja'); expect(T().title).toBe('しまなみ海道'); expect(placeName(l)).toBe('多々羅大橋'); expect(placeNote(l)).toMatch(JP); expect(placeName(islandAt(40000))).toBe('大三島'); expect(fmtDuration(3900)).toBe('1時間05分'); expect(fmtDuration(300)).toBe('5分'); });
  it('greets a visitor in the first language it shares with them', () => { expect(guessLang(['ja-JP', 'en'])).toBe('ja'); expect(guessLang(['de-DE', 'ja'])).toBe('ja'); expect(guessLang(['en-CA', 'ja'])).toBe('en'); expect(guessLang(['fr'])).toBe('en'); expect(guessLang(undefined)).toBe('en'); });
});
