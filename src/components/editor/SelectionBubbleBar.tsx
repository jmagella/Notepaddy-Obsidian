import type { Editor } from '@tiptap/react';
import { Bold, Italic, Heading2, List, Quote, Code, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../utils';

interface SelectionBubbleBarProps {
  editor: Editor | null;
  position: { top: number; left: number } | null;
  visible: boolean;
}

export function SelectionBubbleBar({ editor, position, visible }: SelectionBubbleBarProps) {
  return (
    <AnimatePresence>
      {visible && position && editor && (
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 4 }}
          transition={{ type: 'spring', stiffness: 520, damping: 32 }}
          style={{ top: position.top, left: position.left }}
          onMouseDown={(e) => e.preventDefault()}
          className="no-print absolute z-40 -translate-x-1/2 -translate-y-full -mt-2 flex items-center gap-0.5 bg-slate-900/95 border border-slate-700 rounded-xl px-1.5 py-1 shadow-2xl"
        >
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={cn(
              'p-1.5 rounded-lg transition-colors',
              editor.isActive('bold')
                ? 'bg-sky-500/25 text-sky-300'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            )}
            title="Bold"
          >
            <Bold size={13} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={cn(
              'p-1.5 rounded-lg transition-colors',
              editor.isActive('italic')
                ? 'bg-sky-500/25 text-sky-300'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            )}
            title="Italic"
          >
            <Italic size={13} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={cn(
              'p-1.5 rounded-lg transition-colors',
              editor.isActive('heading', { level: 2 })
                ? 'bg-sky-500/25 text-sky-300'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            )}
            title="Heading 2"
          >
            <Heading2 size={13} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={cn(
              'p-1.5 rounded-lg transition-colors',
              editor.isActive('bulletList')
                ? 'bg-sky-500/25 text-sky-300'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            )}
            title="Bullet List"
          >
            <List size={13} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={cn(
              'p-1.5 rounded-lg transition-colors',
              editor.isActive('blockquote')
                ? 'bg-sky-500/25 text-sky-300'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            )}
            title="Quote"
          >
            <Quote size={13} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            className={cn(
              'p-1.5 rounded-lg transition-colors',
              editor.isActive('codeBlock')
                ? 'bg-sky-500/25 text-sky-300'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            )}
            title="Code Block"
          >
            <Code size={13} />
          </button>
          <div className="w-px h-3.5 bg-slate-700 mx-0.5" />
          <button
            type="button"
            onClick={() => editor.chain().focus().unsetAllMarks().setParagraph().run()}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            title="Clear Formatting"
          >
            <Trash2 size={12} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
