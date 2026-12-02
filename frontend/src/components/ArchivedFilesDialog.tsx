import { useEffect, useState, useCallback } from "react";
import { listArchivedFiles, restoreArchivedFile } from "../api";
import type { ArchivedFile } from "../api";

interface Props {
  project: string;
  onRestored: () => void;
  onClose: () => void;
}

export default function ArchivedFilesDialog({ project, onRestored, onClose }: Props) {
  const [files, setFiles] = useState<ArchivedFile[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    listArchivedFiles(project).then(setFiles).catch(() => setError("Failed to list archived files"));
  }, [project]);

  useEffect(load, [load]);

  const restore = async (path: string) => {
    setError("");
    try {
      await restoreArchivedFile(project, path);
      onRestored();
      load();
    } catch (e: any) {
      setError(e.message ?? "Failed to restore file");
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 500, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: "10vh" }}>
      <div style={{ background: "#fff", borderRadius: 8, width: 520, maxWidth: "90vw", maxHeight: "70vh", boxShadow: "0 8px 32px rgba(0,0,0,0.25)", display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "16px 20px 10px", borderBottom: "1px solid #e8e8e8" }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "#1a3a5c" }}>Archived files</div>
          <div style={{ fontSize: 12, color: "#888", marginTop: 4 }}>Restored files go back to their folder and appear in the Unlinked pane.</div>
        </div>
        <div style={{ overflowY: "auto", flex: 1, padding: "4px 0" }}>
          {files === null && !error && <div style={{ padding: "12px 20px", fontSize: 13, color: "#999" }}>Loading…</div>}
          {files !== null && files.length === 0 && <div style={{ padding: "12px 20px", fontSize: 13, color: "#999" }}>No archived files.</div>}
          {files?.map(f => (
            <div key={f.path} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 20px", fontSize: 13 }}>
              <span style={{ flex: 1, fontFamily: "monospace", color: "#1a3a5c", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={f.path}>{f.restore_to}</span>
              {f.exists
                ? <span style={{ fontSize: 12, color: "#999" }} title="A file with this name already exists">name in use</span>
                : <button onClick={() => restore(f.path)}
                    style={{ padding: "3px 12px", border: "1px solid #b3d9f7", borderRadius: 4, background: "#e8f4fd", color: "#1a6fa8", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>Restore</button>}
            </div>
          ))}
        </div>
        {error && <div style={{ padding: "0 20px 8px", color: "#c0392b", fontSize: 12 }}>{error}</div>}
        <div style={{ padding: "10px 20px", borderTop: "1px solid #e8e8e8", display: "flex", justifyContent: "flex-end" }}>
          <button onClick={onClose} style={{ padding: "6px 16px", border: "1px solid #ccc", borderRadius: 4, background: "#f5f5f5", cursor: "pointer", fontSize: 13 }}>Close</button>
        </div>
      </div>
    </div>
  );
}
