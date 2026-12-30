/** Which characters each typeface has to carry. Prose is only ever set in the regular weight, so the heading and bold faces can leave it out.
 *  Used by tools/make-fonts.py (prints JSON) and by the tests. */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { NOTES_JA, WORDS } from '../src/core/i18n.ts';
/** Keys shown only in the regular weight. */
export const PROSE = new Set(['lead', 'goNote', 'about', 'notices', 'blurb', 'traits', 'toast', 'note', 'replaces', 'qualityNote', 'paceNote', 'glNote', 'lostNote', 'loadNote', 'load', 'rest', 'saved', 'blocked', 'line', 'hud', 'map', 'hours', 'option', 'first']);
const walk = (o, k, strong) => { if (strong && PROSE.has(k)) return ''; if (typeof o === 'string') return o; if (typeof o === 'function') return o.toString(); return Object.entries(o).map(([q, v]) => walk(v, q, strong)).join(''); };
/** @returns {{ strong: string, all: string }} */
export function fontText(root = new URL('../', import.meta.url)) {
  const read = (p) => readFileSync(new URL(p, root), 'utf8'), world = JSON.parse(read('public/data/world.json')), code = read('src/core/journey.ts') + read('src/ui/ui.ts') + read('src/game.ts');
  const names = [...world.landmarks, ...world.bridges].map((l) => l.en + l.jp).join(''), strong = walk(WORDS, '', true) + names + code; return { strong, all: strong + walk(WORDS, '', false) + Object.values(NOTES_JA).join('') + world.landmarks.map((l) => l.note).join('') };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.stdout.write(JSON.stringify(fontText()));
