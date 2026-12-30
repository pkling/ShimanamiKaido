import type { Page } from '@playwright/test';
import { expect, go, open, riding, state, test } from './play';
/** Take hold of the yellow line and move it by a share of the profile's width. */
const drag = async (page: Page, by: number) => { const b = (await page.getByTestId('seek').boundingBox())!, w = (await page.locator('.track canvas').boundingBox())!.width, x = b.x + b.width / 2, y = b.y + b.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + by * w * 0.5, y); await page.mouse.move(x + by * w, y); };
for (const dir of ['south', 'north'] as const) test(`dragging the yellow line moves the ride forward and back, ${dir}bound`, async ({ page }) => {
  await open(page); await go(page, { s: 37000, dir, bike: 'ebike' }); const g = dir === 'south' ? 1 : -1, L = await page.evaluate(() => window.__game.store.length), tip = page.locator('.tip');
  for (const by of [0.25, -0.4]) {
    const a = await state(page), odo = () => page.evaluate((d) => (window.__game.state().save as unknown as { rides: Record<string, { odo: number }> }).rides[d].odo, dir), ridden = await odo(); await drag(page, by); await expect(tip).toBeVisible(); expect(Math.abs((await state(page)).s - a.s), 'only a preview until released').toBeLessThan(300);
    await page.mouse.up(); await riding(page); await expect(tip).toBeHidden(); const b = await state(page); expect(Math.abs((b.s - a.s) * g - by * L)).toBeLessThan(600); expect(b).toMatchObject({ dir, bike: 'ebike', mode: 'ride' }); expect(await odo() - ridden, 'skipping is not riding').toBeLessThan(300);
    await page.waitForFunction(({ s, g }) => (window.__game.state().s - s) * g > 1, { s: b.s, g });
  }
});
test('a tap, or Esc during a drag, leaves the rider in place', async ({ page }) => {
  await open(page); await go(page, { s: 20000 }); const near = async () => { const q = await state(page); expect(q.mode).toBe('ride'); expect(Math.abs(q.s - 20000)).toBeLessThan(300); };
  await drag(page, 0); await page.mouse.up(); await near(); await drag(page, 0.3); await page.keyboard.press('Escape'); await expect(page.locator('.tip')).toBeHidden(); await page.mouse.move(400, 300); await page.mouse.up(); await near();
});
test('the line cannot be dragged past the finish', async ({ page }) => { await open(page); await go(page, { s: 60000 }); await drag(page, 0.5); await page.mouse.up(); await riding(page); const L = await page.evaluate(() => window.__game.store.length), s = (await state(page)).s; expect(s).toBeLessThan(L - 6); expect(s).toBeGreaterThan(L - 61); });
test('the line can be moved from the keyboard', async ({ page }) => { await open(page); await go(page, { s: 20000 }); const e = page.getByTestId('seek'); await e.focus(); await e.press('PageUp'); await e.press('ArrowRight'); await expect(e).toHaveAttribute('aria-valuetext', /Ikuchijima, 25\.\d km/); await e.press('Enter'); await riding(page); expect(Math.abs((await state(page)).s - 25500)).toBeLessThan(300); });
