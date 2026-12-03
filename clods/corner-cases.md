# Corner Cases — Testing Notes

Scenarios to verify during testing. These are edge cases where behavior is defined but
worth confirming works as expected in practice.

---

## Path resolution in tree.yaml

**Relative paths in external tree.yaml files (switch on only)**
- Situation: a project's tree.yaml lives outside `<markdowns_dir>/.pith/` (Quick Open YAML, user-supplied path, auto-discovery) and contains relative paths
- Currently: relative paths always resolve against the YAML file's own directory, with no fallback
- Verify: auto-discovery case 10a (loose `.md` files, no prior YAML) creates `{dropped_dir}/tree.yaml` with paths relative to `{dropped_dir}/`, and those files load in the hierarchy

## Project Creation / Auto-discovery

**Multiple YAML files in a dropped dir (`~/pith-projects`)**
- Situation: user drops a dir containing e.g. `tree.yaml` and `custom-nav.yaml`
- Expected: PiTH picks one silently (prefers a file named `tree` or `collection`; otherwise first alphabetically)
- User path to fix: Edit Project Paths → change YAML file to the preferred one
- Verify: the picked YAML is actually loaded and the hierarchy renders correctly
