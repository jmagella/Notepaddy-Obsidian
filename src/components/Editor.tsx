import { useEditor, EditorContent } from '@tiptap/react';
import { motion, AnimatePresence } from 'motion/react';
import { Extension } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Color from '@tiptap/extension-color';
import { TextStyle } from '@tiptap/extension-text-style';
import { Table } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Link from '@tiptap/extension-link';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Palette,
  Tag as TagIcon,
  Archive,
  Circle,
  Indent as IndentIcon,
  Outdent as OutdentIcon,
  Loader2,
  Table as TableIcon,
  Smile,
  Pin,
  RefreshCw,
  Image as ImageIcon,
  Wand2,
  FileDown,
  CheckSquare,
  FileSpreadsheet,
  Heading1,
  Heading2,
  Heading3,
  Type,
  Quote,
  Code,
  Trash2,
  ChevronLeft,
  FileCode2,
  Folder,
  Link2,
  ChevronDown,
  Copy,
  Check,
  Undo2,
  Redo2,
  ListTree,
  Columns2,
  X,
  MoreHorizontal,
  ALargeSmall,
  Printer,
  Paperclip,
  HardDrive,
  NotebookPen,
} from 'lucide-react';
import { useEffect, useState, useRef, useMemo } from 'react';
import { Note } from '../types';
import { safeGetItem, safeSetItem } from '../utils/storage';
import { Indent } from '../extensions/Indent';
import { ResizableImage } from '../extensions/ResizableImage';
import { AttachmentEmbed } from '../extensions/AttachmentEmbed';
import { extractTextFromImage, correctText } from '../services/geminiService';
import { NoteIcon, ICON_LIST } from './NoteIcon';
import { Tooltip } from './Tooltip';
import { EditorContextMenu } from './EditorContextMenu';
import { SelectionBubbleBar } from './editor/SelectionBubbleBar';
import { TableToolbar } from './editor/TableToolbar';
import { serializeObsidianNote, parseObsidianNote } from '../utils/markdown';
import { utils, writeFile } from 'xlsx';
import { cn } from '../utils';

const CalloutAttribute = Extension.create({
  name: 'calloutAttribute',
  addGlobalAttributes() {
    return [
      {
        types: ['blockquote'],
        attributes: {
          callout: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-callout'),
            renderHTML: (attrs) => (attrs.callout ? { 'data-callout': attrs.callout } : {}),
          },
        },
      },
    ];
  },
});

interface EditorProps {
  note: Note;
  notes?: Note[];
  folders?: string[];
  imageMap?: Map<string, string>;
  onSaveImage?: (file: File) => Promise<{ src: string; embedName?: string } | null>;
  onSaveAttachment?: (file: File) => Promise<{ fileName: string; blobUrl: string; ext: string } | null>;
  onChange: (updates: Partial<Note>) => void;
  onDelete: () => void;
  onRestore?: () => void;
  onOpenWikilink?: (target: string) => void;
  onSelectNote?: (id: string) => void;
  onCreateFolder?: (folderName: string) => Promise<string | null>;
  onAddNote?: () => void;
  onOpenSettings?: () => void;
  onNotify?: (msg: string) => void;
  onToggleSplitPane?: () => void;
  isSplitActive?: boolean;
  isSecondaryPane?: boolean;
  onCloseSplitPane?: () => void;
  allTags: string[];
  coloredHeader?: boolean;
  editorFont?: 'sans' | 'serif' | 'mono';
  editorFontSize?: 'sm' | 'md' | 'lg';
  editorWidth?: 'full' | 'prose';
  isFocusMode?: boolean;
  isMobile?: boolean;
  onBack?: () => void;
}

const TEXT_COLORS = ['#000000', '#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6', '#22D3EE'];
const NOTE_COLORS = ['default', '#FACC15', '#FB923C', '#F87171', '#A78BFA', '#60A5FA', '#22D3EE', '#A3E635'];

export function Editor({
  note,
  notes = [],
  folders = [],
  imageMap,
  onSaveImage,
  onSaveAttachment,
  onChange,
  onDelete,
  onRestore,
  onOpenWikilink,
  onSelectNote,
  onCreateFolder,
  onNotify,
  onToggleSplitPane,
  isSplitActive = false,
  isSecondaryPane = false,
  onCloseSplitPane,
  allTags,
  coloredHeader = true,
  editorFont = 'sans',
  editorFontSize = 'md',
  editorWidth = 'full',
  isFocusMode = false,
  isMobile = false,
  onBack,
}: EditorProps) {
  const [tagInput, setTagInput] = useState('');
  const [showTagSuggestions, setShowTagSuggestions] = useState(false);
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [pendingOCR, setPendingOCR] = useState<{ data: string; type: string } | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [isCorrectingText, setIsCorrectingText] = useState(false);
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [isRawMode, setIsRawMode] = useState(false);
  const [rawText, setRawText] = useState('');
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [showBacklinks, setShowBacklinks] = useState(true);
  const [showOutline, setShowOutline] = useState(false);
  const [showToolbar, setShowToolbar] = useState<boolean>(() => safeGetItem('notepaddy_show_toolbar') === 'true');
  const paperMode = note.paper || 'default';
  const [showPaperMenu, setShowPaperMenu] = useState(false);
  const paperMenuRef = useRef<HTMLDivElement>(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const [hoveredCodePre, setHoveredCodePre] = useState<{ top: number; right: number; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [selectionBar, setSelectionBar] = useState<{ top: number; left: number } | null>(null);
  const [isInTable, setIsInTable] = useState(false);
  const [wikiSuggest, setWikiSuggest] = useState<{
    query: string;
    from: number;
    to: number;
    top: number;
    left: number;
    selectedIdx: number;
  } | null>(null);
  const dragDepthRef = useRef(0);

  const headings = useMemo(() => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(note.content || '', 'text/html');
    return Array.from(doc.querySelectorAll('h1, h2, h3'))
      .map((el, idx) => ({
        index: idx,
        level: Number(el.tagName[1]),
        text: (el.textContent || '').trim(),
      }))
      .filter((h) => h.text.length > 0);
  }, [note.content]);

  const stats = useMemo(() => {
    const text = (note.content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const words = text ? text.split(' ').length : 0;
    const chars = text.length;
    const readMin = Math.max(1, Math.ceil(words / 200));
    return { words, chars, readMin };
  }, [note.content]);

  const wikiMatches = useMemo(() => {
    if (!wikiSuggest) return [];
    const q = wikiSuggest.query.toLowerCase();
    return notes
      .filter((n) => !n.isTrashed && n.id !== note.id && (!q || n.title.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [wikiSuggest, notes, note.id]);

  const backlinks = useMemo(() => {
    const titleLower = note.title.trim().toLowerCase();
    if (!titleLower) return [];
    return notes.filter((n) => {
      if (n.id === note.id || n.isTrashed) return false;
      const htmlLower = n.content.toLowerCase();
      return (
        htmlLower.includes(`data-wikilink="${titleLower}"`) ||
        htmlLower.includes(`[[${titleLower}]]`) ||
        htmlLower.includes(`[[${titleLower}|`)
      );
    });
  }, [notes, note.id, note.title]);
  const contentRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  const noteRef = useRef(note);
  const notesRef = useRef(notes);
  const onChangeRef = useRef(onChange);
  const onSaveImageRef = useRef(onSaveImage);
  const onSaveAttachmentRef = useRef(onSaveAttachment);
  const handleDroppedFilesRef = useRef<(files: FileList | File[]) => Promise<void>>(async () => {});
  const lastSyncedHtmlRef = useRef(note.content);

  useEffect(() => {
    noteRef.current = note;
    notesRef.current = notes;
    onChangeRef.current = onChange;
    onSaveImageRef.current = onSaveImage;
    onSaveAttachmentRef.current = onSaveAttachment;
  }, [note, notes, onChange, onSaveImage, onSaveAttachment]);

  useEffect(() => {
    setIsRawMode(false);
    if (titleRef.current) {
      titleRef.current.style.height = 'auto';
      titleRef.current.style.height = titleRef.current.scrollHeight + 'px';
    }
  }, [note.id]);

  const handleToggleRawMode = () => {
    if (!isRawMode) {
      setRawText(serializeObsidianNote(note));
      setIsRawMode(true);
    } else {
      const parsed = parseObsidianNote(note.filePath, rawText, Date.now(), imageMap);
      onChange({
        content: parsed.content,
        color: parsed.color,
        icon: parsed.icon,
        tags: parsed.tags,
        isPinned: parsed.isPinned,
        isTrashed: parsed.isTrashed,
        isSubmittal: parsed.isSubmittal,
        extraFrontmatter: parsed.extraFrontmatter,
        updatedAt: Date.now(),
      });
      if (editor) {
        editor.commands.setContent(parsed.content, { emitUpdate: false });
      }
      setIsRawMode(false);
    }
  };

  const handleImageUpload = async (file: File) => {
    if (!editor) return;

    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve((e.target?.result as string) || null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
    if (!dataUrl) return;

    let imgSrc = dataUrl;
    let embedName: string | undefined;

    if (onSaveImageRef.current) {
      try {
        const saved = await onSaveImageRef.current(file);
        if (saved) {
          imgSrc = saved.src;
          embedName = saved.embedName;
        }
      } catch (err) {
        console.warn('Could not save image to vault, falling back to inline image:', err);
      }
    }

    // Collapse selection to its end so dropping/uploading an image never replaces a selected image or text
    const { selection } = editor.state;
    const insertPos = selection.empty ? selection.from : selection.to;

    editor
      .chain()
      .focus()
      .setTextSelection(insertPos)
      .setImage({ src: imgSrc, ...(embedName ? { obsidianEmbed: embedName, alt: embedName } : {}) } as any)
      .run();

    setPendingOCR({
      data: dataUrl.split(',')[1],
      type: file.type,
    });
  };

  const handleDroppedFiles = async (files: FileList | File[]) => {
    if (!editor) return;
    const fileArr = Array.from(files);
    for (const file of fileArr) {
      if (file.type.startsWith('image/')) {
        await handleImageUpload(file);
      } else if (/\.(pdf|stl|3dm)$/i.test(file.name)) {
        let fileName = file.name;
        let fileUrl = URL.createObjectURL(file);
        let ext = (file.name.split('.').pop() || '').toLowerCase();

        if (onSaveAttachmentRef.current) {
          try {
            const saved = await onSaveAttachmentRef.current(file);
            if (saved) {
              fileName = saved.fileName;
              fileUrl = saved.blobUrl;
              ext = saved.ext;
            }
          } catch (err) {
            console.warn('Could not save attachment to vault:', err);
          }
        }

        // Collapse selection to its end so dropping a file never replaces an existing selected node/text
        const { selection } = editor.state;
        const insertPos = selection.empty ? selection.from : selection.to;

        editor
          .chain()
          .focus()
          .insertContentAt(insertPos, [
            {
              type: 'attachmentEmbed',
              attrs: { fileName, fileUrl, ext },
            },
            { type: 'paragraph' },
          ])
          .run();
      }
    }
  };

  handleDroppedFilesRef.current = handleDroppedFiles;

  const runOCR = async () => {
    if (!pendingOCR || !editor) return;

    setIsProcessingImage(true);
    try {
      const extractedText = await extractTextFromImage(pendingOCR.data, pendingOCR.type);
      if (extractedText.trim()) {
        editor.commands.insertContent(`\n<blockquote>${extractedText.replace(/\n/g, '<br>')}</blockquote>\n`);
      }
      setPendingOCR(null);
    } catch (error: any) {
      console.error('OCR failed:', error);
      alert(`Failed to extract text from image: ${error.message || 'Unknown error'}`);
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleInsertLocalFileLink = () => {
    if (!editor) return;
    const rawPath = window.prompt(
      'Paste a local file or folder path (inserts a plain inline link — no file copy, labeled Local Only):\nExample: C:\\Projects\\5454.3dm  or  C:\\Projects\\Subway'
    );
    if (!rawPath || !rawPath.trim()) return;
    const cleanPath = rawPath.trim().replace(/^["']|["']$/g, '');
    const normalized = cleanPath.replace(/\\/g, '/').replace(/\/+$/, '');
    const parts = normalized.split('/');
    const label = parts[parts.length - 1] || cleanPath;
    const fileUrl = /^file:\/\//i.test(normalized)
      ? normalized
      : /^[a-zA-Z]:\//.test(normalized)
      ? `file:///${encodeURI(normalized)}`
      : normalized.startsWith('/')
      ? `file://${encodeURI(normalized)}`
      : `file:///${encodeURI(normalized)}`;

    const safePath = cleanPath.replace(/"/g, '&quot;');
    const safeLabel = label.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const { selection } = editor.state;
    const insertPos = selection.empty ? selection.from : selection.to;

    editor
      .chain()
      .focus()
      .insertContentAt(
        insertPos,
        `<a href="${fileUrl}" data-local-path="${safePath}" class="local-file-link" title="Local only (this PC): ${safePath} — Click to copy path">${safeLabel} (Local)</a> `
      )
      .run();
  };

  const handleCorrectText = async () => {
    if (!editor) return;
    const { from, to, empty } = editor.state.selection;
    if (empty) {
      alert('Please select some text to correct.');
      return;
    }

    const selectedText = editor.state.doc.textBetween(from, to, ' ');
    if (!selectedText.trim()) return;

    setIsCorrectingText(true);
    try {
      const corrected = await correctText(selectedText);
      if (corrected && corrected !== selectedText) {
        editor.chain().focus().insertContentAt({ from, to }, corrected).run();
      }
    } catch (error: any) {
      console.error('Text correction failed:', error);
      alert(error?.message || 'Failed to correct text. Please check your Gemini API key in Settings.');
    } finally {
      setIsCorrectingText(false);
    }
  };

  const handleExportMarkdown = () => {
    const markdown = isRawMode ? rawText : serializeObsidianNote(note);
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title || 'Untitled Note'}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    if (!editor) return;

    const html = editor.getHTML();
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const tables = doc.querySelectorAll('table');

    if (tables.length === 0) {
      alert('No tables found in this note to export.');
      return;
    }

    const wb = utils.book_new();
    tables.forEach((table, index) => {
      const ws = utils.table_to_sheet(table);
      utils.book_append_sheet(wb, ws, `Table ${index + 1}`);
    });

    writeFile(wb, `${note.title || 'Untitled Note'}.xlsx`);
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      TextStyle,
      Color,
      Indent,
      CalloutAttribute,
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          class: 'text-sky-400 hover:text-sky-300 underline cursor-pointer',
        },
      }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      ResizableImage.configure({
        inline: true,
        allowBase64: true,
      }),
      AttachmentEmbed,
      TaskList,
      TaskItem.configure({ nested: true }),
      Underline,
      Highlight.configure({ multicolor: true }),
    ],
    content: note.content,
    editable: !note.isTrashed,
    immediatelyRender: false,
    onCreate: ({ editor }) => {
      lastSyncedHtmlRef.current = editor.getHTML();
    },
    onUpdate: ({ editor, transaction }) => {
      if (!transaction.docChanged) return;
      const newContent = editor.getHTML();
      if (newContent !== lastSyncedHtmlRef.current && newContent !== noteRef.current.content) {
        lastSyncedHtmlRef.current = newContent;
        onChangeRef.current({ content: newContent, updatedAt: Date.now() });
      }

      // Detect [[wikilink autocomplete trigger
      try {
        const { from } = editor.state.selection;
        const textBefore = editor.state.doc.textBetween(Math.max(0, from - 60), from, '\n');
        const match = textBefore.match(/\[\[([^\]\n]{0,40})$/);
        if (match && contentRef.current) {
          const coords = editor.view.coordsAtPos(from);
          const rect = contentRef.current.getBoundingClientRect();
          setWikiSuggest({
            query: match[1],
            from: from - match[0].length,
            to: from,
            top: coords.bottom - rect.top + contentRef.current.scrollTop + 4,
            left: Math.max(12, Math.min(rect.width - 230, coords.left - rect.left)),
            selectedIdx: 0,
          });
        } else {
          setWikiSuggest(null);
        }
      } catch {
        setWikiSuggest(null);
      }
    },
    editorProps: {
      attributes: {
        class: 'prose prose-slate dark:prose-invert max-w-none focus:outline-none min-h-[360px]',
      },
      handleDOMEvents: {
        click: (_view, event) => {
          const targetEl = (event.target as HTMLElement)?.closest('a');
          if (!targetEl) return false;
          const localPath = targetEl.getAttribute('data-local-path');
          const href = targetEl.getAttribute('href') || '';
          if (localPath || href.startsWith('file://')) {
            event.preventDefault();
            const pathToCopy = localPath || decodeURI(href.replace(/^file:\/\/\//i, '').replace(/^file:\/\//i, ''));
            navigator.clipboard?.writeText(pathToCopy);
            onNotify?.(`Copied local path: ${pathToCopy}`);
            return true;
          }
          const wikilink = targetEl.getAttribute('data-wikilink');
          if (wikilink && onOpenWikilink) {
            event.preventDefault();
            onOpenWikilink(wikilink);
            return true;
          }
          if (href.startsWith('#wikilink:') && onOpenWikilink) {
            event.preventDefault();
            onOpenWikilink(decodeURIComponent(href.slice('#wikilink:'.length)));
            return true;
          }
          if ((event.metaKey || event.ctrlKey) && href && !href.startsWith('#')) {
            window.open(href, '_blank', 'noopener,noreferrer');
            return true;
          }
          return false;
        },
        copy: (view, event) => {
          const { state } = view;
          const { selection } = state;
          if (selection.empty) return false;
          const text = state.doc.textBetween(selection.from, selection.to, '\n');
          if (event.clipboardData) {
            event.clipboardData.setData('text/plain', text);
            event.preventDefault();
            return true;
          }
          return false;
        },
        cut: (view, event) => {
          const { state, dispatch } = view;
          const { selection } = state;
          if (selection.empty) return false;
          const text = state.doc.textBetween(selection.from, selection.to, '\n');
          if (event.clipboardData) {
            event.clipboardData.setData('text/plain', text);
            dispatch(state.tr.deleteSelection().scrollIntoView());
            event.preventDefault();
            return true;
          }
          return false;
        },
      },
      handleDrop: (_view, event, _slice, moved) => {
        if (moved) return false;
        const files = event.dataTransfer?.files;
        if (files && files.length > 0) {
          const hasSupported = Array.from(files).some(
            (f) => f.type.startsWith('image/') || /\.(pdf|stl|3dm)$/i.test(f.name)
          );
          if (hasSupported) {
            event.preventDefault();
            event.stopPropagation();
            setIsDraggingImage(false);
            dragDepthRef.current = 0;
            handleDroppedFilesRef.current(files);
            return true;
          }
        }
        return false;
      },
      handlePaste: (_view, event) => {
        const items = event.clipboardData?.items;
        const text = event.clipboardData?.getData('text/plain');

        if (items) {
          for (const item of items) {
            if (item.type.indexOf('image') === 0) {
              const file = item.getAsFile();
              if (!file) continue;
              handleImageUpload(file);
              return true;
            }
          }
        }

        if (text && (text.match(/[\s->]*(SM|CS)\s+/) || text.includes('SM ') || text.includes('CS '))) {
          const lines = text.split('\n');
          const pattern = /^[\s->]*([A-Z]{2})\s+(\d{6})\.(\d{2})-(\d{4})\.\d\s+(.*)$/;
          const processedLines = lines.map((line) => ({ line, match: line.trim().match(pattern) }));

          if (processedLines.some((p) => p.match)) {
            const contentToInsert: any[] = [];
            let titleSet = false;

            for (const { line, match } of processedLines) {
              if (match) {
                const [, prefix, csiId, rev, number, name] = match;
                if (!titleSet) {
                  const pastedTitle = text.trim().split('\n')[0];
                  onChangeRef.current({
                    title: pastedTitle,
                    updatedAt: Date.now(),
                    color: '#A78BFA',
                  });
                  titleSet = true;
                }

                contentToInsert.push({
                  type: 'paragraph',
                  content: [
                    { type: 'text', marks: [{ type: 'textStyle', attrs: { color: '#F59E0B' } }], text: 'CSI ID: ' },
                    { type: 'text', marks: [{ type: 'bold' }], text: `${prefix} ${csiId}    ` },
                    { type: 'text', marks: [{ type: 'textStyle', attrs: { color: '#F59E0B' } }], text: 'Rev: ' },
                    { type: 'text', marks: [{ type: 'bold' }], text: `${rev}    ` },
                    { type: 'text', marks: [{ type: 'textStyle', attrs: { color: '#F59E0B' } }], text: 'Number: ' },
                    { type: 'text', marks: [{ type: 'bold' }], text: `${number}` },
                  ],
                });

                contentToInsert.push({
                  type: 'paragraph',
                  content: [
                    { type: 'text', marks: [{ type: 'textStyle', attrs: { color: '#F59E0B' } }], text: 'Name: ' },
                    { type: 'text', marks: [{ type: 'bold' }], text: name },
                  ],
                });

                contentToInsert.push({
                  type: 'table',
                  content: [
                    {
                      type: 'tableRow',
                      content: [
                        {
                          type: 'tableHeader',
                          attrs: { colwidth: [200] },
                          content: [{ type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Sheet Reference' }] }],
                        },
                        {
                          type: 'tableHeader',
                          attrs: { colwidth: [400] },
                          content: [{ type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Comment' }] }],
                        },
                      ],
                    },
                    {
                      type: 'tableRow',
                      content: [
                        { type: 'tableCell', attrs: { colwidth: [200] }, content: [{ type: 'paragraph' }] },
                        { type: 'tableCell', attrs: { colwidth: [400] }, content: [{ type: 'paragraph' }] },
                      ],
                    },
                    {
                      type: 'tableRow',
                      content: [
                        { type: 'tableCell', attrs: { colwidth: [200] }, content: [{ type: 'paragraph' }] },
                        { type: 'tableCell', attrs: { colwidth: [400] }, content: [{ type: 'paragraph' }] },
                      ],
                    },
                  ],
                });

                const related = notesRef.current.filter(
                  (n) =>
                    n.id !== noteRef.current.id &&
                    (n.title.includes(csiId) || n.content.includes(csiId) || (name.length > 5 && n.title.includes(name)))
                );

                if (related.length > 0) {
                  contentToInsert.push({
                    type: 'paragraph',
                    content: [{ type: 'text', marks: [{ type: 'textStyle', attrs: { color: '#F59E0B' } }], text: 'Related Submittals:' }],
                  });
                  contentToInsert.push({
                    type: 'bulletList',
                    content: related.map((r) => ({
                      type: 'listItem',
                      content: [{ type: 'paragraph', content: [{ type: 'text', text: r.title }] }],
                    })),
                  });
                }

                contentToInsert.push({ type: 'paragraph' });
              } else if (line.trim()) {
                contentToInsert.push({
                  type: 'paragraph',
                  content: [{ type: 'text', text: line }],
                });
              }
            }
            editor?.chain().focus().insertContent(contentToInsert).run();
            return true;
          }
        }

        if (text) {
          editor?.chain().focus().insertContent(text, { parseOptions: { preserveWhitespace: true } }).run();
          return true;
        }

        return false;
      },
    },
  });

  useEffect(() => {
    if (editor && editor.getHTML() !== note.content) {
      setTimeout(() => {
        editor.commands.setContent(note.content, { emitUpdate: false });
        lastSyncedHtmlRef.current = editor.getHTML();
      }, 0);
    }
  }, [note.id, editor]);

  useEffect(() => {
    if (editor) {
      editor.setEditable(!note.isTrashed);
    }
  }, [note.isTrashed, editor]);

  // Ensure Ctrl/Cmd+Z (Undo) and Ctrl/Cmd+Shift+Z / Ctrl+Y (Redo) always work for the editor
  useEffect(() => {
    if (!editor || note.isTrashed || isRawMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        editor.chain().focus().undo().run();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        editor.chain().focus().redo().run();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editor, note.isTrashed, isRawMode]);

  // Floating selection bubble toolbar positioning
  useEffect(() => {
    if (!editor || note.isTrashed || isRawMode) {
      setSelectionBar(null);
      return;
    }
    const updateBubble = () => {
      setIsInTable(editor.isActive('table'));
      const { empty } = editor.state.selection;
      if (empty || (editor.state.selection as any).node) {
        setSelectionBar(null);
        return;
      }
      const domSel = window.getSelection();
      if (!domSel || domSel.rangeCount === 0 || !contentRef.current) {
        setSelectionBar(null);
        return;
      }
      const rect = domSel.getRangeAt(0).getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        setSelectionBar(null);
        return;
      }
      const containerRect = contentRef.current.getBoundingClientRect();
      const top = Math.max(44, rect.top - containerRect.top + contentRef.current.scrollTop);
      const rawLeft = rect.left - containerRect.left + rect.width / 2;
      const left = Math.min(Math.max(120, rawLeft), Math.max(120, containerRect.width - 120));
      setSelectionBar({ top, left });
    };
    const clearBubble = () => setSelectionBar(null);
    const onTx = () => setIsInTable(editor.isActive('table'));
    editor.on('selectionUpdate', updateBubble);
    editor.on('transaction', onTx);
    editor.on('blur', clearBubble);
    return () => {
      editor.off('selectionUpdate', updateBubble);
      editor.off('transaction', onTx);
      editor.off('blur', clearBubble);
    };
  }, [editor, note.isTrashed, isRawMode]);

  const insertWikilinkSuggestion = (targetTitle: string) => {
    if (!editor || !wikiSuggest) return;
    const safeTitle = targetTitle.replace(/"/g, '&quot;');
    editor
      .chain()
      .focus()
      .deleteRange({ from: wikiSuggest.from, to: wikiSuggest.to })
      .insertContent(
        `<a href="#wikilink:${encodeURIComponent(targetTitle)}" data-wikilink="${safeTitle}" class="wikilink">${targetTitle}</a> `
      )
      .run();
    setWikiSuggest(null);
  };

  useEffect(() => {
    if (!showMoreMenu && !showPaperMenu) return;
    const onDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
      if (paperMenuRef.current && !paperMenuRef.current.contains(e.target as Node)) {
        setShowPaperMenu(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [showMoreMenu, showPaperMenu]);

  const handleSelectPaperMode = (mode: 'default' | 'white' | 'lined-white' | 'lined-dark') => {
    onChange({ paper: mode });
    setShowPaperMenu(false);
  };

  // Lock every top-level block and inline image in .ProseMirror onto the exact ruled notebook grid,
  // snapping text cleanly line-by-line even while actively resizing images or embeds.
  useEffect(() => {
    const container = contentRef.current;
    if (!container) return;
    const isLined = !isRawMode && (paperMode === 'lined-white' || paperMode === 'lined-dark');
    const lh = editorFontSize === 'sm' ? 28 : editorFontSize === 'lg' ? 36 : 32;

    let rafId = 0;
    let isSnapping = false;

    const snapBlocks = () => {
      if (isSnapping) return;
      const pm = container.querySelector<HTMLElement>('.ProseMirror');
      if (!pm) return;
      isSnapping = true;
      try {
        const children = Array.from(pm.children) as HTMLElement[];
        const nodeViews = Array.from(pm.querySelectorAll<HTMLElement>('[data-node-view-wrapper]'));

        // Clear previous snap margins so measurements reflect natural flow
        children.forEach((child) => {
          child.style.marginTop = '';
        });
        nodeViews.forEach((nv) => {
          nv.style.marginBottom = '';
        });

        if (!isLined) return;

        // 1. Snap inline image wrappers to an exact multiple of lh (handles text after <br> in same <p>)
        nodeViews.forEach((nv) => {
          const h = Math.ceil(nv.getBoundingClientRect().height);
          if (h <= 0) return;
          const rem = h % lh;
          if (rem !== 0) {
            nv.style.marginBottom = `${lh - rem}px`;
          }
        });

        // 2. Snap every top-level block's Y offset relative to .ProseMirror top to an exact multiple of lh
        const baseTop = pm.getBoundingClientRect().top;
        for (const child of children) {
          const relTop = Math.round(child.getBoundingClientRect().top - baseTop);
          const rem = ((relTop % lh) + lh) % lh;
          if (rem !== 0) {
            child.style.marginTop = `${lh - rem}px`;
          }
        }
      } finally {
        isSnapping = false;
      }
    };

    const scheduleSnap = () => {
      if (isSnapping) return;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(snapBlocks);
    };

    const ro = new ResizeObserver(scheduleSnap);
    const observeAll = () => {
      ro.disconnect();
      const pm = container.querySelector<HTMLElement>('.ProseMirror');
      if (!pm) return;
      ro.observe(pm);
      pm.querySelectorAll<HTMLElement>('img, [data-node-view-wrapper], pre, table, [data-obsidian-file]').forEach(
        (el) => ro.observe(el)
      );
    };

    observeAll();
    snapBlocks();
    const timer = setTimeout(() => {
      observeAll();
      snapBlocks();
    }, 150);

    const mo = new MutationObserver(() => {
      if (isSnapping) return;
      observeAll();
      scheduleSnap();
    });
    const pm = container.querySelector<HTMLElement>('.ProseMirror');
    if (pm) {
      mo.observe(pm, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'width'] });
    }

    container.addEventListener('load', scheduleSnap, true);
    editor?.on('update', scheduleSnap);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timer);
      ro.disconnect();
      mo.disconnect();
      container.removeEventListener('load', scheduleSnap, true);
      editor?.off('update', scheduleSnap);
    };
  }, [paperMode, editorFontSize, isRawMode, note.id, editor]);

  const toggleToolbar = () => {
    setShowToolbar((prev) => {
      const next = !prev;
      safeSetItem('notepaddy_show_toolbar', String(next));
      return next;
    });
  };

  if (!editor) {
    return null;
  }

  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      const newTag = tagInput.trim().replace(/^#/, '').toLowerCase();
      if (newTag && !note.tags.includes(newTag)) {
        onChange({ tags: [...note.tags, newTag], updatedAt: Date.now() });
      }
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    onChange({
      tags: note.tags.filter((tag) => tag !== tagToRemove),
      updatedAt: Date.now(),
    });
  };

  const isDefaultColor = note.color === 'default';

  const toolBtnClass = (active: boolean) =>
    cn(
      'p-1.5 rounded-md transition-all',
      active
        ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
    );

  return (
    <div className={cn('flex flex-col h-full min-w-0 relative', isMobile ? 'gap-0' : 'gap-2.5')}>
      {contextMenuPos && editor && !isRawMode && (
        <EditorContextMenu
          editor={editor}
          x={contextMenuPos.x}
          y={contextMenuPos.y}
          onClose={() => setContextMenuPos(null)}
        />
      )}

      {/* TOP FLOATING BAR: Toggleable Formatting Toolbar (shown when Aa is active) */}
      <AnimatePresence initial={false}>
      {!note.isTrashed && showToolbar && !isRawMode && !isFocusMode && (
        <motion.div
          initial={{ height: 0, opacity: 0, y: -4 }}
          animate={{ height: 'auto', opacity: 1, y: 0 }}
          exit={{ height: 0, opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className={cn(
            'no-print bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 shrink-0 transition-colors duration-300 overflow-hidden',
            isMobile ? 'rounded-none border-x-0 border-t-0' : 'rounded-xl shadow-md'
          )}
        >
          <div
            className={cn(
              'px-2.5 py-1.5 flex items-center gap-1.5',
              isMobile ? 'overflow-x-auto flex-nowrap scrollbar-hide' : 'flex-wrap'
            )}
          >
            {/* Group 0: Undo / Redo */}
            <div className="flex items-center gap-0.5 bg-slate-100/80 dark:bg-[#16191f] p-0.5 rounded-lg border border-slate-200 dark:border-slate-700/80">
              <Tooltip content="Undo (Ctrl+Z)">
                <button
                  onClick={() => editor.chain().focus().undo().run()}
                  disabled={!editor.can().undo()}
                  className={cn(toolBtnClass(false), 'disabled:opacity-35 disabled:cursor-not-allowed')}
                >
                  <Undo2 size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Redo (Ctrl+Y)">
                <button
                  onClick={() => editor.chain().focus().redo().run()}
                  disabled={!editor.can().redo()}
                  className={cn(toolBtnClass(false), 'disabled:opacity-35 disabled:cursor-not-allowed')}
                >
                  <Redo2 size={15} />
                </button>
              </Tooltip>
            </div>

            {/* Group 1: Text & Headings */}
            <div className="flex items-center gap-0.5 bg-slate-100/80 dark:bg-[#16191f] p-0.5 rounded-lg border border-slate-200 dark:border-slate-700/80">
              <Tooltip content="Bold">
                <button onClick={() => editor.chain().focus().toggleBold().run()} className={toolBtnClass(editor.isActive('bold'))}>
                  <Bold size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Italic">
                <button onClick={() => editor.chain().focus().toggleItalic().run()} className={toolBtnClass(editor.isActive('italic'))}>
                  <Italic size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Heading 1">
                <button onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} className={toolBtnClass(editor.isActive('heading', { level: 1 }))}>
                  <Heading1 size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Heading 2">
                <button onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} className={toolBtnClass(editor.isActive('heading', { level: 2 }))}>
                  <Heading2 size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Heading 3">
                <button onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} className={toolBtnClass(editor.isActive('heading', { level: 3 }))}>
                  <Heading3 size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Normal Text">
                <button onClick={() => editor.chain().focus().setParagraph().run()} className={toolBtnClass(editor.isActive('paragraph'))}>
                  <Type size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Clear Formatting">
                <button onClick={() => editor.chain().focus().unsetAllMarks().setParagraph().run()} className={toolBtnClass(false)}>
                  <Trash2 size={15} />
                </button>
              </Tooltip>
            </div>

            {/* Group 2: Lists & Blocks */}
            <div className="flex items-center gap-0.5 bg-slate-100/80 dark:bg-[#16191f] p-0.5 rounded-lg border border-slate-200 dark:border-slate-700/80">
              <Tooltip content="Bullet List">
                <button onClick={() => editor.chain().focus().toggleBulletList().run()} className={toolBtnClass(editor.isActive('bulletList'))}>
                  <List size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Ordered List">
                <button onClick={() => editor.chain().focus().toggleOrderedList().run()} className={toolBtnClass(editor.isActive('orderedList'))}>
                  <ListOrdered size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Task List">
                <button onClick={() => editor.chain().focus().toggleTaskList().run()} className={toolBtnClass(editor.isActive('taskList'))}>
                  <CheckSquare size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Blockquote">
                <button onClick={() => editor.chain().focus().toggleBlockquote().run()} className={toolBtnClass(editor.isActive('blockquote'))}>
                  <Quote size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Code Block">
                <button onClick={() => editor.chain().focus().toggleCodeBlock().run()} className={toolBtnClass(editor.isActive('codeBlock'))}>
                  <Code size={15} />
                </button>
              </Tooltip>
            </div>

            {/* Group 3: Indentation */}
            <div className="flex items-center gap-0.5 bg-slate-100/80 dark:bg-[#16191f] p-0.5 rounded-lg border border-slate-200 dark:border-slate-700/80">
              <Tooltip content="Outdent">
                <button
                  onClick={() => {
                    if (editor.isActive('listItem')) editor.chain().focus().liftListItem('listItem').run();
                    else editor.chain().focus().outdent().run();
                  }}
                  className={toolBtnClass(false)}
                >
                  <OutdentIcon size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Indent">
                <button
                  onClick={() => {
                    if (editor.isActive('listItem')) editor.chain().focus().sinkListItem('listItem').run();
                    else editor.chain().focus().indent().run();
                  }}
                  className={toolBtnClass(false)}
                >
                  <IndentIcon size={15} />
                </button>
              </Tooltip>
            </div>

            {/* Group 4: Color, Table, Image, AI, Raw MD */}
            <div className="flex items-center gap-0.5 bg-slate-100/80 dark:bg-[#16191f] p-0.5 rounded-lg border border-slate-200 dark:border-slate-700/80">
              <div className="relative group">
                <Tooltip content="Text Color">
                  <button className={toolBtnClass(false)}>
                    <Palette size={15} />
                  </button>
                </Tooltip>
                <div className="absolute top-full left-0 pt-1 hidden group-hover:block z-30">
                  <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl rounded-xl p-2 flex gap-1.5 w-max">
                    {TEXT_COLORS.map((color) => (
                      <button
                        key={color}
                        onClick={() => {
                          if (color === '#000000') editor.chain().focus().unsetColor().run();
                          else editor.chain().focus().setColor(color).run();
                        }}
                        className={cn(
                          'w-5 h-5 rounded-full border border-slate-300 dark:border-slate-600 hover:scale-110 transition-transform',
                          (color === '#000000'
                            ? !editor.getAttributes('textStyle').color
                            : editor.isActive('textStyle', { color })) &&
                            'ring-2 ring-sky-400 ring-offset-1 dark:ring-offset-slate-800'
                        )}
                        style={{ backgroundColor: color }}
                        title={color === '#000000' ? 'Default' : color}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="relative group">
                <Tooltip content="Insert Table (3x3 with Header)">
                  <button
                    onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
                    className={toolBtnClass(editor.isActive('table'))}
                  >
                    <TableIcon size={15} />
                  </button>
                </Tooltip>
                {editor.isActive('table') && (
                  <div className="absolute top-full left-0 pt-1 hidden group-hover:block z-30 w-44">
                    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl rounded-xl p-1.5 flex flex-col gap-0.5 text-xs">
                      <button onClick={() => editor.chain().focus().addColumnBefore().run()} className="text-left px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200">Add Column Before</button>
                      <button onClick={() => editor.chain().focus().addColumnAfter().run()} className="text-left px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200">Add Column After</button>
                      <button onClick={() => editor.chain().focus().deleteColumn().run()} className="text-left px-2 py-1 hover:bg-red-50 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 rounded">Delete Column</button>
                      <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
                      <button onClick={() => editor.chain().focus().addRowBefore().run()} className="text-left px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200">Add Row Before</button>
                      <button onClick={() => editor.chain().focus().addRowAfter().run()} className="text-left px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200">Add Row After</button>
                      <button onClick={() => editor.chain().focus().deleteRow().run()} className="text-left px-2 py-1 hover:bg-red-50 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 rounded">Delete Row</button>
                      <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
                      <button onClick={() => editor.chain().focus().deleteTable().run()} className="text-left px-2 py-1 hover:bg-red-50 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 rounded">Delete Table</button>
                    </div>
                  </div>
                )}
              </div>

              <input
                type="file"
                accept="image/*"
                className="hidden"
                ref={fileInputRef}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImageUpload(file);
                  e.target.value = '';
                }}
              />
              <Tooltip content="Upload Image">
                <button onClick={() => fileInputRef.current?.click()} className={toolBtnClass(false)}>
                  <ImageIcon size={15} />
                </button>
              </Tooltip>

              <input
                type="file"
                accept=".pdf,.stl,.3dm"
                multiple
                className="hidden"
                ref={attachmentInputRef}
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    handleDroppedFilesRef.current(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
              <Tooltip content="Attach PDF, STL, or 3DM (Copies to Vault)">
                <button onClick={() => attachmentInputRef.current?.click()} className={toolBtnClass(false)}>
                  <Paperclip size={15} />
                </button>
              </Tooltip>

              <Tooltip content="Insert Local File / Folder Link (No Embed)">
                <button onClick={handleInsertLocalFileLink} className={toolBtnClass(false)}>
                  <HardDrive size={15} />
                </button>
              </Tooltip>

              <Tooltip content="Correct Grammar (Select text first)">
                <button onClick={handleCorrectText} disabled={isCorrectingText} className={toolBtnClass(false)}>
                  {isCorrectingText ? <Loader2 size={15} className="animate-spin" /> : <Wand2 size={15} />}
                </button>
              </Tooltip>

              <Tooltip content={isRawMode ? 'Switch to Rich Editor' : 'View / Edit Raw Markdown'}>
                <button onClick={handleToggleRawMode} className={toolBtnClass(isRawMode)}>
                  <FileCode2 size={15} />
                </button>
              </Tooltip>
            </div>

            {pendingOCR && (
              <div className="flex items-center gap-1 bg-sky-500/15 px-1.5 py-0.5 rounded-lg border border-sky-500/40">
                <button
                  onClick={runOCR}
                  disabled={isProcessingImage}
                  className="px-2 py-1 rounded bg-sky-500 hover:bg-sky-600 text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {isProcessingImage ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                  Extract Text
                </button>
                <button onClick={() => setPendingOCR(null)} className="px-1 text-sky-400 hover:text-sky-300">
                  &times;
                </button>
              </div>
            )}
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* MAIN FLOATING EDITOR CARD */}
      <div
        className={cn(
          'print-editor-card flex-1 min-h-0 flex flex-col border border-slate-300 dark:border-slate-700 overflow-hidden transition-colors duration-300 bg-white dark:bg-[#07080a] min-w-0',
          isMobile ? 'rounded-none border-none' : 'rounded-xl shadow-md'
        )}
      >
        {/* Archived Banner (only shown if note is archived) */}
        {note.isTrashed && (
          <div className="px-4 py-2 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs text-slate-600 dark:text-slate-300 font-medium flex items-center gap-1.5">
              <Archive size={13} />
              Archived note (read-only)
            </span>
            <div className="flex items-center gap-1.5">
              {onRestore && (
                <button
                  onClick={onRestore}
                  className="px-2.5 py-1 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-600 hover:opacity-90 flex items-center gap-1"
                >
                  <RefreshCw size={11} />
                  Restore
                </button>
              )}
              <button
                onClick={onDelete}
                className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white text-[11px] font-medium rounded"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        )}

        {/* Unified Note Title + Inline Tags + Essential Actions Row */}
        <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap relative">
            {showIconPicker && (
              <div className="absolute top-full left-0 mt-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-xl p-3 z-30 w-64">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Choose an icon
                  </span>
                  {note.icon && (
                    <button
                      onClick={() => {
                        onChange({ icon: undefined, updatedAt: Date.now() });
                        setShowIconPicker(false);
                      }}
                      className="text-xs text-red-500 hover:text-red-400"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {ICON_LIST.map((iconName) => (
                    <button
                      key={iconName}
                      onClick={() => {
                        onChange({ icon: iconName, updatedAt: Date.now() });
                        setShowIconPicker(false);
                      }}
                      className="hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg p-2 transition-colors flex items-center justify-center text-slate-600 dark:text-slate-200"
                    >
                      <NoteIcon name={iconName} size={18} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 flex-1 min-w-[180px]">
              {isMobile && onBack && (
                <button
                  onClick={onBack}
                  className="p-1.5 -ml-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  <ChevronLeft size={22} />
                </button>
              )}
              {isSecondaryPane ? (
                <select
                  value={note.id}
                  onChange={(e) => onSelectNote?.(e.target.value)}
                  className="bg-transparent text-base font-semibold text-slate-900 dark:text-white focus:outline-none truncate max-w-[260px] cursor-pointer"
                >
                  {notes
                    .filter((n) => !n.isTrashed)
                    .map((n) => (
                      <option key={n.id} value={n.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                        {n.title || 'Untitled Note'}
                      </option>
                    ))}
                </select>
              ) : (
                <>
                  <button
                    onClick={() => !note.isTrashed && setShowIconPicker(!showIconPicker)}
                    className="hover:scale-110 transition-transform focus:outline-none shrink-0 text-sky-500 dark:text-sky-400"
                    style={{ color: !isDefaultColor && coloredHeader ? note.color : undefined }}
                    title="Change Note Icon"
                  >
                    {note.icon ? <NoteIcon name={note.icon} size={20} /> : <Smile size={18} className="opacity-50" />}
                  </button>
                  <textarea
                    ref={titleRef}
                    value={note.title}
                    onChange={(e) => {
                      onChange({ title: e.target.value, updatedAt: Date.now() });
                      e.target.style.height = 'auto';
                      e.target.style.height = e.target.scrollHeight + 'px';
                    }}
                    onFocus={(e) => {
                      e.target.style.height = 'auto';
                      e.target.style.height = e.target.scrollHeight + 'px';
                    }}
                    placeholder="Untitled Note"
                    disabled={note.isTrashed}
                    rows={1}
                    className="text-lg font-semibold w-full outline-none placeholder:text-slate-400 dark:placeholder:text-slate-600 bg-transparent disabled:opacity-70 resize-none overflow-hidden py-0.5 text-slate-900 dark:text-white"
                    style={{ color: !isDefaultColor && coloredHeader ? note.color : undefined }}
                  />
                </>
              )}
            </div>

            {/* Inline Tags + Compact Essential Actions (Aa, Pin, Color, ···) */}
            <div className="no-print flex items-center gap-1 flex-wrap shrink-0">
              {!note.isTrashed && (
                <div className="flex items-center gap-1 flex-wrap mr-1">
                  {note.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium"
                    >
                      #{tag}
                      <button
                        onClick={() => handleRemoveTag(tag)}
                        className="hover:text-red-500 dark:hover:text-red-400 focus:outline-none ml-0.5"
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                  <div className="relative inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-300/70 dark:border-slate-700 focus-within:border-sky-400 bg-white/60 dark:bg-[#0b0d11] transition-colors">
                    <TagIcon size={10} className="text-slate-400" />
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={handleAddTag}
                      onFocus={() => setShowTagSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowTagSuggestions(false), 200)}
                      placeholder="Add tag..."
                      className="outline-none bg-transparent text-[11px] w-16 text-slate-700 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    {showTagSuggestions &&
                      allTags.filter((t) => !note.tags.includes(t) && t.includes(tagInput.toLowerCase())).length > 0 && (
                        <div className="absolute top-full right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl rounded-lg p-1 z-30 flex flex-col max-h-32 overflow-y-auto min-w-[120px]">
                          {allTags
                            .filter((t) => !note.tags.includes(t) && t.includes(tagInput.toLowerCase()))
                            .map((tag) => (
                              <button
                                key={tag}
                                onClick={() => {
                                  onChange({ tags: [...note.tags, tag], updatedAt: Date.now() });
                                  setTagInput('');
                                  setShowTagSuggestions(false);
                                }}
                                className="text-left px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200"
                              >
                                #{tag}
                              </button>
                            ))}
                        </div>
                      )}
                  </div>
                </div>
              )}

              {!note.isTrashed && !isRawMode && (
                <Tooltip content={showToolbar ? 'Hide Formatting Bar' : 'Show Formatting Bar'} position="bottom">
                  <button
                    onClick={toggleToolbar}
                    className={cn(
                      'p-1.5 rounded-lg transition-colors',
                      showToolbar
                        ? 'text-sky-400 bg-sky-500/15'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
                    )}
                  >
                    <ALargeSmall size={15} />
                  </button>
                </Tooltip>
              )}

              {!isRawMode && (
                <div className="relative" ref={paperMenuRef}>
                  <Tooltip content="Paper & Lined Stationery" position="bottom">
                    <button
                      type="button"
                      onClick={() => setShowPaperMenu((v) => !v)}
                      className={cn(
                        'p-1.5 rounded-lg transition-colors',
                        paperMode !== 'default'
                          ? 'text-sky-400 bg-sky-500/15'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
                      )}
                    >
                      <NotebookPen size={15} />
                    </button>
                  </Tooltip>
                  <AnimatePresence>
                    {showPaperMenu && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: -4 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -4 }}
                        transition={{ duration: 0.13, ease: 'easeOut' }}
                        className="absolute top-full right-0 mt-1.5 w-48 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-xl p-1.5 z-40 text-xs flex flex-col gap-0.5 origin-top-right"
                      >
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Page Background
                        </div>
                        {(
                          [
                            { id: 'default', label: 'Theme Default', swatch: 'bg-slate-900 border-slate-600' },
                            { id: 'white', label: 'White Paper', swatch: 'bg-white border-slate-300' },
                            { id: 'lined-white', label: 'Lined Notebook', swatch: 'bg-[#fffef9] border-blue-400' },
                            { id: 'lined-dark', label: 'Dark Lined', swatch: 'bg-[#0b0e14] border-slate-500' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSelectPaperMode(opt.id)}
                            className={cn(
                              'w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 transition-colors',
                              paperMode === opt.id
                                ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 font-medium'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                            )}
                          >
                            <span className="flex items-center gap-2">
                              <span className={cn('w-3.5 h-3.5 rounded border shrink-0', opt.swatch)} />
                              {opt.label}
                            </span>
                            {paperMode === opt.id && <Check size={12} className="text-sky-400 shrink-0" />}
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              <Tooltip content={note.isPinned ? 'Unpin Note' : 'Pin Note'} position="bottom">
                <motion.button
                  whileTap={{ scale: 0.84 }}
                  animate={note.isPinned ? { rotate: [0, -18, 0] } : { rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                  onClick={() => onChange({ isPinned: !note.isPinned, updatedAt: Date.now() })}
                  disabled={note.isTrashed}
                  className={cn(
                    'p-1.5 rounded-lg transition-colors',
                    note.isPinned
                      ? 'text-sky-400 bg-sky-500/15'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
                  )}
                >
                  <Pin size={15} className={note.isPinned ? 'fill-current' : ''} />
                </motion.button>
              </Tooltip>

              <div className="relative group">
                <Tooltip content="Note Color" position="bottom">
                  <button className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-slate-500 dark:text-slate-400">
                    <Circle
                      size={15}
                      fill={!isDefaultColor ? note.color : 'transparent'}
                      className={isDefaultColor ? 'text-slate-400 dark:text-slate-400' : 'text-transparent'}
                    />
                  </button>
                </Tooltip>
                <div className="absolute top-full right-0 pt-1 hidden group-hover:block z-30">
                  <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl rounded-xl p-2 flex flex-wrap gap-1.5 w-40">
                    {NOTE_COLORS.map((color) => (
                      <button
                        key={color}
                        onClick={() => onChange({ color, updatedAt: Date.now() })}
                        className={`w-5 h-5 rounded-full border hover:scale-110 transition-transform ${
                          color === 'default'
                            ? 'bg-white dark:bg-slate-700 border-slate-300 dark:border-slate-600'
                            : 'border-transparent'
                        }`}
                        style={{ backgroundColor: color !== 'default' ? color : undefined }}
                        title={color === 'default' ? 'Default' : color}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {isSecondaryPane && onCloseSplitPane ? (
                <Tooltip content="Close Split Pane" position="bottom">
                  <button
                    onClick={onCloseSplitPane}
                    className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X size={15} />
                  </button>
                </Tooltip>
              ) : (
                <div className="relative" ref={moreMenuRef}>
                  <Tooltip content="More Options" position="bottom">
                    <button
                      onClick={() => setShowMoreMenu(!showMoreMenu)}
                      className={cn(
                        'p-1.5 rounded-lg transition-colors',
                        showMoreMenu
                          ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
                      )}
                    >
                      <MoreHorizontal size={15} />
                    </button>
                  </Tooltip>

                  <AnimatePresence>
                  {showMoreMenu && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: -4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -4 }}
                      transition={{ duration: 0.13, ease: 'easeOut' }}
                      className="absolute top-full right-0 mt-1.5 w-48 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-xl p-1 z-40 text-xs flex flex-col gap-0.5 origin-top-right"
                    >
                      {!isMobile && onToggleSplitPane && (
                        <button
                          onClick={() => {
                            onToggleSplitPane();
                            setShowMoreMenu(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                        >
                          <Columns2 size={13} className="text-slate-400" />
                          {isSplitActive ? 'Close Split Pane' : 'Split Pane'}
                        </button>
                      )}
                      {headings.length > 0 && !isRawMode && (
                        <button
                          onClick={() => {
                            setShowOutline(!showOutline);
                            setShowMoreMenu(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                        >
                          <ListTree size={13} className="text-slate-400" />
                          {showOutline ? 'Hide Outline' : 'Document Outline'}
                        </button>
                      )}
                      <button
                        onClick={() => {
                          handleToggleRawMode();
                          setShowMoreMenu(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                      >
                        <FileCode2 size={13} className="text-slate-400" />
                        {isRawMode ? 'Rich Editor' : 'Raw Markdown'}
                      </button>
                      <button
                        onClick={() => {
                          handleInsertLocalFileLink();
                          setShowMoreMenu(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                      >
                        <HardDrive size={13} className="text-amber-400" />
                        Link Local File / Folder
                      </button>
                      <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
                      <button
                        onClick={() => {
                          handleExportMarkdown();
                          setShowMoreMenu(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                      >
                        <FileDown size={13} className="text-slate-400" />
                        Download .md
                      </button>
                      <button
                        onClick={() => {
                          handleExportExcel();
                          setShowMoreMenu(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                      >
                        <FileSpreadsheet size={13} className="text-slate-400" />
                        Export Tables (.xlsx)
                      </button>
                      <button
                        onClick={() => {
                          setShowMoreMenu(false);
                          setTimeout(() => window.print(), 50);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                      >
                        <Printer size={13} className="text-slate-400" />
                        Print / Save PDF
                      </button>
                      <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
                      <button
                        onClick={() => {
                          onDelete();
                          setShowMoreMenu(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center gap-2"
                      >
                        <Archive size={13} />
                        {note.isTrashed ? 'Delete Permanently' : 'Archive Note'}
                      </button>
                    </motion.div>
                  )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Contextual Table Controls & Math Toolbar (auto-appears when cursor is inside a table) */}
        <TableToolbar
          editor={editor}
          visible={isInTable && !note.isTrashed && !isRawMode}
          onNotify={onNotify}
        />

        {/* High-Contrast Writing Surface */}
        <div
          className={cn(
            'print-editor-body flex-1 overflow-y-auto px-5 py-5 md:px-7 md:py-6 bg-white dark:bg-[#07080a] relative min-w-0 max-w-full transition-colors duration-200',
            !isRawMode && (paperMode === 'white' || paperMode === 'lined-white') && 'editor-paper-light',
            !isRawMode && (paperMode === 'lined-white' || paperMode === 'lined-dark') && 'editor-lined',
            !isRawMode && paperMode === 'lined-dark' && 'editor-lined-dark'
          )}
          style={
            !isRawMode && (paperMode === 'lined-white' || paperMode === 'lined-dark')
              ? ({
                  '--nb-lh': editorFontSize === 'sm' ? '28px' : editorFontSize === 'lg' ? '36px' : '32px',
                } as React.CSSProperties)
              : undefined
          }
          ref={contentRef}
          onDragEnter={(e) => {
            if (note.isTrashed || isRawMode) return;
            if (Array.from(e.dataTransfer.types).includes('Files')) {
              e.preventDefault();
              dragDepthRef.current += 1;
              setIsDraggingImage(true);
            }
          }}
          onDragOver={(e) => {
            if (note.isTrashed || isRawMode) return;
            if (Array.from(e.dataTransfer.types).includes('Files')) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }
          }}
          onDragLeave={(e) => {
            if (note.isTrashed || isRawMode) return;
            if (Array.from(e.dataTransfer.types).includes('Files')) {
              dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
              if (dragDepthRef.current === 0) setIsDraggingImage(false);
            }
          }}
          onDrop={(e) => {
            if (note.isTrashed || isRawMode) return;
            const files = e.dataTransfer?.files;
            if (
              files &&
              files.length > 0 &&
              Array.from(files).some((f) => f.type.startsWith('image/') || /\.(pdf|stl|3dm)$/i.test(f.name))
            ) {
              e.preventDefault();
              dragDepthRef.current = 0;
              setIsDraggingImage(false);
              handleDroppedFilesRef.current(files);
            }
          }}
          onMouseMove={(e) => {
            if (isRawMode || !contentRef.current) return;
            const pre = (e.target as HTMLElement)?.closest('pre');
            if (pre && contentRef.current.contains(pre)) {
              const containerRect = contentRef.current.getBoundingClientRect();
              const preRect = pre.getBoundingClientRect();
              const top = preRect.top - containerRect.top + contentRef.current.scrollTop + 8;
              const right = containerRect.right - preRect.right + 8;
              setHoveredCodePre({ top, right, text: pre.innerText || pre.textContent || '' });
            } else if (!(e.target as HTMLElement)?.closest('[data-code-copy-btn]')) {
              if (hoveredCodePre) setHoveredCodePre(null);
            }
          }}
          onMouseLeave={() => setHoveredCodePre(null)}
          onContextMenu={(e) => {
            if (note.isTrashed || isRawMode) return;
            e.preventDefault();
            setContextMenuPos({ x: e.clientX, y: e.clientY });
          }}
        >
          {hoveredCodePre && !isRawMode && (
            <button
              type="button"
              data-code-copy-btn="true"
              onClick={() => {
                navigator.clipboard?.writeText(hoveredCodePre.text);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 1500);
              }}
              style={{ top: hoveredCodePre.top, right: hoveredCodePre.right }}
              className="absolute z-20 px-2 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-600 text-[10px] font-medium text-slate-100 flex items-center gap-1 shadow transition-colors"
              title="Copy code block"
            >
              {copiedCode ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
              {copiedCode ? 'Copied' : 'Copy'}
            </button>
          )}
          <SelectionBubbleBar
            editor={editor}
            position={selectionBar}
            visible={!isRawMode && !note.isTrashed}
          />
          {wikiSuggest && wikiMatches.length > 0 && !isRawMode && (
            <div
              style={{ top: wikiSuggest.top, left: wikiSuggest.left }}
              className="absolute z-40 w-56 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl shadow-2xl p-1 flex flex-col max-h-48 overflow-y-auto"
            >
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Link Note
              </div>
              {wikiMatches.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertWikilinkSuggestion(m.title);
                  }}
                  className={cn(
                    'text-left px-2 py-1.5 rounded-lg text-xs truncate transition-colors',
                    idx === wikiSuggest.selectedIdx
                      ? 'bg-sky-500/20 text-sky-900 dark:text-white font-medium'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                  )}
                >
                  {m.title}
                </button>
              ))}
            </div>
          )}

          {showOutline && headings.length > 0 && !isRawMode && (
            <div className="mb-4 p-3 rounded-lg bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                <ListTree size={11} />
                Outline
              </div>
              <div className="space-y-1">
                {headings.map((h) => (
                  <button
                    key={h.index}
                    type="button"
                    onClick={() => {
                      const domHeadings = contentRef.current?.querySelectorAll('.ProseMirror h1, .ProseMirror h2, .ProseMirror h3');
                      domHeadings?.[h.index]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    style={{ paddingLeft: `${(h.level - 1) * 12}px` }}
                    className="block w-full text-left text-xs text-slate-600 dark:text-slate-300 hover:text-sky-500 dark:hover:text-sky-400 truncate transition-colors"
                  >
                    {h.text}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isDraggingImage && (
            <div className="absolute inset-3 z-30 rounded-xl border-2 border-dashed border-sky-400 bg-sky-500/10 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 pointer-events-none">
              <ImageIcon size={32} className="text-sky-400" />
              <span className="text-sm font-semibold text-sky-300">Drop images, PDF, STL, or 3DM files</span>
            </div>
          )}
          {isProcessingImage && (
            <div className="absolute top-4 right-6 z-10 bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-2 shadow-sm animate-pulse">
              <Loader2 size={14} className="animate-spin" />
              Extracting text...
            </div>
          )}

          {isRawMode ? (
            <div className="h-full flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Raw Obsidian Markdown (with YAML Frontmatter)</span>
                <button
                  onClick={handleToggleRawMode}
                  className="px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-white font-medium text-xs transition-colors"
                >
                  Apply &amp; Return to Rich Editor
                </button>
              </div>
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                disabled={note.isTrashed}
                spellCheck={false}
                className="flex-1 w-full min-h-[420px] p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0c0e12] font-mono text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-400 resize-none"
              />
            </div>
          ) : (
            <div
              className={cn(
                'min-h-full w-full overflow-x-hidden break-words',
                editorWidth === 'prose' ? 'max-w-3xl mx-auto' : 'max-w-full',
                editorFont === 'serif' ? 'font-serif' : editorFont === 'mono' ? 'font-mono' : 'font-sans',
                editorFontSize === 'sm' ? 'text-sm' : editorFontSize === 'lg' ? 'text-lg' : 'text-base'
              )}
            >
              <EditorContent editor={editor} className="w-full max-w-full overflow-wrap-anywhere break-words" />
            </div>
          )}
        </div>

        {/* Linked Mentions (Backlinks) & Word Count Footer */}
        <div className="no-print border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 px-4 py-1.5 shrink-0 flex flex-col gap-1.5">
          {backlinks.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowBacklinks(!showBacklinks)}
                className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              >
                <Link2 size={12} className="text-violet-400" />
                <span>Linked Mentions ({backlinks.length})</span>
                <ChevronDown
                  size={12}
                  className={cn('transition-transform', !showBacklinks && '-rotate-90')}
                />
              </button>
              {showBacklinks && (
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {backlinks.map((bl) => (
                    <button
                      key={bl.id}
                      type="button"
                      onClick={() => onSelectNote?.(bl.id)}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-[#16191f] border border-slate-200 dark:border-slate-700 hover:border-violet-400 text-[11px] font-medium text-violet-600 dark:text-violet-300 transition-colors"
                    >
                      {bl.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="flex items-center justify-between gap-3 text-[10px] text-slate-400 dark:text-slate-500">
            <div className="flex items-center gap-1 min-w-0">
              <Folder size={10} className="shrink-0 opacity-75" />
              <select
                value={note.folder}
                disabled={note.isTrashed}
                onChange={async (e) => {
                  const val = e.target.value;
                  if (val === '__NEW_FOLDER__') {
                    const folderName = window.prompt('New folder name (e.g. Projects or Projects/2026):');
                    if (folderName && folderName.trim() && onCreateFolder) {
                      const created = await onCreateFolder(folderName.trim());
                      if (created) {
                        onChange({ folder: created, updatedAt: Date.now() });
                      }
                    }
                    return;
                  }
                  onChange({ folder: val, updatedAt: Date.now() });
                }}
                className="bg-transparent hover:text-slate-700 dark:hover:text-slate-200 focus:outline-none cursor-pointer truncate max-w-[150px]"
                title="Move note to vault folder"
              >
                <option value="" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                  Vault Root
                </option>
                {folders.map((f) => (
                  <option key={f} value={f} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                    {f}
                  </option>
                ))}
                {onCreateFolder && (
                  <option value="__NEW_FOLDER__" className="bg-white dark:bg-slate-900 text-sky-500 font-medium">
                    + New Folder...
                  </option>
                )}
              </select>
            </div>
            <div className="flex items-center gap-3 font-mono shrink-0">
              <span>{stats.words} {stats.words === 1 ? 'word' : 'words'}</span>
              <span>{stats.chars} chars</span>
              <span>~{stats.readMin} min read</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
