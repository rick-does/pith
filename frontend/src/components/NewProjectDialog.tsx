import { useState, useCallback, useEffect } from "react";
import { createProject, saveProjectMd, browseStartDir, browseDirs, fetchConfig } from "../api";

interface Props {
  onCreated: (dirName: string) => Promise<void>;
  onClose: () => void;
}

function joinPath(dir: string, name: string): string {
  const sep = dir.includes("\\") ? "\\" : "/";
  return dir.replace(/[\\/]+$/, "") + sep + name;
}

const LAST_DIR_KEY = "pith_new_project_last_dir";

function toProjectId(val: string): string {
  return val.trim().replace(/\s+/g, "-").replace(/[/\\<>:"|?*\0]/g, "").toLowerCase();
}

export default function NewProjectDialog({ onCreated, onClose }: Props) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");

  const [mdPath, setMdPath] = useState("");
  const [mdAuto, setMdAuto] = useState(true);
  const [projectsDir, setProjectsDir] = useState("");

  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserPath, setBrowserPath] = useState("");
  const [browserDirs, setBrowserDirs] = useState<string[]>([]);
  const [browserFiles, setBrowserFiles] = useState<string[]>([]);
  const [browserParent, setBrowserParent] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState<string | null>(null);
  const [selectedDir, setSelectedDir] = useState<string | null>(null);
  const [createdFolders, setCreatedFolders] = useState<string[]>([]);

  useEffect(() => {
    fetchConfig().then(cfg => setProjectsDir(cfg.pith_projects_dir ?? "")).catch(() => {});
  }, []);

  const projectId = toProjectId(title);
  const defaultMdPath = projectsDir && projectId ? joinPath(joinPath(projectsDir, projectId), "markdowns") : (projectsDir && joinPath(projectsDir, ""));
  const shownMdPath = mdAuto ? defaultMdPath : mdPath;

  const navigate = useCallback(async (path: string) => {
    try {
      const result = await browseDirs(path, "md");
      const realDirs = new Set(result.dirs);
      const virtualChildren = createdFolders.filter(f => {
        const sep = f.includes("\\") ? "\\" : "/";
        const idx = f.lastIndexOf(sep);
        if (idx < 0) return false;
        return f.substring(0, idx) === result.path && !realDirs.has(f);
      });
      setBrowserPath(result.path);
      setBrowserDirs([...result.dirs, ...virtualChildren]);
      setBrowserFiles(result.files);
      setBrowserParent(result.parent);
      setSelectedDir(null);
      if (result.path) { try { localStorage.setItem(LAST_DIR_KEY, result.path); } catch {} }
    } catch {}
  }, [createdFolders]);

  const openBrowser = useCallback(async () => {
    setBrowserOpen(true);
    setNewFolderName(null);
    const userMdPath = mdAuto ? "" : mdPath;
    let lastDir = (() => { try { return localStorage.getItem(LAST_DIR_KEY) ?? ""; } catch { return ""; } })();
    if (lastDir && !userMdPath) {
      const found = await browseDirs(lastDir).then(r => r.exists !== false).catch(() => false);
      if (!found) lastDir = "";
    }
    const startPath = userMdPath || lastDir || projectsDir || await browseStartDir().catch(() => "");
    await navigate(startPath);
  }, [mdPath, mdAuto, projectsDir, navigate]);

  const selectMarkdownsDir = () => {
    const chosen = selectedDir ?? browserPath;
    if (!chosen) return;
    setMdPath(chosen);
    setMdAuto(false);
    setSelectedDir(null);
    setBrowserOpen(false);
  };

  const submitNewFolder = () => {
    const name = (newFolderName ?? "").trim();
    if (!name || !browserPath) return;
    const newPath = joinPath(browserPath, name);
    setNewFolderName(null);
    setCreatedFolders(prev => prev.includes(newPath) ? prev : [...prev, newPath]);
    setBrowserDirs(prev => prev.includes(newPath) ? prev : [...prev, newPath]);
    setSelectedDir(newPath);
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    setError("");
  };

  const handleSubmit = async () => {
    if (!title.trim()) return;
    if (!projectId || projectId === "." || projectId === "..") { setError("Invalid project title"); return; }
    try {
      const name = await createProject(projectId, shownMdPath.trim() || undefined);
      await saveProjectMd(name, `# ${title.trim()}\n`);
      await onCreated(name);
    } catch (e: any) {
      setError(e.message ?? "Failed to create project");
    }
  };

  const inputStyle: React.CSSProperties = {
    flex: 1, padding: "7px 10px", fontSize: 13,
    border: "1px solid #b3d9f7", borderRadius: 4, outline: "none", boxSizing: "border-box",
  };
  const browseBtn: React.CSSProperties = {
    padding: "6px 12px", border: "1px solid #b3d9f7", borderRadius: 4,
    background: "#e8f4fd", color: "#1a6fa8", cursor: "pointer", fontSize: 12,
    fontWeight: 600, flexShrink: 0, whiteSpace: "nowrap",
  };
  const primaryBtn: React.CSSProperties = {
    padding: "6px 16px", border: "none", borderRadius: 4,
    background: "#1a6fa8", color: "#fff", cursor: "pointer", fontSize: 13, fontWeight: 600,
  };

  // Browser overlay
  if (browserOpen) {
    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 500, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: "10vh" }}>
        <div style={{ background: "#fff", borderRadius: 8, width: 560, maxWidth: "90vw", height: 520, boxShadow: "0 8px 32px rgba(0,0,0,0.25)", display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "14px 20px 10px", borderBottom: "1px solid #e8e8e8" }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: "#1a3a5c", marginBottom: 8 }}>Select markdowns directory</div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button onClick={() => browserParent !== null && navigate(browserParent)} disabled={browserParent === null}
                style={{ padding: "3px 8px", border: "1px solid #ccc", borderRadius: 4, background: browserParent !== null ? "#f5f5f5" : "#fafafa", cursor: browserParent !== null ? "pointer" : "default", fontSize: 13, color: browserParent !== null ? "#333" : "#bbb", flexShrink: 0 }}>↑</button>
              <div style={{ fontSize: 12, color: "#555", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontFamily: "monospace", flex: 1 }}>
                {browserPath || "Select a drive"}
              </div>
              {browserPath && (
                <button onClick={() => setNewFolderName(f => f === null ? "" : null)}
                  style={{ ...primaryBtn, padding: "6px 16px" }}>New Folder</button>
              )}
            </div>
          </div>
          <div style={{ overflowY: "auto", flex: 1, padding: "2px 0" }}>
            {newFolderName !== null && (
              <div style={{ padding: "6px 20px", display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 15 }}>📁</span>
                <input
                  autoFocus
                  value={newFolderName}
                  onChange={e => setNewFolderName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") submitNewFolder();
                  }}
                  placeholder="New folder name"
                  style={{ flex: 1, padding: "3px 6px", fontSize: 12, border: "1px solid #b3d9f7", borderRadius: 4, outline: "none" }}
                />
                <button onClick={submitNewFolder} style={{ ...primaryBtn, padding: "3px 10px", fontSize: 12 }}>Create</button>
                <button onClick={() => setNewFolderName(null)}
                  style={{ padding: "3px 6px", border: "1px solid #ccc", borderRadius: 4, background: "#f5f5f5", fontSize: 12, cursor: "pointer", color: "#999" }}>✕</button>
              </div>
            )}
            {browserDirs.map(d => {
              const leafLabel = d.replace(/[\\/]$/, "").split(/[\\/]/).pop() || d;
              const isSelected = selectedDir === d;
              return (
                <div key={d}
                  onClick={() => setSelectedDir(d)}
                  onDoubleClick={() => { setSelectedDir(null); navigate(d); }}
                  style={{ padding: "6px 20px", fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 8, color: "#1a3a5c", background: isSelected ? "#e8f4fd" : "" }}
                  onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = "#f0f7ff"; }}
                  onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = ""; }}
                >
                  <span style={{ fontSize: 15 }}>📁</span><span>{leafLabel}</span>
                </div>
              );
            })}
            {browserFiles.map(f => (
              <div key={f} style={{ padding: "5px 20px", fontSize: 13, display: "flex", alignItems: "center", gap: 8, color: "#bbb" }}>
                <span style={{ fontSize: 13 }}>📄</span><span>{f}</span>
              </div>
            ))}
            {browserDirs.length === 0 && browserFiles.length === 0 && browserPath && (
              <div style={{ padding: "12px 20px", fontSize: 13, color: "#999" }}>
                Empty directory.
              </div>
            )}
          </div>
          <div style={{ padding: "10px 20px", borderTop: "1px solid #e8e8e8", display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button onClick={() => setBrowserOpen(false)} style={{ padding: "6px 16px", border: "1px solid #ccc", borderRadius: 4, background: "#f5f5f5", cursor: "pointer", fontSize: 13 }}>Cancel</button>
            <button onClick={selectMarkdownsDir} disabled={!browserPath}
              style={{ ...primaryBtn, background: browserPath ? "#1a6fa8" : "#a0c4e8", cursor: browserPath ? "pointer" : "default" }}>
              Select this directory
            </button>
          </div>
        </div>
      </div>
    );
  }

  const noTitle = !title.trim();
  const canSubmit = !!projectId && !noTitle;
  const disabledBrowse: React.CSSProperties = noTitle ? { opacity: 0.5, cursor: "default" } : {};

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 500, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: "10vh" }}>
      <div style={{ background: "#fff", borderRadius: 8, minWidth: 480, maxWidth: 560, width: "90vw", boxShadow: "0 8px 32px rgba(0,0,0,0.25)", display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "16px 20px 14px", borderBottom: "1px solid #e8e8e8" }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "#1a3a5c", marginBottom: 14 }}>New Project</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div>
              <div style={{ fontSize: 12, color: "#888", marginBottom: 3 }}>Project title</div>
              <input autoFocus value={title} onChange={e => handleTitleChange(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") handleSubmit(); }}
                placeholder="My Documentation"
                style={{ ...inputStyle, width: "100%" }} />
              {noTitle && (
                <div style={{ color: "#c0392b", fontSize: 12, marginTop: 3 }}>Enter a project title first.</div>
              )}
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#888", marginBottom: 3 }}>
                Markdowns folder <span style={{ color: "#aaa" }}>(holds all of the project's .md files)</span>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <input value={shownMdPath} disabled={noTitle} onChange={e => { setMdPath(e.target.value); setMdAuto(false); setError(""); }}
                  style={{ ...inputStyle, fontFamily: "monospace" }} />
                <button onClick={() => openBrowser()} disabled={noTitle} style={{ ...browseBtn, ...disabledBrowse }}>Browse</button>
              </div>
            </div>
          </div>
        </div>

        {error && <div style={{ padding: "8px 20px 0", color: "#c0392b", fontSize: 12 }}>{error}</div>}
        <div style={{ padding: "12px 20px", display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={onClose} style={{ padding: "6px 16px", border: "1px solid #ccc", borderRadius: 4, background: "#f5f5f5", cursor: "pointer", fontSize: 13 }}>Cancel</button>
          <button onClick={handleSubmit} disabled={!canSubmit}
            style={{ ...primaryBtn, background: canSubmit ? "#1a6fa8" : "#a0c4e8", cursor: canSubmit ? "pointer" : "default" }}>
            Create
          </button>
        </div>
      </div>
    </div>
  );
}
