// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import {
  extractFrontmatter,
  markdownToHtml,
  htmlToMarkdown,
  parseObsidianNote,
  serializeObsidianNote,
} from './markdown';

describe('Obsidian Markdown & YAML Frontmatter round-trip', () => {
  it('preserves managed and unknown YAML frontmatter fields', () => {
    const raw = [
      '---',
      'color: "#A3E635"',
      'pinned: true',
      'tags:',
      '  - rhino',
      '  - cad',
      'project: Subway Station',
      'aliases:',
      '  - CAD Notes',
      '---',
      '',
      'Hello **Obsidian**!',
    ].join('\n');

    const parsed = parseObsidianNote('Projects/CAD.md', raw, 1700000000000);
    expect(parsed.title).toBe('CAD');
    expect(parsed.folder).toBe('Projects');
    expect(parsed.color).toBe('#A3E635');
    expect(parsed.isPinned).toBe(true);
    expect(parsed.tags).toEqual(['rhino', 'cad']);
    expect(parsed.extraFrontmatter).toEqual([
      'project: Subway Station',
      'aliases:',
      '  - CAD Notes',
    ]);

    const serialized = serializeObsidianNote(parsed);
    expect(serialized).toContain('color: "#A3E635"');
    expect(serialized).toContain('pinned: true');
    expect(serialized).toContain('project: Subway Station');
    expect(serialized).toContain('  - CAD Notes');
    expect(serialized).toContain('Hello **Obsidian**!');
  });

  it('round-trips Obsidian image embeds with custom width ![[image.png|420]]', () => {
    const imageMap = new Map([['pasted image.png', 'blob:http://localhost/img-1']]);
    const html = markdownToHtml('![[Pasted image.png|420]]', imageMap);
    expect(html).toContain('data-obsidian-embed="Pasted image.png"');
    expect(html).toContain('src="blob:http://localhost/img-1"');
    expect(html).toContain('width="420"');

    const md = htmlToMarkdown(html);
    expect(md.trim()).toBe('![[Pasted image.png|420]]');
  });

  it('round-trips PDF, STL, and 3DM attachment embeds without stripping empty divs', () => {
    const imageMap = new Map([
      ['front.pdf', 'blob:http://localhost/pdf-1'],
      ['model.stl', 'blob:http://localhost/stl-1'],
      ['assembly.3dm', 'blob:http://localhost/3dm-1'],
    ]);
    const html = markdownToHtml('![[Front.pdf]]\n\n![[model.stl]]\n\n![[assembly.3dm]]', imageMap);
    expect(html).toContain('data-obsidian-file="Front.pdf"');
    expect(html).toContain('data-obsidian-file="model.stl"');
    expect(html).toContain('data-obsidian-file="assembly.3dm"');

    const md = htmlToMarkdown(html);
    expect(md).toContain('![[Front.pdf]]');
    expect(md).toContain('![[model.stl]]');
    expect(md).toContain('![[assembly.3dm]]');
  });

  it('round-trips [[wikilinks]] and preserves aliases', () => {
    const html = markdownToHtml('See [[CAD Standards]] for details.');
    expect(html).toContain('data-wikilink="CAD Standards"');
    const md = htmlToMarkdown(html);
    expect(md).toContain('[[CAD Standards]]');
  });

  it('preserves local-only file/folder links with data-local-path', () => {
    const html =
      '<p><a href="file:///C:/Projects/5454.3dm" data-local-path="C:\\Projects\\5454.3dm" class="local-file-link">5454.3dm (Local)</a></p>';
    const md = htmlToMarkdown(html);
    expect(md).toContain('file:///C:/Projects/5454.3dm');
    expect(md).toContain('5454.3dm (Local)');
  });

  it('marks notes inside Archive/ folder as trashed/archived', () => {
    const parsed = parseObsidianNote('Archive/Old Note.md', 'Old content', 1700000000000);
    expect(parsed.folder).toBe('Archive');
    expect(parsed.isTrashed).toBe(true);
  });

  it('handles notes with no frontmatter cleanly', () => {
    const { frontmatter, body } = extractFrontmatter('Just plain markdown.');
    expect(frontmatter.tags).toEqual([]);
    expect(body).toBe('Just plain markdown.');
  });

  it('round-trips per-note paper stationery mode in YAML frontmatter', () => {
    const raw = '---\npaper: lined-white\n---\n\nNotebook line 1\n';
    const parsed = parseObsidianNote('Notebook.md', raw, 1700000000000);
    expect(parsed.paper).toBe('lined-white');
    const serialized = serializeObsidianNote(parsed);
    expect(serialized).toContain('paper: lined-white');
  });
});
