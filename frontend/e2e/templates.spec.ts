import { test, expect, type Page } from "@playwright/test";
import {
  editor, enableTemplates, menuPath, openApp, openTreeChip, readFile, resetState, seedProject, uniqueId,
} from "./helpers";

const TEMPLATE = "---\nStatus: draft\nOwner: nobody\n---\n\n# Title\n\n## Summary\n\nWrite a summary.\n";

test.beforeEach(async ({ request }) => {
  await resetState(request);
});

function optionBox(page: Page, label: string) {
  return page.locator("label").filter({ hasText: label }).locator('input[type="checkbox"]').last();
}

async function openTemplateEditorFromFile(page: Page) {
  await page.getByText("Template", { exact: true }).click();
  await page.getByRole("button", { name: "View template" }).click();
  await expect(page.getByRole("heading", { name: "Project Template" })).toBeVisible();
}

test("Apply to open file with default options adds missing keys and drops extra ones", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "---\nStatus: done\nExtra: x\n---\n\n# Alpha\n" }, tree: ["a.md"] });
  await enableTemplates(request, project, TEMPLATE);
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await openTemplateEditorFromFile(page);
  await expect(optionBox(page, "Update frontmatter")).toBeChecked();
  await expect(optionBox(page, "Remove extra frontmatter keys")).toBeChecked();
  await expect(optionBox(page, "Append template body")).not.toBeChecked();
  await page.getByRole("button", { name: "Apply to open file" }).click();
  await expect.poll(() => readFile(project, "a.md")).toContain("Owner: nobody");
  const content = readFile(project, "a.md");
  expect(content).toContain("Status: done");
  expect(content).not.toContain("Extra:");
  expect(content).not.toContain("Template content begins here");
  await expect(editor(page)).toContainText("Owner: nobody");
});

test("Apply with Remove extra off and Append body on keeps keys and appends the body", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "---\nStatus: done\nExtra: x\n---\n\n# Alpha\n" }, tree: ["a.md"] });
  await enableTemplates(request, project, TEMPLATE);
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await openTemplateEditorFromFile(page);
  await optionBox(page, "Remove extra frontmatter keys").uncheck();
  await optionBox(page, "Append template body").check();
  await page.getByRole("button", { name: "Apply to open file" }).click();
  await expect.poll(() => readFile(project, "a.md")).toContain("*Template content begins here*");
  const content = readFile(project, "a.md");
  expect(content).toContain("Extra: x");
  expect(content).toContain("Owner: nobody");
  expect(content).toContain("## Summary");
  const prefs = await (await request.get("/api/prefs")).json();
  expect(prefs.remove_extra).toBe(false);
  expect(prefs.append_body).toBe(true);
});

test("Remove extra is disabled while Update frontmatter is off", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await enableTemplates(request, project, TEMPLATE);
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await openTemplateEditorFromFile(page);
  await optionBox(page, "Update frontmatter").uncheck();
  await expect(optionBox(page, "Remove extra frontmatter keys")).toBeDisabled();
});

test("Save template changes the project template", async ({ page, request }) => {
  const project = await seedProject(request, { files: { "a.md": "# Alpha\n" }, tree: ["a.md"] });
  await enableTemplates(request, project, TEMPLATE);
  await openApp(page, project);
  await menuPath(page, "Template", "View template");
  const box = page.getByRole("heading", { name: "Project Template" }).locator("../..").locator(".cm-content");
  await box.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n## Extra Section\n");
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page.getByRole("heading", { name: "Project Template" })).toHaveCount(0);
  const saved = await (await request.get(`/api/projects/${project.name}/template`)).json();
  expect(saved.content).toContain("## Extra Section");
});

test("Compliance lists files, applies to the selected ones only, and follows the checkboxes", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "---\nStatus: done\n---\n\n# Alpha\n", "b.md": "---\nStatus: done\n---\n\n# Beta\n" },
    tree: ["a.md", "b.md"],
  });
  await enableTemplates(request, project, TEMPLATE);
  await openApp(page, project);
  await menuPath(page, "Template", "Compliance");
  await expect(page.getByText("2 files out of compliance.")).toBeVisible();
  await expect(page.getByText("Missing keys:").first()).toBeVisible();
  await expect(page.getByText("(2 selected)")).toBeVisible();

  await page.locator("label").filter({ hasText: "Beta" }).locator('input[type="checkbox"]').uncheck();
  await expect(page.getByRole("button", { name: "Apply to 1 file" })).toBeVisible();
  await page.getByRole("button", { name: "Apply to 1 file" }).click();
  await expect.poll(() => readFile(project, "a.md")).toContain("Owner: nobody");
  expect(readFile(project, "b.md")).not.toContain("Owner:");

  await menuPath(page, "Template", "Compliance");
  await expect(page.getByText("1 file out of compliance.")).toBeVisible();
  await optionBox(page, "Update frontmatter").uncheck();
  await expect(page.getByText("All files conform to the selected checks.")).toBeVisible();
  await optionBox(page, "Append template body").check();
  await expect(page.getByText("Missing headings:").first()).toBeVisible();
});

test("Use as template saves a named template that Apply template can use", async ({ page, request }) => {
  const project = await seedProject(request, {
    files: { "a.md": "---\nTeam: docs\n---\n\n# Alpha\n", "b.md": "# Beta\n" },
    tree: ["a.md", "b.md"],
  });
  await enableTemplates(request, project, TEMPLATE);
  const name = uniqueId("named");
  await openApp(page, project);
  await openTreeChip(page, "Alpha");
  await page.getByText("Template", { exact: true }).click();
  await page.getByRole("button", { name: "Use as template" }).click();
  await page.getByPlaceholder("template name").fill(name);
  await page.getByRole("button", { name: "Save", exact: true }).last().click();
  await expect(page.getByText("Saved as template ✓")).toBeVisible();
  const templates: string[] = await (await request.get("/api/templates")).json();
  expect(templates.some(t => t.includes(name))).toBeTruthy();

  await page.locator('button[title="Close editor"]').click();
  await openTreeChip(page, "Beta");
  await page.getByText("Template", { exact: true }).click();
  await page.getByRole("button", { name: "Apply template" }).click();
  await page.getByText(name, { exact: true }).click();
  await expect(page.getByText("Applied ✓")).toBeVisible();
  await expect.poll(() => readFile(project, "b.md")).toContain("Team: docs");
});
