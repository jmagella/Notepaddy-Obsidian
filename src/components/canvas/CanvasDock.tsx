import { FileText, Link as LinkIcon, SquareDashed, Type } from 'lucide-react';
import { Note } from '../../types';

interface CanvasDockProps {
  notes: Note[];
  showNotePicker: boolean;
  onToggleNotePicker: () => void;
  onAddTextCard: () => void;
  onAddFileCard: (filePath: string) => void;
  onAddGroupCard: () => void;
  onAddLinkCard: () => void;
}

export function CanvasDock({
  notes,
  showNotePicker,
  onToggleNotePicker,
  onAddTextCard,
  onAddFileCard,
  onAddGroupCard,
  onAddLinkCard,
}: CanvasDockProps) {
  return (
    <div
      data-canvas-interactive="true"
      className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 bg-white/95 dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700 rounded-xl p-1 shadow-2xl"
    >
      <button
        type="button"
        onClick={onAddTextCard}
        className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 transition-colors"
        title="Add Text Card (or double-click canvas)"
      >
        <Type size={13} className="text-sky-400" />
        Card
      </button>

      <div className="relative">
        <button
          type="button"
          onClick={onToggleNotePicker}
          className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 transition-colors"
          title="Add Note from Vault"
        >
          <FileText size={13} className="text-violet-400" />
          Note
        </button>
        {showNotePicker && (
          <div className="absolute bottom-full left-0 mb-2 w-56 max-h-56 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl shadow-2xl p-1 flex flex-col gap-0.5">
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Add Vault Note
            </div>
            {notes
              .filter((n) => !n.isTrashed)
              .map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onAddFileCard(n.filePath)}
                  className="text-left px-2 py-1.5 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 truncate"
                >
                  {n.title}
                </button>
              ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onAddGroupCard}
        className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 transition-colors"
        title="Add Group Container"
      >
        <SquareDashed size={13} className="text-amber-400" />
        Group
      </button>

      <button
        type="button"
        onClick={onAddLinkCard}
        className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 transition-colors"
        title="Add Web Link Card"
      >
        <LinkIcon size={13} className="text-emerald-400" />
        Link
      </button>
    </div>
  );
}
