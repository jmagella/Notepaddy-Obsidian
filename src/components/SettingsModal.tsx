import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Settings,
  Key,
  Palette,
  Sun,
  Moon,
  Circle,
  FolderOpen,
  RefreshCw,
  Unplug,
  CloudSun,
  Sunrise,
} from 'lucide-react';
import { VaultMode } from '../types';
import { cn } from '../utils';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  geminiKey: string;
  onGeminiKeyChange: (key: string) => void;
  theme: 'light' | 'medium' | 'dark' | 'black';
  onThemeChange: (theme: 'light' | 'medium' | 'dark' | 'black') => void;
  noteStyle: 'modern' | 'bordered';
  onNoteStyleChange: (style: 'modern' | 'bordered') => void;
  reminderStyle: 'modern' | 'bordered';
  onReminderStyleChange: (style: 'modern' | 'bordered') => void;
  useWhiteText: boolean;
  onWhiteTextChange: (value: boolean) => void;
  coloredEditorHeader: boolean;
  onColoredEditorHeaderChange: (value: boolean) => void;
  showWeather: boolean;
  onShowWeatherChange: (value: boolean) => void;
  showMoonPhase: boolean;
  onShowMoonPhaseChange: (value: boolean) => void;
  showSunTimes: boolean;
  onShowSunTimesChange: (value: boolean) => void;
  accentColor: 'sky' | 'violet' | 'emerald' | 'amber' | 'rose';
  onAccentColorChange: (value: 'sky' | 'violet' | 'emerald' | 'amber' | 'rose') => void;
  editorFont: 'sans' | 'serif' | 'mono';
  onEditorFontChange: (value: 'sans' | 'serif' | 'mono') => void;
  editorFontSize: 'sm' | 'md' | 'lg';
  onEditorFontSizeChange: (value: 'sm' | 'md' | 'lg') => void;
  editorWidth: 'full' | 'prose';
  onEditorWidthChange: (value: 'full' | 'prose') => void;
  attachmentFolder: string;
  onAttachmentFolderChange: (value: string) => void;
  vaultFolders: string[];
  vaultName: string | null;
  vaultMode: VaultMode;
  noteCount: number;
  onOpenVault: () => void;
  onRefreshVault: () => void;
  onDisconnectVault: () => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  geminiKey,
  onGeminiKeyChange,
  theme,
  onThemeChange,
  noteStyle,
  onNoteStyleChange,
  reminderStyle,
  onReminderStyleChange,
  useWhiteText,
  onWhiteTextChange,
  coloredEditorHeader,
  onColoredEditorHeaderChange,
  showWeather,
  onShowWeatherChange,
  showMoonPhase,
  onShowMoonPhaseChange,
  showSunTimes,
  onShowSunTimesChange,
  accentColor,
  onAccentColorChange,
  editorFont,
  onEditorFontChange,
  editorFontSize,
  onEditorFontSizeChange,
  editorWidth,
  onEditorWidthChange,
  attachmentFolder,
  onAttachmentFolderChange,
  vaultFolders,
  vaultName,
  vaultMode,
  noteCount,
  onOpenVault,
  onRefreshVault,
  onDisconnectVault,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'general' | 'vault' | 'api'>('general');

  const Toggle = ({ checked, onChange }: { checked: boolean; onChange: (val: boolean) => void }) => (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none border',
        checked
          ? 'bg-sky-500 border-sky-400'
          : 'bg-slate-200 dark:bg-[#0b0d11] border-slate-300 dark:border-slate-700'
      )}
    >
      <span
        className={cn(
          'inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-4' : 'translate-x-0.5'
        )}
      />
    </button>
  );

  const Segmented = <T extends string>({
    value,
    options,
    onChange,
  }: {
    value: T;
    options: Array<{ id: T; label: string }>;
    onChange: (val: T) => void;
  }) => (
    <div className="flex bg-slate-100 dark:bg-[#0b0d11] p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={cn(
            'px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors',
            value === opt.id
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );

  return (
    <AnimatePresence>
    {isOpen && (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 6 }}
        transition={{ type: 'spring', stiffness: 460, damping: 32 }}
        className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-300 dark:border-slate-700 flex flex-col max-h-[88vh]"
      >
        {/* Workspace-matching Panel Header */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 shrink-0">
          <h2 className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <Settings size={14} className="text-sky-400" />
            Notepaddy <span className="opacity-40 mx-0.5">&bull;</span> Settings
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        {/* Top Segmented Tabs */}
        <div className="px-4 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0b0d11] p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
            {[
              { id: 'general', label: 'Appearance', icon: Palette },
              { id: 'vault', label: 'Obsidian Vault', icon: FolderOpen },
              { id: 'api', label: 'AI & API', icon: Key },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  'flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md transition-colors',
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                )}
              >
                <tab.icon size={13} />
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 p-4 overflow-y-auto space-y-3">
          {activeTab === 'general' && (
            <>
              {/* Theme & Accent Color Card */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#16191f] border border-slate-200 dark:border-slate-700/80 space-y-3">
                <div className="space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Theme
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: 'light', label: 'Light', icon: Sun },
                      { id: 'medium', label: 'Medium', icon: Palette },
                      { id: 'dark', label: 'Dark', icon: Moon },
                      { id: 'black', label: 'Black', icon: Circle },
                    ].map((t) => (
                      <button
                        key={t.id}
                        onClick={() => onThemeChange(t.id as any)}
                        className={cn(
                          'px-2.5 py-2 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-1.5 border',
                          theme === t.id
                            ? 'bg-white dark:bg-slate-800 border-sky-400 text-slate-900 dark:text-white shadow-sm'
                            : 'bg-white/50 dark:bg-[#0b0d11] border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-600'
                        )}
                      >
                        <t.icon size={13} className={t.id === 'black' ? 'fill-current' : ''} />
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">Accent Color</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Highlights, toggles, and focus rings</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {(
                      [
                        { id: 'sky', hex: '#38bdf8', label: 'Sky' },
                        { id: 'violet', hex: '#a78bfa', label: 'Violet' },
                        { id: 'emerald', hex: '#34d399', label: 'Emerald' },
                        { id: 'amber', hex: '#fbbf24', label: 'Amber' },
                        { id: 'rose', hex: '#fb7185', label: 'Rose' },
                      ] as const
                    ).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onAccentColorChange(c.id)}
                        title={c.label}
                        className={cn(
                          'w-5 h-5 rounded-full transition-transform hover:scale-110',
                          accentColor === c.id && 'ring-2 ring-white ring-offset-2 ring-offset-slate-900 scale-110'
                        )}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Editor Typography Card */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#16191f] border border-slate-200 dark:border-slate-700/80 divide-y divide-slate-200 dark:divide-slate-800">
                <div className="pb-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">Editor Font</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Typography for note writing</div>
                  </div>
                  <Segmented
                    value={editorFont}
                    options={[
                      { id: 'sans', label: 'Sans' },
                      { id: 'serif', label: 'Serif' },
                      { id: 'mono', label: 'Mono' },
                    ]}
                    onChange={onEditorFontChange}
                  />
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">Font Size</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Adjust reading comfort</div>
                  </div>
                  <Segmented
                    value={editorFontSize}
                    options={[
                      { id: 'sm', label: 'Small' },
                      { id: 'md', label: 'Medium' },
                      { id: 'lg', label: 'Large' },
                    ]}
                    onChange={onEditorFontSizeChange}
                  />
                </div>

                <div className="pt-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">Line Width</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Centered readable column vs full width</div>
                  </div>
                  <Segmented
                    value={editorWidth}
                    options={[
                      { id: 'full', label: 'Full' },
                      { id: 'prose', label: 'Centered' },
                    ]}
                    onChange={onEditorWidthChange}
                  />
                </div>
              </div>

              {/* Cards & Display */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#16191f] border border-slate-200 dark:border-slate-700/80 divide-y divide-slate-200 dark:divide-slate-800">
                <div className="pb-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">Note Card Style</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">How colored notes appear in Navigator</div>
                  </div>
                  <Segmented
                    value={noteStyle}
                    options={[
                      { id: 'bordered', label: 'Bordered' },
                      { id: 'modern', label: 'Tinted' },
                    ]}
                    onChange={onNoteStyleChange}
                  />
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">Reminder Style</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Appearance of sidebar reminders</div>
                  </div>
                  <Segmented
                    value={reminderStyle}
                    options={[
                      { id: 'bordered', label: 'Bordered' },
                      { id: 'modern', label: 'Soft' },
                    ]}
                    onChange={onReminderStyleChange}
                  />
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">White Card Text</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Keep text crisp white on colored cards</div>
                  </div>
                  <Toggle checked={useWhiteText} onChange={onWhiteTextChange} />
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">Editor Title Color</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Tint the note title to match its color</div>
                  </div>
                  <Segmented
                    value={coloredEditorHeader ? 'colored' : 'bw'}
                    options={[
                      { id: 'colored', label: 'Colored' },
                      { id: 'bw', label: 'White' },
                    ]}
                    onChange={(v) => onColoredEditorHeaderChange(v === 'colored')}
                  />
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CloudSun size={14} className="text-sky-400 shrink-0" />
                    <div>
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">Weather Widget</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Show local forecast in Widgets card</div>
                    </div>
                  </div>
                  <Toggle checked={showWeather} onChange={onShowWeatherChange} />
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Moon size={14} className="text-slate-400 shrink-0" />
                    <div>
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">Moon Phase Widget</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Show lunar phase &amp; illumination offline</div>
                    </div>
                  </div>
                  <Toggle checked={showMoonPhase} onChange={onShowMoonPhaseChange} />
                </div>

                <div className="pt-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Sunrise size={14} className="text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">Sunrise &amp; Sunset Widget</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Show daylight length &amp; sun progress</div>
                    </div>
                  </div>
                  <Toggle checked={showSunTimes} onChange={onShowSunTimesChange} />
                </div>
              </div>
            </>
          )}

          {activeTab === 'vault' && (
            <>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#16191f] border border-slate-200 dark:border-slate-700/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Connected Vault</span>
                  <span
                    className={cn(
                      'text-[10px] font-semibold px-2 py-0.5 rounded-full',
                      vaultMode === 'fs-access'
                        ? 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400'
                        : vaultMode === 'readonly-folder'
                        ? 'bg-amber-500/15 text-amber-500 dark:text-amber-400'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    )}
                  >
                    {vaultMode === 'fs-access'
                      ? 'Live Read/Write'
                      : vaultMode === 'readonly-folder'
                      ? 'Read-Only'
                      : 'Browser Local'}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {vaultName || 'No Obsidian Vault Connected'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {noteCount} Markdown {noteCount === 1 ? 'note' : 'notes'} loaded
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    onOpenVault();
                    onClose();
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-opacity"
                >
                  <FolderOpen size={14} />
                  {vaultName ? 'Switch Vault Folder' : 'Open Obsidian Vault'}
                </button>

                {vaultMode === 'fs-access' && (
                  <button
                    onClick={() => {
                      onRefreshVault();
                      onClose();
                    }}
                    className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors"
                  >
                    <RefreshCw size={13} />
                    Reload from Disk
                  </button>
                )}

                {vaultMode !== 'none' && (
                  <button
                    onClick={() => {
                      onDisconnectVault();
                      onClose();
                    }}
                    className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-500 dark:text-red-400 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors"
                  >
                    <Unplug size={13} />
                    Disconnect
                  </button>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#16191f] border border-slate-200 dark:border-slate-700/80 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Default Attachment Folder
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Where dropped images, PDFs, STLs, and 3DMs are saved
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={
                      attachmentFolder === '' ||
                      attachmentFolder === 'Attachments' ||
                      vaultFolders.includes(attachmentFolder)
                        ? attachmentFolder
                        : '__CUSTOM__'
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__CUSTOM__') {
                        const custom = window.prompt('Enter custom attachment folder name:', attachmentFolder || 'Assets');
                        if (custom !== null) onAttachmentFolderChange(custom.trim());
                        return;
                      }
                      onAttachmentFolderChange(val);
                    }}
                    className="flex-1 px-2.5 py-1.5 bg-white dark:bg-[#0b0d11] border border-slate-300 dark:border-slate-700 rounded-lg text-xs focus:outline-none focus:border-sky-400 text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="">Vault Root</option>
                    <option value="Attachments">Attachments/</option>
                    {vaultFolders
                      .filter((f) => f !== 'Archive' && !f.startsWith('Archive/') && f !== 'Attachments')
                      .map((f) => (
                        <option key={f} value={f}>
                          {f}/
                        </option>
                      ))}
                    <option value="__CUSTOM__">
                      {attachmentFolder &&
                      attachmentFolder !== 'Attachments' &&
                      !vaultFolders.includes(attachmentFolder)
                        ? `${attachmentFolder}/ (Custom)`
                        : '+ Custom folder...'}
                    </option>
                  </select>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#16191f] border border-slate-200 dark:border-slate-700/80 text-[11px] text-slate-500 dark:text-slate-400 space-y-1.5 leading-relaxed">
                <p>
                  Notes save directly as standard <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800">.md</code>{' '}
                  files with YAML frontmatter. Folders and <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800">Archive/</code>{' '}
                  map directly to real folders on disk.
                </p>
                <p>
                  Reminders are saved in <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800">.notepaddy-reminders.json</code>{' '}
                  at the root of your vault.
                </p>
              </div>
            </>
          )}

          {activeTab === 'api' && (
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#16191f] border border-slate-200 dark:border-slate-700/80 space-y-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  Gemini API Key (Optional)
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Only needed for AI Grammar Fix and Image OCR. Everything else works 100% offline.
                </p>
              </div>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => onGeminiKeyChange(e.target.value)}
                placeholder="Enter your Gemini API Key..."
                className="w-full px-3 py-1.5 bg-white dark:bg-[#0b0d11] border border-slate-300 dark:border-slate-700 rounded-lg text-xs focus:outline-none focus:border-sky-400 text-slate-900 dark:text-white"
              />
              <p className="text-[10px] text-slate-400 dark:text-slate-500">
                Saved locally in your browser. Never sent anywhere except Google&apos;s Gemini API when you invoke OCR or Grammar Fix.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            Done
          </button>
        </div>
      </motion.div>
    </motion.div>
    )}
    </AnimatePresence>
  );
}
