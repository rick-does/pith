# PiTH Todo

## Open

- [ ] First run, no project open yet: PiTH should not allow adding a file. The project menu's File flyout is already hidden without a project, but the Unlinked pane's **＋ New file** calls `createFile(currentProject, …)` with no project check (`OrphanPane.tsx`) — confirm it shows in the no-project state and block it there

## Done (this session)

- [x] Release 0.2.0 — only after the owner has finished manual testing. `pyproject.toml` is already `0.2.0` and the README has the 0.1.x upgrade note. Steps: create and push tag `v0.2.0` (triggers `publish.yml` → PyPI and `standalone.yml` → GitHub release); then paste the upgrade note from the README's Install section into the GitHub release description. Ask the owner before pushing the tag — a PyPI version can't be overwritten.

- [x] New Project dialog: markdowns folder box prefilled with the full default path, kept in sync with the title until edited/browsed; placeholder dropped

- [x] Filter missing projects from Open Project dialog and recent projects menu
- [x] Clean up stale `~/.pith/projects/` metadata dirs when markdowns dir is gone
- [x] Remove legacy `roots` and `active_root` fields from config.json on load
- [x] Auto-discover new project dirs dropped into `~/pith-projects`
- [x] Poll every 10s to detect new and deleted projects, update UI without refresh
- [x] Fix project chip to show dir name (not full path) in filename mode
- [x] Add Edit Project Paths dialog (all four fields: title, dir name, markdowns dir, YAML)
- [x] Trash can in recent projects menu now deletes project metadata (not archive)
- [x] Guard against `~/pith-projects` itself being set as a markdowns directory
- [x] markdowns_dir for new files always `{parent}/markdowns/` in all YAML-given cases (Quick Open, auto-discovery); no dir-name detection
- [x] Auto-discovery no-YAML case: tree.yaml created at `{dropped_dir}/tree.yaml` with relative paths; markdowns_dir = `{dropped_dir}/markdowns/`
- [x] Confirmed and documented full project creation permutation table (10 cases)
