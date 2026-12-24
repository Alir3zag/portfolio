import { defineConfig, devices } from '@playwright/test';

// CHROMIUM_PATH lets you use a Chrome that is already on your computer.
const chrome = process.env.CHROMIUM_PATH
  ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } }
  : {};
const desktop = { viewport: { width: 1280, height: 720 } };

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173' },
  webServer: {
    command: 'node scripts/serve.mjs dist',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'], ...desktop, ...chrome } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], ...desktop } },
    { name: 'safari', use: { ...devices['Desktop Safari'], ...desktop } },
    { name: 'android', use: { ...devices['Pixel 7'], ...chrome } },
    { name: 'iphone', use: { ...devices['iPhone 14'] } },
  ],
});
