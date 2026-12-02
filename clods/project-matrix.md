# Project Creation Matrix

How `markdowns_dir` (new files) and `tree.yaml` are determined for each project creation path.

All cases are gated by `FILES_OUTSIDE_MARKDOWNS_DIR` in `backend/config.py` (a code constant, no UI). With it `False` (the default), every project keeps all its files in a single markdowns dir: only cases 1, 2 and 10 exist. Cases 3, 4 and 6–9 (an existing YAML that can list files anywhere) and Add Existing File by reference are hidden in the UI and rejected by the API.

Paths in a PiTH-owned `tree.yaml` (one inside `~/.pith/projects/{name}/`) and in `unlinked.yaml` are stored relative to the markdowns dir. Paths in a user's own YAML (switch on only) are relative to that YAML's directory. See `get_path_base()` in `backend/utils.py`.

## New Project dialog

| # | Input | `markdowns_dir` (new files) | existing files | `tree.yaml` | Switch |
|---|-------|---------------------------|----------------|-------------|--------|
| 1 | nothing | `~/pith-projects/{name}/markdowns/` | — | `~/.pith/projects/{name}/tree.yaml` | always |
| 2 | markdowns only | given path | given path | `~/.pith/projects/{name}/tree.yaml` | always |
| 3 | YAML only | `~/pith-projects/{name}/markdowns/` | wherever YAML points | given path | on only |
| 4 | markdowns and YAML | given path | wherever YAML points | given path | on only |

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
| 10 | switch off: any dropped dir (a YAML in it is ignored and left untouched) | `{dropped_dir}/` | `{dropped_dir}/` | `~/.pith/projects/{name}/tree.yaml` | off |
| 10a | switch on: loose `.md` files, no YAML | `{dropped_dir}/markdowns/` | `{dropped_dir}/` | `{dropped_dir}/tree.yaml` (created) | on only |

## Notes

- Case 10 (switch off) behaves like case 2 with the dropped dir as the markdowns dir: the dropped files start in Unlinked.
- The dropped dir can have any name; it is the markdowns folder itself, not a project folder. `tree.yaml` stays in `~/.pith/projects/` so dropped folders don't produce `tree.yaml` files side by side under `~/pith-projects/`.
- Cases 6 and 7 collapse to the same outcome: `markdowns_dir` is always `{yaml_parent}/markdowns/`.
- `~/pith-projects` itself is rejected as a `markdowns_dir` (HTTP 400).
