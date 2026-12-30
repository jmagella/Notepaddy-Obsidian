import { format } from 'date-fns';
import { ChevronDown, LayoutDashboard, Plus, Table, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { VaultBase, VaultCanvas } from '../../types';
import { cn } from '../../utils';

interface BasesCanvasesSectionProps {
  vaultBases: VaultBase[];
  vaultCanvases: VaultCanvas[];
  selectedBaseId: string | null;
  selectedCanvasId: string | null;
  searchQuery: string;
  listDensity: 'card' | 'compact';
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onSelectBase: (id: string) => void;
  onDeleteBase: (id: string) => void;
  onSelectCanvas: (id: string) => void;
  onCreateCanvas: () => void;
  onDeleteCanvas: (id: string) => void;
}

export function BasesCanvasesSection({
  vaultBases,
  vaultCanvases,
  selectedBaseId,
  selectedCanvasId,
  searchQuery,
  listDensity,
  isCollapsed,
  onToggleCollapse,
  onSelectBase,
  onDeleteBase,
  onSelectCanvas,
  onCreateCanvas,
  onDeleteCanvas,
}: BasesCanvasesSectionProps) {
  const totalItems = vaultBases.length + vaultCanvases.length;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1.5 py-0.5 rounded-md flex items-center gap-1.5 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
        >
          <ChevronDown
            size={11}
            className={cn('shrink-0 transition-transform opacity-70', isCollapsed && '-rotate-90')}
          />
          <Table size={10} />
          <span>Bases &amp; Canvases</span>
          <span className="text-slate-400 dark:text-slate-500 font-medium ml-auto">{totalItems}</span>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCreateCanvas();
          }}
          className="p-1 rounded-md text-slate-400 hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
          title="New Obsidian Canvas"
        >
          <Plus size={11} />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {!isCollapsed && totalItems > 0 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.17, ease: 'easeOut' }}
            className={cn('overflow-hidden', listDensity === 'compact' ? 'space-y-0.5' : 'space-y-1.5')}
          >
            {vaultBases
              .filter((b) => !searchQuery || b.name.toLowerCase().includes(searchQuery.toLowerCase()))
              .map((base) => {
                const isSelected = selectedBaseId === base.id;
                if (listDensity === 'compact') {
                  return (
                    <div
                      key={base.id}
                      onClick={() => onSelectBase(base.id)}
                      role="button"
                      tabIndex={0}
                      className={cn(
                        'group w-full text-left px-2 py-1 rounded-md transition-all cursor-pointer flex items-center justify-between gap-2 text-xs',
                        isSelected
                          ? 'bg-sky-500/15 text-slate-900 dark:text-white font-medium border border-sky-400/50'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 border border-transparent'
                      )}
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <Table size={12} className="text-violet-400 shrink-0" />
                        <span className="truncate">{base.name}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteBase(base.id);
                          }}
                          className="p-0.5 rounded text-slate-400 hover:text-red-400 hover:bg-red-500/15 opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Delete Base"
                        >
                          <Trash2 size={11} />
                        </button>
                        <span className="text-[9px] font-mono text-slate-400 dark:text-slate-500">BASE</span>
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={base.id}
                    onClick={() => onSelectBase(base.id)}
                    role="button"
                    tabIndex={0}
                    className={cn(
                      'group w-full text-left px-2.5 py-2 rounded-lg transition-all flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-[#181b20] cursor-pointer',
                      isSelected
                        ? 'border-2 border-slate-500 dark:border-slate-300 shadow-sm'
                        : 'border border-slate-200/80 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                        <Table size={12} className="text-violet-400 shrink-0" />
                        <span className="truncate">{base.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {format(base.lastModified, 'MMM d, yyyy')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteBase(base.id);
                        }}
                        className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-red-500/15 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Delete Base"
                      >
                        <Trash2 size={11} />
                      </button>
                      <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[9px] font-mono text-slate-600 dark:text-slate-300">
                        BASE
                      </span>
                    </div>
                  </div>
                );
              })}

            {vaultCanvases
              .filter((c) => !searchQuery || c.name.toLowerCase().includes(searchQuery.toLowerCase()))
              .map((canvas) => {
                const isSelected = selectedCanvasId === canvas.id;
                if (listDensity === 'compact') {
                  return (
                    <div
                      key={canvas.id}
                      onClick={() => onSelectCanvas(canvas.id)}
                      role="button"
                      tabIndex={0}
                      className={cn(
                        'group w-full text-left px-2 py-1 rounded-md transition-all cursor-pointer flex items-center justify-between gap-2 text-xs',
                        isSelected
                          ? 'bg-sky-500/15 text-slate-900 dark:text-white font-medium border border-sky-400/50'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 border border-transparent'
                      )}
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <LayoutDashboard size={12} className="text-amber-400 shrink-0" />
                        <span className="truncate">{canvas.name}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteCanvas(canvas.id);
                          }}
                          className="p-0.5 rounded text-slate-400 hover:text-red-400 hover:bg-red-500/15 opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Delete Canvas"
                        >
                          <Trash2 size={11} />
                        </button>
                        <span className="text-[9px] font-mono text-slate-400 dark:text-slate-500">CANVAS</span>
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={canvas.id}
                    onClick={() => onSelectCanvas(canvas.id)}
                    role="button"
                    tabIndex={0}
                    className={cn(
                      'group w-full text-left px-2.5 py-2 rounded-lg transition-all flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-[#181b20] cursor-pointer',
                      isSelected
                        ? 'border-2 border-slate-500 dark:border-slate-300 shadow-sm'
                        : 'border border-slate-200/80 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                        <LayoutDashboard size={12} className="text-amber-400 shrink-0" />
                        <span className="truncate">{canvas.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {format(canvas.lastModified, 'MMM d, yyyy')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCanvas(canvas.id);
                        }}
                        className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-red-500/15 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Delete Canvas"
                      >
                        <Trash2 size={11} />
                      </button>
                      <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[9px] font-mono text-slate-600 dark:text-slate-300">
                        CANVAS
                      </span>
                    </div>
                  </div>
                );
              })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
