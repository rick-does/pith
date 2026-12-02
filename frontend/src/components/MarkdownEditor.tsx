import { useState, useEffect, useLayoutEffect, useRef, useCallback, forwardRef, useImperativeHandle, KeyboardEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import CodeEditor, { EDITOR_THEMES } from "./CodeEditor";
import type { CodeEditorHandle } from "./CodeEditor";
import MermaidBlock from "./MermaidBlock";
import type { BrokenLink } from "../api";
import { encPath } from "../api";
import { initSpellWorker, addWordToWorker } from "../spellcheck";
import { basename, fullPath } from "../treeHelpers";

export interface MarkdownEditorHandle {
  insertText: (text: string) => void;
}

interface Props {
  project?: string;
  path: string;
  markdownsDir?: string;
  yamlDir?: string;
  content: string;
  savedContent?: string;
  onContentChange: (c: string) => void;
  viMode: boolean;
  onViModeChange: (v: boolean) => void;
  onSaved?: (path: string, content: string) => void;
  onSave: (path: string, content: string) => Promise<void>;
  onRename?: (oldPath: string, newName: string) => void;
  brokenLinks?: BrokenLink[];
  onUseAsTemplate?: (name: string) => Promise<void> | void;
  onApplyTemplate?: (templateName: string) => Promise<void> | void;
  onFetchTemplateList?: () => Promise<string[]>;
  onEditTemplate?: () => void;
  onViewCompliance?: () => void;
  onClose?: () => void;
  onReport?: () => void;
  onOpenImageBrowser?: () => void;
  editorTheme: string;
  onEditorThemeChange: (id: string) => void;
}

const MarkdownEditor = forwardRef<MarkdownEditorHandle, Props>(function MarkdownEditor({ project, path, markdownsDir, yamlDir, content, savedContent, onContentChange, viMode, onViModeChange, onSaved, onSave, onRename, onUseAsTemplate, onApplyTemplate, onFetchTemplateList, onEditTemplate, onViewCompliance, onClose, onReport, onOpenImageBrowser, brokenLinks, editorTheme, onEditorThemeChange }, ref) {
  const [view, setView] = useState<"edit" | "preview" | "split">("split");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const savedContentRef = useRef(savedContent ?? content);
  const isDirty = content !== savedContentRef.current;
  const codeEditorRef = useRef<CodeEditorHandle>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const editPaneRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    const el = previewRef.current;
    if (!el) return;
    const clone = el.cloneNode(true) as HTMLElement;
    clone.querySelector("button")?.remove();
    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:none";
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument!;
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.7;color:#1a1a1a;padding:2rem;margin:0}
      h1,h2,h3,h4,h5,h6{margin-top:1.5em;margin-bottom:0.5em}
      p{margin:0.75em 0}
      pre{background:#f4f4f4;padding:1em;border-radius:4px;overflow-wrap:break-word;white-space:pre-wrap}
      code{background:#f4f4f4;padding:0.15em 0.4em;border-radius:3px;font-size:0.9em}
      pre code{background:none;padding:0}
      blockquote{border-left:4px solid #ddd;margin:0;padding-left:1em;color:#555}
      img{max-width:100%}
      table{border-collapse:collapse;width:100%}
      th,td{border:1px solid #ddd;padding:0.4em 0.6em;text-align:left}
      th{background:#f0f0f0}
      a{color:#1a6fa8}
      hr{border:none;border-top:1px solid #ddd}
    </style></head><body>${clone.innerHTML}</body></html>`);
    doc.close();
    const win = iframe.contentWindow!;
    win.onafterprint = () => document.body.removeChild(iframe);
    win.focus();
    win.print();
  };
  const viewRef = useRef(view);
  viewRef.current = view;
  const [splitBtnLeft, setSplitBtnLeft] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      if (viewRef.current !== "split" || !toolbarRef.current || !editPaneRef.current) return;
      const divideX = editPaneRef.current.getBoundingClientRect().right;
      const toolbarX = toolbarRef.current.getBoundingClientRect().left;
      setSplitBtnLeft(divideX - toolbarX - 99);
    };
    measure();
    const obs = new ResizeObserver(measure);
    if (toolbarRef.current) obs.observe(toolbarRef.current);
    if (editPaneRef.current) obs.observe(editPaneRef.current);
    return () => obs.disconnect();
  }, [view]);

  useImperativeHandle(ref, () => ({
    insertText(text: string) { codeEditorRef.current?.insertText(text); },
  }));

  useEffect(() => {
    savedContentRef.current = savedContent ?? content;
  }, [path]);

  useEffect(() => {
    fetch("/api/personal-dictionary")
      .then(r => r.json())
      .then(({ words }) => initSpellWorker(words))
      .catch(() => initSpellWorker([]));
  }, []);

  const handleAddWord = useCallback((word: string) => {
    addWordToWorker(word);
    fetch("/api/personal-dictionary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ word }),
    }).catch(() => {});
  }, []);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await onSave(path, content);
      savedContentRef.current = content;
      onSaved?.(path, content);
      setSaveMsg("Saved \u2713");
      setTimeout(() => setSaveMsg(""), 2000);
    } catch {
      setSaveMsg("Error saving");
    } finally {
      setSaving(false);
    }
  }, [path, content, onSaved, onSave]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "s") {
      e.preventDefault();
      handleSave();
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "#222" }} onKeyDown={handleKeyDown}>
      <div ref={toolbarRef} style={{ display: "flex", alignItems: "center", padding: "10px 12px", borderBottom: "1px solid #333", background: "#111", flexShrink: 0, position: "relative" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: 1, minWidth: 0 }}>
          {renaming ? (
            <input
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.stopPropagation(); setRenaming(false); const n = renameValue.trim(); if (n && n !== basename(path)) onRename?.(path, n); }
              }}
              onBlur={() => { setRenaming(false); const n = renameValue.trim(); if (n && n !== basename(path)) onRename?.(path, n); }}
              onClick={(e) => e.stopPropagation()}
              style={{ background: "#222", border: "1px solid #6b8cff", borderRadius: "3px", color: "#ccc", fontSize: "14px", padding: "1px 6px", outline: "none", width: "180px" }}
            />
          ) : (
            <span
              style={{ color: "#888", fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", cursor: onRename ? "text" : "default" }}
              onDoubleClick={() => { if (onRename) { setRenameValue(basename(path)); setRenaming(true); } }}
              title={onRename ? `${fullPath(path, yamlDir)}\nDouble-click to rename` : fullPath(path, yamlDir)}
            >
              {basename(path)}
            </span>
          )}
          <label style={{ color: "#888", fontSize: "13px", display: "flex", alignItems: "center", gap: "4px", cursor: "pointer", flexShrink: 0 }}>
            <input type="checkbox" checked={viMode} onChange={(e) => onViModeChange(e.target.checked)} style={{ display: "none" }} />
            <span style={{
              width: 13, height: 13, borderRadius: 2, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center",
              border: "1px solid #555", background: "#2a2a3a",
              color: "#fff", fontSize: 11, fontWeight: "bold", lineHeight: 1,
            }}>{viMode ? "✓" : ""}</span>
            vi
          </label>
          <button onClick={handleSave} disabled={saving || !isDirty} style={{
            padding: "4px 12px", fontSize: "13px", border: "none", cursor: isDirty ? "pointer" : "default", borderRadius: "3px",
            background: isDirty ? "#1a6fa8" : "#2a2a3a", color: isDirty ? "#fff" : "#888", flexShrink: 0,
            transition: "background 0.15s, color 0.15s",
          }}>
            {saving ? "..." : "Save"}
          </button>
          {saveMsg && <span style={{ color: "#7ec8f7", fontSize: "13px", flexShrink: 0 }}>{saveMsg}</span>}
          {brokenLinks && brokenLinks.length > 0 && (
            <span style={{ color: "#f66", fontSize: "12px", flexShrink: 0, display: "flex", alignItems: "center", gap: 4 }}>
              &#9888; {brokenLinks.length} broken link{brokenLinks.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>
        <div style={{ position: "absolute", top: 0, bottom: 0, left: splitBtnLeft, display: "flex", alignItems: "center", pointerEvents: "none" }}>
          <div style={{ display: "flex", gap: "6px", pointerEvents: "auto" }}>
            {["edit", "split", "preview"].map((v) => (
              <button key={v} onClick={() => setView(v as any)} style={{
                padding: "4px 0", width: "62px", textAlign: "center", fontSize: "13px", border: "none", cursor: "pointer", borderRadius: "3px",
                background: view === v ? "#ff8c00" : "#2d2d44", color: view === v ? "#fff" : "#aaa",
              }}>
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {(project || onApplyTemplate || onUseAsTemplate || onEditTemplate || onViewCompliance) && (
        <FmBar onApplyTemplate={onApplyTemplate} onFetchTemplateList={onFetchTemplateList} onUseAsTemplate={onUseAsTemplate} onEditTemplate={onEditTemplate} onViewCompliance={onViewCompliance} project={project} filePath={path} onReport={onReport} onOpenImageBrowser={onOpenImageBrowser} editorTheme={editorTheme} onThemeChange={onEditorThemeChange} />
      )}

      {brokenLinks && brokenLinks.length > 0 && (
        <div style={{ borderBottom: "1px solid #333", background: "#2a1a1a", padding: "6px 12px", flexShrink: 0 }}>
          <div style={{ fontSize: 12, color: "#f66", fontWeight: 600, marginBottom: 4 }}>
            Broken links ({brokenLinks.length})
          </div>
          {brokenLinks.map((link, i) => (
            <div key={i} style={{ fontSize: 12, color: "#ccc", padding: "2px 0", display: "flex", gap: 8 }}>
              <span style={{ color: "#666" }}>L{link.line}</span>
              <span style={{ color: "#f66", fontFamily: "monospace" }}>{link.target}</span>
              {link.text && <span style={{ color: "#888" }}>"{link.text}"</span>}
            </div>
          ))}
        </div>
      )}

      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        {(view === "edit" || view === "split") && (
          <div ref={editPaneRef} style={{ flex: 1, minWidth: 0, overflow: "hidden", borderRight: view === "split" ? "1px solid #333" : "none" }}>
            <CodeEditor ref={codeEditorRef} value={content} onChange={onContentChange} language="markdown" viMode={viMode} theme={editorTheme} onSave={handleSave} onClose={onClose} onAddWord={handleAddWord} />
          </div>
        )}
        {(view === "preview" || view === "split") && (
          <div ref={previewRef} style={{
            flex: 1, minWidth: 0, overflowY: "auto", padding: "1.5rem 2rem",
            background: "#fafafa", color: "#1a1a1a", fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
            lineHeight: "1.7", position: "relative",
          }}>
            <button onClick={handlePrint} title="Print" style={{ position: "absolute", top: "0.75rem", right: "0.75rem", padding: "3px 10px", fontSize: "12px", border: "1px solid #ccc", borderRadius: "4px", background: "#fff", color: "#555", cursor: "pointer" }}>Print</button>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeHighlight]}
              components={{
                img({ src, alt, ...props }) {
                  let resolved = src;
                  if (project && src && !/^[a-zA-Z][a-zA-Z0-9+.-]*:|^\//.test(src)) {
                    const parts = path.split("/").slice(0, -1);
                    for (const seg of src.split("/")) {
                      if (seg === "..") parts.pop();
                      else if (seg !== ".") parts.push(seg);
                    }
                    if (parts[0] === "images" && parts.length > 1) {
                      resolved = `/api/projects/${project}/image/${parts.slice(1).join("/")}`;
                    }
                  }
                  return <img src={resolved} alt={alt} {...props} style={{ maxWidth: "100%" }} />;
                },
                pre({ children, node }) {
                  const codeEl = node?.children?.[0];
                  if (codeEl && "properties" in codeEl) {
                    const cls = (codeEl.properties as any)?.className;
                    if (Array.isArray(cls) && cls.some((c: string) => c === "language-mermaid")) {
                      return <>{children}</>;
                    }
                  }
                  return <pre>{children}</pre>;
                },
                code({ className, children, ...props }) {
                  if (/language-mermaid/.test(className || "")) {
                    return <MermaidBlock chart={String(children).trim()} />;
                  }
                  return <code className={className} {...props}>{children}</code>;
                },
              }}
            >
              {stripFrontmatter(content)}
            </ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
});

export default MarkdownEditor;

interface StatsData {
  word_count: number; sentence_count: number; paragraph_count: number;
  avg_sentence_length: number; flesch_reading_ease: number;
  flesch_reading_ease_label: string; flesch_kincaid_grade: number;
  gunning_fog: number; automated_readability_index: number; coleman_liau_index: number;
}
interface IssueFlag { severity: "warn" | "info"; message: string; }
interface IssuesData {
  flags: IssueFlag[];
  shape: { headings: number; empty_sections: number; long_sentences: number; long_paragraphs: number; };
}
interface StructureSection { level: number; title: string; word_count: number; }
interface StructureData { sections: StructureSection[]; max_depth: number; total_words: number; }

type ActivePanel = "frontmatter" | "template" | "stats" | "issues" | "structure" | null;

function FmBar({ onApplyTemplate, onFetchTemplateList, onUseAsTemplate, onEditTemplate, onViewCompliance, project, filePath, onReport, onOpenImageBrowser, editorTheme = "one-dark", onThemeChange }: {
  onApplyTemplate?: (templateName: string) => Promise<void> | void;
  onFetchTemplateList?: () => Promise<string[]>;
  onUseAsTemplate?: (name: string) => Promise<void> | void;
  onEditTemplate?: () => void;
  onViewCompliance?: () => void;
  project?: string;
  filePath?: string;
  onReport?: () => void;
  onOpenImageBrowser?: () => void;
  editorTheme?: string;
  onThemeChange?: (id: string) => void;
}) {
  const [active, setActive] = useState<ActivePanel>(null);
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const [fmMsg, setFmMsg] = useState("");
  const [stats, setStats] = useState<StatsData | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [issues, setIssues] = useState<IssuesData | null>(null);
  const [issuesLoading, setIssuesLoading] = useState(false);
  const [issuesError, setIssuesError] = useState<string | null>(null);
  const [structure, setStructure] = useState<StructureData | null>(null);
  const [structureLoading, setStructureLoading] = useState(false);
  const [structureError, setStructureError] = useState<string | null>(null);

  useEffect(() => { setStats(null); setIssues(null); setStructure(null); }, [filePath]);

  useEffect(() => {
    if (!showThemeMenu) return;
    const handler = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node))
        setShowThemeMenu(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showThemeMenu]);

  const handleThemeSelect = (id: string) => {
    onThemeChange?.(id);
    setShowThemeMenu(false);
  };

  useEffect(() => {
    if (active === "stats" && project && filePath) {
      setStats(null); setStatsError(null); setStatsLoading(true);
      fetch(`/api/projects/${project}/stats/${encPath(filePath)}`)
        .then(r => { if (!r.ok) throw new Error("Failed to load stats"); return r.json(); })
        .then(d => { setStats(d); setStatsLoading(false); })
        .catch(e => { setStatsError(e.message); setStatsLoading(false); });
    }
  }, [active, project, filePath]);

  useEffect(() => {
    if (active === "issues" && project && filePath) {
      setIssues(null); setIssuesError(null); setIssuesLoading(true);
      fetch(`/api/projects/${project}/issues/${encPath(filePath)}`)
        .then(r => { if (!r.ok) throw new Error("Failed to load issues"); return r.json(); })
        .then(d => { setIssues(d); setIssuesLoading(false); })
        .catch(e => { setIssuesError(e.message); setIssuesLoading(false); });
    }
  }, [active, project, filePath]);

  useEffect(() => {
    if (active === "structure" && project && filePath) {
      setStructure(null); setStructureError(null); setStructureLoading(true);
      fetch(`/api/projects/${project}/structure/${encPath(filePath)}`)
        .then(r => { if (!r.ok) throw new Error("Failed to load structure"); return r.json(); })
        .then(d => { setStructure(d); setStructureLoading(false); })
        .catch(e => { setStructureError(e.message); setStructureLoading(false); });
    }
  }, [active, project, filePath]);

  const [templatePicker, setTemplatePicker] = useState<string[] | null>(null);
  const [nameInput, setNameInput] = useState<string | null>(null);

  const toggle = (panel: NonNullable<ActivePanel>) => setActive(p => p === panel ? null : panel);

  const runFm = async (fn: () => Promise<void> | void, label: string) => {
    await fn();
    setFmMsg(label + " \u2713");
    setTimeout(() => setFmMsg(""), 2000);
  };

  const openTemplatePicker = async () => {
    if (!onFetchTemplateList) return;
    const list = await onFetchTemplateList().catch(() => [] as string[]);
    setTemplatePicker(list);
  };

  const selectTemplate = async (name: string) => {
    setTemplatePicker(null);
    if (onApplyTemplate) await runFm(() => onApplyTemplate(name), "Applied");
  };

  const submitName = async () => {
    const n = (nameInput ?? "").trim();
    if (!n) return;
    setNameInput(null);
    if (onUseAsTemplate) await runFm(() => onUseAsTemplate(n), "Saved as template");
  };

  const hasTemplate = onApplyTemplate || onUseAsTemplate || onEditTemplate || onViewCompliance;

  const Tab = ({ id, label }: { id: NonNullable<ActivePanel>; label: string }) => {
    const isActive = active === id;
    return (
      <div
        onClick={() => toggle(id)}
        style={{
          display: "flex", alignItems: "center", padding: "4px 14px",
          cursor: "pointer", userSelect: "none", borderRight: "1px solid #1e1e1e",
          background: isActive ? "#1a3a5c" : "transparent",
        }}
        onMouseEnter={(e) => { if (!isActive) { (e.currentTarget as HTMLDivElement).style.background = "#1a3a5c"; (e.currentTarget.querySelector("span") as HTMLSpanElement).style.color = "#7ec8f7"; } }}
        onMouseLeave={(e) => { if (!isActive) { (e.currentTarget as HTMLDivElement).style.background = "transparent"; (e.currentTarget.querySelector("span") as HTMLSpanElement).style.color = "#888"; } }}
      >
        <span style={{ fontSize: 12, color: isActive ? "#7ec8f7" : "#888", fontWeight: 600 }}>{label}</span>
      </div>
    );
  };

  const overlayStyle: React.CSSProperties = {
    position: "absolute", top: "100%", left: -20, zIndex: 50,
    background: "#111", border: "1px solid #2a6a9a",
    boxShadow: "0 6px 16px rgba(0,0,0,0.5)", padding: "6px 12px 10px",
    minWidth: 280,
  };

  return (
    <div style={{ borderBottom: "1px solid #333", background: "#111", flexShrink: 0 }}>
      <div style={{ display: "flex", alignItems: "stretch", padding: "3px 0 3px 12px" }}>
        {hasTemplate && (
          <div style={{ position: "relative", display: "flex" }}>
            <Tab id="template" label="Template" />
          </div>
        )}
        {project && (
          <div style={{ position: "relative", display: "flex" }}>
            <Tab id="stats" label="Stats" />
            {active === "stats" && (
              <div style={{ ...overlayStyle, left: hasTemplate ? -20 : 0 }}>
                {statsLoading && <span style={{ fontSize: 13, color: "#888" }}>Loading…</span>}
                {statsError && <span style={{ fontSize: 13, color: "#f66" }}>{statsError}</span>}
                {stats && (
                  <>
                    <div style={{ display: "flex", flexDirection: "column", gap: 3, marginBottom: 10 }}>
                      <StatRow label="Words" value={String(stats.word_count)} />
                      <StatRow label="Sentences" value={String(stats.sentence_count)} />
                      <StatRow label="Paragraphs" value={String(stats.paragraph_count)} />
                      <StatRow label="Avg sentence length" value={`${stats.avg_sentence_length} words`} />
                    </div>
                    <div style={{ fontSize: 12, color: "#888", fontWeight: 600, marginBottom: 4, paddingTop: 4, borderTop: "1px solid #222" }}>Readability</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                      <StatRow label="Flesch Reading Ease" value={`${stats.flesch_reading_ease}`} note={stats.flesch_reading_ease_label} />
                      <StatRow label="Flesch-Kincaid Grade" value={`${stats.flesch_kincaid_grade}`} />
                      <StatRow label="Gunning Fog" value={`${stats.gunning_fog}`} />
                      <StatRow label="Automated Readability" value={`${stats.automated_readability_index}`} />
                      <StatRow label="Coleman-Liau" value={`${stats.coleman_liau_index}`} />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
        {project && (
          <div style={{ position: "relative", display: "flex" }}>
            <Tab id="issues" label="Issues" />
            {active === "issues" && (
              <div style={overlayStyle}>
                {issuesLoading && <span style={{ fontSize: 13, color: "#888" }}>Loading…</span>}
                {issuesError && <span style={{ fontSize: 13, color: "#f66" }}>{issuesError}</span>}
                {issues && (
                  <>
                    {issues.flags.length === 0 ? (
                      <span style={{ fontSize: 13, color: "#5c5" }}>No issues found</span>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        {issues.flags.map((flag, i) => (
                          <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                            <span style={{ fontSize: 12, color: flag.severity === "warn" ? "#fa0" : "#666", flexShrink: 0, marginTop: 1 }}>
                              {flag.severity === "warn" ? "\u26A0" : "\u2022"}
                            </span>
                            <span style={{ fontSize: 13, color: "#ccc" }}>{flag.message}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{ marginTop: 8, paddingTop: 6, borderTop: "1px solid #222" }}>
                      <span style={{ fontSize: 12, color: "#777" }}>{issues.shape.headings} heading{issues.shape.headings !== 1 ? "s" : ""}</span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
        {project && (
          <div style={{ position: "relative", display: "flex" }}>
            <Tab id="structure" label="Structure" />
            {active === "structure" && (
              <div style={overlayStyle}>
                {structureLoading && <span style={{ fontSize: 13, color: "#888" }}>Loading…</span>}
                {structureError && <span style={{ fontSize: 13, color: "#f66" }}>{structureError}</span>}
                {structure && (
                  <>
                    {structure.sections.length === 0 ? (
                      <span style={{ fontSize: 13, color: "#888" }}>No headings found</span>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 2, maxHeight: 320, overflowY: "auto" }}>
                        {structure.sections.map((s, i) => (
                          <div key={i} style={{ display: "flex", alignItems: "baseline", gap: 6, paddingLeft: (s.level - 1) * 12 }}>
                            <span style={{ fontSize: 12, color: "#777", flexShrink: 0 }}>{"#".repeat(s.level)}</span>
                            <span style={{ fontSize: 13, color: "#bbb", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.title}</span>
                            <span style={{ fontSize: 12, color: s.word_count === 0 ? "#555" : "#888", flexShrink: 0, paddingLeft: 8 }}>
                              {s.word_count === 0 ? "—" : `${s.word_count}w`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{ marginTop: 8, paddingTop: 6, borderTop: "1px solid #222", display: "flex", gap: 16 }}>
                      <span style={{ fontSize: 12, color: "#777" }}>{structure.sections.length} heading{structure.sections.length !== 1 ? "s" : ""}</span>
                      <span style={{ fontSize: 12, color: "#777" }}>depth {structure.max_depth}</span>
                      <span style={{ fontSize: 12, color: "#777" }}>{structure.total_words}w total</span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
        {onReport && project && (
          <button
            onClick={onReport}
            style={{ ...fmBtnStyle, marginLeft: 6, marginTop: 1, marginBottom: 1 }}
            onMouseEnter={fmBtnHover}
            onMouseLeave={fmBtnLeave}
            title="Scan all project files for stats, issues, and structure"
          >Scan Project</button>
        )}
        <div style={{ flex: 1 }} />
        <div ref={themeMenuRef} style={{ position: "relative", display: "inline-block", marginRight: 6, marginTop: 1, marginBottom: 1 }}>
          <button
            onClick={() => setShowThemeMenu(v => !v)}
            style={fmBtnStyle}
            onMouseEnter={fmBtnHover}
            onMouseLeave={fmBtnLeave}
            title="Change editor color theme"
          >Themes</button>
          {showThemeMenu && (
            <div style={{
              position: "absolute", top: "100%", right: 0, marginTop: 4,
              background: "#1e1e1e", border: "1px solid #444", borderRadius: 4,
              zIndex: 200, minWidth: 140, boxShadow: "0 2px 8px rgba(0,0,0,0.5)",
            }}>
              {EDITOR_THEMES.map(t => t.id === "---"
                ? <div key="sep" style={{ borderTop: "1px solid #444", margin: "4px 0" }} />
                : (
                <div
                  key={t.id}
                  onClick={() => handleThemeSelect(t.id)}
                  style={{
                    padding: "6px 14px", fontSize: 12, cursor: "pointer",
                    color: editorTheme === t.id ? "#7ec8f7" : "#ccc",
                    background: editorTheme === t.id ? "#1a3a5c" : "transparent",
                  }}
                  onMouseEnter={e => { if (editorTheme !== t.id) (e.currentTarget as HTMLDivElement).style.background = "#2a2a2a"; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.background = editorTheme === t.id ? "#1a3a5c" : "transparent"; }}
                >{t.label}</div>
              ))}
            </div>
          )}
        </div>
        {onOpenImageBrowser && (
          <button
            onClick={onOpenImageBrowser}
            style={{ ...fmBtnStyle, marginRight: 6, marginTop: 1, marginBottom: 1 }}
            onMouseEnter={fmBtnHover}
            onMouseLeave={fmBtnLeave}
            title="Browse and insert images"
          >Images</button>
        )}
      </div>

      {active === "template" && hasTemplate && (
        <div style={{ padding: "4px 12px 6px 32px", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {onApplyTemplate && (
            <div style={{ position: "relative" }}>
              <button onClick={openTemplatePicker} title="Apply a template to this file" style={fmBtnStyle} onMouseEnter={fmBtnHover} onMouseLeave={fmBtnLeave}>Apply template</button>
              {templatePicker !== null && (
                <>
                  <div style={{ position: "fixed", inset: 0, zIndex: 299 }} onClick={() => setTemplatePicker(null)} />
                  <div style={{ position: "absolute", top: "100%", left: 0, zIndex: 300, background: "#1e1e1e", border: "1px solid #444", borderRadius: 4, minWidth: 180, boxShadow: "0 4px 12px rgba(0,0,0,0.4)", marginTop: 2 }}>
                    {templatePicker.length === 0
                      ? <div style={{ padding: "8px 12px", fontSize: 12, color: "#888" }}>No templates found</div>
                      : templatePicker.map(name => (
                          <div key={name} onClick={() => selectTemplate(name)}
                            style={{ padding: "7px 12px", fontSize: 12, color: "#ccc", cursor: "pointer" }}
                            onMouseEnter={e => (e.currentTarget.style.background = "#2a2a2a")}
                            onMouseLeave={e => (e.currentTarget.style.background = "")}
                          >{name}</div>
                        ))
                    }
                  </div>
                </>
              )}
            </div>
          )}
          {onUseAsTemplate && (
            <div style={{ position: "relative" }}>
              <button onClick={() => setNameInput(n => n === null ? "" : null)} title="Save this file as a named template" style={fmBtnStyle} onMouseEnter={fmBtnHover} onMouseLeave={fmBtnLeave}>Use as template</button>
              {nameInput !== null && (
                <>
                  <div style={{ position: "fixed", inset: 0, zIndex: 299 }} onClick={() => setNameInput(null)} />
                  <div style={{ position: "absolute", top: "100%", left: 0, zIndex: 300, background: "#1e1e1e", border: "1px solid #444", borderRadius: 4, boxShadow: "0 4px 12px rgba(0,0,0,0.4)", marginTop: 2, padding: "8px 10px", display: "flex", gap: 6, alignItems: "center" }}>
                    <input autoFocus value={nameInput} onChange={e => setNameInput(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") submitName(); if (e.key === "Escape") setNameInput(null); }}
                      placeholder="template name" style={{ padding: "3px 6px", fontSize: 12, background: "#222", border: "1px solid #555", borderRadius: 3, color: "#ccc", width: 140, outline: "none" }} />
                    <button onClick={submitName} style={{ ...fmBtnStyle, padding: "3px 8px" }} onMouseEnter={fmBtnHover} onMouseLeave={fmBtnLeave}>Save</button>
                  </div>
                </>
              )}
            </div>
          )}
          {onEditTemplate && (
            <button onClick={onEditTemplate} title="View and edit the project template" style={fmBtnStyle} onMouseEnter={fmBtnHover} onMouseLeave={fmBtnLeave}>View template</button>
          )}
          {onViewCompliance && (
            <button onClick={onViewCompliance} title="View template compliance report" style={fmBtnStyle} onMouseEnter={fmBtnHover} onMouseLeave={fmBtnLeave}>View compliance</button>
          )}
          {fmMsg && <span style={{ fontSize: 12, color: "#7ec8f7" }}>{fmMsg}</span>}
        </div>
      )}
    </div>
  );
}

function StatRow({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span style={{ fontSize: 13, color: "#888", width: 150, flexShrink: 0, textAlign: "left" }}>{label}</span>
      <span style={{ fontSize: 13, color: "#ccc" }}>{value}</span>
      {note && <span style={{ fontSize: 12, color: "#888" }}>{note}</span>}
    </div>
  );
}

const fmBtnStyle: React.CSSProperties = {
  padding: "3px 12px", fontSize: "12px", border: "1px solid #333",
  cursor: "pointer", borderRadius: "3px", background: "#222", color: "#aaa",
  transition: "background 0.15s, color 0.15s, border-color 0.15s",
};
const fmBtnHover = (e: React.MouseEvent<HTMLButtonElement>) => {
  e.currentTarget.style.background = "#1a3a5c";
  e.currentTarget.style.color = "#7ec8f7";
  e.currentTarget.style.borderColor = "#2a6a9a";
};
const fmBtnLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
  e.currentTarget.style.background = "#222";
  e.currentTarget.style.color = "#aaa";
  e.currentTarget.style.borderColor = "#333";
};

function stripFrontmatter(content: string): string {
  const lines = content.split("\n");
  // Standard: starts with ---
  if (lines[0]?.trim() === "---") {
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === "---") {
        return lines.slice(i + 1).join("\n");
      }
    }
    return content;
  }
  // Jekyll-style: starts with Key: value, terminated by ---
  if (lines[0] && /^\w[\w\s]*:/.test(lines[0])) {
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim() === "---") {
        return lines.slice(i + 1).join("\n");
      }
    }
  }
  return content;
}
