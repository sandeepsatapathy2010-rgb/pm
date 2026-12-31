import { defineConfig, devices } from "@playwright/test";

// Set PLAYWRIGHT_BASE_URL to test an app that is already running.
const externalURL = process.env.PLAYWRIGHT_BASE_URL;

export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: externalURL ?? "http://127.0.0.1:8000",
    trace: "retain-on-failure",
  },
  webServer: externalURL
    ? undefined
    : {
        command: "docker compose up --build",
        cwd: "..",
        url: "http://127.0.0.1:8000/api/hello",
        reuseExistingServer: false,
        timeout: 300_000,
        gracefulShutdown: { signal: "SIGTERM", timeout: 15_000 },
      },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
