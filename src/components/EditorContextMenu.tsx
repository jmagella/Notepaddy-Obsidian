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
  Indent as IndentIcon,
  Outdent as OutdentIcon,
  Trash2,
  Copy,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { cn } from '../utils';

interface EditorContextMenuProps {
  editor: Editor;
  x: number;
  y: number;
  onClose: () => void;
}

export function EditorContextMenu({ editor, x, y, onClose }: EditorContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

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

  const adjustedX = Math.min(x, window.innerWidth - 220);
  const adjustedY = Math.min(y, window.innerHeight - 400);

  const MenuItem = ({
    icon: Icon,
    label,
    onClick,
    isActive = false,
    shortcut,
  }: {
    icon: any;
    label: string;
    onClick: () => void;
    isActive?: boolean;
    shortcut?: string;
  }) => (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
        onClose();
      }}
      className={cn(
        'w-full flex items-center justify-between px-3 py-1.5 text-sm transition-colors',
        isActive
          ? 'bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
      )}
    >
      <div className="flex items-center gap-2">
        <Icon size={16} className={cn(isActive ? 'text-blue-500' : 'text-slate-400')} />
        <span>{label}</span>
      </div>
      {shortcut && <span className="text-[10px] text-slate-400 font-mono">{shortcut}</span>}
    </button>
  );

  const Divider = () => <div className="my-1 border-t border-slate-100 dark:border-slate-800" />;

  return (
    <div
      ref={menuRef}
      className="fixed z-[100] w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl rounded-xl py-1"
      style={{ left: adjustedX, top: adjustedY }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Formatting</div>

      <div className="px-3 py-2 flex items-center gap-1.5">
        {['#000000', '#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6', '#22D3EE'].map((color) => (
          <button
            key={color}
            onClick={(e) => {
              e.stopPropagation();
              if (color === '#000000') {
                editor.chain().focus().unsetColor().run();
              } else {
                editor.chain().focus().setColor(color).run();
              }
              onClose();
            }}
            className={cn(
              'w-5 h-5 rounded-full border border-slate-200 dark:border-slate-700 transition-transform hover:scale-110',
              (color === '#000000'
                ? !editor.getAttributes('textStyle').color
                : editor.isActive('textStyle', { color })) &&
                'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-900'
            )}
            style={{ backgroundColor: color }}
            title={color === '#000000' ? 'Default' : color}
          />
        ))}
      </div>

      <MenuItem
        icon={Bold}
        label="Bold"
        onClick={() => editor.chain().focus().toggleBold().run()}
        isActive={editor.isActive('bold')}
        shortcut="⌘B"
      />
      <MenuItem
        icon={Italic}
        label="Italic"
        onClick={() => editor.chain().focus().toggleItalic().run()}
        isActive={editor.isActive('italic')}
        shortcut="⌘I"
      />
      <MenuItem
        icon={UnderlineIcon}
        label="Underline"
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        isActive={editor.isActive('underline')}
        shortcut="⌘U"
      />
      <MenuItem
        icon={Strikethrough}
        label="Strike"
        onClick={() => editor.chain().focus().toggleStrike().run()}
        isActive={editor.isActive('strike')}
        shortcut="⌘⇧X"
      />
      <MenuItem
        icon={Highlighter}
        label="Highlight"
        onClick={() => editor.chain().focus().toggleHighlight().run()}
        isActive={editor.isActive('highlight')}
      />

      <Divider />
      <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Structure</div>

      <MenuItem
        icon={Type}
        label="Body Text"
        onClick={() => editor.chain().focus().setParagraph().run()}
        isActive={editor.isActive('paragraph')}
      />
      <MenuItem
        icon={Heading1}
        label="Heading 1"
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        isActive={editor.isActive('heading', { level: 1 })}
      />
      <MenuItem
        icon={Heading2}
        label="Heading 2"
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        isActive={editor.isActive('heading', { level: 2 })}
      />
      <MenuItem
        icon={List}
        label="Bullet List"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        isActive={editor.isActive('bulletList')}
      />
      <MenuItem
        icon={ListOrdered}
        label="Ordered List"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        isActive={editor.isActive('orderedList')}
      />
      <MenuItem
        icon={Quote}
        label="Quote"
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        isActive={editor.isActive('blockquote')}
      />
      <MenuItem
        icon={IndentIcon}
        label="Indent"
        onClick={() => editor.chain().focus().indent().run()}
        shortcut="Tab"
      />
      <MenuItem
        icon={OutdentIcon}
        label="Outdent"
        onClick={() => editor.chain().focus().outdent().run()}
        shortcut="⇧Tab"
      />

      <Divider />
      <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Actions</div>

      <MenuItem
        icon={Copy}
        label="Copy"
        onClick={() => {
          const { from, to } = editor.state.selection;
          const text = editor.state.doc.textBetween(from, to, '\n');
          navigator.clipboard.writeText(text);
        }}
      />
      <MenuItem
        icon={Trash2}
        label="Clear Format"
        onClick={() => editor.chain().focus().unsetAllMarks().setParagraph().run()}
      />
    </div>
  );
}
