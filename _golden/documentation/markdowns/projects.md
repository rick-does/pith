---
Title: Projects 
---

# Projects

A project is one folder of markdown files, called its markdowns folder, plus a hierarchy that arranges them. You can have as many projects as you like and switch between them freely.

## How projects work

All of a project's files live in its markdowns folder, including files in subfolders. PiTH keeps the project's hierarchy (`tree.yaml`), Unlinked list (`unlinked.yaml`) and notes (`project-notes.md`) in a `.pith` folder inside the markdowns folder, so the folder holds the whole project. Paths in those files are relative to the `.pith` folder, for example `../intro.md`. PiTH lists every project, with its title, markdowns folder and settings, in one file, `~/.pith/.pith-projects`. Your markdown files stay where they are. PiTH moves a file only when you archive or rename it, and moves the folder only when you change its location in **Edit project paths**.

## The project chip

The orange chip at the top of the hierarchy pane shows the current project name. Click **⋮** on it to open the project menu.

## Creating a project

1. Click **⋮** on the project chip
2. Click **Projects → New project**
3. Enter a project title. You must enter one before you can choose a folder.
4. Check the **markdowns folder**: the folder where your `.md` files live or will live. It starts as your `~/pith-projects` folder (shown as the full path) and becomes `~/pith-projects/<project-id>/markdowns` as you type the title. Browse or edit the box to use a different folder.
5. Click **Create**

If you pick a folder that already has `.md` files, they appear in the [Unlinked pane](unlinked-files.md), ready for you to arrange. If the folder already has a `.pith` folder, for example one copied from another project, PiTH uses the hierarchy and Unlinked list in it.

A folder can belong to only one project. If you pick a folder that is already a project, PiTH shows an error and creates nothing.

New projects start with templates off. See [Turning templates on or off](frontmatter.md#turning-templates-on-or-off).

PiTH creates the markdowns folder if it does not exist.

## Auto-discovery

PiTH automatically picks up any folder you place inside `~/pith-projects/`, with no dialog required. PiTH scans that location every few seconds and registers any new folder that contains at least one `.md` file.

- The folder you dropped becomes the project's markdowns folder, so existing files and new files live in the same place.
- Its files start in the [Unlinked pane](unlinked-files.md), unless the folder already has a `.pith` folder, in which case PiTH uses it.
- PiTH keeps the hierarchy in the folder's `.pith` folder. Any other YAML file in the folder is ignored and left untouched.

The project appears in the Projects flyout automatically once discovered. It takes the folder name as its title. You can rename it or move its folder via **Edit project paths**.

## Switching projects

The **Projects** flyout shows the five most recently opened projects. Click any of them to switch. To open a project not in the recent list, click **Open project…** to see the full list.

## Open Project

**Open project…** in the Projects flyout opens a dialog listing all registered projects. Type to filter by name. Click any row to open that project.

Archived projects are hidden by default. Click **Archived** at the bottom to expand the list; each archived project has a **Restore** button.

If a project's markdowns folder can't be found, for example because it's on a drive that isn't connected, the project stays registered. It disappears from the Projects flyout, and **Open project…** lists it greyed out with "folder not found". Reconnect the folder and it comes back, or click **Remove** to remove the project from PiTH. Your files are not touched.

## Editing project paths

To change any of a project's core settings, click **⋮ → Projects → Edit project paths**. The dialog lets you update:

- **Project title**: the display name shown in the chip and project lists
- **Markdowns folder**: if the new path does not exist, PiTH moves the current folder, including its `.pith` folder, and all its files there. If it already exists, PiTH uses it as the project's folder and moves nothing. When you change this field, the dialog explains which will happen, and you click **Save** a second time to confirm.

Click **Save** to apply.

## Renaming a project

To rename a project, change its **Project title** in [Edit project paths](#editing-project-paths). Your markdown files are not moved.

## Project notes

Each project has a notes file, `.pith/project-notes.md` in its markdowns folder, for a description or anything else you want to keep alongside it. A new project's notes start with the heading `# <project title> Notes`. After that the notes are yours: changing the project title doesn't change them, and editing them doesn't change the title. Open them with **⋮ → Projects → Project info**, or double-click the project chip.

## Removing a project from PiTH

Clicking the trash icon next to a project in the Projects flyout removes it from PiTH: it is removed from `~/.pith/.pith-projects` and disappears from all lists. Your markdown files and the folder's `.pith` folder remain untouched, so you can add the folder back as a project later.

**Note:** if the project's directory is inside `~/pith-projects/` and the files are still there, PiTH rediscovers it automatically and re-registers it within a few seconds. To remove a project permanently, delete or move the directory out of `~/pith-projects/` first, then remove it from PiTH — or archive it instead (see below).

If you want to keep a project registered but hidden from the flyout, use **Open project…** instead: the full project list has an archive/restore flow in the Archived section.

## Missing YAML file

If a project's `tree.yaml` is deleted from disk while the project is still registered, PiTH shows a red **"YAML file not found"** message below the project chip. Hover over it for instructions. Restore the file, or remove the project from the Projects flyout.

## Adding files from another directory

To add markdown files from outside the current project:

1. Click **⋮** on the project chip
2. Click **File → Add Existing File**
3. Browse to the folder containing the files (PiTH remembers where you last browsed)
4. Select the files you want
5. Click **Add**

PiTH copies the files into the project's markdowns folder, and they appear in the Unlinked pane. The originals are not changed. If a file with the same name already exists, PiTH appends an index (e.g. `notes-1.md`, `notes-2.md`).

PiTH warns you and disables the Add button if you navigate into the project's own markdowns folder, because files there are already part of the project.

## Viewing the hierarchy file

To see the raw YAML for the current project's hierarchy, click **⋮ → YAML → View YAML**. This is a read-only view.

## Settings

Click **⋮ → Settings** on the project chip. Available options:

- **Labels** — toggle between showing file titles or filenames on chips. Persists across sessions.
- **Hide/Show status indicators** — toggles the status dot on each chip (link validation and template compliance). Persists across sessions.
- **Hide/Show new project file** — controls whether new projects are seeded with a Getting Started file. PiTH only adds it to an empty or newly created markdowns folder, never to a folder that already has `.md` files.
- **Use tight/normal chips for this project** — switches this project's file chips between the normal layout and a denser one. Saved per project. See [Tight chips](hierarchy.md#tight-chips).
