import os from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

process.env.PITH_E2E_PORT ??= "8004";
process.env.PITH_E2E_CDP_PORT ??= "9223";
process.env.PITH_E2E_HOME ??= path.join(os.tmpdir(), "pith-e2e-desktop-home");

const port = process.env.PITH_E2E_PORT;

export default defineConfig({
  testDir: "./e2e-desktop",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  timeout: 60_000,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node e2e-desktop/server.mjs",
    url: `http://127.0.0.1:${port}/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      PITH_E2E_HOME: process.env.PITH_E2E_HOME,
      PITH_E2E_PORT: port,
      PITH_E2E_CDP_PORT: process.env.PITH_E2E_CDP_PORT,
    },
  },
});
