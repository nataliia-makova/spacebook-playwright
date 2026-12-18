import { defineConfig, devices } from '@playwright/test';
import type { TestResult as AllureTestResult } from 'allure-js-commons';
import { normalizeAllureLabels } from './automation/reporting/allureLabels.js';
import { APP_ORIGIN, LOCAL_DB_PATH } from './automation/support/testConfig.js';

export default defineConfig({
  testDir: './automation/tests',
  outputDir: './automation/test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 45_000,
  expect: { timeout: 5_000 },
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : 2,
  reporter: [
    ['list'],
    ['html', { outputFolder: './automation/playwright-report', open: 'never' }],
    ['allure-playwright', {
    resultsDir: './automation/allure-results',
    listeners: [{
      beforeTestResultWrite: (result: AllureTestResult) => {
        result.labels = normalizeAllureLabels(result.labels);
      },
    }],
    detail: true,
    reportMatchers: true,
    suiteTitle: true,
    environmentInfo: {
      application: 'SpaceBook',
      environment: process.env.CI ? 'CI' : 'Local',
      node_version: process.version,
      timezone: 'Europe/Warsaw',
    },
  }],
  ],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'en-GB',
    timezoneId: 'Europe/Warsaw',
  },
  webServer: {
    // If no local app is running, build it and launch Express on one port.
    // A reused server must respond to the guarded local readiness endpoint.
    // Never automatically delete a database that an existing server may be using.
    command: 'npm run local',
    url: `${APP_ORIGIN}/api/test-support/ready`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
    env: {
      APP_ENV: 'local',
      DB_PATH: LOCAL_DB_PATH,
      APP_ORIGIN,
      PORT: '3001',
    },
  },
  projects: [
    {
      name: 'chromium',
      testMatch: ['**/ui/**/*.spec.ts', '**/mocked/**/*.spec.ts', '**/e2e/**/*.spec.ts'],
      use: { ...devices['Desktop Chrome'], baseURL: APP_ORIGIN },
    },
    {
      name: 'api',
      testMatch: '**/api/**/*.spec.ts',
      use: { baseURL: APP_ORIGIN },
    },
  ],
});
