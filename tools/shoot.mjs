// node tools/shoot.mjs <outDir> name:s=36000,hour=9,camera=0 ...   (needs `npm run preview` running)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const [out, ...jobs] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const W = +(process.env.W ?? 960), H = +(process.env.H ?? 540), q = process.env.Q ?? 'low', settle = +(process.env.SETTLE ?? 6);
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H } });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('[page]', m.text().slice(0, 900)); }); p.on('pageerror', (e) => console.log('[pageerror]', e.message, e.stack?.slice(0, 500)));
let bad = null; p.on('console', (m) => { if (m.type() === 'error' && /Error/.test(m.text())) bad ??= m.text(); });
const t0 = Date.now(); await p.goto(`${process.env.URL ?? 'http://localhost:4173/'}?test=1&nopals=1&quality=${q}`);
while (!(await p.evaluate(() => window.__game?.mode === 'title' && !!document.querySelector('.load.gone')))) { if (bad || Date.now() - t0 > 60000) { console.log('did not reach the title screen'); await b.close(); process.exit(1); } await p.waitForTimeout(100); } console.log('title in', Date.now() - t0, 'ms');
for (const j of jobs) {
  const [name, args = ''] = j.split(':'), o = Object.fromEntries(args.split(',').filter(Boolean).map((a) => { const [k, v] = a.split('='); return [k, isNaN(+v) ? v : +v]; })); const t = Date.now();
  if (o.s !== undefined) { await p.evaluate(async ({ o, settle }) => { const g = window.__game; await g.debugGo(o); if (!o.hud) document.getElementById('ui').style.display = 'none'; const n = g.frames; await new Promise((f) => { const c = () => (g.frames > n + settle ? f() : setTimeout(c, 30)); c(); }); }, { o, settle }); }
  await p.screenshot({ path: `${out}/${name}.png`, timeout: 60000 }); console.log(name, Date.now() - t, 'ms', JSON.stringify(await p.evaluate(() => window.__game.state().stats)));
}
await b.close();
