import { defineConfig, devices } from "@playwright/test";

const port = 3100;

// Runs against a production build (`npm run build` first) with no database,
// so the app serves the in-memory launch catalog and never touches Neon.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    env: { DATABASE_URL: "", ADMIN_SECRET: "e2e-admin-secret" },
  },
});
