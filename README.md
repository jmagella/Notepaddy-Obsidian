# Notepaddy — Obsidian Vault Edition

A local-first, zero-server browser app for **macOS and Windows** inspired by [jmagella/Notepad](https://github.com/jmagella/Notepad), built to read and write directly to your local **Obsidian Vault**.

## Zero-Server Usage (Mac & PC)

1. Open **`dist/Notepaddy-Obsidian.html`** directly in **Chrome, Edge, Brave, or Arc** (double-click the file — no server to start!).
2. Click **Open Obsidian Vault Folder** and select your Obsidian vault directory.
3. Edit, organize, color-code, pin, tag, and create notes — every change saves directly to real `.md` files in your vault.

> You can copy `dist/Notepaddy-Obsidian.html` anywhere (your Desktop, iCloud Drive, OneDrive, or even inside your Obsidian vault) and open it on both Mac and PC.

## Obsidian Compatibility

- **Standard Markdown (`.md`)**: All notes are stored as normal Markdown files with GFM tables, checkboxes (`- [ ]`), `==highlights==`, and `[[wikilinks]]`.
- **YAML Frontmatter**: Notepaddy metadata (`color`, `icon`, `pinned`, `archived`, `submittal`, `tags`, `created`, `updated`) is stored in standard YAML frontmatter so it works cleanly with Obsidian Properties, while preserving any custom properties you already have.
- **Clickable `[[Wikilinks]]`**: Click any wikilink to jump straight to that note (or create it in your vault).
- **Raw Markdown Toggle**: Switch between the rich WYSIWYG editor and raw Markdown + frontmatter at any time.
- **Reminders**: Stored in `.notepaddy-reminders.json` at the root of your vault so they sync with your vault across devices.

## Rebuilding from Source

If you ever modify the source code:

```bash
npm install
npm run build
```

This bundles everything into a single self-contained HTML file at `dist/index.html` (and `dist/Notepaddy-Obsidian.html`).
