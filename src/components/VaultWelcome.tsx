import { useEffect, useRef } from 'react';
import { FolderOpen, RotateCcw, HardDrive, ShieldCheck, Sparkles, AlertTriangle } from 'lucide-react';
import { isFileSystemAccessSupported } from '../services/vaultService';

interface VaultWelcomeProps {
  savedVaultName: string | null;
  onReconnectSavedVault: () => void;
  onOpenVaultPicker: () => void;
  onFallbackFolderSelect: (files: FileList) => void;
  onUseBrowserStorage: () => void;
  errorMessage?: string | null;
}

export function VaultWelcome({
  savedVaultName,
  onReconnectSavedVault,
  onOpenVaultPicker,
  onFallbackFolderSelect,
  onUseBrowserStorage,
  errorMessage,
}: VaultWelcomeProps) {
  const folderInputRef = useRef<HTMLInputElement>(null);
  const fsSupported = isFileSystemAccessSupported();

  // Allow pressing Enter to immediately reconnect the last vault
  useEffect(() => {
    if (!savedVaultName || !fsSupported) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onReconnectSavedVault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [savedVaultName, fsSupported, onReconnectSavedVault]);

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-slate-100 dark:bg-slate-950 p-4 text-slate-900 dark:text-slate-100">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-8 space-y-6">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-violet-500/25">
            <Sparkles size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">NotePatty for Obsidian</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Local-first Obsidian Vault editor &bull; Zero servers required
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Open any local Obsidian vault folder on Mac or Windows. Notes are read and saved directly as standard{' '}
          <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">.md</code> files with YAML
          frontmatter — completely compatible with Obsidian.
        </p>

        {errorMessage && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 text-xs text-red-600 dark:text-red-400 flex items-start gap-2">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="space-y-2.5">
          {savedVaultName && fsSupported && (
            <div className="space-y-1.5">
              <button
                onClick={onReconnectSavedVault}
                className="w-full py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 shadow-md shadow-sky-500/20 transition-all cursor-pointer"
              >
                <RotateCcw size={17} />
                Reconnect &ldquo;{savedVaultName}&rdquo;
              </button>
              <p className="text-[11px] text-center text-slate-400 dark:text-slate-500">
                Tip: Choose <strong>Allow on every visit</strong> in Chrome/Edge to auto-load with zero clicks next time.
              </p>
            </div>
          )}

          {fsSupported ? (
            <button
              onClick={onOpenVaultPicker}
              className={`w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
                savedVaultName
                  ? 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100'
                  : 'bg-violet-600 hover:bg-violet-700 text-white shadow-md shadow-violet-600/20'
              }`}
            >
              <FolderOpen size={18} />
              {savedVaultName ? 'Choose a Different Vault Folder' : 'Open Obsidian Vault Folder'}
            </button>
          ) : (
            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                <strong>Tip:</strong> For direct live read/write saving to your Obsidian folder, open this file in{' '}
                <strong>Chrome, Edge, Brave, or Arc</strong>. In this browser, you can still load a folder read-only and
                export edited <code className="px-1 rounded bg-amber-100 dark:bg-amber-900/40">.md</code> files.
              </div>
              <input
                ref={folderInputRef}
                type="file"
                {...({ webkitdirectory: '', directory: '' } as any)}
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onFallbackFolderSelect(e.target.files);
                  }
                }}
              />
              <button
                onClick={() => folderInputRef.current?.click()}
                className="w-full py-3 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <FolderOpen size={18} />
                Load Vault Folder (Read-Only)
              </button>
            </div>
          )}

          <button
            onClick={onUseBrowserStorage}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-medium text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <HardDrive size={14} />
            Try Without a Vault (Browser Local Storage)
          </button>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 text-[11px] text-slate-400 dark:text-slate-500">
          <ShieldCheck size={14} className="shrink-0 text-emerald-500" />
          <span>100% private &amp; local. Your notes never leave your computer.</span>
        </div>
      </div>
    </div>
  );
}
