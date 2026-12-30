import { marked } from 'marked';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import { Note } from '../types';

const MANAGED_KEYS = new Set([
  'color',
  'paper',
  'icon',
  'pinned',
  'archived',
  'submittal',
  'tags',
  'created',
  'updated',
]);

interface ParsedFrontmatter {
  color?: string;
  paper?: 'default' | 'white' | 'lined-white' | 'lined-dark';
  icon?: string;
  pinned?: boolean;
  archived?: boolean;
  submittal?: boolean;
  tags: string[];
  created?: number;
  updated?: number;
  extraLines: string[];
}

function unquote(val: string): string {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseTimestamp(val: string): number | undefined {
  const cleaned = unquote(val);
  if (!cleaned) return undefined;
  if (/^\d+$/.test(cleaned)) {
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : undefined;
  }
  const parsed = Date.parse(cleaned);
  return Number.isNaN(parsed) ? undefined : parsed;
}

export function extractFrontmatter(raw: string): { frontmatter: ParsedFrontmatter; body: string } {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  const fm: ParsedFrontmatter = { tags: [], extraLines: [] };

  if (!match) {
    return { frontmatter: fm, body: normalized };
  }

  const yamlBlock = match[1];
  const body = normalized.slice(match[0].length);
  const lines = yamlBlock.split('\n');

  let currentListKey: string | null = null;
  let capturingExtraList = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Multiline YAML list item
    if (/^\s+-\s+/.test(line)) {
      const itemVal = unquote(line.replace(/^\s+-\s+/, '')).replace(/^#/, '');
      if (currentListKey === 'tags' && itemVal) {
        fm.tags.push(itemVal);
      } else if (capturingExtraList) {
        fm.extraLines.push(line);
      }
      continue;
    }

    currentListKey = null;
    capturingExtraList = false;

    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) {
      if (line.trim()) fm.extraLines.push(line);
      continue;
    }

    const key = kv[1];
    const rawVal = kv[2].trim();

    if (!MANAGED_KEYS.has(key)) {
      fm.extraLines.push(line);
      if (rawVal === '') capturingExtraList = true;
      continue;
    }

    switch (key) {
      case 'color':
        fm.color = unquote(rawVal) || 'default';
        break;
      case 'paper': {
        const p = unquote(rawVal);
        if (p === 'default' || p === 'white' || p === 'lined-white' || p === 'lined-dark') {
          fm.paper = p;
        }
        break;
      }
      case 'icon':
        fm.icon = unquote(rawVal) || undefined;
        break;
      case 'pinned':
        fm.pinned = rawVal.toLowerCase() === 'true';
        break;
      case 'archived':
        fm.archived = rawVal.toLowerCase() === 'true';
        break;
      case 'submittal':
        fm.submittal = rawVal.toLowerCase() === 'true';
        break;
      case 'created':
        fm.created = parseTimestamp(rawVal);
        break;
      case 'updated':
        fm.updated = parseTimestamp(rawVal);
        break;
      case 'tags':
        if (!rawVal) {
          currentListKey = 'tags';
        } else if (rawVal.startsWith('[') && rawVal.endsWith(']')) {
          const inner = rawVal.slice(1, -1).trim();
          if (inner) {
            inner.split(',').forEach((t) => {
              const cleaned = unquote(t).replace(/^#/, '').trim();
              if (cleaned) fm.tags.push(cleaned);
            });
          }
        } else {
          const cleaned = unquote(rawVal).replace(/^#/, '').trim();
          if (cleaned) fm.tags.push(cleaned);
        }
        break;
    }
  }

  return { frontmatter: fm, body };
}

function escapeHtmlAttr(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function resolveVaultImage(target: string, imageMap?: Map<string, string>): string | undefined {
  if (!imageMap || !target) return undefined;
  const decoded = (() => {
    try {
      return decodeURIComponent(target);
    } catch {
      return target;
    }
  })()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .trim();

  const exact = imageMap.get(decoded.toLowerCase());
  if (exact) return exact;

  const base = decoded.split('/').pop()?.toLowerCase();
  if (base) return imageMap.get(base);
  return undefined;
}

/**
 * Converts Obsidian Markdown body (without frontmatter) to Tiptap-friendly HTML.
 */
export function markdownToHtml(md: string, imageMap?: Map<string, string>): string {
  if (!md || !md.trim()) return '';

  // Protect code blocks from wikilink / embed / highlight transforms
  const codeBlocks: string[] = [];
  let processed = md.replace(/```[\s\S]*?```|`[^`\n]+`/g, (match) => {
    const idx = codeBlocks.length;
    codeBlocks.push(match);
    return `@@CODEBLOCK_${idx}@@`;
  });

  // Local-only file links: [[local:C:\path\to\file.3dm]]
  processed = processed.replace(/\\?\[\\?\[local:([^\]]+)\\?\]\\?\]/gi, (_full, rawPath) => {
    const cleanPath = rawPath.trim();
    const parts = cleanPath.replace(/\\/g, '/').split('/');
    const fileName = parts[parts.length - 1] || cleanPath;
    const ext = fileName.includes('.') ? (fileName.split('.').pop() || '').toLowerCase() : '';
    return `\n<div data-obsidian-file="${escapeHtmlAttr(fileName)}" data-source-path="${escapeHtmlAttr(cleanPath)}" data-file-ext="${escapeHtmlAttr(ext)}" data-local-only="true">${escapeHtmlAttr(fileName)}</div>\n`;
  });

  // Obsidian image & CAD/PDF embeds ![[file.png|419]], ![[doc.pdf]], ![[part.stl]], ![[model.3dm]]
  processed = processed.replace(/!\\?\[\\?\[([^\]|\\]+)(?:\\?\|([^\]]+?))?\\?\]\\?\]/g, (full, target, param) => {
    const cleanTarget = target.replace(/\\([_*\[\]])/g, '$1').trim();
    const isImage = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(cleanTarget);
    const isAttachment = /\.(pdf|stl|3dm)$/i.test(cleanTarget);
    if (!isImage && !isAttachment) return full;

    const resolvedSrc = resolveVaultImage(cleanTarget, imageMap);
    if (!resolvedSrc) return full;

    if (isAttachment) {
      const ext = (cleanTarget.split('.').pop() || '').toLowerCase();
      const sourcePathAttr = param ? ` data-source-path="${escapeHtmlAttr(param.trim())}"` : '';
      return `\n<div data-obsidian-file="${escapeHtmlAttr(cleanTarget)}" data-file-url="${escapeHtmlAttr(resolvedSrc)}" data-file-ext="${escapeHtmlAttr(ext)}"${sourcePathAttr}>${escapeHtmlAttr(cleanTarget)}</div>\n`;
    }

    let widthAttr = '';
    if (param) {
      const cleanParam = param.replace(/\\/g, '').trim();
      const sizeMatch = cleanParam.match(/^(\d+)(?:x\d+)?$/);
      if (sizeMatch) {
        widthAttr = ` width="${sizeMatch[1]}"`;
      }
    }

    return `<img src="${escapeHtmlAttr(resolvedSrc)}" data-obsidian-embed="${escapeHtmlAttr(cleanTarget)}" alt="${escapeHtmlAttr(cleanTarget)}"${widthAttr} />`;
  });

  // Obsidian highlight ==text==
  processed = processed.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');

  // Obsidian wikilinks [[Target]] or [[Target|Alias]] (skip image embeds ![[...]])
  processed = processed.replace(/(?<!!)\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, target, alias) => {
    const cleanTarget = target.trim();
    const label = (alias || cleanTarget).trim();
    return `<a href="#wikilink:${encodeURIComponent(cleanTarget)}" data-wikilink="${escapeHtmlAttr(cleanTarget)}" class="wikilink">${label}</a>`;
  });

  // Restore code blocks
  processed = processed.replace(/@@CODEBLOCK_(\d+)@@/g, (_m, i) => codeBlocks[Number(i)]);

  let html = marked.parse(processed, {
    gfm: true,
    breaks: true,
    async: false,
  }) as string;

  // Convert GFM task lists into Tiptap TaskList / TaskItem structure & resolve standard Markdown local images
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  if (imageMap && imageMap.size > 0) {
    doc.querySelectorAll('img').forEach((img) => {
      if (img.getAttribute('data-obsidian-embed')) return;
      const src = img.getAttribute('src') || '';
      if (!src || /^(https?:|data:|blob:)/i.test(src)) return;
      const resolved = resolveVaultImage(src, imageMap);
      if (resolved) {
        img.setAttribute('data-obsidian-embed', src);
        img.setAttribute('src', resolved);
      }
    });
  }

  // Ensure any direct child <img> in doc.body is wrapped in <p> for inline Tiptap image nodes
  Array.from(doc.body.children).forEach((child) => {
    if (child.tagName === 'IMG') {
      const p = doc.createElement('p');
      child.replaceWith(p);
      p.appendChild(child);
    }
  });

  // Style Obsidian callouts (> [!note], > [!tip], > [!warning], > [!info], > [!important], > [!caution])
  doc.querySelectorAll('blockquote').forEach((bq) => {
    const firstP = bq.querySelector('p');
    if (!firstP) return;
    const match = firstP.innerHTML.match(/^\s*\[!([a-zA-Z]+)\](?:\s*([^<\n]*))?(?:<br\s*\/?>|\n)?([\s\S]*)/i);
    if (!match) return;
    const type = match[1].toLowerCase();
    bq.setAttribute('data-callout', type);
  });

  const lists = doc.querySelectorAll('ul');
  lists.forEach((ul) => {
    const items = Array.from(ul.children).filter((el) => el.tagName === 'LI');
    const hasCheckboxes = items.some((li) => {
      const firstInput = li.querySelector(':scope > input[type="checkbox"], :scope > p > input[type="checkbox"]');
      return Boolean(firstInput);
    });
    if (!hasCheckboxes) return;

    ul.setAttribute('data-type', 'taskList');
    items.forEach((li) => {
      const cb = li.querySelector(':scope > input[type="checkbox"], :scope > p > input[type="checkbox"]') as HTMLInputElement | null;
      if (!cb) return;
      const checked = cb.hasAttribute('checked');
      cb.remove();
      li.setAttribute('data-type', 'taskItem');
      li.setAttribute('data-checked', checked ? 'true' : 'false');
    });
  });

  return doc.body.innerHTML;
}

/**
 * Converts Tiptap HTML back into clean Obsidian-compatible Markdown.
 */
export function htmlToMarkdown(html: string): string {
  if (!html || !html.trim()) return '';

  const turndown = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*',
    blankReplacement: (_content, node) => {
      if (node.nodeName === 'DIV') {
        const el = node as HTMLElement;
        const fileName = el.getAttribute('data-obsidian-file');
        if (fileName) {
          const isLocalOnly = el.getAttribute('data-local-only') === 'true';
          const sourcePath = el.getAttribute('data-source-path') || '';
          if (isLocalOnly && sourcePath) {
            return `\n\n[[local:${sourcePath}]]\n\n`;
          }
          return sourcePath ? `\n\n![[${fileName}|${sourcePath}]]\n\n` : `\n\n![[${fileName}]]\n\n`;
        }
      }
      return (node as any).isBlock ? '\n\n' : '';
    },
  });

  turndown.use(gfm);

  // Obsidian PDF / STL / 3DM attachment embeds & Local-Only file links
  turndown.addRule('obsidianAttachment', {
    filter: (node) =>
      node.nodeName === 'DIV' && Boolean((node as HTMLElement).getAttribute('data-obsidian-file')),
    replacement: (_content, node) => {
      const el = node as HTMLElement;
      const fileName = el.getAttribute('data-obsidian-file') || '';
      const sourcePath = el.getAttribute('data-source-path') || '';
      const isLocalOnly = el.getAttribute('data-local-only') === 'true';
      if (isLocalOnly && sourcePath) {
        return `\n[[local:${sourcePath}]]\n`;
      }
      if (!fileName) return '';
      return sourcePath ? `\n![[${fileName}|${sourcePath}]]\n` : `\n![[${fileName}]]\n`;
    },
  });

  // Obsidian image embeds ![[filename.png]] or ![[filename.png|width]]
  turndown.addRule('obsidianImage', {
    filter: (node) =>
      node.nodeName === 'IMG' && Boolean((node as HTMLElement).getAttribute('data-obsidian-embed')),
    replacement: (_content, node) => {
      const el = node as HTMLElement;
      const embed = el.getAttribute('data-obsidian-embed') || '';
      const width = el.getAttribute('width');
      if (!embed) return '';
      return width ? `![[${embed}|${width}]]` : `![[${embed}]]`;
    },
  });

  // Obsidian wikilinks
  turndown.addRule('wikilink', {
    filter: (node) =>
      node.nodeName === 'A' && Boolean((node as HTMLElement).getAttribute('data-wikilink')),
    replacement: (content, node) => {
      const target = (node as HTMLElement).getAttribute('data-wikilink') || content;
      const cleanContent = content.trim();
      if (!cleanContent || cleanContent === target) {
        return `[[${target}]]`;
      }
      return `[[${target}|${cleanContent}]]`;
    },
  });

  // Tiptap task list items
  turndown.addRule('tiptapTaskItem', {
    filter: (node) =>
      node.nodeName === 'LI' && (node as HTMLElement).getAttribute('data-type') === 'taskItem',
    replacement: (content, node) => {
      const checked = (node as HTMLElement).getAttribute('data-checked') === 'true';
      const cleaned = content
        .replace(/^\n+/, '')
        .replace(/\n+$/, '\n')
        .replace(/\n/gm, '\n  ');
      return `- [${checked ? 'x' : ' '}] ${cleaned.trim()}\n`;
    },
  });

  // Obsidian ==highlight==
  turndown.addRule('highlight', {
    filter: 'mark',
    replacement: (content) => (content ? `==${content}==` : ''),
  });

  // Preserve underline
  turndown.addRule('underline', {
    filter: 'u',
    replacement: (content) => (content ? `<u>${content}</u>` : ''),
  });

  // Preserve colored text spans (Obsidian renders inline HTML spans natively)
  turndown.addRule('coloredSpan', {
    filter: (node) =>
      node.nodeName === 'SPAN' && Boolean((node as HTMLElement).style?.color),
    replacement: (content, node) => {
      if (!content) return '';
      const color = (node as HTMLElement).style.color;
      return `<span style="color: ${color}">${content}</span>`;
    },
  });

  return turndown.turndown(html).trimEnd();
}

export function parseObsidianNote(
  filePath: string,
  rawFileContent: string,
  lastModified: number,
  imageMap?: Map<string, string>
): Note {
  const normalizedPath = filePath.replace(/\\/g, '/');
  const lastSlash = normalizedPath.lastIndexOf('/');
  const folder = lastSlash >= 0 ? normalizedPath.slice(0, lastSlash) : '';
  const filename = lastSlash >= 0 ? normalizedPath.slice(lastSlash + 1) : normalizedPath;
  const title = filename.replace(/\.md$/i, '');

  const { frontmatter, body } = extractFrontmatter(rawFileContent);

  const isArchiveFolder = folder === 'Archive' || folder.startsWith('Archive/');

  return {
    id: normalizedPath,
    filePath: normalizedPath,
    folder,
    title,
    content: markdownToHtml(body, imageMap),
    createdAt: frontmatter.created || lastModified || Date.now(),
    updatedAt: frontmatter.updated || lastModified || Date.now(),
    color: frontmatter.color || 'default',
    paper: frontmatter.paper || 'default',
    tags: Array.from(new Set(frontmatter.tags)),
    icon: frontmatter.icon || 'FileText',
    isPinned: Boolean(frontmatter.pinned),
    isTrashed: Boolean(frontmatter.archived) || isArchiveFolder,
    isSubmittal: Boolean(frontmatter.submittal),
    extraFrontmatter: frontmatter.extraLines.length > 0 ? frontmatter.extraLines : undefined,
  };
}

export function serializeObsidianNote(note: Note): string {
  const fmLines: string[] = [];

  if (note.color && note.color !== 'default') {
    fmLines.push(`color: "${note.color}"`);
  }
  if (note.paper && note.paper !== 'default') {
    fmLines.push(`paper: ${note.paper}`);
  }
  if (note.icon && note.icon !== 'FileText') {
    fmLines.push(`icon: ${note.icon}`);
  }
  if (note.isPinned) {
    fmLines.push(`pinned: true`);
  }
  if (note.isTrashed) {
    fmLines.push(`archived: true`);
  }
  if (note.isSubmittal) {
    fmLines.push(`submittal: true`);
  }
  if (note.tags && note.tags.length > 0) {
    fmLines.push(`tags:`);
    note.tags.forEach((t) => {
      const safeTag = t.replace(/^#/, '').trim();
      if (safeTag) fmLines.push(`  - ${safeTag}`);
    });
  }
  if (note.createdAt) {
    fmLines.push(`created: ${new Date(note.createdAt).toISOString()}`);
  }
  if (note.updatedAt) {
    fmLines.push(`updated: ${new Date(note.updatedAt).toISOString()}`);
  }
  if (note.extraFrontmatter && note.extraFrontmatter.length > 0) {
    fmLines.push(...note.extraFrontmatter);
  }

  const bodyMd = htmlToMarkdown(note.content);

  if (fmLines.length === 0) {
    return bodyMd ? `${bodyMd}\n` : '';
  }

  return `---\n${fmLines.join('\n')}\n---\n\n${bodyMd}${bodyMd ? '\n' : ''}`;
}
