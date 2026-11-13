import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

if (existsSync(".env.e2e.local")) process.loadEnvFile(".env.e2e.local");

const live = process.env.E2E_MODE === "live";

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:3100", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    ...(live
      ? []
      : [
          {
            name: "tablet",
            use: { ...devices["iPad Mini"], browserName: "chromium" as const },
          },
          { name: "mobile", use: { ...devices["Pixel 7"] } },
        ]),
  ],
  webServer: {
    command: "npm run start -- --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: live
      ? {}
      : {
          NEXT_PUBLIC_SUPABASE_URL: "",
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
        },
  },
});
