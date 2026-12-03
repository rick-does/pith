from __future__ import annotations

import base64
import html as _html
import mimetypes
import re
from pathlib import Path

import frontmatter
import markdown

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse

from ..utils import (
    _SCHEME_RE,
    extract_title,
    load_collection,
    project_exists,
    get_project_title,
    resolve_link_target,
    safe_path,
    PathOutsideProject,
)
from ..report import generate_report_html

router = APIRouter()

_HREF_RE = re.compile(r'(<a\s[^>]*?href=")([^"]*)(")')
_SRC_RE = re.compile(r'(<img\s[^>]*?src=")([^"]*)(")')


@router.get("/api/projects/{project}/html/{file_path:path}")
async def api_html_preview(project: str, file_path: str):
    fp = safe_path(project, file_path)
    if not fp.exists():
        raise HTTPException(404, "File not found")
    raw = fp.read_text(encoding="utf-8")
    post = frontmatter.loads(raw)
    html = markdown.markdown(post.content, extensions=["fenced_code", "tables", "toc"])
    return HTMLResponse(html)



@router.get("/api/projects/{project}/export/html")
async def api_export_html(project: str):
    if not project_exists(project):
        raise HTTPException(404, "Project not found")
    collection = load_collection(project)
    project_title = _html.escape(get_project_title(project))

    ordered: list[tuple] = []

    def collect(nodes: list, depth: int = 0):
        for node in sorted(nodes, key=lambda n: n.order):
            try:
                fp = safe_path(project, node.path)
            except PathOutsideProject:
                fp = None
            if fp is not None and fp.exists():
                ordered.append((node, fp.resolve(), depth, f"section-{len(ordered)}"))
            if node.children:
                collect(node.children, depth + 1)

    collect(collection.root)
    section_of = {fp: sid for _node, fp, _depth, sid in ordered}

    def rewrite_href(m: re.Match, file_dir: Path) -> str:
        url = _html.unescape(m.group(2))
        if not url or url.startswith("#") or _SCHEME_RE.match(url):
            return m.group(0)
        target = resolve_link_target(project, file_dir, url.split("#")[0].split("?")[0])
        sid = section_of.get(target)
        return f"{m.group(1)}#{sid}{m.group(3)}" if sid else m.group(0)

    def rewrite_src(m: re.Match, file_dir: Path) -> str:
        url = _html.unescape(m.group(2))
        if not url or _SCHEME_RE.match(url):
            return m.group(0)
        target = resolve_link_target(project, file_dir, url.split("?")[0])
        mime = mimetypes.guess_type(target.name)[0]
        if not target.is_file() or not mime or not mime.startswith("image/"):
            return m.group(0)
        data = base64.b64encode(target.read_bytes()).decode("ascii")
        return f"{m.group(1)}data:{mime};base64,{data}{m.group(3)}"

    toc_entries: list[dict] = []
    body_sections: list[str] = []
    for node, fp, depth, sid in ordered:
        post = frontmatter.loads(fp.read_text(encoding="utf-8"))
        html = markdown.markdown(
            post.content,
            extensions=["fenced_code", "tables", "toc", "codehilite"],
        )
        html = _HREF_RE.sub(lambda m: rewrite_href(m, fp.parent), html)
        html = _SRC_RE.sub(lambda m: rewrite_src(m, fp.parent), html)
        toc_entries.append({"title": _html.escape(node.title), "id": sid, "depth": depth})
        body_sections.append(
            f'<section id="{sid}" class="doc-section depth-{depth}">'
            f"\n{html}\n</section>"
        )

    toc_html = '<nav class="toc"><h2>Table of Contents</h2><ul>\n'
    for entry in toc_entries:
        indent = "  " * entry["depth"]
        toc_html += f'{indent}<li class="toc-depth-{entry["depth"]}"><a href="#{entry["id"]}">{entry["title"]}</a></li>\n'
    toc_html += "</ul></nav>\n"

    html_doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{project_title}</title>
<style>
  body {{
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    max-width: 900px;
    margin: 0 auto;
    padding: 40px 24px;
    color: #1a1a1a;
    line-height: 1.7;
  }}
  h1 {{ font-size: 1.8em; border-bottom: 2px solid #1a6fa8; padding-bottom: 0.3em; color: #1a6fa8; }}
  h2 {{ font-size: 1.4em; border-bottom: 1px solid #ddd; padding-bottom: 0.2em; }}
  h3 {{ font-size: 1.2em; }}
  code {{
    background: #f5f5f5;
    padding: 2px 5px;
    border-radius: 3px;
    font-size: 0.9em;
  }}
  pre {{
    background: #f5f5f5;
    padding: 16px;
    border-radius: 6px;
    overflow-x: auto;
    border: 1px solid #e0e0e0;
  }}
  pre code {{ background: none; padding: 0; }}
  blockquote {{
    border-left: 4px solid #1a6fa8;
    padding-left: 16px;
    color: #555;
    margin: 1em 0;
  }}
  table {{ border-collapse: collapse; width: 100%; margin: 1em 0; }}
  th, td {{ border: 1px solid #ddd; padding: 8px 12px; text-align: left; }}
  th {{ background: #f5f5f5; }}
  a {{ color: #1a6fa8; }}
  img {{ max-width: 100%; }}
  .toc {{
    background: #f8f9fa;
    border: 1px solid #e0e0e0;
    border-radius: 6px;
    padding: 16px 24px;
    margin-bottom: 40px;
  }}
  .toc h2 {{ margin-top: 0; font-size: 1.2em; color: #1a6fa8; }}
  .toc ul {{ list-style: none; padding: 0; margin: 0; }}
  .toc li {{ margin: 4px 0; }}
  .toc-depth-1 {{ padding-left: 20px; }}
  .toc-depth-2 {{ padding-left: 40px; }}
  .toc-depth-3 {{ padding-left: 60px; }}
  .toc a {{ text-decoration: none; }}
  .toc a:hover {{ text-decoration: underline; }}
  .doc-section {{
    margin-bottom: 48px;
    page-break-inside: avoid;
  }}
  .doc-section.depth-1 {{ margin-left: 20px; }}
  .doc-section.depth-2 {{ margin-left: 40px; }}
  .doc-section h1 {{ font-size: 1.5em; }}
  .doc-section.depth-1 h1 {{ font-size: 1.3em; }}
  .doc-section.depth-2 h1 {{ font-size: 1.1em; }}
  .cover {{
    text-align: center;
    padding: 60px 0 40px;
    border-bottom: 2px solid #1a6fa8;
    margin-bottom: 40px;
  }}
  .cover h1 {{ font-size: 2.4em; border: none; color: #1a6fa8; }}
  .cover p {{ color: #666; font-size: 1.1em; }}

  @media print {{
    .toc {{ page-break-after: always; }}
    .doc-section {{ page-break-inside: avoid; }}
    a {{ color: #1a6fa8; text-decoration: none; }}
  }}
</style>
</head>
<body>
<div class="cover">
  <h1>{project_title}</h1>
  <p>Generated by PiTH</p>
</div>
{toc_html}
{chr(10).join(body_sections)}
</body>
</html>"""

    return HTMLResponse(content=html_doc)


@router.get("/api/projects/{project}/report/html")
async def api_report_html(project: str):
    if not project_exists(project):
        raise HTTPException(404, "Project not found")
    html = generate_report_html(project)
    return HTMLResponse(content=html)


_VIEWER_KINDS = {
    "report": ("Scan Project", api_report_html, "-report.html"),
    "export": ("Export Preview", api_export_html, ".html"),
}


def _webview_windows() -> list:
    try:
        import webview
    except ImportError:
        return []
    return list(webview.windows)


def _viewer_kind(kind: str) -> tuple:
    if kind not in _VIEWER_KINDS:
        raise HTTPException(404, "Unknown viewer")
    return _VIEWER_KINDS[kind]


@router.post("/api/projects/{project}/{kind}/window")
async def api_open_viewer_window(project: str, kind: str, request: Request):
    from urllib.parse import quote
    from starlette.concurrency import run_in_threadpool
    title, _, _ = _viewer_kind(kind)
    if not project_exists(project):
        raise HTTPException(404, "Project not found")
    if not _webview_windows():
        raise HTTPException(409, "Desktop windows are not available")
    import webview
    url = f"{str(request.base_url).rstrip('/')}/api/projects/{quote(project)}/{kind}/viewer"
    await run_in_threadpool(webview.create_window, f"PiTH — {title}", url, width=1100, height=850)
    return {"status": "opened"}


@router.get("/api/projects/{project}/{kind}/viewer")
async def api_viewer_page(project: str, kind: str):
    import html as _html
    title, _, _ = _viewer_kind(kind)
    if not project_exists(project):
        raise HTTPException(404, "Project not found")
    btn = "background:rgba(255,255,255,0.2);border:1px solid rgba(255,255,255,0.4);color:#fff;padding:6px 16px;border-radius:4px;cursor:pointer;font-size:13px"
    page = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>{_html.escape(title)}</title>
<style>
html, body {{ margin: 0; height: 100%; font-family: system-ui, sans-serif; }}
body {{ display: flex; flex-direction: column; }}
#bar {{ height: 50px; background: #1a6fa8; display: flex; align-items: center; padding: 0 24px; gap: 12px; flex-shrink: 0; }}
#bar span.t {{ color: #fff; font-weight: 600; font-size: 15px; flex: 1; }}
#status {{ color: #fff; font-size: 12px; opacity: 0.85; }}
iframe {{ flex: 1; border: none; width: 100%; }}
</style>
</head>
<body>
<div id="bar">
  <span class="t">{_html.escape(title)}</span>
  <span id="status"></span>
  <button id="save" style="{btn}">Save as HTML</button>
  <button id="print" style="{btn}">Print / Save as PDF</button>
</div>
<iframe id="content" src="html" title="{_html.escape(title)}"></iframe>
<script>
const status = document.getElementById("status");
document.getElementById("print").onclick = () => document.getElementById("content").contentWindow.print();
document.getElementById("save").onclick = async () => {{
  status.textContent = "";
  try {{
    const r = await fetch("save", {{ method: "POST" }});
    const d = await r.json();
    if (!r.ok) throw new Error(d.detail || "Save failed");
    if (d.status === "saved") status.textContent = "Saved to " + d.path;
  }} catch (e) {{
    status.textContent = e.message;
  }}
}};
</script>
</body>
</html>"""
    return HTMLResponse(content=page)


@router.post("/api/projects/{project}/{kind}/save")
async def api_viewer_save(project: str, kind: str):
    from pathlib import Path
    from starlette.concurrency import run_in_threadpool
    _, render, suffix = _viewer_kind(kind)
    if not project_exists(project):
        raise HTTPException(404, "Project not found")
    windows = _webview_windows()
    if not windows:
        raise HTTPException(409, "Desktop windows are not available")
    import os
    import webview
    content = (await render(project)).body
    result = os.environ.get("PITH_TEST_SAVE_PATH")
    if not result:
        win = webview.active_window() or windows[-1]
        result = await run_in_threadpool(
            win.create_file_dialog, webview.FileDialog.SAVE, save_filename=f"{project}{suffix}"
        )
    if not result:
        return {"status": "cancelled"}
    target = Path(result if isinstance(result, str) else result[0])
    target.write_bytes(content)
    return {"status": "saved", "path": str(target)}
