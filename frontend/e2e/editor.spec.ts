import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import {
  editor, fileExists, menuPath, openApp, openTreeChip, preview, readFile, resetState, seedProject, treeChip, turnOffVi,
} from "./helpers";

const ONE_PIXEL_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

test.beforeEach(async ({ request }) => {
  await resetState(request);
});

test("double-clicking a chip opens the editor with a live preview", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "---\nTitle: Hidden\n---\n\n# Alpha\n\nSome **bold** text.\n" },
    tree: ["a.md"],
  });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await expect(editor(page)).toContainText("Some **bold** text.");
  await expect(preview(page).getByRole("heading", { name: "Alpha" })).toBeVisible();
  await expect(preview(page).locator("strong")).toHaveText("bold");
  await expect(preview(page)).not.toContainText("Title: Hidden");
});

test("edits mark the tab unsaved and Save writes the file", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await turnOffVi(page);
  await editor(page).click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\nAdded line.");
  await expect(page.locator('.editor-tab [title="Not saved"]')).toHaveCount(1);
  await expect(preview(page)).toContainText("Added line.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved ✓")).toBeVisible();
  await expect(page.locator('.editor-tab [title="Not saved"]')).toHaveCount(0);
  expect(readFile(project, "a.md")).toContain("Added line.");
});

test("Ctrl+S saves and a changed H1 renames the chip", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await turnOffVi(page);
  await editor(page).click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("End");
  await page.keyboard.type(" Prime");
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Saved ✓")).toBeVisible();
  expect(readFile(project, "a.md")).toBe("# Alpha Prime\n");
  await expect(treeChip(page, "Alpha Prime")).toBeVisible();
});

test("vi mode :w saves", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await editor(page).click();
  await page.keyboard.press("G");
  await page.keyboard.press("o");
  await page.keyboard.type("From vi.");
  await page.keyboard.press("Escape");
  await page.keyboard.type(":w");
  await page.keyboard.press("Enter");
  await expect.poll(() => readFile(project, "a.md")).toContain("From vi.");
});

test("each opened file gets a tab and tabs can be closed", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n", "b.md": "# Beta\n" }, tree: ["a.md", "b.md"] });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await page.locator('button[title="Close editor"]').click();
  await openTreeChip(page, "Beta");
  const tabs = page.locator(".editor-tab");
  await expect(tabs).toHaveCount(2);
  await tabs.first().click();
  await expect(editor(page)).toContainText("# Alpha");
  await tabs.first().locator('button[title="Close"]').click();
  await expect(tabs).toHaveCount(1);
  await expect(editor(page)).toContainText("# Beta");
});

test("open tabs come back after a reload", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await expect(page.locator(".editor-tab")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".editor-tab")).toHaveCount(1);
  await expect(editor(page)).toContainText("# Alpha");
});

test("broken links show in the editor and on the chip", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n\n[gone](missing.md)\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await expect(treeChip(page, "Alpha").getByText("⚠")).toBeVisible();
  await openTreeChip(page, "Alpha");
  const banner = page.getByText("Broken links (1)").locator("..");
  await expect(banner).toBeVisible();
  await expect(banner.getByText("missing.md", { exact: true })).toBeVisible();
});

test("Stats, Issues and Structure panels load for the open file", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n\nOne sentence here. Another one here.\n\n## Part\n\nMore words.\n" },
    tree: ["a.md"],
  });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await page.getByText("Stats", { exact: true }).click();
  await expect(page.getByText("Words", { exact: true })).toBeVisible();
  await expect(page.getByText("Sentences", { exact: true })).toBeVisible();
  await page.getByText("Structure", { exact: true }).click();
  const structure = page.getByText("depth 2").locator("../..");
  await expect(structure).toBeVisible();
  await expect(structure.getByText("Part", { exact: true })).toBeVisible();
  await page.getByText("Issues", { exact: true }).click();
  await expect(page.getByText(/heading/).last()).toBeVisible();
});

test("the editor theme choice is saved", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await page.getByRole("button", { name: "Themes" }).click();
  await page.getByText("Solarized Light", { exact: true }).click();
  await expect.poll(async () => (await (await request.get("/api/prefs")).json()).editor_theme).toBe("solarized-light");
});

test("edit, split and preview buttons switch the panes", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  const print = page.getByRole("button", { name: "Print", exact: true });
  await page.getByRole("button", { name: "edit", exact: true }).click();
  await expect(editor(page)).toBeVisible();
  await expect(print).toHaveCount(0);
  await page.getByRole("button", { name: "preview", exact: true }).click();
  await expect(print).toBeVisible();
  await expect(page.locator(".cm-content")).toHaveCount(0);
  await page.getByRole("button", { name: "split", exact: true }).click();
  await expect(print).toBeVisible();
  await expect(editor(page)).toBeVisible();
});

test("Print sends the rendered preview to the browser's print", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n\nPrinted paragraph.\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await page.evaluate(() => {
    const original = Node.prototype.appendChild;
    Node.prototype.appendChild = function <T extends Node>(this: Node, child: T): T {
      const result = original.call(this, child) as T;
      if (child instanceof HTMLIFrameElement && child.contentWindow) {
        const frame = child;
        frame.contentWindow!.print = () => { (window as any).__printed = frame.contentDocument!.body.innerHTML; };
      }
      return result;
    };
  });
  await page.getByRole("button", { name: "Print", exact: true }).click();
  const printed = await page.waitForFunction(() => (window as any).__printed as string | undefined);
  const html = await printed.jsonValue();
  expect(html).toContain("<h1>Alpha</h1>");
  expect(html).toContain("Printed paragraph.");
  expect(html).not.toContain(">Print<");
});

test("vi :x saves and closes the editor", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await editor(page).click();
  await page.keyboard.press("G");
  await page.keyboard.press("o");
  await page.keyboard.type("Closing line.");
  await page.keyboard.press("Escape");
  await page.keyboard.type(":x");
  await page.keyboard.press("Enter");
  await expect(page.locator(".overlay-panel--open")).toHaveCount(0);
  await expect.poll(() => readFile(project, "a.md")).toContain("Closing line.");
  await expect(page.locator(".editor-tab")).toHaveCount(1);
});

test("double-clicking the filename in the editor renames the file", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await page.locator('span[title$="Double-click to rename"]').dblclick();
  await page.locator("input:focus").fill("alpha-renamed");
  await page.keyboard.press("Enter");
  await expect.poll(() => fileExists(project, "alpha-renamed.md")).toBeTruthy();
  expect(fileExists(project, "a.md")).toBeFalsy();
  await expect(page.locator('span[title$="Double-click to rename"]')).toHaveText("alpha-renamed.md");
});

test("right-clicking a tab switches its color", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  const tab = page.locator(".editor-tab").first();
  await expect(tab).toHaveCSS("border-top-color", "rgb(255, 140, 0)");
  await tab.click({ button: "right" });
  await page.getByText("Change to blue", { exact: true }).click();
  await expect(tab).toHaveCSS("border-top-color", "rgb(26, 111, 168)");
  await tab.click({ button: "right" });
  await expect(page.getByText("Change to orange", { exact: true })).toBeVisible();
});

test("spell check marks unknown words and Add to dictionary saves the word", async ({ page, request }) => {
  const word = "zq" + Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8) + "xv";
  const project = await seedProject(request, { files: { "a.md": `# Alpha\n\nThe ${word} is here.\n` }, tree: ["a.md"] });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  const mark = page.locator(".cm-lintRange-hint").filter({ hasText: word });
  await expect(mark).toBeVisible({ timeout: 15_000 });
  await mark.hover();
  await page.getByRole("button", { name: "Add to dictionary" }).click();
  await expect.poll(async () => (await (await request.get("/api/personal-dictionary")).json()).words).toContain(word);
  await expect(mark).toHaveCount(0, { timeout: 10_000 });
});

test("the preview shows images from the images folder", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n\n![pixel](images/pic.png)\n" }, tree: ["a.md"] });
  fs.mkdirSync(path.join(project.dir, "images"));
  fs.writeFileSync(path.join(project.dir, "images", "pic.png"), Buffer.from(ONE_PIXEL_PNG, "base64"));
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  const img = preview(page).locator('img[alt="pixel"]');
  await expect(img).toHaveAttribute("src", `/api/projects/${project.name}/image/pic.png`);
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1);
});

test("the preview renders Mermaid diagrams and highlights code", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n\n```mermaid\ngraph TD\n  Start --> Finish\n```\n\n```js\nconst answer = 42;\n```\n" },
    tree: ["a.md"],
  });
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await expect(preview(page).locator("svg").getByText("Start", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(preview(page).getByText("Mermaid error")).toHaveCount(0);
  await expect(preview(page).locator(".hljs-keyword").filter({ hasText: "const" })).toBeVisible();
});

test("View YAML shows the hierarchy file read-only", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await menuPath(page, "YAML", "View YAML");
  await expect(editor(page)).toContainText("root:");
  await expect(editor(page)).toContainText("../a.md");
});
