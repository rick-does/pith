import path from "node:path";
import { test, expect } from "@playwright/test";
import {
  enableTemplates, fileExists, getCollection, menuPath, openApp, readFile, resetState, seedProject,
  selectTreeChip, treeChip, treeChipMenu,
} from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetState(request);
});

test("arrow keys nest, unnest and reorder the selected chip", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n", "b.md": "# Beta\n" }, tree: ["a.md", "b.md"] });
  await openApp(page, project);
  await selectTreeChip(page, "Beta");
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => (await getCollection(request, project))[0].children.map(c => c.path)).toEqual(["../b.md"]);
  await page.keyboard.press("ArrowLeft");
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path)).toEqual(["../a.md", "../b.md"]);
  await page.keyboard.press("ArrowUp");
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path)).toEqual(["../b.md", "../a.md"]);
  await page.keyboard.press("ArrowDown");
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path)).toEqual(["../a.md", "../b.md"]);
});

test("clicking a selected chip again deselects it", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await selectTreeChip(page, "Alpha");
  await expect(page.locator('button[title="Nest"]')).toBeVisible();
  await treeChip(page, "Alpha").click();
  await expect(page.locator('button[title="Nest"]')).toBeHidden();
  await expect(page.locator(".editor-tab")).toHaveCount(0);
});

test("Alt+click shows a preview of the file", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n\nPreview line here.\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await treeChip(page, "Alpha").click({ modifiers: ["Alt"] });
  await expect(page.getByText("../a.md", { exact: true })).toBeVisible();
  await expect(page.getByText("Preview line here.", { exact: true })).toBeVisible();
  await expect(page.locator(".editor-tab")).toHaveCount(0);
});

test("the status popup lists Frontmatter, Structure and Links when templates are on", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n", "b.md": "---\nStatus: x\n---\n\n# Beta\n\n## Summary\n" },
    tree: ["a.md", "b.md"],
  });
  await enableTemplates(request, project, "---\nStatus: draft\n---\n\n# Title\n\n## Summary\n");
  await openApp(page, project);
  const warning = treeChip(page, "Alpha").getByText("⚠");
  await expect(warning).toHaveCSS("color", "rgb(204, 136, 0)");
  await warning.click();
  await expect(page.locator('div[title="Frontmatter is non-compliant"]')).toBeVisible();
  await expect(page.locator('div[title="Structure is non-compliant"]')).toBeVisible();
  await expect(page.locator('div[title="Links OK"]')).toBeVisible();
  await page.mouse.click(5, 500);
  await expect(page.locator('div[title="Frontmatter is non-compliant"]')).toHaveCount(0);
  await expect(treeChip(page, "Beta").getByText("⚠")).toHaveCount(0);
});

test("chip tooltips show the full path, and the title too in filename mode", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  const full = path.join(project.dir, "a.md");
  await openApp(page, project);
  await expect(treeChip(page, "Alpha").getByText("Alpha", { exact: true })).toHaveAttribute("title", full);
  await menuPath(page, "Settings");
  await page.getByRole("button", { name: "Filename", exact: true }).click();
  await expect(treeChip(page, "a.md").getByText("a.md", { exact: true })).toHaveAttribute("title", `Alpha\n${full}`);
});

test("Skip in the Update links prompt leaves the links alone", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n\nSee [b](b.md).\n", "b.md": "# Beta\n" },
    tree: ["a.md", "b.md"],
  });
  await openApp(page, project);
  await treeChipMenu(page, "Beta", "Rename");
  await page.locator("input:focus").fill("renamed");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByText("Update links?")).toHaveCount(0);
  expect(fileExists(project, "renamed.md")).toBeTruthy();
  expect(readFile(project, "a.md")).toBe("# Alpha\n\nSee [b](b.md).\n");
  await expect(treeChip(page, "Alpha").getByText("⚠")).toHaveCSS("color", "rgb(204, 0, 0)");
});
