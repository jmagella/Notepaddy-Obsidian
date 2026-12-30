import { useEffect, useMemo, useRef, useState } from 'react';
import { Note, VaultBase, VaultCanvas, VaultImage } from '../types';
import {
  Search,
  FileText,
  LayoutDashboard,
  Table,
  Image as ImageIcon,
  Plus,
  CalendarCheck,
  Network,
  Maximize2,
  Settings,
  FolderOpen,
  Columns2,
  Sparkles,
  CornerDownLeft,
} from 'lucide-react';
import { cn } from '../utils';
import { motion, AnimatePresence } from 'motion/react';

export interface QuickSwitcherCommand {
  id: string;
  label: string;
  hint?: string;
  icon: 'note' | 'canvas' | 'daily' | 'graph' | 'focus' | 'split' | 'vault' | 'settings';
  action: () => void;
}

interface QuickSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  notes: Note[];
  vaultCanvases: VaultCanvas[];
  vaultBases: VaultBase[];
  vaultImages: VaultImage[];
  commands: QuickSwitcherCommand[];
  onSelectNote: (id: string) => void;
  onSelectCanvas: (id: string) => void;
  onSelectBase: (id: string) => void;
  onSelectImage: (id: string) => void;
  onCreateNoteWithTitle: (title: string) => void;
}

type ResultItem =
  | { kind: 'note'; id: string; title: string; subtitle: string; score: number }
  | { kind: 'canvas'; id: string; title: string; subtitle: string; score: number }
  | { kind: 'base'; id: string; title: string; subtitle: string; score: number }
  | { kind: 'image'; id: string; title: string; subtitle: string; url: string; score: number }
  | { kind: 'command'; id: string; title: string; subtitle: string; icon: QuickSwitcherCommand['icon']; action: () => void; score: number }
  | { kind: 'create'; id: string; title: string; subtitle: string; score: number };

function matchScore(haystack: string, query: string): number {
  const h = haystack.toLowerCase();
  const q = query.toLowerCase();
  if (!q) return 1;
  if (h === q) return 100;
  if (h.startsWith(q)) return 80;
  const idx = h.indexOf(q);
  if (idx !== -1) return 60 - Math.min(idx, 30);
  // Simple fuzzy subsequence check
  let qi = 0;
  for (let i = 0; i < h.length && qi < q.length; i++) {
    if (h[i] === q[qi]) qi++;
  }
  return qi === q.length ? 25 : 0;
}

export function QuickSwitcherModal({
  isOpen,
  onClose,
  notes,
  vaultCanvases,
  vaultBases,
  vaultImages,
  commands,
  onSelectNote,
  onSelectCanvas,
  onSelectBase,
  onSelectImage,
  onCreateNoteWithTitle,
}: QuickSwitcherModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  const results = useMemo<ResultItem[]>(() => {
    const q = query.trim();
    const isCommandMode = q.startsWith('>');
    const cleanQ = isCommandMode ? q.slice(1).trim() : q;

    const items: ResultItem[] = [];

    if (!isCommandMode) {
      // Notes
      notes
        .filter((n) => !n.isTrashed)
        .forEach((n) => {
          const titleScore = matchScore(n.title || 'Untitled Note', cleanQ);
          const tagScore = n.tags.some((t) => t.toLowerCase().includes(cleanQ.toLowerCase())) ? 35 : 0;
          const folderScore = n.folder ? matchScore(n.folder, cleanQ) * 0.5 : 0;
          const score = cleanQ ? Math.max(titleScore, tagScore, folderScore) : 50;
          if (score > 0) {
            items.push({
              kind: 'note',
              id: n.id,
              title: n.title || 'Untitled Note',
              subtitle: n.folder ? `${n.folder}${n.tags.length ? ' · #' + n.tags.join(' #') : ''}` : n.tags.length ? '#' + n.tags.join(' #') : 'Note',
              score: score + (n.isPinned ? 5 : 0),
            });
          }
        });

      // Canvases
      vaultCanvases.forEach((c) => {
        const score = cleanQ ? matchScore(c.name, cleanQ) : 42;
        if (score > 0) {
          items.push({
            kind: 'canvas',
            id: c.id,
            title: c.name,
            subtitle: 'Obsidian Canvas',
            score,
          });
        }
      });

      // Bases
      vaultBases.forEach((b) => {
        const score = cleanQ ? matchScore(b.name, cleanQ) : 40;
        if (score > 0) {
          items.push({
            kind: 'base',
            id: b.id,
            title: b.name,
            subtitle: 'Obsidian Base',
            score,
          });
        }
      });

      // Images (only when searching so default list stays crisp)
      if (cleanQ.length >= 2) {
        vaultImages.forEach((img) => {
          const score = matchScore(img.name, cleanQ);
          if (score > 0) {
            items.push({
              kind: 'image',
              id: img.id,
              title: img.name,
              subtitle: `Image · ${img.ext}`,
              url: img.url,
              score: score - 5,
            });
          }
        });
      }
    }

    // Commands
    commands.forEach((cmd) => {
      const score = cleanQ ? matchScore(cmd.label, cleanQ) : isCommandMode ? 70 : 20;
      if (score > 0) {
        items.push({
          kind: 'command',
          id: cmd.id,
          title: cmd.label,
          subtitle: cmd.hint || 'Command',
          icon: cmd.icon,
          action: cmd.action,
          score: isCommandMode ? score + 20 : score,
        });
      }
    });

    items.sort((a, b) => b.score - a.score);
    const sliced = items.slice(0, 14);

    if (cleanQ && !isCommandMode) {
      const exactNote = notes.some((n) => !n.isTrashed && n.title.toLowerCase() === cleanQ.toLowerCase());
      if (!exactNote) {
        sliced.push({
          kind: 'create',
          id: '__create__',
          title: `Create note "${cleanQ}"`,
          subtitle: 'New Markdown note in Vault Root',
          score: 1,
        });
      }
    }

    return sliced;
  }, [query, notes, vaultCanvases, vaultBases, vaultImages, commands]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const executeItem = (item: ResultItem) => {
    onClose();
    if (item.kind === 'note') onSelectNote(item.id);
    else if (item.kind === 'canvas') onSelectCanvas(item.id);
    else if (item.kind === 'base') onSelectBase(item.id);
    else if (item.kind === 'image') onSelectImage(item.id);
    else if (item.kind === 'command') item.action();
    else if (item.kind === 'create') onCreateNoteWithTitle(query.trim());
  };

  const renderCommandIcon = (icon: QuickSwitcherCommand['icon']) => {
    switch (icon) {
      case 'note':
        return <Plus size={14} className="text-sky-400 shrink-0" />;
      case 'canvas':
        return <LayoutDashboard size={14} className="text-amber-400 shrink-0" />;
      case 'daily':
        return <CalendarCheck size={14} className="text-emerald-400 shrink-0" />;
      case 'graph':
        return <Network size={14} className="text-violet-400 shrink-0" />;
      case 'focus':
        return <Maximize2 size={14} className="text-sky-400 shrink-0" />;
      case 'split':
        return <Columns2 size={14} className="text-cyan-400 shrink-0" />;
      case 'vault':
        return <FolderOpen size={14} className="text-slate-400 shrink-0" />;
      case 'settings':
        return <Settings size={14} className="text-slate-400 shrink-0" />;
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] px-4"
          onMouseDown={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -6 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white dark:bg-[#12151a] border border-slate-300 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
        {/* Search Input */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <Search size={16} className="text-sky-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && results[activeIndex]) {
                e.preventDefault();
                executeItem(results[activeIndex]);
              }
            }}
            placeholder="Jump to note, canvas, base, or type > for commands..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-mono text-slate-500 dark:text-slate-400">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-1.5 space-y-0.5">
          {results.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">No matching notes or commands.</div>
          ) : (
            results.map((item, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => executeItem(item)}
                  className={cn(
                    'w-full text-left px-3 py-2 rounded-xl flex items-center gap-3 transition-colors',
                    isActive
                      ? 'bg-sky-500/15 text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  )}
                >
                  {item.kind === 'note' && <FileText size={14} className="text-sky-400 shrink-0" />}
                  {item.kind === 'canvas' && <LayoutDashboard size={14} className="text-amber-400 shrink-0" />}
                  {item.kind === 'base' && <Table size={14} className="text-violet-400 shrink-0" />}
                  {item.kind === 'image' && (
                    <img src={item.url} alt="" className="w-5 h-5 rounded object-cover shrink-0 border border-slate-700" />
                  )}
                  {item.kind === 'command' && renderCommandIcon(item.icon)}
                  {item.kind === 'create' && <Sparkles size={14} className="text-emerald-400 shrink-0" />}

                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium truncate">{item.title}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{item.subtitle}</div>
                  </div>

                  <span className="text-[10px] uppercase tracking-wider font-mono text-slate-400 dark:text-slate-500 shrink-0">
                    {item.kind === 'command' ? 'CMD' : item.kind}
                  </span>
                  {isActive && <CornerDownLeft size={12} className="text-sky-400 shrink-0" />}
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2 bg-slate-50 dark:bg-[#0d1015] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-500">
          <div className="flex items-center gap-3">
            <span>&uarr;&darr; Navigate</span>
            <span>&crarr; Open</span>
            <span>Type <code className="text-sky-400">&gt;</code> for commands</span>
          </div>
          <span>Ctrl+K / Ctrl+O</span>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
