import { describe, expect, it } from 'vitest';
import { BEAT, PHRASE, SCALES, hz, modeOf, phrase, pluckString } from '../../src/audio/score';
import { mulberry } from '../../src/core/math';
const tune = Array.from({ length: 32 }, (_, n) => ({ n, notes: phrase(n, mulberry(n + 1)) }));
describe('music for the quiet screens', () => {
  it('melody keeps to the Japanese scale of its phrase', () => { for (const { n, notes } of tune) { const ok = new Set(SCALES[modeOf(n)].map((d) => (62 + d) % 12)); for (const q of notes) if (q.midi >= 62 && q.voice !== 'pad') expect(ok.has(q.midi % 12), `${n}: ${q.midi}`).toBe(true); } });
  it('is slow and leaves silence', () => { expect(60 / BEAT).toBeLessThanOrEqual(60); for (const { notes } of tune) { const melody = notes.filter((q) => q.voice === 'koto' && q.midi >= 62 && q.vel > 0.2 && q.dur > 2); expect(melody.length).toBeGreaterThan(5); expect(melody.length / PHRASE).toBeLessThan(1.2); } });
  it('comes in order and inside its phrase', () => { for (const { notes } of tune) { let t = 0; for (const q of notes) { expect(q.at).toBeGreaterThanOrEqual(t); t = q.at; expect(q.at).toBeLessThan(PHRASE); expect(q.vel).toBeLessThanOrEqual(0.7); } } });
  it('does not repeat itself', () => { const s = new Set(tune.map((t) => t.notes.filter((q) => q.voice === 'koto').map((q) => `${q.at.toFixed(1)}:${q.midi}`).join())); expect(s.size).toBe(tune.length); });
  it('plucks a string that is in tune and dies away', () => {
    for (const midi of [38, 50, 62, 69, 81]) {
      const f = hz(midi), rate = 24000, w = pluckString(f, rate, 3, mulberry(7)), seg = w.subarray(4800, 4800 + 9600); let best = 0, at = 0; const ac = (l: number) => { let s = 0; for (let i = 0; i + l < seg.length; i++) s += seg[i] * seg[i + l]; return s / (seg.length - l); };
      for (let l = Math.floor((rate / f) * 0.8); l < (rate / f) * 1.25; l++) { const v = ac(l); if (v > best) { best = v; at = l; } } const [a, b, c] = [ac(at - 1), best, ac(at + 1)], lag = at + (a - c) / (2 * (a - 2 * b + c)); expect(Math.abs(1200 * Math.log2(rate / lag / f)), `midi ${midi}, cents`).toBeLessThan(12);
      const rms = (i: number) => Math.sqrt(w.subarray(i, i + 2400).reduce((s, v) => s + v * v, 0) / 2400); expect(rms(240)).toBeGreaterThan(rms(60000) * 3); expect(Math.max(...w)).toBeLessThanOrEqual(0.91);
    }
  });
});
