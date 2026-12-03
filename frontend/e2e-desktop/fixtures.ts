// Attaches Playwright to the running desktop app over CDP. All pywebview windows are pages of one
// WebView2 browser. WebView2 does not let CDP close a page, so viewer windows stay open until the run ends.
import { test as base, chromium, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import type { SeededProject } from "../e2e/helpers";
import { projectChipLabel } from "../e2e/helpers";

export const APP_URL = `http://127.0.0.1:${process.env.PITH_E2E_PORT}/`;
const CDP_URL = `http://127.0.0.1:${process.env.PITH_E2E_CDP_PORT}`;

async function connect(): Promise<Browser> {
  const deadline = Date.now() + 30_000;
  for (;;) {
    try {
      return await chromium.connectOverCDP(CDP_URL);
    } catch (e) {
      if (Date.now() > deadline) throw e;
      await new Promise(r => setTimeout(r, 500));
    }
  }
}

export const test = base.extend<{ windows: BrowserContext; app: Page }, { desktop: Browser }>({
  desktop: [async ({}, use) => {
    await use(await connect());
  }, { scope: "worker" }],

  windows: async ({ desktop }, use) => {
    await use(desktop.contexts()[0]);
  },

  app: async ({ windows }, use) => {
    await expect.poll(() => windows.pages().some(p => p.url() === APP_URL), { timeout: 30_000 }).toBe(true);
    await use(windows.pages().find(p => p.url() === APP_URL)!);
  },
});

export { expect };

export async function openDesktopApp(app: Page, project?: SeededProject) {
  await app.goto(APP_URL);
  await expect(app.getByText("Loading...")).toBeHidden();
  if (project) await expect(projectChipLabel(app)).toHaveText(project.title);
}

export async function nextWindow(windows: BrowserContext, action: () => Promise<void>): Promise<Page> {
  const opened = windows.waitForEvent("page");
  await action();
  const win = await opened;
  await win.waitForLoadState();
  return win;
}
