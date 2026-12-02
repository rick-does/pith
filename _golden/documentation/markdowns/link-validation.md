---
Title: Link Validation 
---

# Link Validation

PiTH detects broken internal links across all files in a project. An internal link is any markdown link that points to another file. These are not checked:

- links with a scheme, such as `https://`, `mailto:` or `ftp:`
- links to an anchor in the same file (`#section`)
- links inside code blocks or inline code

Encoded characters such as `%20` are decoded before checking. A link starting with `/` is treated as relative to the project's markdowns folder.

## Status indicators on chips

Every file chip in the hierarchy shows a single status indicator to the left of the three-dot menu:

| Indicator | Meaning |
|-----------|---------|
| Green circle | All checks pass — no broken links, frontmatter compliant, file template compliant |
| Yellow ⚠ | Style issue — frontmatter or file template is non-compliant (no broken links) |
| Red ⚠ | Broken links found (takes priority over yellow) |

Click the indicator to see a popup with three rows — **Frontmatter**, **Structure**, and **Links** — each showing its own green circle or warning icon. Frontmatter checks key compliance; Structure checks required headings from the template. Click anywhere outside to dismiss it.

When templates are off for the project, the indicator reflects links only: there is no yellow ⚠, and the popup shows just the **Links** row. See [Turning templates on or off](frontmatter.md#turning-templates-on-or-off).

In the Unlinked pane, the indicator appears when you hover over a chip or select it. Click the indicator to open the popup, or hover over the **eye icon** on the Unlinked header to reveal all indicators at once.

With [tight chips](hierarchy.md#tight-chips) on, the green circle is hidden: chips show an indicator only when there's a problem. Hovering over the eye icon still reveals every Unlinked chip's indicator, green circles included.

## Validating links

Click **⋮** on the project chip, then **Validate links**. This scans every file and opens a report showing all files with broken links. Click any file in the report to open it in the editor.

## Broken links in the editor

When you open a file that has broken links:

- The editor toolbar shows a red count: "⚠ N broken links"
- A detail panel below the toolbar lists each broken link with its line number and target

## Fixing links

Edit the file to correct or remove the broken links, then save (`Ctrl+S`). PiTH re-validates the file on save and immediately updates:

- The broken link panel in the editor
- The status indicator on the file's chip

The indicator turns green when all links in the file are valid.

## Turning off indicators

If you prefer a cleaner look, click **⋮** on the project chip, then **Settings → Hide/Show status indicators**. This toggles all status indicators on hierarchy and unlinked chips, and the eye icon on the Unlinked header. The setting persists across sessions.
