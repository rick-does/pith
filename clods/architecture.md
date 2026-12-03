# PiTH — Architecture

## Repo Structure

```
backend/          FastAPI app (main.py, models, utils, launcher)
backend/ui/       Built frontend assets (gitignored; staged by build_pkg.py for PyPI wheel)
backend/golden/   Staged _golden/new-project stub for wheel (gitignored; build_pkg.py)
frontend/src/     React/TypeScript (App, Sidebar, SortableItem, ProjectChip, etc.)
frontend/dist/    Built frontend (gitignored, served by FastAPI in dev)
projects/         Repo placeholder only (.gitkeep); user projects live in ~/pith-projects/ by default
_golden/          Source assets: new-project/ (stub seeded into new projects) + documentation/ (GitHub Pages source)
docs/             VitePress site config and theme; CI copies markdowns in and builds
.github/workflows CI, standalone builds, docs deploy, PyPI publish
scripts/          Build-time helper scripts (e.g. gen_vitepress_sidebar.py)
build_pkg.py      Local wheel build script (npm build → stage assets → python -m build)
pith.spec         PyInstaller config
```

## Stack

- **Frontend:** React/TypeScript — visual hierarchy editor, live markdown preview
- **Backend:** FastAPI — file I/O, project management, analysis endpoints
- **Desktop:** pywebview — packages frontend + backend as a local desktop app (Win/Mac/Linux)
- **Browser-based:** first-class deployment target — WSL, headless Linux, or any platform where pywebview can't run; user runs the backend and opens `localhost:8002` in a browser
- **CLI:** pith-cli (`pth` command) — separate repo (rick-does/pith-cli), not a dependency of pith
- **Distribution:** PyPI (`pip install pith-md`) + standalone executable (PyInstaller, Win/Mac/Linux)
- **Platform matrix:** Win / WSL / Linux / macOS; pywebview where available, browser otherwise; feature parity maintained across both modes; pywebview-specific behaviors (file dialogs, `window.open` replacement via overlays) gated on pywebview detection
- **User data:** `~/.pith/` holds config (`config.json`), the project registry (`.pith-projects`), templates (`templates/`), and the personal dictionary (`personal.dic`). Project content (markdowns, exported site configs) lives wherever the user chose when creating the project. Default markdowns location when none is specified: `~/pith-projects/<project>`. There is no parent "project directory" concept — the markdowns dir is the content root.
- **YAML handling:** `pyyaml` for PiTH-native tree.yaml; `ruamel.yaml` for round-tripping generic YAML formats with formatting/comment preservation.

No hosted backend. Runs entirely on the user's machine.

## Project Metadata Layout

- Project registry: `~/.pith/.pith-projects`, one YAML mapping of project ID → entry (`title`, `markdowns_dir`, `template`, `templates`, `tight`, optional `archived`, optional `tree_yaml` only for switch-on custom YAMLs). Read/written by `load_registry()` / `update_project_meta()` in `backend/utils.py`. The parsed registry is cached and re-read only when the file's mtime, size or identity changes (`_cached_registry()`), and `_save_registry()` refreshes the cache. Internal readers use the cache directly; `load_registry()` returns copies, so callers may change what it returns. Parsing uses libyaml's `CSafeLoader` when available. `GET /api/projects` is a plain `def` route, so it runs on a worker thread instead of blocking the event loop. The ID is generated from the title (`unique_project_id`, `-2` suffix when taken) and never shown in New Project. A markdowns dir can belong to only one project (409).
- Per-project files: `<markdowns dir>/.pith/` holds `tree.yaml`, `unlinked.yaml`, `tree-backup.yaml` and `project-notes.md` (Project info; `GET/PUT /api/projects/{project}/project-md`; created as `# <title> Notes` if missing, never written by PiTH after that, never read for the title) (`get_pith_dir()`). `iter_md_files` skips `.pith/`. Creating a project on a folder that already has `.pith/tree.yaml` reuses it. Removing a project only drops its registry entry; `.pith/` stays.
- Relative paths in every YAML are relative to that YAML file's own directory: `.pith/tree.yaml` holds paths like `../a.md`. API paths are relative to the tree YAML's directory (`get_path_base()`), which is also where `unlinked.yaml` lives. `safe_path()` resolves only against that directory. Moving the markdowns dir (Edit Project Paths) moves `.pith/` with it, so no paths change.
- `FILES_OUTSIDE_MARKDOWNS_DIR` in `backend/config.py` (code constant, default `False`) gates every way a project can include files outside its markdowns dir. See `clods/project-matrix.md`.
- `unlinked.yaml` (always beside the tree YAML) stores unlinked files as a flat list of `FileNode` objects (same schema as tree.yaml entries: `path`, `title`, `children: []`, `order: 0`). Moves between hierarchy and unlinked list are explicit writes to both files — `PUT /api/projects/{project}/unlinked` persists the unlinked list; `GET /api/projects/{project}/orphans` only adds newly discovered md_dir files not yet in either list, never overwrites explicit registrations. External (absolute-path) files survive round-trips through the tree and back.
- Templates are shared across projects in `~/.pith/templates/`. Each project's registry `template` field points at the template file it uses. `default-template.md` is the shared default. Multiple named templates are supported; the Apply/Use-as-template UI shows a dropdown picker.
- Project content (markdowns/) lives at whatever path the user specified at project creation, resolved via the registry's `markdowns_dir` field. If `markdowns_dir` is not set, defaults to `~/pith-projects/<project>`. No enforced directory structure and no parent project directory — the markdowns dir is the sole content root.
- With `FILES_OUTSIDE_MARKDOWNS_DIR` on, a registry `tree_yaml` can point to any file on disk — a PiTH-native `tree.yaml` or any custom YAML. PiTH detects the format on every load and writes back in the same format.

## Config Schema

`~/.pith/config.json`:
```json
{
  "recent_projects": ["proj-a", "proj-b"],
  "prefs": { "apply_fm": true, "remove_extra": true, "append_body": false, "show_indicators": true, "title_mode": true, "editor_theme": "one-dark", "show_new_project_file": true }
}
```
`recent_projects` is a global recency list capped at 5. Updated via `PUT /api/config/last-project` which calls `push_recent_project()` in `config.py`.

## Asset Resolution

- `GOLDEN_DIR` (`backend/utils.py`) prefers source `_golden/` over staged `backend/golden/` so source-tree dev uses live assets. Wheel installs fall back to staged copies.
- `FRONTEND_DIST` (`backend/main.py`) prefers source `frontend/dist/` over staged `backend/ui/` for the same reason.

## Docs

- `_golden/documentation/` — source for the public GitHub Pages site only. Not seeded into any project at runtime. New projects get the `new-project-guide.md` stub instead (seeded from `_golden/new-project/`).

## Analysis

pith only, no pith-cli dependency. Uses `textstat` + `markdown`. No spaCy anywhere in pith.
