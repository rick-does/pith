import fs from "node:fs";
import path from "node:path";
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { E2E_HOME } from "./env";

export { E2E_HOME };

let counter = 0;

export function uniqueId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

export interface SeededProject {
  name: string;
  title: string;
  dir: string;
}

export interface SeedOptions {
  title?: string;
  files?: Record<string, string>;
  tree?: (string | { path: string; children: string[] })[];
}

function node(p: string, title: string, order: number, children: object[] = []) {
  return { path: `../${p}`, title, order, children };
}

function titleOf(files: Record<string, string>, p: string): string {
  return files[p]?.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? p.replace(/\.md$/, "");
}

export async function seedProject(request: APIRequestContext, opts: SeedOptions = {}): Promise<SeededProject> {
  const id = uniqueId("e2e");
  const title = opts.title ?? `Project ${id}`;
  const files = opts.files ?? {};
  const dir = path.join(E2E_HOME, "work", id);
  fs.mkdirSync(dir, { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf-8");
  }
  const created = await request.post(`/api/projects/${id}`, { data: { markdowns_dir: dir, title } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { name } = await created.json();

  if (opts.tree) {
    const root = opts.tree.map((entry, i) => typeof entry === "string"
      ? node(entry, titleOf(files, entry), i)
      : node(entry.path, titleOf(files, entry.path), i, entry.children.map((c, j) => node(c, titleOf(files, c), j))));
    const saved = await request.put(`/api/projects/${name}/collection`, { data: { collection: { root } } });
    expect(saved.ok(), await saved.text()).toBeTruthy();
  }
  await request.get(`/api/projects/${name}/orphans`);
  await setActiveProject(request, name);
  return { name, title, dir };
}

export async function setActiveProject(request: APIRequestContext, name: string | null) {
  const r = await request.put("/api/config/last-project", { data: { project: name } });
  expect(r.ok()).toBeTruthy();
}

export async function resetState(request: APIRequestContext) {
  const projects: { name: string }[] = await (await request.get("/api/projects")).json();
  for (const p of projects) await request.delete(`/api/projects/${p.name}`);
  await setActiveProject(request, null);
  await request.put("/api/prefs", {
    data: {
      title_mode: true, show_indicators: true, show_new_project_file: true, editor_theme: "one-dark",
      apply_fm: true, remove_extra: true, append_body: false,
    },
  });
}

export async function openApp(page: Page, project?: SeededProject) {
  await page.goto("/");
  await expect(page.getByText("Loading...")).toBeHidden();
  if (project) await expect(projectChipLabel(page)).toHaveText(project.title);
}

export function projectChipLabel(page: Page): Locator {
  return page.locator('span[title="Menu"]').locator("xpath=../preceding-sibling::span");
}

export async function openMenu(page: Page) {
  await page.locator('span[title="Menu"]').click();
}

export async function menuPath(page: Page, ...items: string[]) {
  await openMenu(page);
  for (let i = 0; i < items.length; i++) {
    const item = page.getByText(items[i], { exact: true }).last();
    if (i < items.length - 1) await item.hover();
    else await item.click();
  }
}

export function treeChip(page: Page, label: string): Locator {
  return page.locator('[aria-roledescription="sortable"]:not([data-orphan-chip])').filter({
    has: page.getByText(label, { exact: true }),
  });
}

export function unlinkedChip(page: Page, label: string): Locator {
  return page.locator("[data-orphan-chip]").filter({ has: page.getByText(label, { exact: true }) });
}

export async function selectTreeChip(page: Page, label: string) {
  await treeChip(page, label).click();
  await page.waitForTimeout(300);
}

export async function openTreeChip(page: Page, label: string) {
  await treeChip(page, label).dblclick();
}

export async function treeChipMenu(page: Page, label: string, item: string) {
  await treeChip(page, label).getByText("⋮").click();
  await page.getByText(item, { exact: true }).click();
}

export async function dragTo(page: Page, from: Locator, to: Locator, targetXFraction: number) {
  const source = await from.boundingBox();
  const target = await to.boundingBox();
  if (!source || !target) throw new Error("drag source or target not laid out");
  const startX = source.x + 40;
  const startY = source.y + source.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.waitForTimeout(350);
  await page.mouse.move(startX + 8, startY + 2, { steps: 4 });
  await page.mouse.move(target.x + target.width * targetXFraction, target.y + target.height / 2, { steps: 20 });
  await page.waitForTimeout(200);
  await page.mouse.up();
}

export async function getCollection(request: APIRequestContext, project: SeededProject) {
  return (await (await request.get(`/api/projects/${project.name}/collection`)).json()).root as
    { path: string; children: { path: string }[] }[];
}

export async function enableTemplates(request: APIRequestContext, project: SeededProject, template: string) {
  expect((await request.put(`/api/projects/${project.name}/templates`, { data: { enabled: true } })).ok()).toBeTruthy();
  expect((await request.put(`/api/projects/${project.name}/template`, { data: { content: template } })).ok()).toBeTruthy();
}

export function editor(page: Page): Locator {
  return page.locator(".cm-content").first();
}

export function preview(page: Page): Locator {
  return page.getByRole("button", { name: "Print", exact: true }).locator("..");
}

export async function turnOffVi(page: Page) {
  const vi = page.locator("label").filter({ hasText: /^✓?vi$/ });
  if ((await vi.textContent())?.includes("✓")) await vi.click();
  await expect(vi).toHaveText("vi");
}

export function readFile(project: SeededProject, rel: string): string {
  return fs.readFileSync(path.join(project.dir, rel), "utf-8").replace(/\r\n/g, "\n");
}

export function fileExists(project: SeededProject, rel: string): boolean {
  return fs.existsSync(path.join(project.dir, rel));
}

export function readTreeYaml(project: SeededProject): string {
  return fs.readFileSync(path.join(project.dir, ".pith", "tree.yaml"), "utf-8");
}
