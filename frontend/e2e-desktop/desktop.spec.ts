import fs from "node:fs";
import path from "node:path";
import { E2E_HOME, editor, menuPath, openTreeChip, preview, readFile, resetState, seedProject, turnOffVi } from "../e2e/helpers";
import { expect, nextWindow, openDesktopApp, test } from "./fixtures";

test.beforeEach(async ({ request }) => {
  await resetState(request);
});

test("the app runs in pywebview against the throwaway home", async ({ app, request }) => {
  await openDesktopApp(app);
  expect(await app.evaluate(() => "pywebview" in window)).toBe(true);
  const { path } = await (await request.get("/api/browse/start-dir")).json();
  expect(path).toBe(E2E_HOME);
});

test("editing and saving a file works in WebView2", async ({ app, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openDesktopApp(app, project);
  await openTreeChip(app, "Alpha");
  await turnOffVi(app);
  await editor(app).click();
  await app.keyboard.press("Control+End");
  await app.keyboard.type("\nDesktop line.");
  await expect(preview(app)).toContainText("Desktop line.");
  await app.keyboard.press("Control+s");
  await expect(app.getByText("Saved ✓")).toBeVisible();
  expect(readFile(project, "a.md")).toContain("Desktop line.");
});

const VIEWERS = [
  { kind: "export", menu: "View HTML/PDF", title: "Export Preview", iframe: "Export preview", content: "Body text." },
  { kind: "report", menu: "Scan Project", title: "Scan Project", iframe: "Analysis report", content: "a.md" },
] as const;

for (const v of VIEWERS) {
  test(`${v.menu} opens a desktop viewer window`, async ({ app, windows, request }) => {
    const project = await seedProject(request, { files: { "a.md": "# Alpha\n\nBody text.\n" }, tree: ["a.md"] });
    await openDesktopApp(app, project);

    const viewer = await nextWindow(windows, () => menuPath(app, v.menu));

    expect(viewer.url()).toBe(new URL(`/api/projects/${project.name}/${v.kind}/viewer`, app.url()).href);
    await expect(viewer).toHaveTitle(v.title);
    await expect(viewer.frameLocator("#content").locator("body")).toContainText(v.content);
    await expect(viewer.getByRole("button", { name: "Save as HTML" })).toBeVisible();
    await expect(viewer.getByRole("button", { name: "Print / Save as PDF" })).toBeVisible();
    await expect(app.getByTitle(v.iframe)).toHaveCount(0);
  });

  test(`${v.menu} viewer Save writes the rendered HTML`, async ({ app, windows, request }) => {
    const project = await seedProject(request, { files: { "a.md": "# Alpha\n\nBody text.\n" }, tree: ["a.md"] });
    const target = path.join(E2E_HOME, "saved.html");
    fs.rmSync(target, { force: true });
    await openDesktopApp(app, project);
    const viewer = await nextWindow(windows, () => menuPath(app, v.menu));

    await viewer.getByRole("button", { name: "Save as HTML" }).click();

    await expect(viewer.locator("#status")).toHaveText(`Saved to ${target}`);
    const expected = await (await request.get(`/api/projects/${project.name}/${v.kind}/html`)).text();
    expect(fs.readFileSync(target, "utf-8")).toBe(expected);
  });
}
