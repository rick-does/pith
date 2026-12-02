from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse

from ..models import FileNode
from ..utils import (
    archive_file,
    get_images_dir,
    get_markdowns_dir,
    get_project_md,
    get_unlinked_nodes,
    load_collection,
    load_unified_template,
    project_exists,
    rename_file,
    safe_path,
    save_collection,
    save_unlinked_nodes,
    templates_enabled,
)

router = APIRouter()


@router.get("/api/projects/{project}/markdown/{file_path:path}")
async def api_get_markdown(project: str, file_path: str):
    fp = safe_path(project, file_path)
    if not fp.exists():
        raise HTTPException(404, "File not found")
    content = fp.read_text(encoding="utf-8")
    return {"path": file_path, "content": content}


@router.post("/api/projects/{project}/markdown/{file_path:path}")
async def api_create_markdown(project: str, file_path: str):
    from ..utils import get_collection_file
    md_dir = get_markdowns_dir(project)
    fp = (md_dir / file_path).resolve()
    if fp.exists():
        raise HTTPException(409, "File already exists")
    fp.parent.mkdir(parents=True, exist_ok=True)
    title = Path(file_path).stem.replace("-", " ").replace("_", " ").title()
    if templates_enabled(project):
        tmpl = load_unified_template(project)
        fm_match = re.match(r'^---\n.*?\n---\n?', tmpl, re.DOTALL)
        fm_block = fm_match.group(0) if fm_match else ""
        body = tmpl[fm_match.end():] if fm_match else tmpl
        body = re.sub(r'^#\s+.+\n?', '', body, count=1, flags=re.MULTILINE)
        content = fm_block + f"# {title}\n" + body.lstrip('\n')
    else:
        content = f"# {title}\n"
    fp.write_text(content, encoding="utf-8")
    import os as _os
    md_rel = Path(_os.path.relpath(fp, md_dir.resolve())).as_posix()
    return {"path": md_rel, "status": "created"}


@router.put("/api/projects/{project}/markdown/{file_path:path}")
async def api_save_markdown(project: str, file_path: str, request: Request):
    fp = safe_path(project, file_path)
    if not fp.exists():
        raise HTTPException(404, "File not found")
    data = await request.json()
    content = data.get("content", "")
    fp.write_text(content, encoding="utf-8")
    return {"path": file_path, "status": "saved"}


@router.delete("/api/projects/{project}/markdown/{file_path:path}")
async def api_delete_markdown(project: str, file_path: str):
    fp = safe_path(project, file_path)
    if not fp.exists():
        raise HTTPException(404, "File not found")
    fp.unlink()
    return {"path": file_path, "status": "deleted"}


@router.post("/api/projects/{project}/archive-markdown/{file_path:path}")
async def api_archive_markdown(project: str, file_path: str):
    fp_norm = Path(file_path)

    # If an absolute path turns out to be inside the project's markdowns dir,
    # treat it as an internal file so it gets properly archived (not just dereferenced).
    if fp_norm.is_absolute():
        try:
            from ..utils import get_path_base
            rel = fp_norm.resolve().relative_to(get_path_base(project))
            file_path = rel.as_posix()
            fp_norm = Path(file_path)
        except (ValueError, OSError):
            pass  # truly external

    if fp_norm.is_absolute() or not safe_path(project, file_path).exists():
        archived_as = None
    else:
        archived_as = archive_file(project, file_path)

    def same_path(stored: str) -> bool:
        try:
            return Path(stored) == fp_norm
        except Exception:
            return stored == file_path

    collection = load_collection(project)

    def remove_from(nodes: list[FileNode]) -> list[FileNode]:
        return [
            FileNode(
                path=n.path, title=n.title, order=n.order, missing=n.missing,
                children=remove_from(n.children),
            )
            for n in nodes if not same_path(n.path)
        ]

    collection.root = remove_from(collection.root)
    save_collection(project, collection)
    save_unlinked_nodes(project, [n for n in get_unlinked_nodes(project) if not same_path(n.path)])
    return {"path": file_path, "archived_as": archived_as}


@router.get("/api/projects/{project}/archived")
async def api_list_archived(project: str):
    from ..utils import list_archived_files
    if not project_exists(project):
        raise HTTPException(404, "Project not found")
    return list_archived_files(project)


@router.post("/api/projects/{project}/restore-archived/{file_path:path}")
async def api_restore_archived(project: str, file_path: str):
    from ..utils import restore_archived_file
    if not project_exists(project):
        raise HTTPException(404, "Project not found")
    try:
        restored = restore_archived_file(project, file_path)
    except FileNotFoundError:
        raise HTTPException(404, "Archived file not found")
    except FileExistsError as e:
        raise HTTPException(409, f'A file named "{e}" already exists')
    return {"path": restored}


@router.post("/api/projects/{project}/rename/{file_path:path}")
async def api_rename_markdown(project: str, file_path: str, request: Request):
    data = await request.json()
    new_name = data.get("new_path", "").strip()
    if not new_name:
        raise HTTPException(400, "new_path required")

    old = Path(file_path)
    is_external = old.is_absolute()

    # Load collection BEFORE renaming so sync_collection still finds the file at its old path
    collection = load_collection(project)

    try:
        if is_external:
            new_abs = old.parent / Path(new_name).name
            if new_abs.exists() and new_abs.resolve() != old.resolve():
                raise FileExistsError(new_abs.name)
            old.rename(new_abs)
            resolved_new = str(new_abs)
        else:
            from ..utils import to_stored_path
            resolved_new = to_stored_path(project, rename_file(project, file_path, new_name))
    except FileExistsError as e:
        raise HTTPException(409, f'A file named "{e}" already exists')

    old_norm = Path(file_path)

    def same_path(stored: str) -> bool:
        try:
            return Path(stored) == old_norm
        except Exception:
            return stored == file_path

    def update_paths(nodes: list[FileNode]) -> list[FileNode]:
        result = []
        for n in nodes:
            path = resolved_new if same_path(n.path) else n.path
            result.append(FileNode(
                path=path, title=n.title, order=n.order, missing=n.missing,
                children=update_paths(n.children),
            ))
        return result

    collection.root = update_paths(collection.root)
    save_collection(project, collection)

    unlinked = get_unlinked_nodes(project)
    if any(same_path(n.path) for n in unlinked):
        for n in unlinked:
            if same_path(n.path):
                n.path = resolved_new
        save_unlinked_nodes(project, unlinked)

    return {"old_path": file_path, "new_path": resolved_new}


@router.get("/api/projects/{project}/project-md")
async def api_get_project_md(project: str):
    pmd = get_project_md(project)
    if not pmd.exists():
        return {"content": ""}
    return {"content": pmd.read_text(encoding="utf-8")}


@router.put("/api/projects/{project}/project-md")
async def api_save_project_md(project: str, request: Request):
    from ..utils import parse_frontmatter, format_project_md, get_collection_file
    pmd = get_project_md(project)
    pmd.parent.mkdir(parents=True, exist_ok=True)
    data = await request.json()
    new_content = data.get("content", "")
    if pmd.exists():
        meta, _ = parse_frontmatter(pmd.read_text(encoding="utf-8"))
        if meta:
            from pathlib import Path as _Path
            _, new_body = parse_frontmatter(new_content)
            tree_yaml_val = meta.get("tree_yaml")
            markdowns_dir_val = meta.get("markdowns_dir")
            template_val = meta.get("template")
            new_content = format_project_md(
                body=new_body,
                tree_yaml=_Path(str(tree_yaml_val)) if tree_yaml_val else get_collection_file(project),
                markdowns_dir=_Path(str(markdowns_dir_val)) if markdowns_dir_val else get_markdowns_dir(project),
                template=_Path(str(template_val)) if template_val else None,
                archived=bool(meta.get("archived", False)),
                templates=meta.get("templates"),
                tight=meta.get("tight"),
            )
    pmd.write_text(new_content, encoding="utf-8")
    return {"status": "saved"}


@router.get("/api/projects/{project}/images")
async def api_list_images(project: str):
    images_dir = get_images_dir(project)
    if not images_dir.exists():
        return []
    result = []
    for fp in sorted(images_dir.iterdir()):
        if fp.is_file() and fp.suffix.lower() in {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".bmp"}:
            result.append({"name": fp.name, "size": fp.stat().st_size})
    return result


@router.get("/api/projects/{project}/image/{filename:path}")
async def api_get_image(project: str, filename: str):
    images_dir = get_images_dir(project).resolve()
    target = (images_dir / filename).resolve()
    try:
        target.relative_to(images_dir)
    except ValueError:
        raise HTTPException(400, "Invalid path")
    if not target.exists():
        raise HTTPException(404, "Image not found")
    return FileResponse(str(target))


@router.post("/api/projects/{project}/images")
async def api_upload_images(project: str, files: list[UploadFile] = File(...)):
    images_dir = get_images_dir(project)
    images_dir.mkdir(exist_ok=True)
    uploaded = []
    for file in files:
        filename = Path(file.filename or "image").name
        dest = images_dir / filename
        content = await file.read()
        dest.write_bytes(content)
        uploaded.append(filename)
    return {"uploaded": uploaded}


@router.delete("/api/projects/{project}/image/{filename}")
async def api_delete_image(project: str, filename: str):
    images_dir = get_images_dir(project).resolve()
    target = (images_dir / filename).resolve()
    try:
        target.relative_to(images_dir)
    except ValueError:
        raise HTTPException(400, "Invalid path")
    if not target.exists():
        raise HTTPException(404, "Image not found")
    target.unlink()
    return {"status": "deleted"}


@router.get("/api/projects/{project}/images/open-folder")
async def api_open_images_folder(project: str):
    images_dir = get_images_dir(project)
    images_dir.mkdir(exist_ok=True)
    path = str(images_dir.resolve())
    if sys.platform == "win32":
        subprocess.Popen(["explorer", path])
    elif sys.platform == "darwin":
        subprocess.Popen(["open", path])
    else:
        subprocess.Popen(["xdg-open", path])
    return {"ok": True}
