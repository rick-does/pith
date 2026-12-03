---
Title: Hierarchy tree 
---

# Hierarchy Tree

The hierarchy pane shows your files as a tree. Files can nest to any depth. PiTH saves the structure to the project's YAML file after every change.

## Reordering with drag and drop

Drag any file chip by its label to move it. While dragging:

- Hover over the **left half** of a chip to place the dragged file as a sibling (same level)
- Hover over the **right half** of a chip to nest it as the first child of that file

A spacer shows where the file would land for sibling placement. A ghost chip shows the nesting depth for child placement.

## Reordering with the keyboard

Select a file chip by clicking it. The d-pad arrow buttons appear in the left margin:

| Key | Action |
|-----|--------|
| ↑ ↓ | Move up or down within the current level, crossing into parent/child levels as needed |
| → | Nest under the file above (make it a child) |
| ← | Unnest (move up one level) |

## Adding a file

Click **⋮** on the project chip, then **File → New file**. The file is added to the project's markdowns directory and added to the bottom of the hierarchy tree. To create a new file in the [Unlinked pane](unlinked-files.md) instead, click **⋮** on the Unlinked chip. If templates are on for the project, the file becomes an instance of the template — see [Template](editing.md#template). Otherwise the file contains only a `# Title` heading.

To add a child to an existing file, click **⋮** on that file chip and choose **New sub-page**. The child is added as the last of that file's children. If templates are on for the project, it starts as an instance of the template.

To create a child that starts as a copy of the parent, choose **Copy to new sub-page**. The new file gets the parent's content with "-copy" appended to the title and filename.

## Renaming a file

Click **⋮** on a file chip and choose **Rename** to rename it inline. Spaces are replaced with hyphens automatically. The filename on disk changes to match. You can also rename from the [editor toolbar](editing.md) — double-click the filename there.

PiTH won't rename a file to a name that's already in use. It shows an error and leaves both files alone.

If other files link to the file you renamed, PiTH lists them and asks whether to update their links. Click **Update links** to point them at the new name, or **Skip** to leave them as they are. Skipped links show up as [broken links](link-validation.md).

## Deleting a file

Click **⋮** on a file chip and choose **Delete**. PiTH asks you to confirm, and the dialog says what will happen:

- **Archive.** The file moves to an `_archive/` folder next to it rather than being permanently deleted. To bring it back, open **⋮ → File → Archived files…** and click **Restore**. The restored file appears in the [Unlinked pane](unlinked-files.md).
- **Remove a missing file.** If the file no longer exists on disk, its chip shows in red with a line through it, and Delete just removes it from the hierarchy.

The app detects file changes automatically within a few seconds.

## Missing files

If a file in the hierarchy is deleted or moved outside PiTH, its chip stays in place, shown in red with a line through it, along with any files nested under it. Put the file back and the chip returns to normal. To remove the entry, use **Delete**.

An entry whose path points outside the project's markdowns folder, for example after editing `tree.yaml` by hand, is shown as missing in the same way. PiTH doesn't open the file, and HTML/PDF export and Scan Project leave it out.

## Flatten and restore

To move all files out of the hierarchy and into the [Unlinked pane](unlinked-files.md), click **⋮** on the project chip and choose **Flatten hierarchy**. This saves a backup of the current tree so you can undo it.

After flattening, the menu item changes to **Restore hierarchy**. Click it to bring back the saved tree exactly as it was. PiTH automatically forgets the backup when you start building a new hierarchy by dragging files back in.

## Expanding and collapsing

Click the icon next to any file that has children to expand or collapse it. See [Keyboard Shortcuts](keyboard-shortcuts.md) for the full list of navigation keys.

## Tight chips

For projects with many files, switch to a denser layout: click **⋮ → Settings → Use tight chips for this project**. The setting is saved per project; choose **Use normal chips for this project** to switch back. New projects start with normal chips.

Tight chips apply to file chips in the hierarchy and the Unlinked pane. The project chip and the Unlinked chip don't change. In tight mode:

- Chips are shorter, with smaller text, less space between rows, and a smaller indent for each level
- Chips have no visible border and a light background. A border appears on the chip you're dragging and on the chip you're dropping onto — blue to drop it as a sibling, green to drop it as a child
- There's no **⋮** button on file chips. **Right-click** a file chip to open its menu
- Status indicators appear only when there's a problem (⚠). A file with no issues shows nothing. See [Link Validation](link-validation.md)

Wherever these docs say to click **⋮** on a file chip, right-click the chip instead when tight chips are on.

## File chip labels and tooltips

The **Labels** setting (⋮ → Settings) controls whether chips show the file title or the filename. Whichever mode is active, hover over any chip to show the full file path. In filename mode, the tooltip also includes the title above the path.

Files that live outside the project have text in *italics* to indicate they are external — the file lives somewhere else; PiTH never moves or copies it without your instruction.

## Previewing a file

**Alt+click** any file chip to preview its contents without opening the editor. The tooltip shows the opposite of the current label mode — if chips show filenames, the tooltip shows the title, and vice versa.
