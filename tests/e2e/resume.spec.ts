import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, go, onTitle, open, riding, state, test } from './play';
const KEY = 'shimanami-kaido/save';
test('closing the tab and coming back resumes the same ride', async ({ page }) => {
  await open(page); await go(page, { s: 36200, dir: 'north', bike: 'mamachari', hour: 14.5, weather: 'haze' }, 8); const a = await state(page); await page.reload(); await onTitle(page);
  await expect(page.getByTestId('continue')).toContainText('Continue the ride'); await expect(page.getByTestId('continue')).toContainText('to Onomichi by mamachari'); await page.getByTestId('continue').click(); await riding(page); const b = await state(page); expect(b).toMatchObject({ dir: 'north', bike: 'mamachari' }); expect(Math.abs(b.s - a.s)).toBeLessThan(25); expect(Math.abs(b.hour - a.hour)).toBeLessThan(0.1);
});
test('pause, save and finish, then continue from the title', async ({ page }) => { await open(page); await go(page, { s: 52000 }); await page.keyboard.press('Escape'); await expect(page.getByTestId('paused')).toContainText('Ōshima'); const s = (await state(page)).s; await page.getByTestId('quit').click(); await onTitle(page); await page.getByTestId('continue').click(); await riding(page); expect(Math.abs((await state(page)).s - s)).toBeLessThan(15); });
/* The title and the bicycle screen have their own light (16:54 and 9:12), which must never become the ride's. */
for (const [how, leave] of [
  ['closing the tab on the title screen', async () => {}],
  ['looking at the bicycles and going back', async (page) => { await page.getByTestId('new').click(); await expect(page.getByTestId('garage')).toBeVisible(); await page.getByRole('button', { name: 'Back' }).click(); await onTitle(page); }],
  ['closing the tab on the bicycle screen', async (page) => { await page.getByTestId('new').click(); await expect(page.getByTestId('garage')).toBeVisible(); }],
] as [string, (page: Page) => Promise<void>][]) test(`${how} keeps the ride’s time of day`, async ({ page }) => {
  const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).rides.south.hour as number, KEY);
  await open(page); await go(page, { s: 52000, hour: 12.5 }); await page.keyboard.press('Escape'); await expect(page.getByTestId('paused')).toBeVisible(); const { hour } = await state(page); expect(hour).toBeGreaterThan(12.5); expect(hour).toBeLessThan(13);
  await page.getByTestId('quit').click(); await onTitle(page); expect(await saved(), 'leaving the ride saves its hour').toBe(hour);
  await leave(page); expect(await saved()).toBe(hour); await page.reload(); await onTitle(page); expect(await saved(), 'after closing the tab').toBe(hour);
  await page.getByTestId('continue').click(); await riding(page); expect(Math.abs((await state(page)).hour - hour)).toBeLessThan(0.1);
});
test('one ride is kept for each direction', async ({ page }) => { await open(page); await go(page, { s: 12000, dir: 'south' }, 1); await go(page, { s: 60000, dir: 'north' }, 1); await page.reload(); await onTitle(page); await expect(page.getByTestId('continue')).toContainText('to Onomichi'); await expect(page.getByRole('button', { name: /continue/i })).toHaveCount(1); // one way on, not two
  await page.getByTestId('new').click(); await page.getByTestId('plan').click(); await page.getByTestId('from').selectOption({ label: 'Where you left off: Innoshima' }); await page.getByTestId('start').click(); await riding(page); const b = await state(page); expect(b.dir).toBe('south'); expect(Math.abs(b.s - 12000)).toBeLessThan(40); });
for (const [n, v] of [['damaged', '{"version":2,"rides":{"so'], ['nonsense', '{"version":2,"current":"south","rides":{"south":{"s":"far"}},"settings":5}'], ['from a newer version', '{"version":99,"hello":1}']]) test(`a ${n} save does not stop the game`, async ({ page }) => { await page.addInitScript(([k, x]) => { if (!sessionStorage.getItem('once')) { localStorage.setItem(k, x); sessionStorage.setItem('once', '1'); } }, [KEY, v]); await open(page); await expect(page.getByTestId('begin')).toBeVisible(); });
test('blocked storage: the ride works and the player is told', async ({ page }) => { await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } })); await open(page); await go(page, { s: 5000 }, 1); await page.keyboard.press('Escape'); await expect(page.getByTestId('paused')).toContainText('can’t be saved'); });
for (const [v, where] of [['v1', 'to Onomichi by mamachari'], ['v2', '尾道行き・ママチャリ']]) /* the second was playing in Japanese, and still is */ test(`updating the game from a ${v} save keeps the ride, stamps and settings`, async ({ page }) => {
  const old = readFileSync(`tests/fixtures/saves/${v}.json`, 'utf8'); await page.addInitScript(([k, x]) => { if (!sessionStorage.getItem('once')) { localStorage.setItem(k, x); sessionStorage.setItem('once', '1'); } }, [KEY, old]); await open(page);
  await expect(page.getByTestId('continue')).toContainText(where); const { save } = await state(page); expect(Object.keys(save.stamps).sort()).toEqual(['Innoshima Bridge', 'Tatara Bridge']); expect(save.settings).toMatchObject({ units: 'mi', pace: 2, flow: false, volume: 0.4 });
  await page.getByTestId('continue').click(); await riding(page); const b = await state(page); expect(b).toMatchObject({ dir: 'north', bike: 'mamachari' }); expect(Math.abs(b.s - 36200.5)).toBeLessThan(60);
  await page.keyboard.press('Escape'); await expect(page.getByTestId('paused')).toBeVisible(); const kept = await page.evaluate((k) => [localStorage.getItem(k), localStorage.getItem(`${k}.backup`)], KEY); expect(JSON.parse(kept[0]!).version).toBe(3); expect(kept[1], 'the old save is kept aside').toBe(old); // and the new one opens again
  await page.reload(); await onTitle(page); await expect(page.getByTestId('continue')).toContainText(where);
});
