import { useMemo, useState } from 'react';
import { VaultBase, VaultFile } from '../types';
import { Table, Search, FileCode2, FileText, Image as ImageIcon, File, X, ChevronLeft, Trash2 } from 'lucide-react';
import { format } from 'date-fns';

interface BaseViewerProps {
  base: VaultBase;
  vaultFiles: VaultFile[];
  onOpenFile: (file: VaultFile) => void;
  onReadTextFile?: (filePath: string) => Promise<string | null>;
  onDelete?: () => void;
  isMobile?: boolean;
  onBack?: () => void;
}

export function BaseViewer({
  base,
  vaultFiles,
  onOpenFile,
  onReadTextFile,
  onDelete,
  isMobile = false,
  onBack,
}: BaseViewerProps) {
  const [filter, setFilter] = useState('');
  const [showRaw, setShowRaw] = useState(false);
  const [previewFile, setPreviewFile] = useState<{ file: VaultFile; content: string } | null>(null);

  const filteredFiles = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = vaultFiles.filter((f) => {
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.filePath.toLowerCase().includes(q) ||
        f.ext.toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [vaultFiles, filter]);

  const handleRowClick = async (file: VaultFile) => {
    const extLower = file.ext.toLowerCase();
    if (extLower === 'md' || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(extLower)) {
      onOpenFile(file);
      return;
    }
    if (onReadTextFile && ['py', 'js', 'ts', 'json', 'txt', 'yaml', 'yml', 'css', 'html', 'base', 'canvas', 'sh', 'ps1'].includes(extLower)) {
      const content = await onReadTextFile(file.filePath);
      if (content !== null) {
        setPreviewFile({ file, content });
      }
    }
  };

  const getFileIcon = (ext: string) => {
    const e = ext.toLowerCase();
    if (e === 'md') return <FileText size={13} className="text-sky-400 shrink-0" />;
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(e)) {
      return <ImageIcon size={13} className="text-emerald-400 shrink-0" />;
    }
    if (['py', 'js', 'ts', 'json', 'rhc', 'base', 'canvas'].includes(e)) {
      return <FileCode2 size={13} className="text-violet-400 shrink-0" />;
    }
    return <File size={13} className="text-slate-400 shrink-0" />;
  };

  return (
    <div className="h-full flex flex-col border border-slate-300 dark:border-slate-700 rounded-xl shadow-md overflow-hidden bg-white dark:bg-[#07080a]">
      {/* Header Bar */}
      <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {isMobile && onBack && (
            <button onClick={onBack} className="p-0.5 text-slate-400 hover:text-white">
              <ChevronLeft size={16} />
            </button>
          )}
          <Table size={14} className="text-violet-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
            {base.name} <span className="opacity-40 mx-0.5">&bull;</span> Base
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            &bull; {filteredFiles.length} results
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowRaw(!showRaw)}
            className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 hover:opacity-90 text-[11px] font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1"
          >
            <FileCode2 size={12} />
            {showRaw ? 'Table View' : 'YAML'}
          </button>
          {onDelete && (
            <button
              onClick={onDelete}
              className="p-1 rounded hover:bg-red-500/15 text-slate-400 hover:text-red-400 transition-colors"
              title="Delete Base file"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      {!showRaw && (
        <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0">
          <div className="relative flex-1 max-w-sm">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Filter vault files..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="w-full pl-8 pr-3 py-1 bg-white dark:bg-[#0b0d11] border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
            />
          </div>
          {previewFile && (
            <button
              onClick={() => setPreviewFile(null)}
              className="ml-auto px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 flex items-center gap-1 hover:opacity-90"
            >
              <X size={12} />
              Close {previewFile.file.name}
            </button>
          )}
        </div>
      )}

      {/* Body */}
      {showRaw ? (
        <pre className="flex-1 overflow-auto p-5 font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
          {base.rawContent || '# Empty .base file'}
        </pre>
      ) : previewFile ? (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="px-4 py-2 bg-slate-100/70 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-600 dark:text-slate-300">
            {previewFile.file.filePath}
          </div>
          <pre className="flex-1 overflow-auto p-5 font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
            {previewFile.content}
          </pre>
        </div>
      ) : (
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2 px-4 font-semibold">File Name</th>
                <th className="py-2 px-3 font-semibold w-20">Type</th>
                <th className="py-2 px-3 font-semibold">Folder</th>
                <th className="py-2 px-4 font-semibold text-right w-32">Modified</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {filteredFiles.map((file) => (
                <tr
                  key={file.id}
                  onClick={() => handleRowClick(file)}
                  className="hover:bg-slate-100/70 dark:hover:bg-slate-900/70 cursor-pointer transition-colors"
                >
                  <td className="py-2 px-4 font-medium text-violet-600 dark:text-violet-400 hover:underline flex items-center gap-2">
                    {getFileIcon(file.ext)}
                    <span className="truncate">{file.name}</span>
                  </td>
                  <td className="py-2 px-3">
                    <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300">
                      {file.ext}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                    {file.folder || 'Vault Root'}
                  </td>
                  <td className="py-2 px-4 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {format(file.lastModified, 'MMM d, yyyy')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
