import { defineConfig, devices } from '@playwright/test';

// Local-only checks of the storefront assistant; no store or provider is contacted.
// The port matches the origin allowed by services/assistant/test/harness.mjs.
const PORT = 4173;

export default defineConfig({
  testDir: './tests/assistant',
  timeout: 12_000,
  expect: { timeout: 3_000 },
  workers: 4,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // Optional: an already installed Chromium, when the matching build is absent.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
    trace: 'off', screenshot: 'off', video: 'off',
  },
  webServer: { command: `node tests/assistant/support/storefront.cjs ${PORT}`, url: `http://127.0.0.1:${PORT}/`, reuseExistingServer: false, timeout: 20_000 },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 640 }, hasTouch: true } },
  ],
});
