import { FileText, LayoutDashboard, Table, Image as ImageIcon, X, Plus, Maximize2, Minimize2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../utils';

export interface WorkspaceTab {
  kind: 'note' | 'canvas' | 'base' | 'image';
  id: string;
}

export interface ResolvedWorkspaceTab extends WorkspaceTab {
  title: string;
  color?: string;
}

interface WorkspaceTabsProps {
  tabs: ResolvedWorkspaceTab[];
  activeKey: string | null;
  onSelectTab: (tab: WorkspaceTab) => void;
  onCloseTab: (tab: WorkspaceTab) => void;
  onAddNote: () => void;
  isFocusMode: boolean;
  onToggleFocusMode: () => void;
}

export function WorkspaceTabs({
  tabs,
  activeKey,
  onSelectTab,
  onCloseTab,
  onAddNote,
  isFocusMode,
  onToggleFocusMode,
}: WorkspaceTabsProps) {
  if (tabs.length === 0) return null;

  return (
    <div className="flex items-center gap-1 px-1.5 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl shadow-sm shrink-0 overflow-x-auto no-scrollbar">
      <div className="flex items-center gap-1 flex-1 min-w-0 overflow-x-auto no-scrollbar">
        <AnimatePresence initial={false}>
          {tabs.map((tab) => {
            const key = `${tab.kind}:${tab.id}`;
            const isActive = key === activeKey;
            return (
              <motion.div
                key={key}
                layout="position"
                initial={{ opacity: 0, scale: 0.92, x: -6 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.9, width: 0 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                role="button"
                tabIndex={0}
                onClick={() => onSelectTab(tab)}
                onMouseDown={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    onCloseTab(tab);
                  }
                }}
                className={cn(
                  'relative group flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-xs max-w-[180px] shrink-0 cursor-pointer transition-colors select-none',
                  isActive
                    ? 'text-slate-900 dark:text-white font-medium'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-200'
                )}
              >
                {isActive && (
                  <motion.div
                    layoutId="active-workspace-tab"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-slate-200/90 dark:bg-slate-800 border border-slate-300/80 dark:border-slate-600/80 shadow-xs"
                  />
                )}

                <span className="relative z-10 flex items-center gap-1.5 min-w-0">
                  {tab.kind === 'note' && (
                    <FileText
                      size={12}
                      className="shrink-0"
                      style={{ color: tab.color && tab.color !== 'default' ? tab.color : '#38bdf8' }}
                    />
                  )}
                  {tab.kind === 'canvas' && <LayoutDashboard size={12} className="text-amber-400 shrink-0" />}
                  {tab.kind === 'base' && <Table size={12} className="text-violet-400 shrink-0" />}
                  {tab.kind === 'image' && <ImageIcon size={12} className="text-emerald-400 shrink-0" />}

                  <span className="truncate">{tab.title || 'Untitled'}</span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab);
                    }}
                    className={cn(
                      'p-0.5 rounded hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-opacity shrink-0',
                      isActive ? 'opacity-70 hover:opacity-100' : 'opacity-0 group-hover:opacity-100'
                    )}
                    title="Close tab"
                  >
                    <X size={11} />
                  </button>
                </span>
              </motion.div>
            );
          })}
        </AnimatePresence>

        <motion.button
          whileTap={{ scale: 0.9 }}
          type="button"
          onClick={onAddNote}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          title="New Note"
        >
          <Plus size={13} />
        </motion.button>
      </div>

      <motion.button
        whileTap={{ scale: 0.9 }}
        type="button"
        onClick={onToggleFocusMode}
        className={cn(
          'p-1.5 rounded-lg transition-colors shrink-0',
          isFocusMode
            ? 'bg-sky-500/20 text-sky-400'
            : 'text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
        )}
        title={isFocusMode ? 'Exit Focus Mode (Esc)' : 'Focus Mode (Ctrl+Shift+F)'}
      >
        {isFocusMode ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
      </motion.button>
    </div>
  );
}
