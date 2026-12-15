import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import {
  dragTo, fileExists, getCollection, menuPath, openApp, readFile, readTreeYaml, resetState, seedProject,
  selectTreeChip, treeChip, treeChipMenu, unlinkedChip,
} from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetState(request);
});

test("tree and Unlinked show seeded files by title", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n", "b.md": "# Beta\n", "c.md": "# Gamma\n" },
    tree: [{ path: "a.md", children: ["b.md"] }],
  });
  await openApp(page, project);
  await expect(treeChip(page, "Alpha")).toBeVisible();
  await expect(treeChip(page, "Beta")).toBeVisible();
  await expect(unlinkedChip(page, "Gamma")).toBeVisible();
});

test("an Unlinked file moves into the hierarchy with the arrow button", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n", "b.md": "# Beta\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await unlinkedChip(page, "Beta").click();
  const arrow = page.locator('button[title="Add 1 to hierarchy"]');
  await expect(arrow).toBeVisible();
  await arrow.click();
  await expect(treeChip(page, "Beta")).toBeVisible();
  await expect(unlinkedChip(page, "Beta")).toHaveCount(0);
  await expect.poll(() => readTreeYaml(project)).toContain("../b.md");
});

test("the d-pad nests and unnests a chip", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n", "b.md": "# Beta\n" }, tree: ["a.md", "b.md"] });
  await openApp(page, project);
  await selectTreeChip(page, "Beta");
  await page.locator('button[title="Nest"]').click();
  await expect.poll(async () => (await (await request.get(`/api/projects/${project.name}/collection`)).json()).root[0].children.length).toBe(1);
  await page.locator('button[title="Unnest"]').click();
  await expect.poll(async () => (await (await request.get(`/api/projects/${project.name}/collection`)).json()).root.length).toBe(2);
});

test("dragging a chip right onto another nests it", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n", "b.md": "# Beta\n" }, tree: ["a.md", "b.md"] });
  await openApp(page, project);
  await dragTo(page, treeChip(page, "Beta"), treeChip(page, "Alpha"), 0.8);
  await expect.poll(async () => {
    const root = await getCollection(request, project);
    return root.length === 1 ? root[0].children.map(c => c.path) : [];
  }).toEqual(["../b.md"]);
});

test("dragging a chip onto the left half of another reorders without nesting", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n", "b.md": "# Beta\n", "c.md": "# Gamma\n" },
    tree: ["a.md", "b.md", "c.md"],
  });
  await openApp(page, project);
  await dragTo(page, treeChip(page, "Gamma"), treeChip(page, "Alpha"), 0.2);
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path))
    .toEqual(["../c.md", "../a.md", "../b.md"]);
  expect((await getCollection(request, project)).every(n => n.children.length === 0)).toBeTruthy();
});

test("dragging a tree chip onto Unlinked unlinks it", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n", "b.md": "# Beta\n", "u.md": "# Loose\n" },
    tree: ["a.md", "b.md"],
  });
  await openApp(page, project);
  await dragTo(page, treeChip(page, "Beta"), unlinkedChip(page, "Loose"), 0.5);
  await expect(unlinkedChip(page, "Beta")).toBeVisible();
  await expect(treeChip(page, "Beta")).toHaveCount(0);
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path)).toEqual(["../a.md"]);
  await expect.poll(() => readTreeYaml(project)).not.toContain("b.md");
});

test("dragging an Unlinked chip onto the right half of a tree chip nests it", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n", "u.md": "# Loose\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await dragTo(page, unlinkedChip(page, "Loose"), treeChip(page, "Alpha"), 0.8);
  await expect(treeChip(page, "Loose")).toBeVisible();
  await expect(unlinkedChip(page, "Loose")).toHaveCount(0);
  await expect.poll(async () => (await getCollection(request, project))[0].children.map(c => c.path)).toEqual(["../u.md"]);
});

const FIVE = {
  files: { "a.md": "# Alpha\n", "b.md": "# Beta\n", "c.md": "# Gamma\n", "d.md": "# Delta\n", "e.md": "# Epsilon\n" },
  tree: ["a.md", "b.md", "c.md", "d.md", "e.md"],
};

test("Shift-click selects a run of siblings and the d-pad nests them in order", async ({ page, request }) => {
  const project = await seedProject(request, FIVE);
  await openApp(page, project);
  await selectTreeChip(page, "Beta");
  await treeChip(page, "Delta").click({ modifiers: ["Shift"] });
  await page.locator('button[title="Nest"]').click();
  await expect.poll(async () => {
    const root = await getCollection(request, project);
    return root.map(n => [n.path, n.children.map(c => c.path)]);
  }).toEqual([["../a.md", ["../b.md", "../c.md", "../d.md"]], ["../e.md", []]]);
});

test("the d-pad moves a selected run up and unnests it", async ({ page, request }) => {
  const project = await seedProject(request, FIVE);
  await openApp(page, project);
  await selectTreeChip(page, "Gamma");
  await treeChip(page, "Delta").click({ modifiers: ["Shift"] });
  await page.locator('button[title="Move up"]').click();
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path))
    .toEqual(["../a.md", "../c.md", "../d.md", "../b.md", "../e.md"]);
  await page.locator('button[title="Nest"]').click();
  await expect.poll(async () => (await getCollection(request, project))[0].children.map(c => c.path))
    .toEqual(["../c.md", "../d.md"]);
  await page.locator('button[title="Unnest"]').click();
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path))
    .toEqual(["../a.md", "../c.md", "../d.md", "../b.md", "../e.md"]);
});

test("Shift-click on a chip under another parent selects only that chip", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n", "b.md": "# Beta\n", "c.md": "# Gamma\n" },
    tree: [{ path: "a.md", children: ["b.md"] }, "c.md"],
  });
  await openApp(page, project);
  await selectTreeChip(page, "Gamma");
  await treeChip(page, "Beta").click({ modifiers: ["Shift"] });
  await page.locator('button[title="Unnest"]').click();
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path))
    .toEqual(["../a.md", "../b.md", "../c.md"]);
});

test("dragging one of several selected tree chips onto the right half of another nests them all", async ({ page, request }) => {
  const project = await seedProject(request, FIVE);
  await openApp(page, project);
  await selectTreeChip(page, "Gamma");
  await treeChip(page, "Epsilon").click({ modifiers: ["Shift"] });
  await dragTo(page, treeChip(page, "Delta"), treeChip(page, "Alpha"), 0.8);
  await expect.poll(async () => {
    const root = await getCollection(request, project);
    return root.map(n => [n.path, n.children.map(c => c.path)]);
  }).toEqual([["../a.md", ["../c.md", "../d.md", "../e.md"]], ["../b.md", []]]);
});

test("dragging a tree chip with children onto Unlinked unlinks the children too", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n", "b.md": "# Beta\n", "c.md": "# Gamma\n", "u.md": "# Loose\n" },
    tree: [{ path: "a.md", children: ["b.md"] }, "c.md"],
  });
  await openApp(page, project);
  await dragTo(page, treeChip(page, "Alpha"), unlinkedChip(page, "Loose"), 0.5);
  await expect(unlinkedChip(page, "Alpha")).toBeVisible();
  await expect(unlinkedChip(page, "Beta")).toBeVisible();
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path)).toEqual(["../c.md"]);
});

test("dragging several selected tree chips onto Unlinked unlinks them all", async ({ page, request }) => {
  const project = await seedProject(request, { ...FIVE, files: { ...FIVE.files, "u.md": "# Loose\n" } });
  await openApp(page, project);
  await selectTreeChip(page, "Beta");
  await treeChip(page, "Delta").click({ modifiers: ["Shift"] });
  await dragTo(page, treeChip(page, "Gamma"), unlinkedChip(page, "Loose"), 0.5);
  for (const t of ["Beta", "Gamma", "Delta"]) await expect(unlinkedChip(page, t)).toBeVisible();
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path)).toEqual(["../a.md", "../e.md"]);
});

test("a collapsed chip stays collapsed when the tree changes", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n", "b.md": "# Beta\n", "c.md": "# Gamma\n", "d.md": "# Delta\n" },
    tree: [{ path: "a.md", children: ["b.md"] }, "c.md", "d.md"],
  });
  await openApp(page, project);
  await treeChip(page, "Alpha").locator("svg").first().click();
  await expect(treeChip(page, "Beta")).toHaveCount(0);
  await selectTreeChip(page, "Delta");
  await page.locator('button[title="Move up"]').click();
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path))
    .toEqual(["../a.md", "../d.md", "../c.md"]);
  await expect(treeChip(page, "Beta")).toHaveCount(0);
});

test("Copy to new sub-page duplicates the file as a child", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n\nOriginal body.\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await treeChipMenu(page, "Alpha", "Copy to new sub-page");
  await expect(treeChip(page, "Alpha-copy")).toBeVisible();
  await expect(page.locator(".editor-tab")).toHaveCount(1);
  await expect.poll(() => fileExists(project, "a-copy.md")).toBeTruthy();
  expect(readFile(project, "a-copy.md")).toBe("# Alpha-copy\n\nOriginal body.\n");
  expect(readFile(project, "a.md")).toBe("# Alpha\n\nOriginal body.\n");
  await expect.poll(async () => (await getCollection(request, project))[0].children.map(c => c.path)).toEqual(["../a-copy.md"]);
});

test("New file from the project menu adds a chip and opens it", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await menuPath(page, "File", "New file");
  await page.getByPlaceholder("filename.md").fill("meeting-notes");
  await page.keyboard.press("Enter");
  await expect(treeChip(page, "Meeting Notes")).toBeVisible();
  await expect(page.locator(".editor-tab")).toHaveCount(1);
  expect(fileExists(project, "meeting-notes.md")).toBeTruthy();
});

test("New sub-page creates a child of the chip", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  await treeChipMenu(page, "Alpha", "New sub-page");
  await page.getByPlaceholder("filename.md").fill("child");
  await page.keyboard.press("Enter");
  await expect(treeChip(page, "Child")).toBeVisible();
  await expect.poll(async () => (await (await request.get(`/api/projects/${project.name}/collection`)).json()).root[0].children[0]?.path).toBe("../child.md");
});

test("renaming a file offers to update links that point to it", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n\nSee [b](b.md).\n", "b.md": "# Beta\n" },
    tree: ["a.md", "b.md"],
  });
  await openApp(page, project);
  await treeChipMenu(page, "Beta", "Rename");
  await page.locator("input:focus").fill("renamed");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Update links?")).toBeVisible();
  await page.getByRole("button", { name: "Update links" }).click();
  await expect.poll(() => readFile(project, "a.md")).toContain("[b](renamed.md)");
  expect(fileExists(project, "renamed.md")).toBeTruthy();
  expect(fileExists(project, "b.md")).toBeFalsy();
});

test("renaming onto an existing name is refused", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n", "b.md": "# Beta\n" }, tree: ["a.md", "b.md"] });
  await openApp(page, project);
  const dialog = page.waitForEvent("dialog");
  await treeChipMenu(page, "Beta", "Rename");
  await page.locator("input:focus").fill("a");
  await page.keyboard.press("Enter");
  await (await dialog).accept();
  expect(readFile(project, "a.md")).toBe("# Alpha\n");
  expect(readFile(project, "b.md")).toBe("# Beta\n");
});

test("Delete archives the file and Archived files restores it to Unlinked", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n", "b.md": "# Beta\n" }, tree: ["a.md", "b.md"] });
  await openApp(page, project);
  await treeChipMenu(page, "Beta", "Delete");
  await expect(page.getByText("Delete file", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(treeChip(page, "Beta")).toHaveCount(0);
  expect(fileExists(project, path.join("_archive", "b.md"))).toBeTruthy();

  await menuPath(page, "File", "Archived files…");
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("No archived files.")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(unlinkedChip(page, "Beta")).toBeVisible();
  expect(fileExists(project, "b.md")).toBeTruthy();
});

test("a file missing on disk stays in the tree and can be removed", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n", "b.md": "# Beta\n" }, tree: ["a.md", "b.md"] });
  fs.rmSync(path.join(project.dir, "b.md"));
  await openApp(page, project);
  const label = treeChip(page, "Beta").getByText("Beta", { exact: true });
  await expect(label).toHaveCSS("text-decoration-line", "line-through");
  await treeChipMenu(page, "Beta", "Delete");
  await expect(page.getByText("Remove missing file")).toBeVisible();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(treeChip(page, "Beta")).toHaveCount(0);
  await expect.poll(() => readTreeYaml(project)).not.toContain("b.md");
});

test("Flatten hierarchy moves everything to Unlinked and Restore brings it back", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "# Alpha\n", "b.md": "# Beta\n" },
    tree: [{ path: "a.md", children: ["b.md"] }],
  });
  await openApp(page, project);
  await menuPath(page, "Flatten hierarchy");
  await expect(unlinkedChip(page, "Alpha")).toBeVisible();
  await expect(unlinkedChip(page, "Beta")).toBeVisible();
  await expect(treeChip(page, "Alpha")).toHaveCount(0);

  await menuPath(page, "Restore hierarchy");
  await expect(treeChip(page, "Beta")).toBeVisible();
  const root = (await (await request.get(`/api/projects/${project.name}/collection`)).json()).root;
  expect(root[0].children[0].path).toBe("../b.md");
});
