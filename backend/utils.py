from __future__ import annotations

import logging
import os
import re
import shutil
from pathlib import Path
from urllib.parse import quote, unquote

import yaml

logger = logging.getLogger(__name__)

from .models import FileNode, CollectionStructure
from .config import PROJECTS_META_DIR, files_outside_markdowns_dir, get_project_meta_dir, get_default_template_path, load_config


def _mkdocs_nav_to_nodes(nav: list, order_start: int = 0) -> list[FileNode]:
    nodes = []
    for i, item in enumerate(nav):
        if isinstance(item, str):
            path = item if item.endswith(".md") else f"{item}.md"
            title = Path(path).stem.replace("-", " ").replace("_", " ").title()
            nodes.append(FileNode(path=path, title=title, order=order_start + i))
        elif isinstance(item, dict):
            for label, value in item.items():
                if isinstance(value, str):
                    path = value if value.endswith(".md") else f"{value}.md"
                    nodes.append(FileNode(path=path, title=label, order=order_start + i))
                elif isinstance(value, list):
                    children = _mkdocs_nav_to_nodes(value)
                    page_children = [c for c in children if c.path.endswith(".md")]
                    if page_children:
                        first = page_children[0]
                        first.title = label
                        first.children = [c for c in children if c != first]
                        first.order = order_start + i
                        nodes.append(first)
                    else:
                        nodes.append(FileNode(
                            path=f"{label.lower().replace(' ', '-')}.md",
                            title=label,
                            order=order_start + i,
                            children=children,
                        ))
    return nodes


def _nodes_to_mkdocs_nav(nodes: list[FileNode]) -> list:
    nav = []
    for node in sorted(nodes, key=lambda n: n.order):
        if node.children:
            children_nav = _nodes_to_mkdocs_nav(node.children)
            nav.append({node.title: [node.path] + children_nav})
        else:
            nav.append({node.title: node.path})
    return nav

_pkg_golden = Path(__file__).parent / "golden"
_source_golden = Path(__file__).parent.parent / "_golden"
GOLDEN_DIR = _source_golden if _source_golden.exists() else _pkg_golden


def _read_project_meta(project: str) -> dict:
    """Read frontmatter from .pith-project. Returns {} if missing or malformed."""
    pmd = get_project_meta_dir(project) / ".pith-project"
    if not pmd.exists():
        return {}
    try:
        meta, _ = parse_frontmatter(pmd.read_text(encoding="utf-8"))
        return meta or {}
    except (OSError, ValueError):
        return {}


def get_markdowns_dir(project: str) -> Path:
    meta = _read_project_meta(project)
    override = meta.get("markdowns_dir")
    if override:
        return Path(str(override))
    return Path.home() / "pith-projects" /project / "markdowns"


def get_images_dir(project: str) -> Path:
    return get_markdowns_dir(project) / "images"


def get_collection_file(project: str) -> Path:
    meta = _read_project_meta(project)
    override = meta.get("tree_yaml")
    if override:
        return Path(str(override))
    return get_project_meta_dir(project) / "tree.yaml"


def get_project_md(project: str) -> Path:
    return get_project_meta_dir(project) / ".pith-project"


def get_hierarchy_backup_file(project: str) -> Path:
    return get_project_meta_dir(project) / "tree-backup.yaml"


def project_exists(project: str) -> bool:
    return get_project_meta_dir(project).exists()


def templates_enabled(project: str) -> bool:
    return bool(_read_project_meta(project).get("templates", True))


def read_project_md_body(project: str) -> str:
    """Return the markdown body of .pith-project (without YAML frontmatter). Empty if missing."""
    pmd = get_project_md(project)
    if not pmd.exists():
        return ""
    _meta, body = parse_frontmatter(pmd.read_text(encoding="utf-8"))
    return body


def format_project_md(body: str, tree_yaml: Path, markdowns_dir: Path, template: Path | None = None, archived: bool = False, templates: bool | None = None, tight: bool | None = None) -> str:
    body = body.lstrip("\n")
    meta: dict = {
        "tree_yaml": str(tree_yaml),
        "markdowns_dir": str(markdowns_dir),
    }
    if template is not None:
        meta["template"] = str(template)
    if templates is not None:
        meta["templates"] = bool(templates)
    if tight is not None:
        meta["tight"] = bool(tight)
    if archived:
        meta["archived"] = True
    yaml_str = yaml.dump(meta, default_flow_style=False, allow_unicode=True, sort_keys=False).rstrip()
    return f"---\n{yaml_str}\n---\n{body}"


def tree_is_pith_owned(project: str) -> bool:
    try:
        get_collection_file(project).resolve().relative_to(get_project_meta_dir(project).resolve())
        return True
    except ValueError:
        return False


def get_path_base(project: str) -> Path:
    """Directory that relative file paths in tree.yaml and unlinked.yaml are relative to.
    The markdowns dir when PiTH owns the tree file; the YAML's own directory otherwise."""
    if tree_is_pith_owned(project):
        return get_markdowns_dir(project).resolve()
    return get_collection_file(project).parent.resolve()


def to_stored_path(project: str, fp: Path, base: Path | None = None) -> str:
    """Path string to store for fp: relative to the path base, or absolute when on another drive."""
    resolved = Path(fp).resolve()
    try:
        return Path(os.path.relpath(resolved, base or get_path_base(project))).as_posix()
    except ValueError:
        return resolved.as_posix()


def safe_path(project: str, rel_path: str) -> Path:
    if Path(rel_path).is_absolute():
        return Path(rel_path)
    base = get_path_base(project)
    candidate = (base / rel_path).resolve()
    if not candidate.exists():
        for other in (get_collection_file(project).parent.resolve(), get_markdowns_dir(project).resolve()):
            alt = (other / rel_path).resolve()
            if alt.exists():
                return alt
    return candidate



def extract_title(content: str) -> str:
    match = re.search(r"^#\s+(.+)$", content, re.MULTILINE)
    return match.group(1).strip() if match else ""


def list_projects() -> list[dict]:
    """Enumerate all projects under ~/.pith/projects/, including archived."""
    if not PROJECTS_META_DIR.exists():
        return []
    result = []
    for entry in sorted(PROJECTS_META_DIR.iterdir(), key=lambda p: p.name):
        if not entry.is_dir() or entry.name.startswith("_"):
            continue
        pmd = entry / ".pith-project"
        if not pmd.exists():
            continue
        meta, body = parse_frontmatter(pmd.read_text(encoding="utf-8"))
        md_dir = get_markdowns_dir(entry.name)
        available = md_dir.exists()
        title = entry.name
        t = extract_title(body)
        if t:
            title = t
        coll_file = get_collection_file(entry.name)
        result.append({
            "name": entry.name,
            "title": title,
            "archived": bool(meta.get("archived", False)),
            "available": available,
            "templates": bool(meta.get("templates", True)),
            "tight": bool(meta.get("tight", False)),
            "markdowns_dir": str(md_dir),
            "yaml_dir": str(coll_file.parent),
            "path_base": str(get_path_base(entry.name)),
            "tree_owned": tree_is_pith_owned(entry.name),
            "yaml_exists": coll_file.exists(),
        })
    return result


def discover_pith_projects() -> list[str]:
    """Scan ~/pith-projects for dirs not yet registered as projects and auto-register them."""
    base = Path.home() / "pith-projects"
    if not base.exists():
        return []

    known_md_dirs: set[str] = set()
    if PROJECTS_META_DIR.exists():
        for entry in PROJECTS_META_DIR.iterdir():
            if entry.is_dir() and not entry.name.startswith("_"):
                try:
                    known_md_dirs.add(str(get_markdowns_dir(entry.name).resolve()))
                except Exception:
                    pass

    created: list[str] = []
    for subdir in sorted(base.iterdir()):
        if not subdir.is_dir() or subdir.name.startswith(("_", ".")):
            continue
        subdir_resolved = subdir.resolve()
        if any(
            Path(md) == subdir_resolved or subdir_resolved in Path(md).parents
            for md in known_md_dirs
        ):
            continue
        if not any(True for _ in iter_md_files(subdir)):
            continue

        name = subdir.name
        suffix = 2
        while project_exists(name):
            name = f"{subdir.name}-{suffix}"
            suffix += 1

        if not files_outside_markdowns_dir():
            create_project(name, markdowns_dir=str(subdir))
            created.append(name)
            continue

        yaml_file: Path | None = None
        for suffix in (".yaml", ".yml"):
            candidates = sorted(subdir.glob(f"*{suffix}"))
            if candidates:
                preferred = next((c for c in candidates if c.stem in ("tree", "collection")), candidates[0])
                yaml_file = preferred
                break

        if yaml_file is None:
            yaml_file = subdir / "tree.yaml"
            nodes = [
                {"path": rel, "title": Path(rel).stem, "children": [], "order": i}
                for i, (_, rel) in enumerate(iter_md_files(subdir))
            ]
            yaml_file.write_text(
                yaml.dump({"root": nodes}, default_flow_style=False),
                encoding="utf-8",
            )
            md_dir = str(subdir / "markdowns")
        else:
            md_dir = str(subdir / "markdowns")

        create_project(name, markdowns_dir=md_dir, tree_yaml=str(yaml_file))
        created.append(name)

    return created


def create_project(name: str, markdowns_dir: str | None = None, tree_yaml: str | None = None) -> None:
    meta_dir = get_project_meta_dir(name)
    meta_dir.mkdir(parents=True, exist_ok=True)

    md_dir = Path(markdowns_dir) if markdowns_dir else Path.home() / "pith-projects" /name / "markdowns"
    had_md_files = md_dir.exists() and any(True for _ in iter_md_files(md_dir))
    md_dir.mkdir(parents=True, exist_ok=True)

    if tree_yaml:
        tree_file = Path(tree_yaml)
    else:
        tree_file = meta_dir / "tree.yaml"

    if not tree_file.exists():
        if had_md_files:
            tree_file.write_text("root: []\n", encoding="utf-8")
        else:
            seed_new_project_guide_if_enabled(md_dir, tree_file)

    pmd = get_project_md(name)
    if not pmd.exists():
        pmd.write_text(
            format_project_md(
                body=f"# {name}\n",
                tree_yaml=tree_file,
                markdowns_dir=md_dir,
                template=get_default_template_path(),
                templates=False,
            ),
            encoding="utf-8",
        )


def iter_md_files(md_dir: Path):
    """Yield (Path, posix_rel_str) for every .md file under md_dir, excluding _archive."""
    md_dir_str = str(md_dir)
    for root, _dirs, files in os.walk(md_dir_str):
        for filename in files:
            if filename.lower().endswith(".md"):
                fp = Path(root) / filename
                rel = fp.relative_to(md_dir).as_posix()
                if "_archive" in rel.split("/"):
                    continue
                yield fp, rel


def get_unlinked_yaml_path(project: str) -> Path:
    return get_project_meta_dir(project) / "unlinked.yaml"


def get_unlinked_nodes(project: str) -> list[FileNode]:
    p = get_unlinked_yaml_path(project)
    if not p.exists():
        return []
    try:
        data = yaml.safe_load(p.read_text(encoding="utf-8"))
        if not isinstance(data, list):
            return []
        nodes = []
        for item in data:
            if isinstance(item, dict) and "path" in item:
                nodes.append(FileNode(path=item["path"], title=item.get("title", Path(item["path"]).stem), children=[], order=0))
            elif isinstance(item, str):
                nodes.append(FileNode(path=item, title=Path(item).stem, children=[], order=0))
        return nodes
    except Exception:
        return []


def save_unlinked_nodes(project: str, nodes: list[FileNode]) -> None:
    data = [{"path": n.path, "title": n.title, "children": [], "order": n.order} for n in nodes]
    get_unlinked_yaml_path(project).write_text(
        yaml.dump(data, default_flow_style=False, allow_unicode=True),
        encoding="utf-8",
    )


def get_unlinked_files(project: str) -> list[str]:
    return [n.path for n in get_unlinked_nodes(project)]


def add_unlinked_files(project: str, paths: list[str], replace: bool = False) -> None:
    existing = [] if replace else get_unlinked_nodes(project)
    existing_paths = {n.path for n in existing}
    new_nodes = []
    for path_str in paths:
        if path_str not in existing_paths:
            fp = Path(path_str)
            try:
                title = extract_title(fp.read_text(encoding="utf-8")) or fp.stem
            except OSError:
                title = fp.stem
            new_nodes.append(FileNode(path=path_str, title=title))
    save_unlinked_nodes(project, existing + new_nodes)


def iter_all_project_files(project: str):
    """Yield (fp, path_str) for every file in the project. path_str is relative to tree.yaml's parent, or absolute."""
    md_dir = get_markdowns_dir(project)
    base = get_path_base(project)
    seen: set[str] = set()
    if md_dir.exists():
        for fp, _ in iter_md_files(md_dir):
            fp_res = fp.resolve()
            seen.add(str(fp_res))
            yield fp, to_stored_path(project, fp_res, base)
    for node in get_unlinked_nodes(project):
        fp = Path(node.path)
        if fp.is_absolute() and fp.exists() and fp.suffix.lower() == ".md":
            if str(fp.resolve()) not in seen:
                yield fp, node.path


def get_all_md_files(project: str) -> list[dict]:
    files = []
    seen: set[str] = set()
    for fp, path_str in iter_all_project_files(project):
        if path_str in seen:
            continue
        seen.add(path_str)
        try:
            title = extract_title(fp.read_text(encoding="utf-8")) or fp.stem
            files.append({"path": path_str, "title": title, "mtime": fp.stat().st_mtime})
        except OSError:
            pass
    files.sort(key=lambda f: f["mtime"], reverse=True)
    return [{"path": f["path"], "title": f["title"]} for f in files]


def flatten_paths(nodes: list[FileNode]) -> set[str]:
    paths: set[str] = set()
    for node in nodes:
        paths.add(node.path)
        paths.update(flatten_paths(node.children))
    return paths


def sync_collection(project: str, collection: CollectionStructure) -> CollectionStructure:
    def sync_nodes(nodes: list[FileNode]) -> list[FileNode]:
        for node in nodes:
            fp = safe_path(project, node.path)
            node.missing = not fp.exists()
            if not node.missing:
                try:
                    title = extract_title(fp.read_text(encoding="utf-8"))
                except OSError:
                    title = ""
                node.title = title or fp.stem
            node.children = sync_nodes(node.children)
        return nodes

    collection.root = sync_nodes(collection.root)
    return collection


def _detect_yaml_format(data: object) -> str:
    if not isinstance(data, dict):
        return "generic"
    if "root" in data and isinstance(data.get("root"), list):
        return "pith"
    if "nav" in data and isinstance(data.get("nav"), list):
        return "mkdocs"
    return "generic"


def _find_md_list(data: object) -> tuple[list | None, str | None, str | None]:
    """Find the first top-level list containing .md references.
    Returns (items, path_field, top_key).
    path_field is '__str__' for plain string lists, or the dict key whose value ends in .md.
    top_key is None when the document root is itself the list.
    """
    if isinstance(data, list):
        field = _detect_path_field(data)
        if field is not None:
            return data, field, None
        return None, None, None
    if not isinstance(data, dict):
        return None, None, None
    for key, value in data.items():
        if not isinstance(value, list) or not value:
            continue
        field = _detect_path_field(value)
        if field is not None:
            return value, field, key
    return None, None, None


def _detect_path_field(items: list) -> str | None:
    for item in items[:10]:
        if isinstance(item, str) and item.lower().endswith(".md"):
            return "__str__"
        if isinstance(item, dict):
            for k, v in item.items():
                if isinstance(v, str) and v.lower().endswith(".md"):
                    return k
    return None


def _generic_yaml_to_nodes(items: list, path_field: str) -> list[FileNode]:
    nodes = []
    for i, item in enumerate(items):
        if path_field == "__str__":
            if isinstance(item, str) and item.lower().endswith(".md"):
                nodes.append(FileNode(path=item, title=Path(item).stem, order=i))
        elif isinstance(item, dict):
            raw_path = item.get(path_field, "")
            if not isinstance(raw_path, str) or not raw_path.lower().endswith(".md"):
                continue
            title = item.get("title") or item.get("name") or Path(raw_path).stem
            extra = {k: v for k, v in item.items() if k not in (path_field, "title", "name", "children")}
            node = FileNode(path=raw_path, title=str(title), order=i)
            node.extra = extra
            nodes.append(node)
    return nodes


def _rebuild_generic_list(data: object, top_key: str | None, path_field: str | None, collection: CollectionStructure) -> None:
    if path_field is None:
        path_field = "__str__"
    items = data[top_key] if top_key and isinstance(data, dict) else data

    # Build path → original entry map
    entry_map: dict[str, object] = {}
    schema_keys: list[str] = []
    for item in items:
        if path_field == "__str__":
            if isinstance(item, str) and item.lower().endswith(".md"):
                entry_map[item] = item
        elif isinstance(item, dict):
            p = item.get(path_field, "")
            if isinstance(p, str) and p:
                entry_map[p] = item
                if not schema_keys:
                    schema_keys = [k for k in item.keys() if k != path_field]

    def nodes_to_entries(nodes: list[FileNode]) -> list:
        result = []
        for node in nodes:
            if path_field == "__str__":
                result.append(node.path)
            else:
                if node.path in entry_map and isinstance(entry_map[node.path], dict):
                    entry = dict(entry_map[node.path])
                    entry[path_field] = node.path
                else:
                    entry = {path_field: node.path}
                    for k in schema_keys:
                        entry[k] = node.extra.get(k, "")
                result.append(entry)
            result.extend(nodes_to_entries(node.children))
        return result

    new_entries = nodes_to_entries(collection.root)
    if top_key and isinstance(data, dict):
        data[top_key] = new_entries
    elif isinstance(data, list):
        data.clear()
        data.extend(new_entries)


def load_collection(project: str) -> CollectionStructure:
    from ruamel.yaml import YAML

    tree_file = get_collection_file(project)
    if not tree_file.exists():
        meta = _read_project_meta(project)
        if meta.get("tree_yaml"):
            return CollectionStructure(root=[])
        files = get_all_md_files(project)
        nodes = [
            FileNode(path=f["path"], title=f["title"], order=i)
            for i, f in enumerate(files)
        ]
        return CollectionStructure(root=nodes)

    ryaml = YAML()
    ryaml.preserve_quotes = True
    data = ryaml.load(tree_file.read_text(encoding="utf-8"))
    if not data:
        return CollectionStructure(root=[])

    fmt = _detect_yaml_format(data)

    if fmt == "pith":
        if "root" not in data:
            return CollectionStructure(root=[])
        collection = CollectionStructure(**yaml.safe_load(tree_file.read_text(encoding="utf-8")))
    elif fmt == "mkdocs":
        nodes = _mkdocs_nav_to_nodes(list(data.get("nav", [])))
        collection = CollectionStructure(root=nodes)
    else:
        items, path_field, _ = _find_md_list(data)
        nodes = _generic_yaml_to_nodes(items or [], path_field or "__str__")
        collection = CollectionStructure(root=nodes)

    return sync_collection(project, collection)


def _node_to_dict(node: FileNode) -> dict:
    return {
        "path": node.path,
        "title": node.title,
        "order": node.order,
        "children": [_node_to_dict(c) for c in node.children],
    }


def save_collection(project: str, collection: CollectionStructure) -> None:
    from ruamel.yaml import YAML

    tree_file = get_collection_file(project)
    tree_file.parent.mkdir(parents=True, exist_ok=True)

    if not tree_file.exists():
        data = {"root": [_node_to_dict(node) for node in collection.root]}
        tree_file.write_text(yaml.dump(data, default_flow_style=False), encoding="utf-8")
        if collection.root:
            backup = get_hierarchy_backup_file(project)
            if backup.exists():
                backup.unlink()
        return

    ryaml = YAML()
    ryaml.preserve_quotes = True
    with open(tree_file, encoding="utf-8") as f:
        existing = ryaml.load(f)

    fmt = _detect_yaml_format(existing)

    if fmt == "pith":
        data = {"root": [_node_to_dict(node) for node in collection.root]}
        tree_file.write_text(yaml.dump(data, default_flow_style=False), encoding="utf-8")
    elif fmt == "mkdocs":
        existing["nav"] = _nodes_to_mkdocs_nav(collection.root)
        with open(tree_file, "w", encoding="utf-8") as f:
            ryaml.dump(existing, f)
    else:
        _, path_field, top_key = _find_md_list(existing)
        _rebuild_generic_list(existing, top_key, path_field, collection)
        with open(tree_file, "w", encoding="utf-8") as f:
            ryaml.dump(existing, f)

    if collection.root:
        backup = get_hierarchy_backup_file(project)
        if backup.exists():
            backup.unlink()


def get_orphans(project: str, collection: CollectionStructure) -> list[dict]:
    base = get_path_base(project)
    known = flatten_paths(collection.root)
    stored = get_unlinked_nodes(project)

    def _resolve(path_str: str) -> Path | None:
        fp = safe_path(project, path_str)
        return fp.resolve() if fp.exists() else None

    # Migrate legacy paths and drop missing entries, deduplicating by resolved path
    seen_abs: set[str] = set()
    migrated: list[FileNode] = []
    changed = False
    for node in stored:
        fp = _resolve(node.path)
        if fp is None:
            changed = True
            continue
        abs_str = str(fp)
        if abs_str in seen_abs:
            changed = True
            continue
        seen_abs.add(abs_str)
        if Path(node.path).is_absolute() and base not in fp.parents:
            new_path = node.path
        else:
            new_path = to_stored_path(project, fp, base)
        if new_path != node.path:
            node.path = new_path
            changed = True
        migrated.append(node)

    if changed:
        stored = migrated
        save_unlinked_nodes(project, stored)

    known_abs: set[str] = {str(fp) for p in known if (fp := _resolve(p)) is not None}

    stored_paths = {n.path for n in stored}
    new_nodes = [
        FileNode(path=f["path"], title=f["title"])
        for f in get_all_md_files(project)
        if (fa := _resolve(f["path"])) is not None
        and str(fa) not in known_abs
        and f["path"] not in stored_paths
    ]
    if new_nodes:
        stored = stored + new_nodes
        save_unlinked_nodes(project, stored)
    return [{"path": n.path, "title": n.title} for n in stored if (fa := _resolve(n.path)) is None or str(fa) not in known_abs]


def archive_file(project: str, rel_path: str) -> str | None:
    src = safe_path(project, rel_path)
    if Path(rel_path).is_absolute():
        return None  # external file: remove the reference, no file move
    if not tree_is_pith_owned(project):
        return None  # tree_yaml is user's own file (YAML quick-open): remove reference, no file move
    archive_dir = src.parent / "_archive"
    archive_dir.mkdir(parents=True, exist_ok=True)
    dest = archive_dir / src.name
    dest.unlink(missing_ok=True)
    shutil.move(str(src), str(dest))
    return to_stored_path(project, dest)


def list_archived_files(project: str) -> list[dict]:
    md_dir = get_markdowns_dir(project)
    if not md_dir.exists():
        return []
    result = []
    for root, _dirs, files in os.walk(md_dir):
        if Path(root).name != "_archive":
            continue
        for filename in sorted(files):
            if filename.lower().endswith(".md"):
                fp = Path(root) / filename
                result.append({
                    "path": fp.relative_to(md_dir).as_posix(),
                    "restore_to": (Path(root).parent / filename).relative_to(md_dir).as_posix(),
                    "exists": (Path(root).parent / filename).exists(),
                })
    return result


def restore_archived_file(project: str, archived_rel: str) -> str:
    md_dir = get_markdowns_dir(project).resolve()
    src = (md_dir / archived_rel).resolve()
    if md_dir not in src.parents or src.parent.name != "_archive" or not src.exists():
        raise FileNotFoundError(archived_rel)
    dest = src.parent.parent / src.name
    if dest.exists():
        raise FileExistsError(dest.name)
    shutil.move(str(src), str(dest))
    if not any(src.parent.iterdir()):
        src.parent.rmdir()
    return to_stored_path(project, dest)


def rename_file(project: str, old_path: str, new_name: str) -> Path:
    src = safe_path(project, old_path)
    dest = src.parent / Path(new_name).name
    if dest.exists() and dest.resolve() != src.resolve():
        raise FileExistsError(dest.name)
    shutil.move(str(src), str(dest))
    return dest


def _set_project_archived(name: str, archived: bool) -> None:
    pmd = get_project_md(name)
    if not pmd.exists():
        return
    meta, body = parse_frontmatter(pmd.read_text(encoding="utf-8"))
    tree_yaml_val = meta.get("tree_yaml")
    markdowns_dir_val = meta.get("markdowns_dir")
    pmd.write_text(
        format_project_md(
            body=body,
            tree_yaml=Path(str(tree_yaml_val)) if tree_yaml_val else get_project_meta_dir(name) / "tree.yaml",
            markdowns_dir=Path(str(markdowns_dir_val)) if markdowns_dir_val else Path.home(),
            template=Path(str(meta["template"])) if meta.get("template") else None,
            archived=archived,
            templates=meta.get("templates"),
            tight=meta.get("tight"),
        ),
        encoding="utf-8",
    )


def set_project_flag(name: str, key: str, enabled: bool) -> None:
    pmd = get_project_md(name)
    if not pmd.exists():
        return
    meta, body = parse_frontmatter(pmd.read_text(encoding="utf-8"))
    template_val = meta.get("template")
    flags = {"templates": meta.get("templates"), "tight": meta.get("tight")}
    flags[key] = enabled
    pmd.write_text(
        format_project_md(
            body=body,
            tree_yaml=get_collection_file(name),
            markdowns_dir=get_markdowns_dir(name),
            template=Path(str(template_val)) if template_val else None,
            archived=bool(meta.get("archived", False)),
            **flags,
        ),
        encoding="utf-8",
    )


def archive_project(name: str) -> None:
    _set_project_archived(name, True)


def restore_project(name: str) -> None:
    _set_project_archived(name, False)


def delete_project(name: str) -> None:
    meta_dir = get_project_meta_dir(name)
    if meta_dir.exists():
        shutil.rmtree(meta_dir)


def get_project_paths(name: str) -> dict:
    return {
        "markdowns_dir": str(get_markdowns_dir(name)),
        "tree_yaml": str(get_collection_file(name)),
    }


def update_project_paths(name: str, new_markdowns_dir: str, new_tree_yaml: str) -> None:
    old_md = get_markdowns_dir(name)
    old_yaml = get_collection_file(name)
    new_md = Path(new_markdowns_dir)
    new_yaml = Path(new_tree_yaml)

    if new_md.resolve() != old_md.resolve() and old_md.exists() and not new_md.exists():
        new_md.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(old_md), str(new_md))

    if new_yaml.resolve() != old_yaml.resolve() and old_yaml.exists() and not new_yaml.exists():
        new_yaml.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(old_yaml), str(new_yaml))

    pmd = get_project_md(name)
    if pmd.exists():
        meta, body = parse_frontmatter(pmd.read_text(encoding="utf-8"))
    else:
        meta, body = {}, f"# {name}\n"

    template_val = meta.get("template")
    pmd.write_text(
        format_project_md(
            body=body,
            tree_yaml=new_yaml,
            markdowns_dir=new_md,
            template=Path(str(template_val)) if template_val else None,
            archived=bool(meta.get("archived", False)),
            templates=meta.get("templates"),
            tight=meta.get("tight"),
        ),
        encoding="utf-8",
    )


def rename_project(old_name: str, new_name: str) -> None:
    meta_src = get_project_meta_dir(old_name)
    meta_dest = get_project_meta_dir(new_name)

    if meta_dest.exists():
        raise ValueError("Target project already exists")

    if meta_src.exists():
        meta_src.rename(meta_dest)

    pmd = meta_dest / ".pith-project"
    if pmd.exists():
        meta, body = parse_frontmatter(pmd.read_text(encoding="utf-8"))
        old_tree = str(meta_src / "tree.yaml")
        if str(meta.get("tree_yaml", "")) == old_tree:
            meta["tree_yaml"] = str(meta_dest / "tree.yaml")
        template_val = meta.get("template")
        pmd.write_text(
            format_project_md(
                body=body,
                tree_yaml=Path(str(meta["tree_yaml"])),
                markdowns_dir=Path(str(meta["markdowns_dir"])),
                template=Path(str(template_val)) if template_val else None,
                archived=bool(meta.get("archived", False)),
                templates=meta.get("templates"),
                tight=meta.get("tight"),
            ),
            encoding="utf-8",
        )


LINK_RE = re.compile(r"\[([^\]]*)\]\(([^)]+)\)")
_SCHEME_RE = re.compile(r"^[a-zA-Z][a-zA-Z0-9+.-]+:")
_FENCE_RE = re.compile(r"^\s*(```|~~~)")
_INLINE_CODE_RE = re.compile(r"`[^`\n]*`")


def _clean_link_target(raw: str) -> str:
    """Strip <angle brackets> and a trailing "title" from a link destination."""
    t = raw.strip()
    if t.startswith("<"):
        end = t.find(">")
        return t[1:end] if end != -1 else t[1:]
    return re.split(r"""\s+["'(]""", t, maxsplit=1)[0]


def _iter_link_matches(content: str):
    """Yield (line_index, match) for markdown links outside fenced code blocks and inline code spans."""
    fence: str | None = None
    for i, line in enumerate(content.split("\n")):
        m = _FENCE_RE.match(line)
        if m:
            if fence is None:
                fence = m.group(1)
            elif fence == m.group(1):
                fence = None
            continue
        if fence:
            continue
        code_spans = [(c.start(), c.end()) for c in _INLINE_CODE_RE.finditer(line)]
        for match in LINK_RE.finditer(line):
            if any(s <= match.start() < e for s, e in code_spans):
                continue
            yield i, match


def _link_file_target(raw: str) -> str:
    """The file part of a link destination, or '' for anchors, URLs and other schemes."""
    t = _clean_link_target(raw)
    if not t or t.startswith("#") or _SCHEME_RE.match(t):
        return ""
    return t.split("#")[0].split("?")[0]


def resolve_link_target(project: str, file_dir: Path, target: str) -> Path:
    t = unquote(target)
    if t.startswith("/"):
        return (get_markdowns_dir(project) / t.lstrip("/")).resolve()
    return (file_dir / t).resolve()


def extract_internal_links(content: str) -> list[dict]:
    """Extract all markdown links to local files from content. Returns list of {text, target, line}."""
    links = []
    for i, match in _iter_link_matches(content):
        target = _link_file_target(match.group(2))
        if not target:
            continue
        links.append({
            "text": match.group(1),
            "target": target,
            "line": i + 1,
        })
    return links


def validate_file_links(project: str, rel_path: str) -> list[dict]:
    """Check all internal links in a single file. Returns broken links."""
    fp = safe_path(project, rel_path)
    if not fp.exists():
        return []
    content = fp.read_text(encoding="utf-8")
    links = extract_internal_links(content)
    broken = []
    for link in links:
        if not resolve_link_target(project, fp.parent, link["target"]).exists():
            broken.append(link)
    return broken


def rewrite_incoming_links(project: str, old_abs: Path, new_abs: Path) -> list[str]:
    """Point every link that resolves to old_abs at new_abs instead. Returns the paths of changed files."""
    old_abs = old_abs.resolve()
    new_abs = new_abs.resolve()
    md_dir = get_markdowns_dir(project).resolve()
    updated = []
    for fp, path_str in iter_all_project_files(project):
        try:
            content = fp.read_text(encoding="utf-8")
        except OSError:
            continue
        lines = content.split("\n")
        edits: dict[int, list] = {}
        for i, match in _iter_link_matches(content):
            target = _link_file_target(match.group(2))
            if not target or resolve_link_target(project, fp.parent, target) != old_abs:
                continue
            if target.startswith("/"):
                new_target = "/" + Path(os.path.relpath(new_abs, md_dir)).as_posix()
            else:
                try:
                    new_target = Path(os.path.relpath(new_abs, fp.parent.resolve())).as_posix()
                except ValueError:
                    new_target = new_abs.as_posix()
            if "%" in target:
                new_target = quote(new_target)
            edits.setdefault(i, []).append((match.start(2), match.end(2), match.group(2).replace(target, new_target, 1)))
        if not edits:
            continue
        for i, spans in edits.items():
            line = lines[i]
            for start, end, repl in sorted(spans, reverse=True):
                line = line[:start] + repl + line[end:]
            lines[i] = line
        fp.write_text("\n".join(lines), encoding="utf-8")
        updated.append(path_str)
    return updated


def validate_project_links(project: str) -> list[dict]:
    """Scan all files in a project for broken internal links."""
    results = []
    for fp, path_str in iter_all_project_files(project):
        broken = validate_file_links(project, path_str)
        if broken:
            title = extract_title(fp.read_text(encoding="utf-8")) or fp.stem
            results.append({"path": path_str, "title": title, "broken_links": broken})
    results.sort(key=lambda r: len(r["broken_links"]), reverse=True)
    return results


def find_incoming_links(project: str, target_path: str) -> list[dict]:
    """Find all files that link to a given path."""
    target_abs = safe_path(project, target_path).resolve()
    results = []
    for fp, path_str in iter_all_project_files(project):
        content = fp.read_text(encoding="utf-8")
        links = extract_internal_links(content)
        matching = [l for l in links if resolve_link_target(project, fp.parent, l["target"]) == target_abs]
        if matching:
            title = extract_title(content) or fp.stem
            results.append({"path": path_str, "title": title, "links": matching})
    return results


DEFAULT_TEMPLATE = "---\nTitle: <add title>\n---\n\n# Title\n"


def get_template_path(project: str) -> Path:
    meta = _read_project_meta(project)
    override = meta.get("template")
    if override:
        return Path(str(override))
    return get_default_template_path()


def ensure_default_template() -> None:
    """Seed ~/.pith/templates/default-template.md from DEFAULT_TEMPLATE if missing."""
    p = get_default_template_path()
    if p.exists():
        return
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(DEFAULT_TEMPLATE, encoding="utf-8")


def seed_new_project_guide_if_enabled(md_dir: Path, tree_file: Path) -> None:
    """Seed tree.yaml and copy the new-project-guide.md from the golden stub into
    md_dir when the show_new_project_file pref is enabled; otherwise write an
    empty tree.
    """
    include_guide = load_config().get("prefs", {}).get("show_new_project_file", True)
    golden_stub = GOLDEN_DIR / "new-project"
    golden_tree = golden_stub / "tree.yaml"
    golden_md = golden_stub / "markdowns"
    if include_guide and golden_tree.exists():
        shutil.copy2(str(golden_tree), str(tree_file))
    else:
        tree_file.write_text("root: []\n", encoding="utf-8")
    if include_guide and golden_md.exists():
        for fp in golden_md.glob("*.md"):
            shutil.copy2(str(fp), str(md_dir / fp.name))


def load_unified_template(project: str) -> str:
    p = get_template_path(project)
    return p.read_text(encoding="utf-8") if p.exists() else DEFAULT_TEMPLATE


def save_unified_template(project: str, content: str) -> None:
    p = get_template_path(project)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content, encoding="utf-8")


def list_templates() -> list[str]:
    from .config import TEMPLATES_DIR
    if not TEMPLATES_DIR.exists():
        return []
    return sorted(p.stem for p in TEMPLATES_DIR.glob("*.md"))


def save_template_by_name(name: str, content: str) -> None:
    from .config import TEMPLATES_DIR
    TEMPLATES_DIR.mkdir(parents=True, exist_ok=True)
    (TEMPLATES_DIR / f"{name}.md").write_text(content, encoding="utf-8")


def scan_unified_compliance(project: str) -> list[dict]:
    """Scan all files against the project's template. Returns per-file missing/extra frontmatter keys and missing headings."""
    template_content = load_unified_template(project)
    tm_meta, tm_body = parse_frontmatter(template_content)
    expected_keys = set(tm_meta.keys())
    required_headings = [m.group(1).strip() for m in re.finditer(r'^#{2,}\s+(.+)$', tm_body, re.MULTILINE)]

    if not expected_keys and not required_headings:
        return []

    results = []
    for fp, path_str in iter_all_project_files(project):
        try:
            content = fp.read_text(encoding="utf-8")
        except OSError:
            continue
        meta, body = parse_frontmatter(content)
        file_keys = set(meta.keys())
        missing_keys = sorted(expected_keys - file_keys)
        extra_keys = sorted(file_keys - expected_keys) if expected_keys else sorted(file_keys)
        file_headings = {m.group(1).strip() for m in re.finditer(r'^#{2,}\s+(.+)$', body, re.MULTILINE)}
        missing_headings = [h for h in required_headings if h not in file_headings]
        if missing_keys or extra_keys or missing_headings:
            results.append({
                "path": path_str,
                "title": extract_title(content) or fp.stem,
                "missing_keys": missing_keys,
                "extra_keys": extra_keys,
                "missing_headings": missing_headings,
            })
    results.sort(key=lambda r: len(r["missing_keys"]) + len(r["extra_keys"]) + len(r["missing_headings"]), reverse=True)
    return results


def _extract_template_sections(template_body: str) -> dict:
    """Return {heading_title: full_section_text} for each h2+ heading in template body."""
    sections = {}
    parts = re.split(r'(^#{2,}\s+.+$)', template_body, flags=re.MULTILINE)
    i = 1
    while i < len(parts):
        heading_line = parts[i].strip()
        m = re.match(r'^#{2,}\s+(.+)$', heading_line)
        if not m:
            i += 2
            continue
        title = m.group(1).strip()
        body_part = parts[i + 1].strip() if i + 1 < len(parts) else ""
        if body_part:
            sections[title] = heading_line + "\n\n" + body_part + "\n"
        else:
            sections[title] = heading_line + "\n"
        i += 2
    return sections


def apply_unified_template(project: str, rel_path: str, remove_extra: bool = False,
                           apply_fm: bool = True, append_body: bool = True,
                           template_name: str | None = None) -> str:
    fp = safe_path(project, rel_path)
    content = fp.read_text(encoding="utf-8")
    if template_name:
        from .config import TEMPLATES_DIR
        tp = TEMPLATES_DIR / f"{template_name}.md"
        template_content = tp.read_text(encoding="utf-8") if tp.exists() else DEFAULT_TEMPLATE
    else:
        template_content = load_unified_template(project)
    tm_meta, tm_body = parse_frontmatter(template_content)

    original = content

    if apply_fm:
        meta, _ = parse_frontmatter(content)
        changed = False
        for key, default_val in tm_meta.items():
            if key not in meta:
                meta[key] = default_val
                changed = True
        if remove_extra and tm_meta:
            for k in [k for k in list(meta.keys()) if k not in tm_meta]:
                del meta[k]
                changed = True
        if changed:
            content = set_frontmatter(content, meta)

    if append_body:
        body_to_append = re.sub(r'^#[^#][^\n]*\n?', '', tm_body.lstrip('\n'), count=1).strip()
        if body_to_append:
            content = content.rstrip() + "\n\n---\n\n*Template content begins here*\n\n" + body_to_append + "\n"

    if content != original:
        fp.write_text(content, encoding="utf-8")
    return content


def batch_apply_unified_template(project: str, files: list[str], remove_extra: bool = False,
                                 apply_fm: bool = True, append_body: bool = True) -> list[str]:
    updated = []
    for rel_path in files:
        try:
            apply_unified_template(project, rel_path, remove_extra=remove_extra,
                                   apply_fm=apply_fm, append_body=append_body)
            updated.append(rel_path)
        except (OSError, ValueError) as e:
            logger.warning("batch apply failed for %s: %s", rel_path, e)
    return updated


def parse_frontmatter(content: str) -> tuple[dict, str]:
    """Parse YAML frontmatter from markdown content. Returns (metadata, body)."""
    import frontmatter as fm
    post = fm.loads(content)
    if post.metadata:
        return dict(post.metadata), post.content
    return {}, content


def set_frontmatter(content: str, metadata: dict) -> str:
    """Replace or add YAML frontmatter in markdown content."""
    lines = content.split("\n")
    body_start = 0

    if lines[0].strip() == "---":
        for i in range(1, len(lines)):
            if lines[i].strip() == "---":
                body_start = i + 1
                break
    elif re.match(r"^\w[\w\s]*:", lines[0]):
        for i, line in enumerate(lines):
            if line.strip() == "---":
                body_start = i + 1
                break

    body = "\n".join(lines[body_start:])
    yaml_str = yaml.dump(metadata, default_flow_style=False, allow_unicode=True, sort_keys=False).rstrip()
    return f"---\n{yaml_str}\n---\n{body}"
