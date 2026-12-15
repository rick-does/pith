import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";

const ONE_PIXEL_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
import {
  editor, menuPath, openApp, resetState, seedProject, treeChip, unlinkedChip,
} from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetState(request);
});

test("Ctrl+F searches all files and opens a result", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n\nThe zebra runs.\n", "b.md": "# Beta\n\nNothing here.\n", "c.md": "# Gamma\n\nzebra again\n" },
    tree: ["a.md", "b.md"],
  });
  await openApp(page, project);
  await page.keyboard.press("Control+f");
  await page.getByPlaceholder("Search across all files...").fill("zebra");
  await expect(page.getByText("2 matches in 2 files")).toBeVisible();
  await page.getByText("Gamma", { exact: true }).last().click();
  await expect(editor(page)).toContainText("zebra again");
});

test("search with no hits says so", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await page.locator('button[title="Search (Ctrl+F)"]').click();
  await page.getByPlaceholder("Search across all files...").fill("nothing-matches-this");
  await expect(page.getByText("No results found")).toBeVisible();
});

test("Validate links lists broken links per file", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n\n[x](nope.md)\n[y](b.md)\n", "b.md": "# Beta\n" },
    tree: ["a.md", "b.md"],
  });
  await openApp(page, project);
  await menuPath(page, "Validate links");
  await expect(page.getByText("Link Validation")).toBeVisible();
  await expect(page.getByText("1 broken link in 1 file.")).toBeVisible();
  await expect(page.getByText("nope.md", { exact: true })).toBeVisible();
});

test("clicking a file in Link Validation opens it", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n\n[x](nope.md)\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await menuPath(page, "Validate links");
  await page.getByText("../a.md", { exact: true }).click();
  await expect(page.getByText("Link Validation")).toHaveCount(0);
  await expect(editor(page)).toContainText("[x](nope.md)");
});

test("search shows five matching lines per file and counts the rest", async ({ page, request }) => {
  const lines = Array.from({ length: 7 }, (_, i) => `walrus line ${i + 1}`).join("\n\n");
  const project = await seedProject(request, { files: { "a.md": `# Alpha\n\n${lines}\n` }, tree: ["a.md"] });
  await openApp(page, project);
  await page.keyboard.press("Control+f");
  await page.getByPlaceholder("Search across all files...").fill("walrus");
  await expect(page.getByText("7 matches in 1 file")).toBeVisible();
  await expect(page.getByText("+2 more", { exact: true })).toBeVisible();
  await expect(page.getByText(/^walrus line \d$/)).toHaveCount(5);
});

test("the export links files to their sections and embeds images", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n\nSee [beta](b.md).\n\n![pixel](images/pic.png)\n", "b.md": "# Beta\n" },
    tree: ["a.md", "b.md"],
  });
  fs.mkdirSync(path.join(project.dir, "images"));
  fs.writeFileSync(path.join(project.dir, "images", "pic.png"), Buffer.from(ONE_PIXEL_PNG, "base64"));
  await openApp(page, project);
  const popup = page.waitForEvent("popup");
  await menuPath(page, "View HTML/PDF");
  const exported = await popup;
  const link = exported.getByRole("link", { name: "beta", exact: true });
  await expect(link).toHaveAttribute("href", /^#section-\d+$/);
  const target = (await link.getAttribute("href"))!.slice(1);
  await expect(exported.locator(`[id="${target}"]`)).toContainText("Beta");
  await expect(exported.locator('img[alt="pixel"]')).toHaveAttribute("src", /^data:image\/png;base64,/);
});

test("View HTML/PDF opens the export in a new tab", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n\nBody text.\n" }, tree: ["a.md"] });
  await openApp(page, project);
  const popup = page.waitForEvent("popup");
  await menuPath(page, "View HTML/PDF");
  const exported = await popup;
  await expect(exported).toHaveURL(new RegExp(`/api/projects/${project.name}/export/html$`));
  await expect(exported.getByText("Body text.")).toBeVisible();
});

test("Scan Project opens the report in a new tab", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n\nBody text.\n" }, tree: ["a.md"] });
  await openApp(page, project);
  const popup = page.waitForEvent("popup");
  await menuPath(page, "Scan Project");
  const report = await popup;
  await expect(report).toHaveURL(new RegExp(`/api/projects/${project.name}/report/html$`));
  await expect(report.locator("body")).toContainText("a.md");
});

test("Labels switch between titles and filenames", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n", "b.md": "# Beta\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await menuPath(page, "Settings");
  await page.getByRole("button", { name: "Filename", exact: true }).click();
  await expect(treeChip(page, "a.md")).toBeVisible();
  await expect(unlinkedChip(page, "b.md")).toBeVisible();
  await expect.poll(async () => (await (await request.get("/api/prefs")).json()).title_mode).toBe(false);
});

test("status indicators can be hidden", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n\n[x](nope.md)\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await expect(treeChip(page, "Alpha").getByText("⚠")).toBeVisible();
  await menuPath(page, "Settings", "Hide status indicators");
  await expect(treeChip(page, "Alpha").getByText("⚠")).toHaveCount(0);
});

test("the three-dot button and right-click open the chip menu in normal and tight chips", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await expect(treeChip(page, "Alpha").getByText("⋮")).toBeVisible();
  await treeChip(page, "Alpha").click({ button: "right" });
  await expect(page.getByText("View/Edit", { exact: true })).toBeVisible();
  await treeChip(page, "Alpha").getByText("⋮").click();
  await expect(page.getByText("View/Edit", { exact: true })).toHaveCount(0);
  await menuPath(page, "Settings", "Use tight chips for this project");
  const dots = treeChip(page, "Alpha").getByText("⋮");
  await expect(dots).toBeVisible();
  await dots.click();
  await expect(page.getByText("View/Edit", { exact: true })).toBeVisible();
  await dots.click();
  await expect(page.getByText("View/Edit", { exact: true })).toHaveCount(0);
  await treeChip(page, "Alpha").click({ button: "right" });
  await expect(page.getByText("View/Edit", { exact: true })).toBeVisible();
});

test("templates are off for new projects and can be turned on", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await page.locator('span[title="Menu"]').click();
  await page.getByText("Template", { exact: true }).hover();
  await expect(page.getByText("View template", { exact: true })).toHaveCount(0);
  await page.getByText("Turn templates on", { exact: true }).click();
  await menuPath(page, "Template", "Compliance");
  await expect(page.getByText("Template Compliance")).toBeVisible();
});
