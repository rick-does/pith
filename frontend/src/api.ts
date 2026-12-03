import type { CollectionStructure, FileInfo, ProjectInfo } from "./types";

const BASE = "/api";

export const encPath = (path: string) => encodeURIComponent(path);

export interface ImageInfo { name: string; size: number; }

export async function listImages(project: string): Promise<ImageInfo[]> {
  const r = await fetch(`${BASE}/projects/${project}/images`);
  if (!r.ok) throw new Error("Failed to list images");
  return r.json();
}

export async function uploadImages(project: string, files: FileList): Promise<{ uploaded: string[] }> {
  const form = new FormData();
  for (const f of Array.from(files)) form.append("files", f);
  const r = await fetch(`${BASE}/projects/${project}/images`, { method: "POST", body: form });
  if (!r.ok) throw new Error("Upload failed");
  return r.json();
}

export async function deleteImage(project: string, filename: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${project}/image/${encodeURIComponent(filename)}`, { method: "DELETE" });
  if (!r.ok) throw new Error("Failed to delete image");
}

export async function openImagesFolder(project: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${project}/images/open-folder`);
  if (!r.ok) throw new Error("Failed to open images folder");
}

export async function fetchConfig(): Promise<{ recent_projects: string[]; prefs: Record<string, unknown>; active_project?: string | null; files_outside_markdowns_dir?: boolean; pith_projects_dir?: string }> {
  const r = await fetch(`${BASE}/config`);
  if (!r.ok) throw new Error("Failed to fetch config");
  return r.json();
}

export async function fetchPrefs(): Promise<Record<string, unknown>> {
  const r = await fetch(`${BASE}/prefs`);
  if (!r.ok) return {};
  return r.json();
}

export async function savePrefs(prefs: Record<string, unknown>): Promise<void> {
  await fetch(`${BASE}/prefs`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(prefs),
  });
}

export async function setLastProject(project: string | null): Promise<void> {
  await fetch(`${BASE}/config/last-project`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ project }),
  });
}

export async function listProjects(): Promise<ProjectInfo[]> {
  const r = await fetch(`${BASE}/projects`);
  if (!r.ok) throw new Error("Failed to fetch projects");
  return r.json();
}

export async function discoverProjects(): Promise<string[]> {
  const r = await fetch(`${BASE}/discover-projects`);
  if (!r.ok) throw new Error("Failed to discover projects");
  const { created } = await r.json();
  return created as string[];
}

export async function renameProject(name: string, newName: string): Promise<{ new_name: string }> {
  const r = await fetch(`${BASE}/projects/${name}/rename`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ new_name: newName }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.detail ?? "Failed to rename project");
  }
  return r.json();
}

export async function fetchProjectPaths(name: string): Promise<{ title: string; markdowns_dir: string; tree_yaml: string }> {
  const r = await fetch(`${BASE}/projects/${encodeURIComponent(name)}/paths`);
  if (!r.ok) throw new Error("Failed to fetch project paths");
  return r.json();
}

export async function updateProjectPaths(name: string, markdownsDir: string, treeYaml: string, title?: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${encodeURIComponent(name)}/paths`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ markdowns_dir: markdownsDir, tree_yaml: treeYaml, title: title ?? "" }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.detail ?? "Failed to update project paths");
  }
}

export async function openViewerWindow(project: string, kind: "report" | "export"): Promise<void> {
  const r = await fetch(`${BASE}/projects/${encodeURIComponent(project)}/${kind}/window`, { method: "POST" });
  if (!r.ok) throw new Error("Failed to open window");
}

export async function setProjectTight(name: string, enabled: boolean): Promise<void> {
  const r = await fetch(`${BASE}/projects/${encodeURIComponent(name)}/tight`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
  if (!r.ok) throw new Error("Failed to update chip size setting");
}

export async function setProjectTemplates(name: string, enabled: boolean): Promise<void> {
  const r = await fetch(`${BASE}/projects/${encodeURIComponent(name)}/templates`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
  if (!r.ok) throw new Error("Failed to update template setting");
}

export async function createProject(name: string, markdownsDir?: string, treeYaml?: string, title?: string): Promise<string> {
  const r = await fetch(`${BASE}/projects/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ markdowns_dir: markdownsDir ?? "", tree_yaml: treeYaml ?? "", title: title ?? "" }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.detail ?? "Failed to create project");
  }
  return (await r.json()).name ?? name;
}

export async function deleteProject(name: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${name}`, { method: "DELETE" });
  if (!r.ok) throw new Error("Failed to delete project");
}

export async function archiveProject(name: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${name}/archive`, { method: "POST" });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.detail ?? "Failed to archive project");
  }
}

export async function restoreProject(name: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${name}/restore`, { method: "POST" });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.detail ?? "Failed to restore project");
  }
}

export async function fetchProjectMd(project: string): Promise<string> {
  const r = await fetch(`${BASE}/projects/${project}/project-md`);
  if (!r.ok) throw new Error("Failed to fetch project.md");
  const data = await r.json();
  return data.content;
}

export async function saveProjectMd(project: string, content: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${project}/project-md`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: "project.md", content }),
  });
  if (!r.ok) throw new Error("Failed to save project.md");
}

export async function fetchCollection(project: string): Promise<CollectionStructure> {
  const r = await fetch(`${BASE}/projects/${project}/collection`);
  if (!r.ok) throw new Error("Failed to fetch collection");
  return r.json();
}

export async function saveCollection(project: string, collection: CollectionStructure): Promise<void> {
  const r = await fetch(`${BASE}/projects/${project}/collection`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ collection }),
  });
  if (!r.ok) throw new Error("Failed to save collection");
}

export async function fetchMarkdown(project: string, path: string): Promise<string> {
  const r = await fetch(`${BASE}/projects/${project}/markdown/${encPath(path)}`);
  if (!r.ok) throw new Error("File not found");
  const data = await r.json();
  return data.content;
}

export async function saveMarkdown(project: string, path: string, content: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${project}/markdown/${encPath(path)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path, content }),
  });
  if (!r.ok) throw new Error("Failed to save file");
}

export async function createFile(project: string, path: string): Promise<{ path: string }> {
  const r = await fetch(`${BASE}/projects/${project}/markdown/${encPath(path)}`, { method: "POST" });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.detail ?? "Failed to create file");
  }
  return r.json();
}

export async function deleteFile(project: string, path: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${project}/markdown/${encPath(path)}`, { method: "DELETE" });
  if (!r.ok) throw new Error("Failed to delete file");
}

export async function archiveFile(project: string, path: string): Promise<{ archived_as: string | null }> {
  const r = await fetch(`${BASE}/projects/${project}/archive-markdown/${encPath(path)}`, { method: "POST" });
  if (!r.ok) throw new Error("Failed to archive file");
  return r.json();
}

export interface ArchivedFile { path: string; restore_to: string; exists: boolean; }

export async function listArchivedFiles(project: string): Promise<ArchivedFile[]> {
  const r = await fetch(`${BASE}/projects/${encodeURIComponent(project)}/archived`);
  if (!r.ok) throw new Error("Failed to list archived files");
  return r.json();
}

export async function restoreArchivedFile(project: string, path: string): Promise<{ path: string }> {
  const r = await fetch(`${BASE}/projects/${encodeURIComponent(project)}/restore-archived/${encPath(path)}`, { method: "POST" });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.detail ?? "Failed to restore file");
  }
  return r.json();
}

export async function rewriteLinks(project: string, oldPath: string, newPath: string): Promise<{ count: number }> {
  const r = await fetch(`${BASE}/projects/${encodeURIComponent(project)}/links/rewrite`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ old_path: oldPath, new_path: newPath }),
  });
  if (!r.ok) throw new Error("Failed to update links");
  return r.json();
}

export async function renameFile(project: string, oldPath: string, newPath: string): Promise<{ new_path: string }> {
  const r = await fetch(`${BASE}/projects/${project}/rename/${encPath(oldPath)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ new_path: newPath }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.detail ?? "Failed to rename file");
  }
  return r.json();
}

export async function fetchCollectionYaml(project: string): Promise<string> {
  const r = await fetch(`${BASE}/projects/${project}/collection/yaml`);
  if (!r.ok) throw new Error("Failed to fetch YAML");
  const data = await r.json();
  return data.content;
}

export async function saveCollectionYaml(project: string, content: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${project}/collection/yaml`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
  });
  if (!r.ok) {
    const err = await r.json();
    throw new Error(err.detail || "Failed to save YAML");
  }
}

export interface SearchMatch {
  line: number;
  text: string;
}

export interface SearchResult {
  path: string;
  title: string;
  matches: SearchMatch[];
}

export async function searchProject(project: string, query: string): Promise<SearchResult[]> {
  const r = await fetch(`${BASE}/projects/${project}/search?q=${encodeURIComponent(query)}`);
  if (!r.ok) throw new Error("Search failed");
  return r.json();
}

// Unified template

export interface TemplateComplianceItem {
  path: string;
  title: string;
  missing_keys: string[];
  extra_keys: string[];
  missing_headings: string[];
}

export async function fetchTemplate(project: string): Promise<{ content: string }> {
  const r = await fetch(`${BASE}/projects/${project}/template`);
  if (!r.ok) throw new Error("Failed to fetch template");
  return r.json();
}

export async function saveTemplate(project: string, content: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${project}/template`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
  });
  if (!r.ok) throw new Error("Failed to save template");
}

export async function fetchTemplateCompliance(project: string): Promise<TemplateComplianceItem[]> {
  const r = await fetch(`${BASE}/projects/${project}/template/compliance`);
  if (!r.ok) throw new Error("Failed to fetch compliance");
  return r.json();
}

export async function fetchTemplateList(): Promise<string[]> {
  const r = await fetch(`${BASE}/templates`);
  if (!r.ok) throw new Error("Failed to fetch templates");
  return r.json();
}

export async function applyTemplate(project: string, path: string, removeExtra = false, applyFm = true, appendBody = true, templateName?: string): Promise<{ content: string }> {
  const r = await fetch(`${BASE}/projects/${project}/template/apply/${encPath(path)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ remove_extra: removeExtra, apply_fm: applyFm, append_body: appendBody, template_name: templateName ?? null }),
  });
  if (!r.ok) throw new Error("Failed to apply template");
  return r.json();
}

export async function batchApplyTemplate(project: string, files: string[], removeExtra = false, applyFm = true, appendBody = true): Promise<{ updated: string[]; count: number }> {
  const r = await fetch(`${BASE}/projects/${project}/template/batch-apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ files, remove_extra: removeExtra, apply_fm: applyFm, append_body: appendBody }),
  });
  if (!r.ok) throw new Error("Batch apply failed");
  return r.json();
}

export async function useFileAsTemplate(project: string, path: string, content?: string, name?: string): Promise<{ content: string }> {
  const body: Record<string, string> = {};
  if (content !== undefined) body.content = content;
  if (name) body.name = name;
  const r = await fetch(`${BASE}/projects/${project}/template/from-file/${encPath(path)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error("Failed to save as template");
  return r.json();
}

export async function fetchOrphans(project: string): Promise<FileInfo[]> {
  const r = await fetch(`${BASE}/projects/${project}/orphans`);
  if (!r.ok) throw new Error("Failed to fetch orphans");
  return r.json();
}

export async function saveUnlinked(project: string, nodes: FileInfo[]): Promise<void> {
  const r = await fetch(`${BASE}/projects/${project}/unlinked`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(nodes.map(n => ({ path: n.path, title: n.title, children: [], order: 0 }))),
  });
  if (!r.ok) throw new Error("Failed to save unlinked");
}



export async function browseStartDir(project?: string): Promise<string> {
  const q = project ? `?project=${encodeURIComponent(project)}` : "";
  const r = await fetch(`${BASE}/browse/start-dir${q}`);
  if (!r.ok) return "";
  const data = await r.json();
  return data.path ?? "";
}

export async function browseDirs(path: string = "", fileExt?: string): Promise<{ path: string; parent: string | null; dirs: string[]; files: string[]; exists?: boolean }> {
  const params = new URLSearchParams({ path });
  if (fileExt) params.set("file_ext", fileExt);
  const r = await fetch(`${BASE}/browse/dirs?${params}`);
  if (!r.ok) throw new Error("Failed to list directory");
  return r.json();
}

export async function browseMkdir(parent: string, name: string): Promise<string> {
  const r = await fetch(`${BASE}/browse/mkdir`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ parent, name }),
  });
  if (!r.ok) throw new Error("Failed to create folder");
  const data = await r.json();
  return data.path;
}

export async function addExternalFiles(project: string, paths: string[]): Promise<void> {
  const r = await fetch(`${BASE}/projects/${encodeURIComponent(project)}/external-files`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paths }),
  });
  if (!r.ok) throw new Error("Failed to add external files");
}

export async function importFiles(project: string, files: string[]): Promise<{ copied: string[]; count: number }> {
  const r = await fetch(`${BASE}/projects/import-files`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ project, files }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.detail ?? "Failed to import files");
  }
  return r.json();
}

export async function flattenHierarchy(project: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${encodeURIComponent(project)}/flatten`, { method: "POST" });
  if (!r.ok) throw new Error("Failed to flatten hierarchy");
}

export async function restoreHierarchy(project: string): Promise<void> {
  const r = await fetch(`${BASE}/projects/${encodeURIComponent(project)}/restore-hierarchy`, { method: "POST" });
  if (!r.ok) throw new Error("Failed to restore hierarchy");
}

export async function checkHierarchyBackup(project: string): Promise<boolean> {
  const r = await fetch(`${BASE}/projects/${encodeURIComponent(project)}/hierarchy-backup`);
  if (!r.ok) return false;
  const data = await r.json();
  return data.exists ?? false;
}

// Link validation

export interface BrokenLink {
  text: string;
  target: string;
  line: number;
}

export interface FileLinkReport {
  path: string;
  title: string;
  broken_links: BrokenLink[];
}

export interface IncomingLink {
  path: string;
  title: string;
  links: BrokenLink[];
}

export async function validateProjectLinks(project: string): Promise<FileLinkReport[]> {
  const r = await fetch(`${BASE}/projects/${project}/links/validate`);
  if (!r.ok) throw new Error("Validation failed");
  return r.json();
}

export async function validateFileLinks(project: string, path: string): Promise<BrokenLink[]> {
  const r = await fetch(`${BASE}/projects/${project}/links/validate/${encPath(path)}`);
  if (!r.ok) throw new Error("Validation failed");
  return r.json();
}

export async function fetchIncomingLinks(project: string, path: string): Promise<IncomingLink[]> {
  const r = await fetch(`${BASE}/projects/${project}/links/incoming/${encPath(path)}`);
  if (!r.ok) throw new Error("Failed to fetch incoming links");
  return r.json();
}


export async function quickOpenYaml(yamlPath: string): Promise<{ project_name: string }> {
  const r = await fetch(`${BASE}/quick-open/yaml`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ yaml_path: yamlPath }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error((err as any).detail ?? "Failed to open YAML");
  }
  return r.json();
}
