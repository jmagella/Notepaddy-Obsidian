import { Editor } from '@tiptap/react';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Highlighter,
  Type,
  List,
  ListOrdered,
  Quote,
  Heading1,
  Heading2,
  Trash2,
  Copy,
  Scissors,
  ClipboardPaste,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { cn } from '../utils';
import { runTableMath } from '../utils/tableMath';

interface EditorContextMenuProps {
  editor: Editor;
  x: number;
  y: number;
  onClose: () => void;
}

const COLORS = ['#000000', '#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6', '#22D3EE'];

export function EditorContextMenu({ editor, x, y, onClose }: EditorContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const inTable = editor.isActive('table');

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleScroll = () => onClose();
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [onClose]);

  const menuHeight = inTable ? 255 : 155;
  const adjustedX = Math.min(x, window.innerWidth - 216);
  const adjustedY = Math.min(y, window.innerHeight - menuHeight);

  const handleCopy = () => {
    const { from, to, empty } = editor.state.selection;
    if (empty) return;
    const text = editor.state.doc.textBetween(from, to, '\n');
    navigator.clipboard?.writeText(text).catch(() => {});
  };

  const handleCut = () => {
    const { from, to, empty } = editor.state.selection;
    if (empty) return;
    const text = editor.state.doc.textBetween(from, to, '\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    editor.chain().focus().deleteSelection().run();
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard?.readText();
      if (text) {
        editor.chain().focus().insertContent(text).run();
      }
    } catch {
      // Browser clipboard read permission fallback
      editor.chain().focus().run();
    }
  };

  const iconBtn = (active: boolean) =>
    cn(
      'p-1.5 rounded-md transition-colors flex items-center justify-center',
      active
        ? 'bg-sky-500/20 text-sky-500 dark:text-sky-300'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
    );

  return (
    <motion.div
      ref={menuRef}
      initial={{ opacity: 0, scale: 0.94, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.12, ease: 'easeOut' }}
      className="fixed z-[100] w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-xl p-1.5 space-y-1 text-xs"
      style={{ left: adjustedX, top: adjustedY }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Row 1: Cut / Copy / Paste */}
      <div className="grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => {
            handleCut();
            onClose();
          }}
          className="flex items-center justify-center gap-1 py-1 px-1.5 rounded-md text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title="Cut (Ctrl+X)"
        >
          <Scissors size={12} className="text-slate-400" />
          Cut
        </button>
        <button
          type="button"
          onClick={() => {
            handleCopy();
            onClose();
          }}
          className="flex items-center justify-center gap-1 py-1 px-1.5 rounded-md text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title="Copy (Ctrl+C)"
        >
          <Copy size={12} className="text-slate-400" />
          Copy
        </button>
        <button
          type="button"
          onClick={async () => {
            await handlePaste();
            onClose();
          }}
          className="flex items-center justify-center gap-1 py-1 px-1.5 rounded-md text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title="Paste (Ctrl+V)"
        >
          <ClipboardPaste size={12} className="text-sky-400" />
          Paste
        </button>
      </div>

      <div className="h-px bg-slate-200 dark:bg-slate-800" />

      {/* Row 2: Inline Formatting Icons */}
      <div className="grid grid-cols-6 gap-0.5">
        <button type="button" onClick={() => { editor.chain().focus().toggleBold().run(); onClose(); }} className={iconBtn(editor.isActive('bold'))} title="Bold">
          <Bold size={13} />
        </button>
        <button type="button" onClick={() => { editor.chain().focus().toggleItalic().run(); onClose(); }} className={iconBtn(editor.isActive('italic'))} title="Italic">
          <Italic size={13} />
        </button>
        <button type="button" onClick={() => { editor.chain().focus().toggleUnderline().run(); onClose(); }} className={iconBtn(editor.isActive('underline'))} title="Underline">
          <UnderlineIcon size={13} />
        </button>
        <button type="button" onClick={() => { editor.chain().focus().toggleStrike().run(); onClose(); }} className={iconBtn(editor.isActive('strike'))} title="Strikethrough">
          <Strikethrough size={13} />
        </button>
        <button type="button" onClick={() => { editor.chain().focus().toggleHighlight().run(); onClose(); }} className={iconBtn(editor.isActive('highlight'))} title="Highlight">
          <Highlighter size={13} />
        </button>
        <button type="button" onClick={() => { editor.chain().focus().unsetAllMarks().setParagraph().run(); onClose(); }} className={iconBtn(false)} title="Clear Formatting">
          <Trash2 size={13} className="text-red-400" />
        </button>
      </div>

      {/* Row 3: Block Types */}
      <div className="grid grid-cols-6 gap-0.5">
        <button type="button" onClick={() => { editor.chain().focus().setParagraph().run(); onClose(); }} className={iconBtn(editor.isActive('paragraph'))} title="Normal Text">
          <Type size={13} />
        </button>
        <button type="button" onClick={() => { editor.chain().focus().toggleHeading({ level: 1 }).run(); onClose(); }} className={iconBtn(editor.isActive('heading', { level: 1 }))} title="Heading 1">
          <Heading1 size={13} />
        </button>
        <button type="button" onClick={() => { editor.chain().focus().toggleHeading({ level: 2 }).run(); onClose(); }} className={iconBtn(editor.isActive('heading', { level: 2 }))} title="Heading 2">
          <Heading2 size={13} />
        </button>
        <button type="button" onClick={() => { editor.chain().focus().toggleBulletList().run(); onClose(); }} className={iconBtn(editor.isActive('bulletList'))} title="Bullet List">
          <List size={13} />
        </button>
        <button type="button" onClick={() => { editor.chain().focus().toggleOrderedList().run(); onClose(); }} className={iconBtn(editor.isActive('orderedList'))} title="Ordered List">
          <ListOrdered size={13} />
        </button>
        <button type="button" onClick={() => { editor.chain().focus().toggleBlockquote().run(); onClose(); }} className={iconBtn(editor.isActive('blockquote'))} title="Quote">
          <Quote size={13} />
        </button>
      </div>

      {/* Row 4: Compact Color Dots */}
      <div className="flex items-center justify-between px-1 py-0.5">
        {COLORS.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => {
              if (color === '#000000') editor.chain().focus().unsetColor().run();
              else editor.chain().focus().setColor(color).run();
              onClose();
            }}
            className={cn(
              'w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 transition-transform hover:scale-115',
              (color === '#000000'
                ? !editor.getAttributes('textStyle').color
                : editor.isActive('textStyle', { color })) &&
                'ring-2 ring-sky-400 ring-offset-1 dark:ring-offset-slate-900'
            )}
            style={{ backgroundColor: color }}
            title={color === '#000000' ? 'Default' : color}
          />
        ))}
      </div>

      {/* Contextual Table Quick Actions (only when inside a table) */}
      {inTable && (
        <>
          <div className="h-px bg-slate-200 dark:bg-slate-800" />
          <div className="grid grid-cols-2 gap-0.5 text-[11px]">
            <button type="button" onClick={() => { editor.chain().focus().addRowAfter().run(); onClose(); }} className="text-left px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">+ Row Below</button>
            <button type="button" onClick={() => { editor.chain().focus().addColumnAfter().run(); onClose(); }} className="text-left px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">+ Col Right</button>
            <button type="button" onClick={() => { editor.chain().focus().toggleHeaderRow().run(); onClose(); }} className="text-left px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">Header Row</button>
            <button type="button" onClick={() => { runTableMath(editor, 'sum'); onClose(); }} className="text-left px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-emerald-500 dark:text-emerald-400 font-medium">&Sigma; Col Sum</button>
            <button type="button" onClick={() => { editor.chain().focus().deleteRow().run(); onClose(); }} className="text-left px-2 py-1 rounded hover:bg-red-500/10 text-red-400">&minus; Del Row</button>
            <button type="button" onClick={() => { editor.chain().focus().deleteColumn().run(); onClose(); }} className="text-left px-2 py-1 rounded hover:bg-red-500/10 text-red-400">&minus; Del Col</button>
          </div>
        </>
      )}
    </motion.div>
  );
}
