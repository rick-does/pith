# Project Creation Matrix

How `markdowns_dir` (new files) and `tree.yaml` are determined for each project creation path.

All cases are gated by `FILES_OUTSIDE_MARKDOWNS_DIR` in `backend/config.py` (a code constant, no UI). With it `False` (the default), every project keeps all its files in a single markdowns dir: only cases 1, 2 and 10 exist. Cases 6–9, a YAML passed to `POST /api/projects/{name}`, and Add Existing File by reference are hidden in the UI and rejected by the API.

Every project's `tree.yaml`, `unlinked.yaml` and `tree-backup.yaml` live in `<markdowns_dir>/.pith/` (except switch-on custom YAMLs). Paths in every YAML are stored relative to that YAML file's own directory. See `get_path_base()` in `backend/utils.py`.

## New Project dialog

The dialog asks only for a title and a markdowns folder (the box always holds the full path sent to the API).

| # | Input | `markdowns_dir` (new files) | existing files | `tree.yaml` | Switch |
|---|-------|---------------------------|----------------|-------------|--------|
| 1 | default folder | `~/pith-projects/{name}/markdowns/` | — | `{markdowns_dir}/.pith/tree.yaml` | always |
| 2 | chosen folder | given path | given path (an existing `.pith/` is reused) | `{markdowns_dir}/.pith/tree.yaml` | always |

## Quick Open YAML (switch on only)

| # | Situation | `markdowns_dir` (new files) | existing files | `tree.yaml` |
|---|-----------|---------------------------|----------------|-------------|
| 5 | YAML matches existing project | unchanged | unchanged | unchanged |
| 6 | new YAML, `markdowns/` subdir exists next to it | `{yaml_parent}/markdowns/` | wherever YAML points | given path |
| 7 | new YAML, no subdir | `{yaml_parent}/markdowns/` | wherever YAML points | given path |

## Auto-discovery (`~/pith-projects`)

| # | Situation | `markdowns_dir` (new files) | existing files | `tree.yaml` | Switch |
|---|-----------|---------------------------|----------------|-------------|--------|
| 8 | YAML + any content subdir | `{dropped_dir}/markdowns/` | wherever YAML points | found YAML | on only |
| 9 | YAML, no content subdir | `{dropped_dir}/markdowns/` | wherever YAML points | found YAML | on only |
| 10 | switch off: any dropped dir (a YAML in it is ignored and left untouched) | `{dropped_dir}/` | `{dropped_dir}/` | `{dropped_dir}/.pith/tree.yaml` | off |
| 10a | switch on: loose `.md` files, no YAML | `{dropped_dir}/markdowns/` | `{dropped_dir}/` | `{dropped_dir}/tree.yaml` (created) | on only |

## Notes

- `unlinked.yaml` always sits beside the tree YAML (`get_unlinked_yaml_path`).
- Case 10 (switch off) behaves like case 2 with the dropped dir as the markdowns dir: the dropped files start in Unlinked, unless the dir already has a `.pith/` (then it is reused).
- The dropped dir can have any name; it is the markdowns folder itself, not a project folder.
- Cases 6 and 7 collapse to the same outcome: `markdowns_dir` is always `{yaml_parent}/markdowns/`.
- `~/pith-projects` itself is rejected as a `markdowns_dir` (HTTP 400).
