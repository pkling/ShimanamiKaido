import { defineConfig, devices } from '@playwright/test';
const live = process.env.LIVE_URL; // post-deploy smoke test points at the real site
export default defineConfig({
  testDir: 'tests/e2e', timeout: 150_000, expect: { timeout: 60_000 }, fullyParallel: true, forbidOnly: !!process.env.CI, retries: process.env.CI ? 1 : 0, workers: 2,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: live ?? 'http://localhost:4180/ShimanamiKaido/', viewport: { width: 640, height: 360 }, trace: 'off', screenshot: 'only-on-failure', launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } },
  projects: [{ name: 'desktop', testIgnore: /mobile/ }, { name: 'phone', testMatch: /mobile/, use: { ...devices['Pixel 7'], deviceScaleFactor: 1, viewport: { width: 390, height: 700 } } }],
  webServer: live ? undefined : { command: 'node tools/serve.mjs', url: 'http://localhost:4180/ShimanamiKaido/', reuseExistingServer: !process.env.CI },
});
