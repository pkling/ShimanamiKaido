import { expect, test as base, type Page } from '@playwright/test';
type G = { mode: string; paint: number; pals: { s: number; v: number; want: number; lateral: number; dir: number }[]; store: { length: number }; state(): { mode: string; s: number; v: number; lateral: number; dir: string; bike: string; hour: number; frames: number; auto: boolean; stats: { calls: number; tris: number }; save: { settings: Record<string, unknown>; stamps: Record<string, number> } }; debugGo(o: object): Promise<void>; world: { traffic: { cars: { u: number; dir: number; v: number; want: number; truck: boolean; passing: boolean; lateral: number }[] }; scene: { getObjectByName(n: string): unknown }; info: { bridges: { id: string; s: [number, number] }[] } } };
declare global { interface Window { __game: G } }
/** Fails any test in which the page logs an error, throws, or asks for something that isn't there. */
export const test = base.extend<{ clean: string[] }>({
  clean: [async ({ page, baseURL }, use) => {
    const bad: string[] = [], root = new URL(baseURL!).pathname; page.on('pageerror', (e) => bad.push(`threw: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error' || /THREE\.|shader/i.test(m.text())) { if (!/GPU stall|ReadPixels/.test(m.text())) bad.push(m.text().slice(0, 600)); } });
    page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); }); page.on('request', (r) => { const u = new URL(r.url()); if (/^http/.test(u.protocol) && (u.origin !== new URL(baseURL!).origin || !u.pathname.startsWith(root))) bad.push(`outside the site: ${r.url()}`); });
    await use(bad); expect(bad).toEqual([]);
  }, { auto: true }],
});
export { expect };
/** Tests of behaviour look at small pictures, one frame in eight: drawing in software is what takes the time, not the ride. */
export const QUICK = 'test=1&res=0.3&paint=8';
export const open = async (page: Page, q = `quality=low&nopals=1&${QUICK}`) => { await page.goto(`./?${q}`); await onTitle(page); };
export const onTitle = async (page: Page) => { await expect(page.getByTestId('title')).toBeVisible(); await page.waitForFunction(() => window.__game.mode === 'title' && document.querySelector('.load.gone')); };
export const state = (page: Page) => page.evaluate(() => window.__game.state());
export const riding = async (page: Page) => { await page.waitForFunction(() => window.__game.mode === 'ride', null, { timeout: 60_000 }); };
export const go = async (page: Page, o: object, frames = 5) => { await page.evaluate(async ({ o, frames }) => { const g = window.__game; await g.debugGo(o); const n = g.state().frames; await new Promise<void>((f) => { const c = () => (g.state().frames > n + frames ? f() : void setTimeout(c, 20)); c(); }); }, { o, frames }); };
/** Settle at a place without drawing, then draw a few whole frames of it and hold the last, so that nothing competes with the screenshot. */
export const picture = async (page: Page, o: object) => { await page.evaluate(() => { window.__game.paint = 1e9; }); await go(page, o, 40); await page.evaluate(async () => { const g = window.__game; g.paint = 1; const n = g.state().frames; await new Promise<void>((f) => { const c = () => (g.state().frames > n + 2 ? f() : void setTimeout(c, 5)); c(); }); g.paint = 1e9; }); };
/** Colour statistics of a screenshot band, given as fractions of the height. */
export const look = async (page: Page, png: Buffer, y0 = 0, y1 = 1) => page.evaluate(async ({ b, y0, y1 }) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob()), c = new OffscreenCanvas(i.width, i.height), x = c.getContext('2d')!; x.drawImage(i, 0, 0); const a = Math.floor(i.height * y0), d = x.getImageData(0, a, i.width, Math.max(1, Math.floor(i.height * (y1 - y0)))).data; let r = 0, g = 0, bl = 0, l2 = 0, black = 0; const n = d.length / 4; for (let k = 0; k < d.length; k += 4) { r += d[k]; g += d[k + 1]; bl += d[k + 2]; const l = (d[k] + d[k + 1] + d[k + 2]) / 3; l2 += l * l; if (l < 4) black++; } const m = (r + g + bl) / 3 / n; return { r: r / n, g: g / n, b: bl / n, mean: m, sd: Math.sqrt(Math.max(0, l2 / n - m * m)), black: black / n }; }, { b: png.toString('base64'), y0, y1 });
