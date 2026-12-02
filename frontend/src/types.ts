export interface FileNode {
  path: string;
  title: string;
  order: number;
  children?: FileNode[];
  missing?: boolean;
}

export interface CollectionStructure {
  root: FileNode[];
}

export interface FileInfo {
  path: string;
  title: string;
}

export interface ProjectInfo {
  name: string;
  title: string;
  archived?: boolean;
  available?: boolean;
  templates?: boolean;
  tight?: boolean;
  markdowns_dir?: string;
  yaml_dir?: string;
  path_base?: string;
  tree_owned?: boolean;
  yaml_exists?: boolean;
}

export const isUsableProject = (p: ProjectInfo) => !p.archived && p.available !== false;

export type OverlayType = "editor" | "yaml" | "project-md" | null;

export interface EditorTab {
  id: string;
  type: "editor";
  path: string;
  content: string;
  savedContent: string;
  title: string;
  frontmatter: Record<string, any>;
  brokenLinks: import("./api").BrokenLink[];
  colorIndex: number;
}
