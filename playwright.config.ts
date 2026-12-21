import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // Each long flow signs up a new business: more at once overloads `next dev`.
  workers: 2,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL, trace: "on-first-retry" },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Optional: reuse an installed Chrome instead of downloading Playwright's.
        launchOptions: { executablePath: process.env.CHROME_PATH || undefined },
      },
    },
    {
      name: "mobile",
      // The long flow runs on desktop only; mobile checks the public basics.
      grep: /not found/,
      use: {
        ...devices["Pixel 7"],
        launchOptions: { executablePath: process.env.CHROME_PATH || undefined },
      },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        // The app must run with RESEND_API_KEY and RESEND_API_URL set to it.
        {
          command: "pnpm mail:local",
          url: "http://127.0.0.1:3026",
          reuseExistingServer: !process.env.CI,
        },
        {
          command: "pnpm start",
          url: baseURL,
          reuseExistingServer: !process.env.CI,
        },
      ],
});
