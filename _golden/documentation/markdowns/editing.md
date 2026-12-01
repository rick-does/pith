---
Title: Markdown Editor 
---

# Markdown Editor 

## Opening a file

Double-click any file chip in the hierarchy to open it in the editor panel. You can also click **⋮** on any file chip in the hierarchy or the Unlinked pane and choose **View/Edit** (with [tight chips](hierarchy.md#tight-chips) on, right-click the chip instead).

## The editor

The editor opens as a panel that slides in from the right. It is split into two panes:

- **Left** — a plain text editor with markdown syntax highlighting
- **Right** — a live rendered preview that updates as you type

The preview supports GitHub Flavored Markdown (GFM) including tables, strikethrough, and task lists. Mermaid diagram code blocks render as actual diagrams — see [Mermaid Diagrams](#mermaid-diagrams) below.

## View modes

Select the **edit / split / preview** buttons in the top-right of the editor toolbar to switch between:

- **edit** — text editor only
- **split** — editor and preview side by side (default)
- **preview** — rendered preview only

## Saving

Press `Ctrl+S` (or `Cmd+S` on Mac) to save. The Save button in the toolbar turns blue when there are unsaved changes and goes dim when the file is clean. The file title in the hierarchy updates automatically if you change the `# H1` heading.

With vi mode enabled, `:w` saves and `:x` saves then closes the editor. See [Vi Mode](#vi-mode) below.

## Vi mode

Check the **vi** box in the editor toolbar to enable vi keybindings. Normal mode, insert mode, and visual mode all work as expected.

Vi-specific save commands:

| Command | Action |
|---------|--------|
| `:w` | Save |
| `:x` | Save and close the editor |

## Editor tab bar

Below the editor toolbar is a bar with the following tabs: **Template**, **Stats**, **Issues**, **Structure**, and **Scan Project**, and on the right side a **Themes** button. Click any tab header to expand it; clicking an open tab collapses it. Only one tab can be open at a time. The Stats, Issues, and Structure panels open as floating overlays so they don't push the editor down. The **Template** tab appears only when templates are on for the project.

## Template

The **Template** tab appears only when templates are on for the project — see [Turning templates on or off](frontmatter.md#turning-templates-on-or-off). It shows action buttons for working with the project template:

- **Apply template** — applies the template to this file using the currently configured options (configure them in **View template** or the compliance dialog — see [Frontmatter and Templates](frontmatter.md))
- **Use as template** — saves this file's current content as the project's template (the file in `~/.pith/templates/` that the project's `.pith-project` points to), replacing the previous content. Because templates can be shared across projects, this affects every project using the same template. PiTH saves the content verbatim, including any specific frontmatter values. If you want placeholder values in the template (e.g. `Title:` with no value), edit the template directly via **View template** instead
- **View template** — opens the project template in an editor modal, where you can edit the template, configure apply options, and click **Apply to open file** to apply directly to the file you have open
- **View compliance** — opens the compliance report showing which files are out of compliance given the current apply options

You edit Frontmatter directly in the text editor. The preview pane strips it from the rendered output. See [Frontmatter and Templates](frontmatter.md) for full details on apply options, compliance, and how the template system works.

## Stats

The **Stats** tab loads analysis for the current file on demand.

Stats shown:

- Word count, sentence count, paragraph count, average sentence length
- **Readability:** Flesch Reading Ease (with label), Flesch-Kincaid Grade, Gunning Fog, Automated Readability Index, Coleman-Liau Index

## Issues

The **Issues** tab runs a structural triage of the current file and flags potential issues in two categories.

**Warnings** (⚠) — likely problems:

- No headings at all
- No H1 heading (other headings exist but no top-level title)
- More than one H1 heading
- Heading level jumps (e.g. H1 to H3, skipping H2)
- TODO, FIXME, TBD, or XXX markers in the text

**Info** (•) — things worth reviewing:

- Empty sections (a heading with no body text)
- Sentences over 40 words
- Paragraphs over 150 words

The panel shows **No issues found** if none found. The heading count for the file is always at the bottom.

See [Scan Example](scan-test.md) for a sample file that triggers every Issues flag.

## Structure

The **Structure** tab shows the heading skeleton of the current file — the outline with per-section word counts.

Each line shows the heading level (`#`, `##`, etc.), the heading title, and the word count for that section's direct body text (not including sub-sections). Sections with no body text show a dash. The footer shows total heading count, maximum nesting depth, and total word count.

## Themes

The **Themes** button opens a menu of editor color themes. Select any theme to apply it immediately. Your choice persists across sessions.

Available themes:

- **One Dark**, **Monokai**, **Andromeda**, **Gruvbox Dark**, **Xcode Dark** — dark themes
- **Xcode Light**, **Solarized Light** — light themes

## Scan Project

The **Scan Project** button in the tab bar (next to Structure) runs Stats, Issues, and Structure analysis on every file in the current project and produces a single HTML report. The same action is available from **⋮ → Scan Project** in the project menu.

The report includes:

- A summary table with word count, readability score, and issue badges for each file
- A per-file section with the full stats grid, issues list, and structure outline

Where the report opens depends on how you run PiTH:

- **In a browser** — the report opens in a new browser tab. Use the browser's own Save (`Ctrl+S`) and Print (`Ctrl+P`) to keep a copy or make a PDF.
- **In the desktop app** — the report opens in a separate window with **Save as HTML** and **Print / Save as PDF** buttons. **Save as HTML** opens your system's save dialog. Closing the report window leaves PiTH open.

## Multi-tab editor

Each file you open adds a tab to the vertical strip along the left edge of the editor panel. Click any tab to switch to it. The first tab is orange; each new tab alternates color from the one above it. A tab's color is fixed for its lifetime — closing other tabs does not recolor the remaining ones. Right-click a tab to change it to the other color.

- A small circle at the bottom of a tab indicates unsaved changes
- Click the close icon at the top of a tab to close that file without closing the panel
- When all tabs are closed, the editor panel closes
- Click the **«** button at the top of the strip to collapse the tab strip; click **»** to expand it again

Tabs and their contents persist across sessions — reopening PiTH restores your previously open files.

## Renaming from the editor

Double-click the filename in the editor toolbar to rename the file inline. PiTH renames the file on disk to match.

## Closing the editor

Click the **✕** button in the top right corner of the editor panel to close the entire panel. To close a single file without closing the panel, click the close icon at the top of its tab in the vertical strip. See [Keyboard Shortcuts](keyboard-shortcuts.md) for all editor keys.

## Spell check

The editor checks your prose for spelling as you type. Misspelled words are underlined with a hint indicator in the gutter.

Spell check skips code blocks, inline code, URLs, frontmatter, and markdown syntax marks — it checks only regular prose text.

The checker uses the standard en-US Hunspell dictionary, so it flags technical terms, compound words, acronyms (e.g. GFM, LTS), and proper nouns (e.g. names of people or products) even when they are spelled correctly. Add them to your personal dictionary to avoid being flagged again.

To add a word to your personal dictionary, hover over the underlined word and click **Add to dictionary** in the tooltip. Words you add are saved immediately and persist across sessions and projects.

Your personal word list lives at `~/.pith/personal.dic` (one word per line). You can edit this file directly to add or remove words in bulk, or copy it to another machine to carry your custom vocabulary with you.

## Mermaid diagrams

The preview pane renders Mermaid diagram code blocks as actual diagrams. Use a fenced code block with `mermaid` as the language:

````
```mermaid
graph TD
    A[Start] --> B{Decision}
    B -->|Yes| C[Result]
```
````

Supported diagram types include flowcharts, sequence diagrams, pie charts, Gantt charts, class diagrams, and more. See the [Mermaid documentation](https://mermaid.js.org/) for the full syntax reference.

If the syntax is invalid, the preview shows an error message instead of the diagram. The diagram renders live as you type — no save required.

## Project notes

The project notes file can also be opened for editing via **⋮ → Projects → Project info** on the project chip. This file does not appear in the hierarchy and cannot be renamed.
