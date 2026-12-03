// Desktop mode: the frontend checks `"pywebview" in window`, so a stub object makes it take its desktop branches.
import { test, expect, type Page } from "@playwright/test";
import { menuPath, openApp, resetState, seedProject } from "./helpers";

test.beforeEach(async ({ page, request }) => {
  await resetState(request);
  await page.addInitScript(() => { (window as unknown as { pywebview: object }).pywebview = {}; });
});

const VIEWERS = [
  { kind: "export", menu: "View HTML/PDF", overlay: "Export Preview", iframe: "Export preview" },
  { kind: "report", menu: "Scan Project", overlay: "Scan Project", iframe: "Analysis report" },
] as const;

function overlayBar(page: Page, label: string) {
  return page.locator("span", { hasText: new RegExp(`^${label}$`) }).locator("..");
}

for (const v of VIEWERS) {
  test(`${v.menu} asks the backend for a desktop window instead of opening a tab`, async ({ page, request }) => {
    const project = await seedProject(request, { files: { "a.md": "# Alpha\n\nBody text.\n" }, tree: ["a.md"] });
    await openApp(page, project);
    const calls: string[] = [];
    await page.route(`**/api/projects/*/${v.kind}/window`, async route => {
      calls.push(route.request().method() + " " + new URL(route.request().url()).pathname);
      await route.fulfill({ json: { status: "opened" } });
    });
    let popups = 0;
    page.on("popup", () => { popups += 1; });

    await menuPath(page, v.menu);

    await expect.poll(() => calls).toEqual([`POST /api/projects/${project.name}/${v.kind}/window`]);
    await page.waitForTimeout(500);
    expect(popups).toBe(0);
    await expect(page.getByTitle(v.iframe)).toHaveCount(0);
  });

  test(`${v.menu} falls back to an overlay when no desktop window can be opened`, async ({ page, request }) => {
    const project = await seedProject(request, { files: { "a.md": "# Alpha\n\nBody text.\n" }, tree: ["a.md"] });
    await openApp(page, project);
    let popups = 0;
    page.on("popup", () => { popups += 1; });
    const windowCall = page.waitForResponse(r => r.url().endsWith(`/${v.kind}/window`));

    await menuPath(page, v.menu);

    expect((await windowCall).status()).toBe(409);
    const frame = page.frameLocator(`iframe[title="${v.iframe}"]`);
    await expect(frame.locator("body")).toContainText(v.kind === "export" ? "Body text." : "a.md");
    expect(popups).toBe(0);

    await overlayBar(page, v.overlay).getByRole("button", { name: "Close" }).click();
    await expect(page.getByTitle(v.iframe)).toHaveCount(0);
  });
}

test("the viewer page wraps the content in a toolbar and reports save errors", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n\nBody text.\n" }, tree: ["a.md"] });
  await page.goto(`/api/projects/${project.name}/export/viewer`);
  await expect(page.locator("#bar")).toContainText("Export Preview");
  await expect(page.frameLocator("#content").locator("body")).toContainText("Body text.");

  await page.getByRole("button", { name: "Save as HTML" }).click();
  await expect(page.locator("#status")).toHaveText("Desktop windows are not available");
});
