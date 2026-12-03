import { test, expect, type Page } from "@playwright/test";
import {
  dragTo, editor, fileExists, getCollection, openApp, resetState, seedProject, treeChip, unlinkedChip,
} from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetState(request);
});

const THREE = { "a.md": "# Alpha\n", "b.md": "# Beta\n", "c.md": "# Gamma\n" };

function unlinkedLabels(page: Page) {
  return page.locator("[data-orphan-chip] span[title]").allTextContents();
}

function unlinkedHeader(page: Page) {
  return page.locator("span").filter({ hasText: /^⚠\s*Unlinked$/ }).locator("..");
}

async function clickUnlinked(page: Page, label: string, modifiers: ("Control" | "Shift")[] = []) {
  await unlinkedChip(page, label).click({ modifiers });
  await page.waitForTimeout(300);
}

test("Ctrl-click selects several files and the arrow adds them all", async ({ page, request }) => {
  const project = await seedProject(request, { files: THREE, tree: [] });
  await openApp(page, project);
  await clickUnlinked(page, "Alpha");
  await clickUnlinked(page, "Gamma", ["Control"]);
  await page.locator('button[title="Add 2 to hierarchy"]').click();
  await expect(treeChip(page, "Alpha")).toBeVisible();
  await expect(treeChip(page, "Gamma")).toBeVisible();
  await expect(unlinkedChip(page, "Beta")).toBeVisible();
});

test("Shift-click selects a range", async ({ page, request }) => {
  const project = await seedProject(request, { files: THREE, tree: [] });
  await openApp(page, project);
  const labels = await unlinkedLabels(page);
  await clickUnlinked(page, labels[0]);
  await clickUnlinked(page, labels[2], ["Shift"]);
  await expect(page.locator('button[title="Add 3 to hierarchy"]')).toBeVisible();
});

test("dragging a box over the Unlinked pane selects the chips under it", async ({ page, request }) => {
  const project = await seedProject(request, { files: THREE, tree: [] });
  await openApp(page, project);
  const chips = page.locator("[data-orphan-chip]");
  const section = chips.first().locator("xpath=ancestor::div[contains(@style, 'width: 360px')][1]");
  const box = await section.boundingBox();
  const first = await chips.first().boundingBox();
  const last = await chips.last().boundingBox();
  if (!box || !first || !last) throw new Error("Unlinked pane not laid out");
  await page.mouse.move(box.x + 340, first.y - 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, last.y + last.height - 2, { steps: 10 });
  await page.mouse.up();
  await expect(page.locator('button[title="Add 3 to hierarchy"]')).toBeVisible();
});

test("the left arrow key adds the selected files to the hierarchy", async ({ page, request }) => {
  const project = await seedProject(request, { files: THREE, tree: [] });
  await openApp(page, project);
  await clickUnlinked(page, "Beta");
  await page.keyboard.press("ArrowLeft");
  await expect(treeChip(page, "Beta")).toBeVisible();
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path)).toEqual(["../b.md"]);
});

test("up and down arrow keys reorder a selected file and switch to Custom order", async ({ page, request }) => {
  const project = await seedProject(request, { files: THREE, tree: [] });
  await openApp(page, project);
  const before = await unlinkedLabels(page);
  await clickUnlinked(page, before[2]);
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => unlinkedLabels(page)).toEqual([before[0], before[2], before[1]]);
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => unlinkedLabels(page)).toEqual(before);
  await unlinkedHeader(page).getByText("⋮").click();
  await page.getByText("Sort by", { exact: true }).hover();
  await expect(page.getByText("Custom", { exact: true })).toHaveCSS("font-weight", "600");
});

test("Sort by A→Z orders the Unlinked files by title", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "z.md": "# Zulu\n", "m.md": "# Mike\n", "a.md": "# Alpha\n" },
    tree: [],
  });
  await openApp(page, project);
  await unlinkedHeader(page).getByText("⋮").click();
  await page.getByText("Sort by", { exact: true }).hover();
  await page.getByText("A→Z", { exact: true }).click();
  await expect.poll(() => unlinkedLabels(page)).toEqual(["Alpha", "Mike", "Zulu"]);
});

test("dragging one Unlinked chip onto another reorders them", async ({ page, request }) => {
  const project = await seedProject(request, { files: THREE, tree: [] });
  await openApp(page, project);
  const before = await unlinkedLabels(page);
  await dragTo(page, unlinkedChip(page, before[2]), unlinkedChip(page, before[0]), 0.5);
  await expect.poll(() => unlinkedLabels(page)).toEqual([before[2], before[0], before[1]]);
});

test("dragging one of several selected Unlinked chips moves them all", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { ...THREE, "t.md": "# Top\n" },
    tree: ["t.md"],
  });
  await openApp(page, project);
  await clickUnlinked(page, "Alpha");
  await clickUnlinked(page, "Beta", ["Control"]);
  await dragTo(page, unlinkedChip(page, "Alpha"), treeChip(page, "Top"), 0.2);
  await expect(treeChip(page, "Alpha")).toBeVisible();
  await expect(treeChip(page, "Beta")).toBeVisible();
  await expect(unlinkedChip(page, "Gamma")).toBeVisible();
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path).sort())
    .toEqual(["../a.md", "../b.md", "../t.md"]);
});

test("the pane's New file creates an Unlinked file and opens it", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await openApp(page, project);
  let alerted = "";
  page.on("dialog", async d => { alerted = d.message(); await d.dismiss(); });
  await unlinkedHeader(page).getByText("⋮").click();
  await page.getByText(/New file$/).click();
  await page.getByPlaceholder("filename.md").fill("loose-note");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-orphan-chip]")).toHaveCount(1);
  expect(fileExists(project, "loose-note.md")).toBeTruthy();
  await expect.poll(async () => (await getCollection(request, project)).map(n => n.path)).toEqual(["../a.md"]);
  await expect(page.locator(".editor-tab")).toHaveCount(1);
  expect(alerted).toBe("");
  await expect(editor(page)).toBeVisible();
});

test("hovering the eye icon reveals every Unlinked chip's controls", async ({ page, request }) => {
  const project = await seedProject(request, { files: THREE, tree: [] });
  await openApp(page, project);
  const dots = page.locator("[data-orphan-chip]").getByText("⋮");
  await expect(dots).toHaveCount(0);
  await page.locator('span[title="Reveal all chip status"]').hover();
  await expect(dots).toHaveCount(3);
  await page.mouse.move(5, 500);
  await expect(dots).toHaveCount(0);
});

test("clicking the Unlinked header collapses and expands the pane", async ({ page, request }) => {
  const project = await seedProject(request, { files: THREE, tree: [] });
  await openApp(page, project);
  const label = page.locator("span").filter({ hasText: /^⚠\s*Unlinked$/ });
  await label.click();
  await expect(page.locator("[data-orphan-chip]")).toHaveCount(0);
  await label.click();
  await expect(page.locator("[data-orphan-chip]")).toHaveCount(3);
});
