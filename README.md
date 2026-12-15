# PiTH

[![CI](https://github.com/rick-does/pith/actions/workflows/ci.yml/badge.svg)](https://github.com/rick-does/pith/actions/workflows/ci.yml)
[![Build Standalone](https://github.com/rick-does/pith/actions/workflows/standalone.yml/badge.svg)](https://github.com/rick-does/pith/actions/workflows/standalone.yml)
[![Docs](https://github.com/rick-does/pith/actions/workflows/docs.yml/badge.svg)](https://github.com/rick-does/pith/actions/workflows/docs.yml)
[![PyPI](https://img.shields.io/pypi/v/pith-md)](https://pypi.org/project/pith-md/)
[![Release](https://img.shields.io/github/v/release/rick-does/pith)](https://github.com/rick-does/pith/releases/latest)

A lightweight, local workspace for managing folders of `.md` files.

**PiTH** gives you a visual, drag-and-drop interface for organizing a folder of markdown files into a hierarchy, plus an editor with live preview, search, link checking, and per-file structure checks. Point PiTH at a folder you already have; it keeps the hierarchy in a `.pith` folder inside it, so the project travels with the folder.

## Features

### Organize

- **Visual hierarchy** — drag and drop files to reorder and nest them; shift-click to select a run of sibling files and move them together; keyboard shortcuts for fine-grained control; optional tight chip layout per project for large doc sets
- **Unlinked file management** — files not in the hierarchy surface automatically; rubber-band, shift-click, and ctrl-click multi-select; multi-drag to hierarchy; drag files from the hierarchy back to Unlinked
- **Flatten / restore** — flatten the tree to start fresh; restore the saved hierarchy if you change your mind
- **Safe file operations** — delete asks first and archives the file, with an Archived files view to restore it; renames never overwrite another file and offer to update links that point to the old name
- **Multiple projects** — switch between folders without losing your place; quick access to the last 5 opened, full searchable list via Open Project; change a project's title or folder location at any time via Edit Project Paths

### Edit and analyze

- **Built-in editor with live preview** — split pane with syntax highlighting, rendered preview, and vi mode (`:w` / `:x`)
- **Stats and issues** — word, sentence, and paragraph counts per file; flags missing or duplicate H1s, skipped heading levels, empty sections, and TODO/FIXME markers
- **Scan Project** — project-wide report of counts, issues, and structure, with export to HTML/PDF
- **Frontmatter templates** — optional per project (off by default): define expected keys, scan for compliance, batch-update files
- **Internal link validation** — project-wide broken link scan; per-file panel that re-checks on save
- **Full-text search** — search across all files with highlighted match context
- **Spell check** — prose-only spell checking in the editor, with a personal dictionary
- **Mermaid diagrams** — flowcharts, sequence diagrams, and more render live in the preview pane

### Files and export

- **Use the folder you have** — a project is one folder of markdown files: pick an existing folder, or keep the suggested one and PiTH creates it for you; drop a folder into `~/pith-projects` and PiTH picks it up automatically within seconds
- **Copy files in** — copy individual `.md` files into a project from any directory
- **HTML/PDF export** — whole-collection export to a single document with table of contents, working links between sections, embedded images, and print CSS

### Local and private

- Runs entirely on your machine — no cloud, no accounts, no ongoing cost
- Your files stay where they are — PiTH adds a `.pith` folder to each project folder (hierarchy, Unlinked list, project notes) and lists your projects in `~/.pith/.pith-projects`. It moves a file only when you archive or rename it, and moves a project folder only when you change its location.
- Available as a PyPI package or standalone executable

## Install

> **Upgrading from 0.1.x:** 0.2.0 changes how projects are stored. Projects from 0.1.x won't carry over; re-create them with New Project, pointing at your existing folders (your files aren't touched).

**Requires Python 3.10+.**

```
pip install pith-md
pith
```

On Windows and Mac, `pith` opens a desktop window. On Linux, it starts a server and prints the URL. On WSL, it opens your Windows browser automatically.

### Flags

| Flag | Effect |
|------|--------|
| `--server` | Force headless mode on any platform — starts the server and opens a browser tab |
| `--port N` | Listen on port N instead of 5000 |

### Linux / remote access

```
ssh -L 5000:localhost:5000 user@host "/path/to/pith"
```

Then open `http://localhost:5000` in your local browser. Close the terminal to stop PiTH. If you use an SSH config alias (e.g. `Host myserver`), substitute that for `user@host`.

To find the pith path on the remote: `which pith`

## Standalone download

No Python required. Download the latest build from the [Releases page](https://github.com/rick-does/pith/releases).

| Platform | File |
|----------|------|
| Windows | `pith-Windows.zip` |
| Mac | `pith-macOS.zip` |
| Linux | `pith-Linux.zip` |

Unzip and run the executable:

- **Windows:** Double-click `pith.exe`
- **Mac:** Right-click → Open the first time to bypass the unsigned app warning
- **Linux:** Run `./pith` from a terminal

## Documentation

Full documentation is available at **[rick-does.github.io/pith](https://rick-does.github.io/pith/)**.

## Run from source

Requires [Python 3.12+](https://www.python.org/downloads) and [Node.js LTS](https://nodejs.org).

**Windows:**
```bat
git clone git@github.com:rick-does/pith.git
cd pith
start.bat
```

**Mac / Linux / WSL:**
```bash
git clone git@github.com:rick-does/pith.git
cd pith
./start.sh
```

Then open `http://localhost:8002` in your browser.

## Tech stack

- **Backend:** Python, FastAPI
- **Frontend:** React, Vite, TypeScript
- **Editor:** CodeMirror 6 (vi mode via @replit/codemirror-vim)
- **Drag and drop:** dnd-kit
- **Text counts:** textstat
- **YAML:** pyyaml, ruamel.yaml
- **Standalone:** PyInstaller, pywebview
