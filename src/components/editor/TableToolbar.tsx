import { useState, useRef, useEffect } from 'react';
import type { Editor } from '@tiptap/react';
import {
  ArrowUpToLine,
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  Rows3,
  Columns3,
  TableProperties,
  Merge,
  Split,
  Sigma,
  Calculator,
  Trash2,
  ChevronDown,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { runTableMath, type TableMathOp } from '../../utils/tableMath';
import { cn } from '../../utils';

interface TableToolbarProps {
  editor: Editor | null;
  visible: boolean;
  onNotify?: (msg: string) => void;
}

export function TableToolbar({ editor, visible, onNotify }: TableToolbarProps) {
  const [showMathMenu, setShowMathMenu] = useState(false);
  const mathMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showMathMenu) return;
    const onDown = (e: MouseEvent) => {
      if (mathMenuRef.current && !mathMenuRef.current.contains(e.target as Node)) {
        setShowMathMenu(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [showMathMenu]);

  const handleMath = (op: TableMathOp) => {
    if (!editor) return;
    const res = runTableMath(editor, op);
    onNotify?.(res.message);
    setShowMathMenu(false);
  };

  const btn =
    'px-1.5 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700/80 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 transition-colors shrink-0';

  return (
    <AnimatePresence initial={false}>
      {visible && editor && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
          className="no-print border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#101319] shrink-0 overflow-visible"
        >
          <div className="px-3 py-1 flex items-center gap-1 flex-wrap text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-500 dark:text-sky-400 mr-1 flex items-center gap-1">
              <TableProperties size={11} />
              Table
            </span>

            {/* Rows */}
            <div className="flex items-center gap-0.5 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 rounded-lg p-0.5">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().addRowBefore().run()}
                className={btn}
                title="Insert Row Above"
              >
                <ArrowUpToLine size={12} className="text-sky-400" />
                <span>+Row</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().addRowAfter().run()}
                className={btn}
                title="Insert Row Below"
              >
                <ArrowDownToLine size={12} className="text-sky-400" />
                <span>+Row</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().deleteRow().run()}
                className={cn(btn, 'hover:text-red-400')}
                title="Delete Current Row"
              >
                <Rows3 size={12} className="text-red-400" />
                <span>&minus;Row</span>
              </button>
            </div>

            {/* Columns */}
            <div className="flex items-center gap-0.5 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 rounded-lg p-0.5">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().addColumnBefore().run()}
                className={btn}
                title="Insert Column Left"
              >
                <ArrowLeftToLine size={12} className="text-violet-400" />
                <span>+Col</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().addColumnAfter().run()}
                className={btn}
                title="Insert Column Right"
              >
                <ArrowRightToLine size={12} className="text-violet-400" />
                <span>+Col</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().deleteColumn().run()}
                className={cn(btn, 'hover:text-red-400')}
                title="Delete Current Column"
              >
                <Columns3 size={12} className="text-red-400" />
                <span>&minus;Col</span>
              </button>
            </div>

            {/* Headers & Cells */}
            <div className="flex items-center gap-0.5 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 rounded-lg p-0.5">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().toggleHeaderRow().run()}
                className={btn}
                title="Toggle Header Row"
              >
                <span>Header Row</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().toggleHeaderColumn().run()}
                className={btn}
                title="Toggle Header Column"
              >
                <span>Header Col</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().mergeCells().run()}
                disabled={!editor.can().mergeCells()}
                className={cn(btn, 'disabled:opacity-35 disabled:cursor-not-allowed')}
                title="Merge Selected Cells"
              >
                <Merge size={12} />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().splitCell().run()}
                disabled={!editor.can().splitCell()}
                className={cn(btn, 'disabled:opacity-35 disabled:cursor-not-allowed')}
                title="Split Merged Cell"
              >
                <Split size={12} />
              </button>
            </div>

            {/* Math Functions */}
            <div className="relative flex items-center gap-0.5 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 rounded-lg p-0.5" ref={mathMenuRef}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleMath('sum')}
                className={btn}
                title="Sum all numbers in this column into current cell"
              >
                <Sigma size={12} className="text-emerald-400" />
                <span>Sum</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleMath('calc')}
                className={btn}
                title="Evaluate formula in current cell (e.g. =25*4 or =SUM)"
              >
                <Calculator size={12} className="text-amber-400" />
                <span>=Calc</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowMathMenu((v) => !v)}
                className={btn}
                title="More Math Functions"
              >
                <ChevronDown size={11} />
              </button>

              {showMathMenu && (
                <div className="absolute top-full right-0 mt-1 w-44 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-1 z-50 text-xs flex flex-col gap-0.5">
                  <div className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Column Math
                  </div>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleMath('sum')}
                    className="text-left px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    &Sigma; Column Sum
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleMath('avg')}
                    className="text-left px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    Column Average
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleMath('min')}
                    className="text-left px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    Column Min
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleMath('max')}
                    className="text-left px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    Column Max
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleMath('count')}
                    className="text-left px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    Column Count
                  </button>
                  <div className="h-px bg-slate-200 dark:bg-slate-700 my-0.5" />
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleMath('rowSum')}
                    className="text-left px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    &rarr; Row Sum (Left)
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleMath('calc')}
                    className="text-left px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-amber-500 dark:text-amber-300 font-medium"
                  >
                    = Evaluate Cell Formula
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor.chain().focus().deleteTable().run()}
              className="ml-auto p-1 rounded-md text-slate-400 hover:text-red-400 hover:bg-red-500/15 transition-colors"
              title="Delete Entire Table"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
