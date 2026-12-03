import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import {
  E2E_HOME, fileExists, menuPath, openApp, projectChipLabel, readFile, resetState, seedProject,
  setActiveProject, treeChip, uniqueId, unlinkedChip,
} from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetState(request);
});

function makeOutsideFolder(files: Record<string, string>) {
  const parent = path.join(E2E_HOME, "work", uniqueId("outside-root"));
  const folder = path.join(parent, "source");
  fs.mkdirSync(folder, { recursive: true });
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(folder, name), content, "utf-8");
  return { parent, folder };
}

async function rememberAddFileDir(page: Page, dir: string) {
  await page.addInitScript((d) => localStorage.setItem("pith_add_file_last_dir", d), dir);
}

function dialog(page: Page, heading: string) {
  return page.getByText(heading, { exact: true }).locator("xpath=ancestor::div[contains(@style, 'border-radius: 8px')][1]");
}

test.describe("Add Existing File", () => {
  test("browses to another folder and copies the chosen file into the project", async ({ page, request }) => {
    const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
    const outside = makeOutsideFolder({ "x.md": "# Ex\n", "y.md": "# Why\n" });
    await rememberAddFileDir(page, outside.parent);
    await openApp(page, project);
    await menuPath(page, "File", "Add Existing File");
    const add = dialog(page, "Add Existing File");
    await expect(add.getByText(outside.parent, { exact: true })).toBeVisible();
    await add.getByText("source", { exact: true }).dblclick();
    await expect(add.getByText(outside.folder, { exact: true })).toBeVisible();
    await expect(add.getByText("Files are copied into the project's markdowns folder.")).toBeVisible();
    await add.getByText("x.md", { exact: true }).click();
    await expect(add.getByText("1 file selected")).toBeVisible();
    await add.getByRole("button", { name: "Add" }).click();
    await expect(unlinkedChip(page, "Ex")).toBeVisible();
    expect(readFile(project, "x.md")).toBe("# Ex\n");
    expect(fs.existsSync(path.join(outside.folder, "x.md"))).toBeTruthy();
    expect(fileExists(project, "y.md")).toBeFalsy();
  });

  test("Select all, and the up button goes to the parent folder", async ({ page, request }) => {
    const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
    const outside = makeOutsideFolder({ "x.md": "# Ex\n", "y.md": "# Why\n" });
    await rememberAddFileDir(page, outside.folder);
    await openApp(page, project);
    await menuPath(page, "File", "Add Existing File");
    const add = dialog(page, "Add Existing File");
    await add.getByText("Select all", { exact: true }).click();
    await expect(add.getByText("2 files selected")).toBeVisible();
    await expect(add.getByText("Deselect all", { exact: true })).toBeVisible();
    await add.locator('button[title="Go up"]').click();
    await expect(add.getByText(outside.parent, { exact: true })).toBeVisible();
    await expect(add.getByRole("button", { name: "Add" })).toBeDisabled();
  });

  test("a copied file whose name is taken gets a numbered name and title", async ({ page, request }) => {
    const project = await seedProject(request, { files: { "x.md": "# Ex\n" }, tree: ["x.md"] });
    const outside = makeOutsideFolder({ "x.md": "# Ex\n" });
    await rememberAddFileDir(page, outside.folder);
    await openApp(page, project);
    await menuPath(page, "File", "Add Existing File");
    const add = dialog(page, "Add Existing File");
    await add.getByText("x.md", { exact: true }).click();
    await add.getByRole("button", { name: "Add" }).click();
    await expect(unlinkedChip(page, "Ex-1")).toBeVisible();
    expect(readFile(project, "x-1.md")).toBe("# Ex-1\n");
    expect(readFile(project, "x.md")).toBe("# Ex\n");
  });

  test("browsing inside the project's own folder shows a warning and blocks Add", async ({ page, request }) => {
    const project = await seedProject(request, { files: { "a.md": "# Alpha\n", "b.md": "# Beta\n" }, tree: ["a.md"] });
    await rememberAddFileDir(page, project.dir);
    await openApp(page, project);
    await menuPath(page, "File", "Add Existing File");
    const add = dialog(page, "Add Existing File");
    await expect(add.getByText(/This is the project's own folder/)).toBeVisible();
    await add.getByText("b.md", { exact: true }).click();
    await expect(add.getByText(/file selected/)).toHaveCount(0);
    await expect(add.getByRole("button", { name: "Add" })).toBeDisabled();
  });
});

test.describe("Edit Project Paths", () => {
  test("changing the title renames the project chip", async ({ page, request }) => {
    const project = await seedProject(request, { title: `Before ${uniqueId("t")}`, files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
    await openApp(page, project);
    await menuPath(page, "Projects", "Edit project paths");
    const edit = dialog(page, "Edit Project Paths");
    const newTitle = `After ${uniqueId("t")}`;
    await edit.getByPlaceholder("My Documentation").fill(newTitle);
    await edit.getByRole("button", { name: "Save" }).click();
    await expect(projectChipLabel(page)).toHaveText(newTitle);
    const paths = await (await request.get(`/api/projects/${project.name}/paths`)).json();
    expect(paths.title).toBe(newTitle);
  });

  test("moving the markdowns folder needs a second Save and keeps the hierarchy", async ({ page, request }) => {
    const project = await seedProject(request, { files: { "a.md": "# Alpha\n", "b.md": "# Beta\n" }, tree: ["a.md"] });
    const target = path.join(E2E_HOME, "work", uniqueId("moved"));
    await openApp(page, project);
    await menuPath(page, "Projects", "Edit project paths");
    const edit = dialog(page, "Edit Project Paths");
    await edit.locator("input").nth(1).fill(target);
    await edit.getByRole("button", { name: "Save" }).click();
    await expect(edit.getByText(/PiTH will move the folder/)).toBeVisible();
    expect(fs.existsSync(target)).toBeFalsy();
    await edit.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Edit Project Paths", { exact: true })).toHaveCount(0);
    expect(fs.existsSync(path.join(target, "a.md"))).toBeTruthy();
    expect(fs.existsSync(path.join(target, ".pith", "tree.yaml"))).toBeTruthy();
    expect(fs.existsSync(project.dir)).toBeFalsy();
    await expect(treeChip(page, "Alpha")).toBeVisible();
    await expect(unlinkedChip(page, "Beta")).toBeVisible();
  });

  test("Browse picks a folder into the markdowns field", async ({ page, request }) => {
    const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
    const sibling = path.join(path.dirname(project.dir), uniqueId("pick"));
    fs.mkdirSync(sibling);
    await openApp(page, project);
    await menuPath(page, "Projects", "Edit project paths");
    await dialog(page, "Edit Project Paths").getByRole("button", { name: "Browse" }).click();
    const browser = dialog(page, "Select markdowns directory");
    await expect(browser.getByText(project.dir, { exact: true })).toBeVisible();
    await browser.getByRole("button", { name: "↑" }).click();
    await browser.getByText(path.basename(sibling), { exact: true }).click();
    await browser.getByRole("button", { name: "Select this directory" }).click();
    await expect(dialog(page, "Edit Project Paths").locator("input").nth(1)).toHaveValue(sibling);
  });
});

test.describe("New Project folder browser", () => {
  test("navigates, makes a new folder, and creates the project there", async ({ page, request }) => {
    fs.mkdirSync(path.join(E2E_HOME, "pith-projects"), { recursive: true });
    fs.mkdirSync(path.join(E2E_HOME, "work"), { recursive: true });
    await setActiveProject(request, null);
    await openApp(page);
    await page.getByRole("button", { name: "New project" }).click();
    const title = `Browsed ${uniqueId("b")}`;
    await page.getByPlaceholder("My Documentation").fill(title);
    await page.getByRole("button", { name: "Browse" }).click();

    const browser = dialog(page, "Select markdowns directory");
    await expect(browser.getByText(path.join(E2E_HOME, "pith-projects"), { exact: true })).toBeVisible();
    await browser.getByRole("button", { name: "↑" }).click();
    await expect(browser.getByText(E2E_HOME, { exact: true })).toBeVisible();
    await browser.getByText("work", { exact: true }).dblclick();
    await expect(browser.getByText(path.join(E2E_HOME, "work"), { exact: true })).toBeVisible();

    const folderName = uniqueId("fresh");
    await browser.getByRole("button", { name: "New Folder" }).click();
    await browser.getByPlaceholder("New folder name").fill(folderName);
    await browser.getByRole("button", { name: "Create" }).click();
    await expect(browser.getByText(folderName, { exact: true })).toBeVisible();
    const chosen = path.join(E2E_HOME, "work", folderName);
    expect(fs.existsSync(chosen)).toBeFalsy();
    await browser.getByRole("button", { name: "Select this directory" }).click();

    await expect(page.locator("input").nth(1)).toHaveValue(chosen);
    await page.getByRole("button", { name: "Create" }).click();
    await expect(projectChipLabel(page)).toHaveText(title);
    expect(fs.existsSync(path.join(chosen, ".pith", "tree.yaml"))).toBeTruthy();
  });

  test("Cancel in the browser keeps the default folder", async ({ page, request }) => {
    await setActiveProject(request, null);
    await openApp(page);
    await page.getByRole("button", { name: "New project" }).click();
    await page.getByPlaceholder("My Documentation").fill("Keep Default");
    await page.getByRole("button", { name: "Browse" }).click();
    await dialog(page, "Select markdowns directory").getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator("input").nth(1)).toHaveValue(path.join(E2E_HOME, "pith-projects", "keep-default"));
  });
});
