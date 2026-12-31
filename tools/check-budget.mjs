// Fails when the built site outgrows what a visitor on a phone should have to download.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])), files = walk('dist');
const sum = (re, gz) => files.filter((f) => re.test(f)).reduce((s, f) => s + (gz ? gzipSync(readFileSync(f)).length : statSync(f).size), 0) / 1024;
const rows = [['script, gzipped', sum(/\.js$/, true), 260], ['styles, gzipped', sum(/\.css$/, true), 12], ['models', sum(/\.glb$/), 4500], ['world data', sum(/data\//), 3600], ['textures', sum(/textures\//), 2600], ['fonts', sum(/\.woff2$/), 160], ['everything', sum(/./), 12000]];
let bad = 0; for (const [n, v, m] of rows) { const over = v > m; bad += over; console.log(`${over ? 'OVER' : ' ok '}  ${n.padEnd(18)} ${v.toFixed(0).padStart(6)} kB of ${m}`); }
for (const f of files) if (/\.(map|blend|tif|parquet)$/.test(f)) { console.log('OVER  should not ship:', f); bad++; }
process.exit(bad ? 1 : 0);
