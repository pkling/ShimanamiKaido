import type { Page } from '@playwright/test';
import { QUICK, expect, go, onTitle, open, riding, state, test } from './play';
const JP = /[\u3040-\u30ff\u3400-\u9fff]/;
/** Text nodes on show that are still English, leaving out names, units and things that stay as they are. */
const english = (page: Page) => page.evaluate(() => { const out: string[] = [], w = document.createTreeWalker(document.getElementById('ui')!, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const e = w.currentNode.parentElement!, t = w.currentNode.textContent!.trim(); if (/[A-Za-z]{3,}/.test(t) && !/[\u3040-\u30ff\u3400-\u9fff]/.test(t) && !e.closest('[lang=en], kbd, a, .load') && e.offsetParent) out.push(t); } return out; });
test('the language can be switched on the title screen, and is kept', async ({ page }) => {
  await open(page); await expect(page.locator('html')).toHaveAttribute('lang', 'en'); await expect(page.getByTestId('begin')).toHaveText('Choose a bike');
  await page.getByRole('button', { name: '日本語' }).click(); await expect(page.locator('html')).toHaveAttribute('lang', 'ja'); await expect(page.getByTestId('begin')).toHaveText('自転車を選ぶ'); await expect(page.getByRole('button', { name: '日本語' })).toBeFocused(); expect(await english(page)).toEqual([]);
  await page.reload(); await onTitle(page); await expect(page.getByTestId('begin')).toHaveText('自転車を選ぶ'); await page.getByRole('button', { name: 'English' }).click(); await expect(page.getByTestId('begin')).toHaveText('Choose a bike'); await expect(page).toHaveTitle('Shimanami Kaidō');
});
test('every screen is in Japanese when Japanese is chosen', async ({ page }) => {
  await open(page, `quality=low&nopals=1&lang=ja&${QUICK}`); const clear = async (at: string) => { expect(await english(page), at).toEqual([]); };
  await page.getByTestId('settings').click(); await clear('settings'); await page.getByTestId('close').click(); await page.getByRole('button', { name: 'スタンプ帳' }).click(); await clear('stamps'); await page.getByRole('button', { name: '閉じる' }).click(); await page.getByRole('button', { name: 'この地図について' }).click(); await expect(page.locator('.credits')).toContainText('OpenStreetMap contributors'); await page.getByRole('button', { name: '閉じる' }).click();
  await page.getByTestId('begin').click(); await expect(page.getByTestId('garage')).toBeVisible(); for (const b of ['電動アシスト自転車', 'ママチャリ', '子ども用マウンテンバイク', 'クロスバイク']) { await page.getByRole('button', { name: b }).click(); await expect(page.locator('.who h2')).toHaveText(b); await clear(b); }
  await page.getByTestId('plan').click(); await clear('planner'); await page.getByTestId('start').click(); await riding(page); await clear('ride'); await expect(page.locator('.track')).toContainText('今治まで');
  await go(page, { s: 36238 }, 2); await expect(page.locator('.card p')).toContainText('鳴き龍'); await page.keyboard.press('KeyC'); await expect(page.locator('.toast')).toHaveText(JP); await page.keyboard.press('Escape'); await onTitle(page); await clear('menu on the way'); await expect(page.getByTestId('title')).toContainText('ひと休み'); await page.getByTestId('change').click(); await expect(page.getByTestId('rideon')).toBeVisible(); await clear('changing bicycles');
});
test.describe('a visitor whose browser is Japanese', () => { test.use({ locale: 'ja-JP' }); test('starts in Japanese', async ({ page }) => { await open(page); await expect(page.locator('html')).toHaveAttribute('lang', 'ja'); await expect(page.getByTestId('begin')).toHaveText('自転車を選ぶ'); }); });
test('the planner shows which way you ride', async ({ page }) => {
  await open(page); await page.getByTestId('begin').click(); await page.getByTestId('plan').click(); const map = page.getByTestId('planmap'), head = page.getByTestId('heading'), shot = () => map.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await expect(head).toHaveText('Riding south, from Honshū to Shikoku'); await expect(map).toHaveAttribute('aria-label', /from Mukaishima pier to Imabari Station/); const south = await shot();
  await page.getByRole('button', { name: 'Imabari → Onomichi' }).click(); await expect(head).toHaveText('Riding north, from Shikoku to Honshū'); await expect(map).toHaveAttribute('aria-label', /from Imabari Station to Mukaishima pier/); expect(await shot()).not.toBe(south);
  await page.getByTestId('from').selectOption({ label: 'Tatara Bridge, 多々羅大橋' }); await expect(map).toHaveAttribute('aria-label', /from Tatara Bridge to Mukaishima pier/);
  const c = await page.evaluate(() => { const g = (window.__game as unknown as { ui: { chart: { course(s: number, d: string): number } } }).ui.chart; return [g.course(36000, 'south'), g.course(36000, 'north'), g.course(74144, 'north'), g.course(0, 'south')].map(Math.cos); }); expect(c[0]).toBeLessThan(0); expect(c[1]).toBeGreaterThan(0); expect(c[2]).toBeGreaterThan(0.5); expect(c.every(Number.isFinite)).toBe(true);
  await page.getByTestId('start').click(); await riding(page); expect((await state(page)).dir).toBe('north');
});
/** Loudest and average level at the speakers over a few seconds. */
const level = (page: Page, ms: number) => page.evaluate(async (ms) => { const s = (window.__game as unknown as { sound: { c: AudioContext; out: AudioNode } }).sound, an = s.c.createAnalyser(); an.fftSize = 8192; s.out.connect(an); const b = new Float32Array(8192); let peak = 0, sum = 0, n = 0; const t = performance.now(); while (performance.now() - t < ms) { an.getFloatTimeDomainData(b); for (const v of b) { peak = Math.max(peak, Math.abs(v)); sum += v * v; n++; } await new Promise((f) => setTimeout(f, 100)); } return { peak, rms: Math.sqrt(sum / n) }; }, ms);
test('music plays on the title and bicycle screens after the first touch, and can be switched off', async ({ page }) => {
  await open(page); await page.mouse.click(500, 170); const sound = page.getByTestId('sound'); await expect(sound).toHaveText('Sound on'); const running = () => page.evaluate(() => (window.__game as unknown as { sound: { running: boolean; strings: Map<number, unknown> } }).sound.running); expect(await running()).toBe(true);
  await page.waitForFunction(() => (window.__game as unknown as { sound: { strings: Map<number, unknown> } }).sound.strings.size > 3); const a = await level(page, 3000); expect(a.rms).toBeGreaterThan(0.002); expect(a.peak).toBeLessThan(0.7);
  await page.getByTestId('begin').click(); await expect(page.getByTestId('garage')).toBeVisible(); expect((await level(page, 3000)).rms).toBeGreaterThan(0.001);
  await sound.click(); await expect(sound).toHaveText('Sound off'); await page.waitForTimeout(1500); expect((await level(page, 600)).peak).toBeLessThan(0.002); await page.reload(); await onTitle(page); expect((await state(page)).save.settings).toMatchObject({ muted: true }); await expect(sound).toHaveText('Sound off');
});
