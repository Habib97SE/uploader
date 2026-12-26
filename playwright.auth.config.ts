import { defineConfig, devices } from "@playwright/test"

import {
  AUTH_PORT,
  AUTH_URL,
  MOCK_B2_PORT,
  MOCK_B2_URL,
} from "./e2e/helpers"
import { e2eWebServerEnv } from "./e2e/web-server-env"

export default defineConfig({
  testDir: "./e2e",
  testMatch: /auth\/.*\.spec\.ts/,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  outputDir: "test-results/auth",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: AUTH_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "Auth Desktop Chrome",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "node e2e/mock-b2.mjs",
      url: `${MOCK_B2_URL}/health`,
      timeout: 30_000,
      reuseExistingServer: false,
      env: e2eWebServerEnv({
        E2E_B2_PORT: MOCK_B2_PORT,
      }),
    },
    {
      command: `npx next dev --port ${AUTH_PORT}`,
      url: AUTH_URL,
      timeout: 120_000,
      reuseExistingServer: false,
      env: e2eWebServerEnv({
        E2E_AUTH_BYPASS: "",
        AUTH_REQUIRED: "1",
        AUTH_SETUP_SECRET: "e2e-setup-secret",
        AUTH_SESSION_SECRET: "e2e-session-secret",
        WEBAUTHN_RP_ID: "localhost",
        WEBAUTHN_RP_NAME: "Gallery backup",
        WEBAUTHN_ORIGIN: AUTH_URL,
        TURSO_DATABASE_URL: "file:.data/e2e-login.sqlite",
        TURSO_AUTH_TOKEN: "",
        BLACKBLAZE_BUCKET_KEY_ID: "e2e-key-id",
        BLACKBLAZE_BUCKET_KEY_NAME: "e2e-key",
        BLACKBLAZE_BUCKET_APPLICATION_KEY: "e2e-app-key",
        BLACKBLAZE_BUCKET_ID: "e2e-bucket-id",
        BLACKBLAZE_BUCKET_NAME: "e2e-gallery",
        BLACKBLAZE_AUTHORIZE_URL: `${MOCK_B2_URL}/b2api/v3/b2_authorize_account`,
      }),
    },
  ],
})
