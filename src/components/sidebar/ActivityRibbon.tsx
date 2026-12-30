import {
  ChevronRight,
  Search,
  Plus,
  CalendarCheck,
  LayoutDashboard,
  Network,
  Maximize2,
  FolderOpen,
  Settings,
} from 'lucide-react';
import { cn } from '../../utils';
import { Tooltip } from '../Tooltip';

interface ActivityRibbonProps {
  isMobile: boolean;
  isGraphViewOpen: boolean;
  isFocusMode: boolean;
  onToggleCollapse: () => void;
  onOpenQuickSwitcher?: () => void;
  onAddNote: () => void;
  onOpenDailyNote: () => void;
  onCreateCanvas: () => void;
  onToggleGraphView: () => void;
  onToggleFocusMode?: () => void;
  onOpenVault: () => void;
  onOpenSettings: () => void;
}

export function ActivityRibbon({
  isMobile,
  isGraphViewOpen,
  isFocusMode,
  onToggleCollapse,
  onOpenQuickSwitcher,
  onAddNote,
  onOpenDailyNote,
  onCreateCanvas,
  onToggleGraphView,
  onToggleFocusMode,
  onOpenVault,
  onOpenSettings,
}: ActivityRibbonProps) {
  return (
    <div
      className={cn(
        'w-12 h-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 flex flex-col items-center py-2.5 gap-1.5 transition-colors duration-300 shrink-0 overflow-hidden',
        isMobile ? 'rounded-none border-none' : 'rounded-xl shadow-md'
      )}
    >
      <Tooltip content="Expand Sidebar" position="right">
        <button
          onClick={onToggleCollapse}
          className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors rounded-lg"
        >
          <ChevronRight size={17} />
        </button>
      </Tooltip>

      <div className="w-6 h-px bg-slate-200 dark:bg-slate-800 my-0.5" />

      {onOpenQuickSwitcher && (
        <Tooltip content="Quick Switcher (Ctrl+K)" position="right">
          <button
            onClick={onOpenQuickSwitcher}
            className="p-2 text-slate-500 hover:text-sky-400 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors rounded-lg"
          >
            <Search size={16} />
          </button>
        </Tooltip>
      )}

      <Tooltip content="New Note" position="right">
        <button
          onClick={onAddNote}
          className="p-2 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:opacity-90 transition-opacity shadow-sm my-0.5"
        >
          <Plus size={16} />
        </button>
      </Tooltip>

      <Tooltip content="Today's Daily Note" position="right">
        <button
          onClick={onOpenDailyNote}
          className="p-2 text-slate-500 hover:text-emerald-400 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors rounded-lg"
        >
          <CalendarCheck size={16} />
        </button>
      </Tooltip>

      <Tooltip content="New Canvas" position="right">
        <button
          onClick={onCreateCanvas}
          className="p-2 text-slate-500 hover:text-amber-400 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors rounded-lg"
        >
          <LayoutDashboard size={16} />
        </button>
      </Tooltip>

      <Tooltip content="Graph View" position="right">
        <button
          onClick={onToggleGraphView}
          className={cn(
            'p-2 transition-colors rounded-lg',
            isGraphViewOpen
              ? 'bg-sky-500/20 text-sky-400'
              : 'text-slate-500 hover:text-violet-400 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          )}
        >
          <Network size={16} />
        </button>
      </Tooltip>

      {onToggleFocusMode && (
        <Tooltip content="Focus Mode (Ctrl+Shift+F)" position="right">
          <button
            onClick={onToggleFocusMode}
            className={cn(
              'p-2 transition-colors rounded-lg',
              isFocusMode
                ? 'bg-sky-500/20 text-sky-400'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            )}
          >
            <Maximize2 size={15} />
          </button>
        </Tooltip>
      )}

      <div className="flex-1" />

      <Tooltip content="Switch Vault" position="right">
        <button
          onClick={onOpenVault}
          className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors rounded-lg"
        >
          <FolderOpen size={16} />
        </button>
      </Tooltip>
      <Tooltip content="Settings" position="right">
        <button
          onClick={onOpenSettings}
          className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors rounded-lg"
        >
          <Settings size={16} />
        </button>
      </Tooltip>
    </div>
  );
}
