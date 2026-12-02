---
Title: PiTH 
---

# PiTH 

PiTH is a visual editor for collections of Markdown files. You drag and drop files in a hierarchical tree, and PiTH saves the structure to a YAML file. PiTH also has a full-featured Markdown editor where you can create, edit, and preview Markdown files.

## The problem

A folder of markdown files has no structure beyond file names. As it grows, it gets harder to see which notes belong together, what order they go in, and which ones you've never placed anywhere.

## What PiTH does

PiTH keeps a hierarchy for a folder of markdown files, and you work with it visually: drag files to [reorder and nest them](hierarchy.md), and promote [unlinked files](unlinked-files.md) into the tree. PiTH stores the hierarchy in a YAML file in a `.pith` folder inside your markdowns folder.

Opening a file launches a multi-tab editor with a live rendered preview, vi keybindings, and syntax highlighting. Mermaid diagram code blocks render as actual diagrams in the preview. Multiple files can be open simultaneously as tabs; they persist across sessions.

PiTH also includes:

- [Full-text search](search.md) across all files in a project
- [Internal link validation](link-validation.md) — scan for broken links project-wide or per file
- [Frontmatter template management](frontmatter.md) — optional per project: define expected YAML keys, check compliance, and batch-update files
- [File structure templates](editing.md#template) — define required headings; new files are pre-populated automatically
- [HTML/PDF export](import-export.md) — the whole project as one document, in hierarchy order

A project is one folder of markdown files, wherever it already lives. PiTH lists your projects in `~/.pith/.pith-projects`. See [Projects](projects.md).

## How this documentation works

This documentation is published on [GitHub Pages](https://rick-does.github.io/pith/). When you create a new project in PiTH, you'll find a short **Getting Started** file that links back here. See [Getting Started](getting-started.md) for installation instructions.
