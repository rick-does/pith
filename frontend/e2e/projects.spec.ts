import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import {
  E2E_HOME, menuPath, openApp, projectChipLabel, resetState, seedProject, setActiveProject, treeChip, uniqueId, unlinkedChip,
} from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetState(request);
});

test("no project open shows the start card", async ({ page, request }) => {
  await setActiveProject(request, null);
  await openApp(page);
  await expect(page.getByText("No project open")).toBeVisible();
  await page.getByRole("button", { name: "New project" }).click();
  await expect(page.getByText("New Project", { exact: true })).toBeVisible();
});

test("New Project needs a title before the folder can be set", async ({ page, request }) => {
  await setActiveProject(request, null);
  await openApp(page);
  await page.getByRole("button", { name: "New project" }).click();
  await expect(page.getByText("Enter a project title first.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Browse" })).toBeDisabled();
});

test("creating a project uses ~/pith-projects/<id> and seeds the guide", async ({ page, request }) => {
  await setActiveProject(request, null);
  await openApp(page);
  await page.getByRole("button", { name: "New project" }).click();
  const title = `Dialog ${uniqueId("p")}`;
  const id = title.toLowerCase().replace(/\s+/g, "-");
  await page.getByPlaceholder("My Documentation").fill(title);
  const folder = page.locator("input").nth(1);
  await expect(folder).toHaveValue(new RegExp(`pith-projects[\\\\/]${id}$`));
  await page.getByRole("button", { name: "Create" }).click();
  await expect(projectChipLabel(page)).toHaveText(title);
  await expect(treeChip(page, "Getting Started")).toBeVisible();
  expect(fs.existsSync(path.join(E2E_HOME, "pith-projects", id, ".pith", "tree.yaml"))).toBeTruthy();
});

test("a folder that is already a project is refused", async ({ page, request }) => {
  const existing = await seedProject(request, { files: { "a.md": "# A\n" } });
  await openApp(page, existing);
  await menuPath(page, "Projects", "New project");
  await page.getByPlaceholder("My Documentation").fill(`Dup ${uniqueId("d")}`);
  await page.locator("input").nth(1).fill(existing.dir);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByText(/already a project/)).toBeVisible();
});

test("Open Project filters and switches projects", async ({ page, request }) => {
  const first = await seedProject(request, { title: `Alpha ${uniqueId("o")}`, files: { "a.md": "# A\n" } });
  const second = await seedProject(request, { title: `Beta ${uniqueId("o")}`, files: { "b.md": "# B\n" } });
  await openApp(page, second);
  await menuPath(page, "Projects", "Open project…");
  const dialog = page.getByText("Open Project", { exact: true }).locator("../..");
  await page.getByPlaceholder("Search projects...").fill(first.title);
  await expect(dialog.getByText(second.title, { exact: true })).toHaveCount(0);
  await dialog.getByText(first.title, { exact: true }).click();
  await expect(projectChipLabel(page)).toHaveText(first.title);
});

test("archiving the open project closes it and Open Project can restore it", async ({ page, request }) => {
  await seedProject(request, { files: { "x.md": "# X\n" } });
  const project = await seedProject(request, { title: `Archive ${uniqueId("a")}`, files: { "a.md": "# A\n" } });
  await openApp(page, project);
  await page.locator('span[title="Menu"]').click();
  await page.getByText("Projects", { exact: true }).hover();
  const recent = page.locator("div").filter({ has: page.getByText(project.title, { exact: true }) }).filter({ has: page.locator('span[title="Archive project"]') }).last();
  await recent.locator('span[title="Archive project"]').click();
  await expect(page.getByText("No project open")).toBeVisible();

  await page.getByRole("button", { name: "Open project…" }).click();
  await page.getByPlaceholder("Search projects...").fill(project.title);
  await page.getByText(/Archived \(1\)/).click();
  await page.getByText("Restore", { exact: true }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  const listed = await (await request.get("/api/projects")).json();
  expect(listed.find((p: { name: string }) => p.name === project.name).archived).toBeFalsy();
});

test("the recents list in the Projects flyout switches projects", async ({ page, request }) => {
  const first = await seedProject(request, { title: `Recent One ${uniqueId("r")}`, files: { "a.md": "# A\n" }, tree: ["a.md"] });
  const second = await seedProject(request, { title: `Recent Two ${uniqueId("r")}`, files: { "b.md": "# B\n" }, tree: ["b.md"] });
  await openApp(page, second);
  await page.locator('span[title="Menu"]').click();
  await page.getByText("Projects", { exact: true }).hover();
  await page.getByText(first.title, { exact: true }).click();
  await expect(projectChipLabel(page)).toHaveText(first.title);
  await expect(treeChip(page, "A")).toBeVisible();
});

test("the trash-can on another recent project archives it and keeps the open one", async ({ page, request }) => {
  const other = await seedProject(request, { title: `Other ${uniqueId("t")}`, files: { "a.md": "# A\n" } });
  const current = await seedProject(request, { title: `Current ${uniqueId("t")}`, files: { "b.md": "# B\n" } });
  await openApp(page, current);
  await page.locator('span[title="Menu"]').click();
  await page.getByText("Projects", { exact: true }).hover();
  const row = page.getByText(other.title, { exact: true }).locator("..");
  await row.locator('span[title="Archive project"]').click();
  await expect(projectChipLabel(page)).toHaveText(current.title);
  await expect.poll(async () => {
    const listed = await (await request.get("/api/projects")).json();
    return listed.find((p: { name: string }) => p.name === other.name).archived;
  }).toBe(true);
  await page.locator('span[title="Menu"]').click();
  await page.getByText("Projects", { exact: true }).hover();
  await expect(page.getByText(other.title, { exact: true })).toHaveCount(0);
});

test("a project whose folder is gone shows as not found and can be removed", async ({ page, request }) => {
  const gone = await seedProject(request, { title: `Gone ${uniqueId("g")}`, files: { "a.md": "# A\n" } });
  const current = await seedProject(request, { title: `Here ${uniqueId("g")}`, files: { "b.md": "# B\n" } });
  fs.rmSync(gone.dir, { recursive: true });
  await openApp(page, current);
  await menuPath(page, "Projects", "Open project…");
  await page.getByPlaceholder("Search projects...").fill(gone.title);
  await expect(page.getByText("— folder not found")).toBeVisible();
  await page.getByText("Remove", { exact: true }).click();
  await expect(page.getByText(gone.title)).toHaveCount(0);
  const listed = await (await request.get("/api/projects")).json();
  expect(listed.some((p: { name: string }) => p.name === gone.name)).toBeFalsy();
});

test("a folder dropped into ~/pith-projects becomes a project", async ({ page, request }) => {
  test.setTimeout(45_000);
  const current = await seedProject(request, { files: { "b.md": "# B\n" } });
  await openApp(page, current);
  const id = uniqueId("dropped");
  const discovered = page.waitForResponse(async r =>
    r.url().includes("/api/discover-projects") && (await r.text()).includes(id), { timeout: 25_000 });
  const dropped = path.join(E2E_HOME, "pith-projects", id);
  fs.mkdirSync(dropped, { recursive: true });
  fs.writeFileSync(path.join(dropped, "note.md"), "# Dropped Note\n", "utf-8");
  await discovered;
  await menuPath(page, "Projects", "Open project…");
  await page.getByPlaceholder("Search projects...").fill(id);
  await page.getByText(dropped, { exact: true }).click();
  await expect(unlinkedChip(page, "Dropped Note")).toBeVisible();
  expect(fs.existsSync(path.join(dropped, ".pith", "tree.yaml"))).toBeTruthy();
  expect(fs.existsSync(path.join(dropped, "new-project-guide.md"))).toBeFalsy();
});

test("files added or deleted outside PiTH show up without a reload", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await page.waitForResponse(r => r.url().includes("/file-count"));
  fs.writeFileSync(path.join(project.dir, "later.md"), "# Later\n", "utf-8");
  await expect(unlinkedChip(page, "Later")).toBeVisible({ timeout: 10_000 });
  fs.rmSync(path.join(project.dir, "later.md"));
  await expect(unlinkedChip(page, "Later")).toHaveCount(0, { timeout: 10_000 });
});

test("Hide new project file stops seeding the guide", async ({ page, request }) => {
  const current = await seedProject(request, { files: { "b.md": "# B\n" } });
  await openApp(page, current);
  await menuPath(page, "Settings", "Hide new project file");
  await expect.poll(async () => (await (await request.get("/api/prefs")).json()).show_new_project_file).toBe(false);
  await menuPath(page, "Projects", "New project");
  const title = `No Guide ${uniqueId("n")}`;
  const id = title.toLowerCase().replace(/\s+/g, "-");
  await page.getByPlaceholder("My Documentation").fill(title);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(projectChipLabel(page)).toHaveText(title);
  await expect(treeChip(page, "Getting Started")).toHaveCount(0);
  expect(fs.existsSync(path.join(E2E_HOME, "pith-projects", id, "new-project-guide.md"))).toBeFalsy();
});

test("Project info opens the project notes", async ({ page, request }) => {
  const project = await seedProject(request, { title: `Info ${uniqueId("i")}`, files: { "a.md": "# A\n" } });
  await openApp(page, project);
  await menuPath(page, "Projects", "Project info");
  await expect(page.locator(".cm-content")).toContainText(`# ${project.title} Notes`);
});
