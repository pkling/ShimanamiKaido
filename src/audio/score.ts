/** Music for the quiet screens, as data: a koto turning slow phrases over held fifths, a shakuhachi now and then.
 *  Pure functions, so the tests can check that it stays in its scales and never hurries. */
export interface Note { at: number; midi: number; vel: number; voice: 'koto' | 'bass' | 'flute' | 'pad'; dur: number; bend?: boolean }
export const BEAT = 60 / 50, BARS = 4, PHRASE = BEAT * 4 * BARS; // fifty beats a minute
/** Yō, the open scale of folk song, and for one section in four the shadowed in scale. Both on D. */
export const SCALES = { yo: [0, 2, 5, 7, 9], in: [0, 1, 5, 7, 8] } as const;
const ROOTS = { yo: [[0, 7], [-3, 4], [5, 12], [-5, 2]], in: [[0, 7], [5, 12], [-4, 3], [0, 7]] } as const;
/** Melodic shapes in scale steps, with their beats. */
const SHAPES: [number, number][][] = [
  [[0, 4], [1.5, 5], [2, 4], [3, 2]], [[0, 2], [1, 3], [2, 4], [3.5, 7]], [[0, 7], [1, 5], [1.5, 4], [3, 3]], [[0.5, 5], [2, 4], [2.5, 3], [3, 2]], [[0, 0], [1, 2], [2, 4]], [[0, 5], [2, 7], [3, 5]], [[1, 4], [3, 2]], [[0, 9], [1.5, 7], [3, 5]],
];
const step = (scale: readonly number[], n: number) => scale[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5);
export const modeOf = (phrase: number) => (phrase % 8 === 5 || phrase % 8 === 6 ? 'in' : 'yo') as keyof typeof SCALES;
/** One phrase of four bars. `rnd` returns 0..1. */
export function phrase(n: number, rnd: () => number): Note[] {
  const mode = modeOf(n), S = SCALES[mode], out: Note[] = [], D = 62, bar = BEAT * 4; let last = -1;
  for (let b = 0; b < BARS; b++) {
    const t = b * bar, [r0, r1] = ROOTS[mode][(b + n) % 4];
    out.push({ at: t, midi: D - 24 + r0, vel: 0.5, voice: 'bass', dur: 5 }, { at: t + BEAT * 1, midi: D - 12 + r1 - (r1 > 7 ? 12 : 0), vel: 0.24, voice: 'koto', dur: 4 }, { at: t + BEAT * 2, midi: D - 12 + r0, vel: 0.28, voice: 'koto', dur: 4 });
    if (b % 2 === 0) for (const m of [D - 12 + r0, D - 12 + r1]) out.push({ at: t, midi: m, vel: 0.5, voice: 'pad', dur: bar * 2.3 });
    if (b === 3 && rnd() < 0.55) continue; // leave room: ma, the silence between
    let k = Math.floor(rnd() * SHAPES.length); if (k === last) k = (k + 1) % SHAPES.length; last = k;
    for (const [beat, deg] of SHAPES[k]) { const at = t + beat * BEAT + rnd() * 0.03, vel = 0.4 + 0.25 * rnd() - beat * 0.03; if (rnd() < 0.12) out.push({ at: Math.max(0, at - 0.11), midi: D + step(S, deg + 1), vel: vel * 0.45, voice: 'koto', dur: 1 }); out.push({ at, midi: D + step(S, deg), vel, voice: 'koto', dur: 5, bend: beat >= 2 && rnd() < 0.3 }); }
  }
  if (n % 2 === 1) { let at = BEAT * (rnd() < 0.5 ? 2 : 4); for (const deg of [[4, 5, 4], [2, 4, 3], [5, 4, 2], [7, 5, 4]][Math.floor(rnd() * 4)]) { const dur = BEAT * (2.6 + rnd() * 1.6); out.push({ at, midi: D + step(S, deg), vel: 0.5, voice: 'flute', dur }); at += dur + BEAT * 0.25; } }
  if (n % 4 === 3) for (let i = 0; i < 7; i++) out.push({ at: PHRASE - BEAT * 1.6 + i * 0.085, midi: D + step(S, 10 - i), vel: 0.11 + i * 0.012, voice: 'koto', dur: 3 }); // sararin, a brushed run down the strings
  return out.sort((a, b) => a.at - b.at);
}
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** A plucked string (Karplus–Strong): a burst of noise circulating in a delay line that softens it on every pass. */
export function pluckString(f: number, rate: number, secs: number, rnd: () => number = Math.random): Float32Array<ArrayBuffer> {
  const n = Math.floor(rate * secs), out = new Float32Array(n), period = rate / f - 0.5, L = Math.max(2, Math.floor(period)), fr = period - L, pick = Math.max(1, Math.floor(L * 0.17)), raw = new Float32Array(L + 1); let soft = 0, mean = 0;
  for (let i = 0; i <= L; i++) { soft += 0.55 * (rnd() * 2 - 1 - soft); raw[i] = soft; } for (let i = 0; i <= L && i < n; i++) { out[i] = raw[i] - raw[(i + L + 1 - pick) % (L + 1)]; mean += out[i] / (L + 1); } for (let i = 0; i <= L && i < n; i++) out[i] -= mean;
  const loss = Math.pow(0.001, 1 / (f * Math.min(secs, 1.6 + 420 / f))); let prev = 0, peak = 1e-6;
  for (let i = L + 1; i < n; i++) { const read = out[i - L] * (1 - fr) + out[i - L - 1] * fr; out[i] = (read + prev) * 0.5 * loss; prev = read; }
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i])); for (let i = 0; i < n; i++) out[i] *= (0.9 / peak) * Math.min(1, i / 12, (n - i) / (rate * 0.08)); return out;
}
