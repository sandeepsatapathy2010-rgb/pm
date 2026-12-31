import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:8000";

// The tests reset the board, so they only run against the temporary database
// set up by compose.test.yml. Never point them at an app holding real data.
export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  // All tests share one user and therefore one board.
  workers: 1,
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  webServer: {
    command:
      "docker compose -p pm-test -f compose.yml -f compose.test.yml up --build --force-recreate",
    cwd: "..",
    // Only for the temporary test container. Overrides the real one in .env.
    env: { APP_PASSWORD: "password" },
    url: `${baseURL}/api/hello`,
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
