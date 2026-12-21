import { defineConfig } from '@playwright/test'
import { loadE2eEnv } from './env'

// Roles & permissions end-to-end test against a LOCAL stack (see e2e/README.md).
// Credentials and URLs come from .env.e2e.local (git-ignored), never from tracked files.
const env = loadE2eEnv()

export default defineConfig({
  testDir: '.',
  testMatch: '*.e2e.ts', // not *.spec.ts / *.test.ts, so Vitest never picks these up
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 240_000,
  expect: { timeout: 30_000 },
  reporter: [['list'], ['html', { outputFolder: './playwright-report', open: 'never' }]],
  use: {
    headless: process.env.E2E_HEADED !== '1',
    viewport: { width: 1400, height: 1000 },
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: {
      ...(env.E2E_BROWSER_PATH ? { executablePath: env.E2E_BROWSER_PATH } : {}),
      slowMo: process.env.E2E_HEADED === '1' ? 250 : 0, // watchable pace when headed
    },
  },
})
