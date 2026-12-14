import { defineConfig, devices } from '@playwright/test'

const PORT = 3100

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
  },
  projects: [
    // A budget Android-sized screen.
    { name: 'mobile', use: { ...devices['Pixel 5'] } },
  ],
  webServer: {
    command: `npx tsx scripts/dev-local.ts start --memory`,
    env: { PORT: String(PORT), LOCAL_DB_PORT: '54331', LOCAL_DB_MAX_CONNECTIONS: '2', DEMO_PASSWORD: 'e2e-demo-pass', TRUST_PROXY_HEADERS: '1' },
    url: `http://localhost:${PORT}/ru`,
    timeout: 120_000,
    reuseExistingServer: false,
  },
})
