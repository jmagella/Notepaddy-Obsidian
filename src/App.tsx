import { useState, useEffect, useRef } from 'react';
import { Note, Reminder, VaultBase, VaultCanvas, VaultFile, VaultImage, VaultMode } from './types';
import { Sidebar, type NoteTemplate } from './components/Sidebar';
import { Editor } from './components/Editor';
import { BaseViewer } from './components/BaseViewer';
import { CanvasViewer } from './components/CanvasViewer';
import { GraphView } from './components/GraphView';
import { SettingsModal } from './components/SettingsModal';
import { VaultWelcome } from './components/VaultWelcome';
import { QuickSwitcherModal, type QuickSwitcherCommand } from './components/QuickSwitcherModal';
import { WorkspaceTabs, type WorkspaceTab, type ResolvedWorkspaceTab } from './components/WorkspaceTabs';
import {
  pickVaultDirectory,
  loadSavedVaultHandle,
  clearSavedVaultHandle,
  verifyVaultPermission,
  readVaultNotes,
  writeNoteToVault,
  deleteNoteFromVault,
  readRemindersFromVault,
  writeRemindersToVault,
  readNotesFromFileList,
  saveImageToVault,
  saveAttachmentToVault,
  readVaultTextFile,
  writeVaultTextFile,
  createVaultFolder,
} from './services/vaultService';
import { resetAiClient } from './services/geminiService';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import { cn, buildFilePath, generateId } from './utils';
import { safeGetItem, safeSetItem } from './utils/storage';

const LOCAL_NOTES_KEY = 'notepaddy_obsidian_local_notes';
const LOCAL_REMINDERS_KEY = 'notepaddy_obsidian_local_reminders';
const LAST_NOTE_KEY = 'notepaddy_last_selected_note';
const VAULT_CACHE_KEY = 'notepaddy_vault_cache_v1';
const THEME_KEY = 'notepad_theme';
const NOTE_STYLE_KEY = 'notepad_note_style';
const REMINDER_STYLE_KEY = 'notepad_reminder_style';
const WHITE_TEXT_KEY = 'notepad_white_text_v2';
const COLORED_HEADER_KEY = 'notepad_colored_header';
const SHOW_WEATHER_KEY = 'notepad_show_weather';
const SHOW_MOON_KEY = 'notepad_show_moon_phase';
const SHOW_SUN_KEY = 'notepad_show_sun_times';
const ACCENT_COLOR_KEY = 'notepad_accent_color';
const EDITOR_FONT_KEY = 'notepad_editor_font';
const EDITOR_FONT_SIZE_KEY = 'notepad_editor_font_size';
const EDITOR_WIDTH_KEY = 'notepad_editor_width';
const ATTACHMENT_FOLDER_KEY = 'notepad_attachment_folder';
const GEMINI_KEY_STORAGE = 'gemini_api_key';

const VERSION = 'Obsidian Edition v1.0';

const BUILTIN_TEMPLATES: NoteTemplate[] = [
  {
    id: 'builtin-submittal',
    name: 'Submittal Review',
    color: '#A78BFA',
    tags: ['submittals'],
    icon: 'Briefcase',
    content:
      '<p><strong>CSI Section:</strong> </p><p><strong>Submittal #:</strong> </p><p><strong>Date:</strong> {{date}}</p><table><tbody><tr><th>Sheet Reference</th><th>Comment</th></tr><tr><td></td><td></td></tr><tr><td></td><td></td></tr></tbody></table>',
  },
  {
    id: 'builtin-meeting',
    name: 'Meeting Notes',
    color: '#60A5FA',
    tags: ['meeting'],
    icon: 'Calendar',
    content:
      '<h2>Meeting — {{date}}</h2><p><strong>Attendees:</strong> </p><h3>Agenda</h3><ul><li></li></ul><h3>Action Items</h3><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p></p></li></ul>',
  },
  {
    id: 'builtin-script',
    name: 'Script / CAD Log',
    color: '#A3E635',
    tags: ['scripts'],
    icon: 'Code',
    content:
      '<h2>Script Notes — {{date}}</h2><p><strong>Goal:</strong> </p><pre><code># paste script snippet here\n</code></pre><h3>Notes</h3><ul><li></li></ul>',
  },
];

export default function App() {
  const [vaultMode, setVaultMode] = useState<VaultMode>('none');
  const [vaultHandle, setVaultHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [savedVaultHandle, setSavedVaultHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [needsReconnect, setNeedsReconnect] = useState<boolean>(false);
  const [vaultGen, setVaultGen] = useState<number>(0);
  const [isAutoConnecting, setIsAutoConnecting] = useState<boolean>(true);
  const [vaultName, setVaultName] = useState<string | null>(null);
  const [folders, setFolders] = useState<string[]>([]);
  const [imageMap, setImageMap] = useState<Map<string, string>>(new Map());
  const [vaultImages, setVaultImages] = useState<VaultImage[]>([]);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [vaultBases, setVaultBases] = useState<VaultBase[]>([]);
  const [selectedBaseId, setSelectedBaseId] = useState<string | null>(null);
  const [vaultCanvases, setVaultCanvases] = useState<VaultCanvas[]>([]);
  const [selectedCanvasId, setSelectedCanvasId] = useState<string | null>(null);
  const [vaultFiles, setVaultFiles] = useState<VaultFile[]>([]);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSynced, setLastSynced] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const lastFocusRefreshRef = useRef<number>(0);

  const [notes, setNotes] = useState<Note[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const notesRef = useRef<Note[]>(notes);
  const saveTimeoutRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const previousPathRef = useRef<Record<string, string>>({});

  const [view, setView] = useState<'active' | 'archive' | 'images'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const manualCollapseRef = useRef<boolean | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const saved = Number(safeGetItem('notepaddy_sidebar_width'));
    return saved >= 220 && saved <= 440 ? saved : 290;
  });
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [splitNoteId, setSplitNoteId] = useState<string | null>(null);
  const [isGraphViewOpen, setIsGraphViewOpen] = useState(false);
  const [openTabs, setOpenTabs] = useState<WorkspaceTab[]>([]);
  const [isQuickSwitcherOpen, setIsQuickSwitcherOpen] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [sortBy, setSortBy] = useState<'dateDesc' | 'dateAsc' | 'title' | 'color'>('dateDesc');
  const [groupBy, setGroupBy] = useState<'none' | 'color' | 'tag' | 'folder'>('folder');

  const [geminiKey, setGeminiKey] = useState(() => safeGetItem(GEMINI_KEY_STORAGE) || '');

  const [theme, setTheme] = useState<'light' | 'medium' | 'dark' | 'black'>(() => {
    const saved = safeGetItem(THEME_KEY);
    if (saved === 'light' || saved === 'medium' || saved === 'dark' || saved === 'black') return saved;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [noteStyle, setNoteStyle] = useState<'modern' | 'bordered'>(() => {
    return (safeGetItem(NOTE_STYLE_KEY) as 'modern' | 'bordered') || 'bordered';
  });

  const [reminderStyle, setReminderStyle] = useState<'modern' | 'bordered'>(() => {
    return (safeGetItem(REMINDER_STYLE_KEY) as 'modern' | 'bordered') || 'bordered';
  });

  const [useWhiteText, setUseWhiteText] = useState<boolean>(() => safeGetItem(WHITE_TEXT_KEY) !== 'false');
  const [coloredEditorHeader, setColoredEditorHeader] = useState<boolean>(
    () => safeGetItem(COLORED_HEADER_KEY) !== 'false'
  );
  const [showWeather, setShowWeather] = useState<boolean>(
    () => safeGetItem(SHOW_WEATHER_KEY) !== 'false'
  );
  const [showMoonPhase, setShowMoonPhase] = useState<boolean>(
    () => safeGetItem(SHOW_MOON_KEY) !== 'false'
  );
  const [showSunTimes, setShowSunTimes] = useState<boolean>(
    () => safeGetItem(SHOW_SUN_KEY) !== 'false'
  );
  const [accentColor, setAccentColor] = useState<'sky' | 'violet' | 'emerald' | 'amber' | 'rose'>(() => {
    const saved = safeGetItem(ACCENT_COLOR_KEY);
    if (saved === 'sky' || saved === 'violet' || saved === 'emerald' || saved === 'amber' || saved === 'rose') {
      return saved;
    }
    return 'sky';
  });
  const [editorFont, setEditorFont] = useState<'sans' | 'serif' | 'mono'>(() => {
    const saved = safeGetItem(EDITOR_FONT_KEY);
    return saved === 'serif' || saved === 'mono' ? saved : 'sans';
  });
  const [editorFontSize, setEditorFontSize] = useState<'sm' | 'md' | 'lg'>(() => {
    const saved = safeGetItem(EDITOR_FONT_SIZE_KEY);
    return saved === 'sm' || saved === 'lg' ? saved : 'md';
  });
  const [editorWidth, setEditorWidth] = useState<'full' | 'prose'>(() => {
    return safeGetItem(EDITOR_WIDTH_KEY) === 'prose' ? 'prose' : 'full';
  });
  const [attachmentFolder, setAttachmentFolder] = useState<string>(
    () => safeGetItem(ATTACHMENT_FOLDER_KEY) || ''
  );

  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      setIsMobile(w < 768);
      if (w >= 768 && w < 960) {
        setIsSidebarCollapsed(true);
      } else if (w >= 1040 && manualCollapseRef.current !== true) {
        setIsSidebarCollapsed(false);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!isResizingSidebar) return;
    const onMove = (e: MouseEvent) => {
      const next = Math.max(220, Math.min(440, Math.round(e.clientX - 10)));
      setSidebarWidth(next);
    };
    const onUp = () => {
      setIsResizingSidebar(false);
      safeSetItem('notepaddy_sidebar_width', String(sidebarWidth));
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isResizingSidebar, sidebarWidth]);

  // Automatically reconnect to the last opened vault if permission is already granted;
  // otherwise load the cached snapshot immediately with a 1-click Resume Sync button.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const handle = await loadSavedVaultHandle();
        if (cancelled) return;
        if (handle) {
          setSavedVaultHandle(handle);
          const alreadyGranted = await verifyVaultPermission(handle, false);
          if (!cancelled && alreadyGranted) {
            await loadFromDirectoryHandle(handle, true);
            return;
          }
          // Permission reset by browser on reload: open cached notes immediately without blocking Welcome screen
          const cachedRaw = safeGetItem(VAULT_CACHE_KEY);
          if (!cancelled && cachedRaw) {
            try {
              const cached = JSON.parse(cachedRaw);
              if (cached?.vaultName === handle.name && Array.isArray(cached.notes)) {
                setVaultName(handle.name);
                setVaultMode('readonly-folder');
                setNeedsReconnect(true);
                setNotes(cached.notes);
                setFolders(cached.folders || []);
                setReminders(cached.reminders || []);
                const lastId = safeGetItem(LAST_NOTE_KEY);
                setSelectedNoteId(
                  lastId && cached.notes.some((n: Note) => n.id === lastId)
                    ? lastId
                    : cached.notes[0]?.id || null
                );
              }
            } catch {
              // ignore corrupt cache
            }
          }
        }
      } catch {
        // ignore and show welcome screen
      } finally {
        if (!cancelled) setIsAutoConnecting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (selectedNoteId) {
      safeSetItem(LAST_NOTE_KEY, selectedNoteId);
    }
  }, [selectedNoteId]);

  useEffect(() => {
    notesRef.current = notes;
    if (vaultMode === 'local-browser') {
      safeSetItem(LOCAL_NOTES_KEY, JSON.stringify(notes));
    }
  }, [notes, vaultMode]);

  useEffect(() => {
    if (vaultMode === 'local-browser') {
      safeSetItem(LOCAL_REMINDERS_KEY, JSON.stringify(reminders));
    }
  }, [reminders, vaultMode]);

  useEffect(() => {
    safeSetItem(GEMINI_KEY_STORAGE, geminiKey);
    resetAiClient();
  }, [geminiKey]);

  useEffect(() => {
    safeSetItem(THEME_KEY, theme);
    document.documentElement.classList.remove('light', 'medium', 'dark', 'black');
    document.documentElement.classList.add(theme);

    let metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (!metaThemeColor) {
      metaThemeColor = document.createElement('meta');
      metaThemeColor.setAttribute('name', 'theme-color');
      document.head.appendChild(metaThemeColor);
    }

    if (theme === 'dark' || theme === 'medium' || theme === 'black') {
      document.documentElement.classList.add('dark');
      const color = theme === 'black' ? '#000000' : theme === 'medium' ? '#16181d' : '#08090c';
      metaThemeColor.setAttribute('content', color);
    } else {
      document.documentElement.classList.remove('dark');
      metaThemeColor.setAttribute('content', '#ffffff');
    }
  }, [theme]);

  useEffect(() => safeSetItem(NOTE_STYLE_KEY, noteStyle), [noteStyle]);
  useEffect(() => safeSetItem(REMINDER_STYLE_KEY, reminderStyle), [reminderStyle]);
  useEffect(() => safeSetItem(WHITE_TEXT_KEY, String(useWhiteText)), [useWhiteText]);
  useEffect(() => safeSetItem(COLORED_HEADER_KEY, String(coloredEditorHeader)), [coloredEditorHeader]);
  useEffect(() => safeSetItem(SHOW_WEATHER_KEY, String(showWeather)), [showWeather]);
  useEffect(() => safeSetItem(SHOW_MOON_KEY, String(showMoonPhase)), [showMoonPhase]);
  useEffect(() => safeSetItem(SHOW_SUN_KEY, String(showSunTimes)), [showSunTimes]);
  useEffect(() => {
    safeSetItem(ACCENT_COLOR_KEY, accentColor);
    document.documentElement.classList.remove('accent-violet', 'accent-emerald', 'accent-amber', 'accent-rose');
    if (accentColor !== 'sky') {
      document.documentElement.classList.add(`accent-${accentColor}`);
    }
  }, [accentColor]);
  useEffect(() => safeSetItem(EDITOR_FONT_KEY, editorFont), [editorFont]);
  useEffect(() => safeSetItem(EDITOR_FONT_SIZE_KEY, editorFontSize), [editorFontSize]);
  useEffect(() => safeSetItem(EDITOR_WIDTH_KEY, editorWidth), [editorWidth]);
  useEffect(() => safeSetItem(ATTACHMENT_FOLDER_KEY, attachmentFolder), [attachmentFolder]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 1800);
  };

  const loadFromDirectoryHandle = async (handle: FileSystemDirectoryHandle, silent = false) => {
    if (!silent) setVaultError(null);
    const permitted = await verifyVaultPermission(handle, !silent);
    if (!permitted) {
      if (!silent) setVaultError('Permission to read/write the vault folder was denied.');
      return;
    }
    const {
      notes: vaultNotes,
      folders: vaultFolders,
      imageMap: vaultImageMap,
      vaultImages: loadedImages,
      vaultBases: loadedBases,
      vaultCanvases: loadedCanvases,
      vaultFiles: loadedFiles,
    } = await readVaultNotes(handle);
    const vaultReminders = await readRemindersFromVault(handle);

    previousPathRef.current = {};
    vaultNotes.forEach((n) => {
      previousPathRef.current[n.id] = n.filePath;
    });

    setVaultHandle(handle);
    setSavedVaultHandle(handle);
    setNeedsReconnect(false);
    // Only force-remount Editor when explicitly opening/reconnecting/reloading,
    // never on silent background focus refresh (which would clear Ctrl+Z undo history).
    if (!silent) {
      setVaultGen((g) => g + 1);
    }
    setVaultName(handle.name);
    setVaultMode('fs-access');
    setNotes(vaultNotes);
    setFolders(vaultFolders);
    setImageMap(vaultImageMap);
    setVaultImages(loadedImages);
    setVaultBases(loadedBases);
    setVaultCanvases(loadedCanvases);
    setVaultFiles(loadedFiles);
    setReminders(vaultReminders);
    const lastId = safeGetItem(LAST_NOTE_KEY);
    setSelectedNoteId((prev) => {
      if (prev && vaultNotes.some((n) => n.id === prev)) return prev;
      if (lastId && vaultNotes.some((n) => n.id === lastId)) return lastId;
      return vaultNotes[0]?.id || null;
    });
    setLastSynced(Date.now());
    setSyncStatus('saved');

    // Cache a lightweight snapshot for instant startup if browser resets folder permission on reload
    try {
      const cachePayload = JSON.stringify({
        vaultName: handle.name,
        notes: vaultNotes,
        folders: vaultFolders,
        reminders: vaultReminders,
      });
      if (cachePayload.length < 3_500_000) {
        safeSetItem(VAULT_CACHE_KEY, cachePayload);
      }
    } catch {
      // ignore quota errors
    }
  };

  const handleOpenVaultPicker = async () => {
    try {
      const handle = await pickVaultDirectory();
      await loadFromDirectoryHandle(handle);
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error('Failed to open vault:', err);
        setVaultError(err?.message || 'Could not open the selected folder.');
      }
    }
  };

  const handleReconnectSavedVault = async () => {
    if (!savedVaultHandle) return;
    try {
      await loadFromDirectoryHandle(savedVaultHandle);
    } catch (err: any) {
      console.error('Failed to reconnect vault:', err);
      setVaultError('Could not reconnect to the previous vault. Please select the folder again.');
    }
  };

  const handleRefreshVault = async () => {
    if (!vaultHandle) return;
    try {
      setSyncStatus('saving');
      await loadFromDirectoryHandle(vaultHandle);
    } catch (err) {
      console.error('Failed to refresh vault:', err);
      setSyncStatus('error');
    }
  };

  const handleFallbackFolderSelect = async (files: FileList) => {
    const {
      vaultName: name,
      notes: loadedNotes,
      folders: loadedFolders,
      imageMap: loadedImageMap,
      vaultImages: loadedImages,
      vaultBases: loadedBases,
      vaultCanvases: loadedCanvases,
      vaultFiles: loadedFiles,
    } = await readNotesFromFileList(files);
    setVaultHandle(null);
    setVaultName(name);
    setVaultMode('readonly-folder');
    setNotes(loadedNotes);
    setFolders(loadedFolders);
    setImageMap(loadedImageMap);
    setVaultImages(loadedImages);
    setVaultBases(loadedBases);
    setVaultCanvases(loadedCanvases);
    setVaultFiles(loadedFiles);
    setSelectedNoteId(loadedNotes[0]?.id || null);
    setLastSynced(Date.now());
  };

  const handleCreateFolder = async (folderName: string): Promise<string | null> => {
    const clean = folderName
      .replace(/\\/g, '/')
      .split('/')
      .map((p) => p.replace(/[<>:"|?*\x00-\x1F]/g, '').trim())
      .filter(Boolean)
      .join('/');
    if (!clean) return null;

    if (vaultMode === 'fs-access' && vaultHandle) {
      try {
        const created = await createVaultFolder(vaultHandle, clean);
        setFolders((prev) => (prev.includes(created) ? prev : [...prev, created].sort()));
        showToast(`Created folder "${created}"`);
        return created;
      } catch (err) {
        console.error('Failed to create folder:', err);
        return null;
      }
    } else {
      setFolders((prev) => (prev.includes(clean) ? prev : [...prev, clean].sort()));
      return clean;
    }
  };

  const handleSaveVaultImage = async (file: File): Promise<{ src: string; embedName?: string } | null> => {
    if (vaultMode === 'fs-access' && vaultHandle) {
      const { embedName, blobUrl } = await saveImageToVault(vaultHandle, file, attachmentFolder);
      setImageMap((prev) => {
        const next = new Map(prev);
        next.set(embedName.toLowerCase(), blobUrl);
        const base = embedName.split('/').pop()?.toLowerCase();
        if (base) next.set(base, blobUrl);
        return next;
      });
      const extMatch = embedName.match(/\.([a-zA-Z0-9]+)$/);
      const lastSlash = embedName.lastIndexOf('/');
      setVaultImages((prev) => [
        {
          id: embedName,
          name: (lastSlash >= 0 ? embedName.slice(lastSlash + 1) : embedName).replace(/\.[^.]+$/, ''),
          filePath: embedName,
          folder: lastSlash >= 0 ? embedName.slice(0, lastSlash) : '',
          url: blobUrl,
          ext: (extMatch?.[1] || 'PNG').toUpperCase(),
          size: file.size,
          lastModified: Date.now(),
        },
        ...prev,
      ]);
      return { src: blobUrl, embedName };
    }
    return null;
  };

  const handleSaveVaultAttachment = async (
    file: File
  ): Promise<{ fileName: string; blobUrl: string; ext: string } | null> => {
    if (vaultMode === 'fs-access' && vaultHandle) {
      const saved = await saveAttachmentToVault(vaultHandle, file, attachmentFolder);
      setImageMap((prev) => {
        const next = new Map(prev);
        next.set(saved.fileName.toLowerCase(), saved.blobUrl);
        const base = saved.fileName.split('/').pop()?.toLowerCase();
        if (base) next.set(base, saved.blobUrl);
        return next;
      });
      showToast(`Added ${saved.fileName} to vault`);
      return saved;
    }
    return null;
  };

  const handleCreateCanvas = async () => {
    const defaultName = `Canvas ${format(new Date(), 'yyyy-MM-dd')}`;
    const rawInput = window.prompt('New Obsidian Canvas name:', defaultName);
    if (!rawInput) return;
    const cleaned = rawInput
      .trim()
      .replace(/\.canvas$/i, '')
      .replace(/[\\/:*?"<>|]/g, '-')
      .trim();
    if (!cleaned) return;

    const existingPaths = new Set(vaultCanvases.map((c) => c.filePath.toLowerCase()));
    let name = cleaned;
    let filePath = `${name}.canvas`;
    let counter = 2;
    while (existingPaths.has(filePath.toLowerCase())) {
      name = `${cleaned} (${counter++})`;
      filePath = `${name}.canvas`;
    }

    const initialRaw = JSON.stringify({ nodes: [], edges: [] }, null, 2);
    const newCanvas: VaultCanvas = {
      id: filePath,
      name,
      filePath,
      folder: '',
      rawContent: initialRaw,
      lastModified: Date.now(),
    };

    if (vaultMode === 'fs-access' && vaultHandle) {
      try {
        setSyncStatus('saving');
        await writeVaultTextFile(vaultHandle, filePath, initialRaw);
        setSyncStatus('saved');
        setLastSynced(Date.now());
      } catch (err) {
        console.error('Failed to create canvas in vault:', err);
        setSyncStatus('error');
        showToast('Failed to create canvas file in vault');
        return;
      }
    }

    setVaultCanvases((prev) => [newCanvas, ...prev]);
    setIsGraphViewOpen(false);
    setSelectedImageId(null);
    setSelectedBaseId(null);
    setSelectedCanvasId(newCanvas.id);
    if (view !== 'active') setView('active');
    showToast(`Created ${filePath}`);
  };

  const handleSaveCanvas = async (canvasId: string, newRawJson: string) => {
    const target = vaultCanvases.find((c) => c.id === canvasId);
    setVaultCanvases((prev) =>
      prev.map((c) =>
        c.id === canvasId ? { ...c, rawContent: newRawJson, lastModified: Date.now() } : c
      )
    );
    if (target && vaultMode === 'fs-access' && vaultHandle) {
      try {
        setSyncStatus('saving');
        await writeVaultTextFile(vaultHandle, target.filePath, newRawJson);
        setSyncStatus('saved');
        setLastSynced(Date.now());
      } catch (err) {
        console.error('Failed to save canvas:', err);
        setSyncStatus('error');
      }
    }
  };

  const handleDeleteBase = async (baseId: string) => {
    const target = vaultBases.find((b) => b.id === baseId);
    if (!target) return;
    if (!window.confirm(`Permanently delete "${target.filePath}" from your vault?`)) return;

    if (vaultMode === 'fs-access' && vaultHandle) {
      try {
        await deleteNoteFromVault(vaultHandle, target.filePath);
        setLastSynced(Date.now());
      } catch (err) {
        console.error('Failed to delete base from vault:', err);
        showToast(`Failed to delete ${target.filePath}`);
        return;
      }
    }

    setVaultBases((prev) => prev.filter((b) => b.id !== baseId));
    setVaultFiles((prev) => prev.filter((f) => f.filePath !== target.filePath));
    if (selectedBaseId === baseId) setSelectedBaseId(null);
    showToast(`Deleted ${target.filePath}`);
  };

  const handleDeleteCanvas = async (canvasId: string) => {
    const target = vaultCanvases.find((c) => c.id === canvasId);
    if (!target) return;
    if (!window.confirm(`Permanently delete "${target.filePath}" from your vault?`)) return;

    if (vaultMode === 'fs-access' && vaultHandle) {
      try {
        await deleteNoteFromVault(vaultHandle, target.filePath);
        setLastSynced(Date.now());
      } catch (err) {
        console.error('Failed to delete canvas from vault:', err);
        showToast(`Failed to delete ${target.filePath}`);
        return;
      }
    }

    setVaultCanvases((prev) => prev.filter((c) => c.id !== canvasId));
    setVaultFiles((prev) => prev.filter((f) => f.filePath !== target.filePath));
    if (selectedCanvasId === canvasId) setSelectedCanvasId(null);
    showToast(`Deleted ${target.filePath}`);
  };

  const handleUseBrowserStorage = () => {
    const savedNotes = safeGetItem(LOCAL_NOTES_KEY);
    const savedReminders = safeGetItem(LOCAL_REMINDERS_KEY);
    const parsedNotes: Note[] = savedNotes ? JSON.parse(savedNotes) : [];
    const parsedReminders: Reminder[] = savedReminders ? JSON.parse(savedReminders) : [];
    setVaultHandle(null);
    setVaultName('Browser Local Storage');
    setVaultMode('local-browser');
    setNotes(parsedNotes);
    setReminders(parsedReminders);
    setSelectedNoteId(parsedNotes[0]?.id || null);
  };

  const handleDisconnectVault = async () => {
    await clearSavedVaultHandle();
    setVaultHandle(null);
    setSavedVaultHandle(null);
    setVaultName(null);
    setVaultMode('none');
    setNotes([]);
    setFolders([]);
    setReminders([]);
    setSelectedNoteId(null);
  };

  const scheduleVaultSave = (noteId: string) => {
    if (vaultMode !== 'fs-access' || !vaultHandle) return;
    setSyncStatus('saving');

    if (saveTimeoutRef.current[noteId]) {
      clearTimeout(saveTimeoutRef.current[noteId]);
    }

    saveTimeoutRef.current[noteId] = setTimeout(async () => {
      try {
        const latestNote = notesRef.current.find((n) => n.id === noteId);
        if (!latestNote) return;
        const prevPath = previousPathRef.current[noteId];
        await writeNoteToVault(vaultHandle, latestNote, prevPath);
        previousPathRef.current[noteId] = latestNote.filePath;
        delete saveTimeoutRef.current[noteId];
        setSyncStatus('saved');
        setLastSynced(Date.now());
      } catch (error) {
        console.error('Failed to save note to vault:', error);
        setSyncStatus('error');
      }
    }, 450);
  };

  const handleAddNote = async (initialTitle?: string) => {
    const baseTitle = initialTitle || format(new Date(), 'MMMM do - h-mma');
    const existingPaths = new Set(notesRef.current.map((n) => n.filePath.toLowerCase()));
    let title = baseTitle;
    let filePath = buildFilePath('', title);
    let counter = 2;
    while (existingPaths.has(filePath.toLowerCase())) {
      title = `${baseTitle} (${counter++})`;
      filePath = buildFilePath('', title);
    }

    const id = generateId();
    const newNote: Note = {
      id,
      filePath,
      folder: '',
      title,
      content: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      color: 'default',
      tags: [],
      icon: 'FileText',
      isPinned: false,
      isTrashed: false,
      isSubmittal: false,
    };

    previousPathRef.current[id] = filePath;
    setNotes((prev) => [newNote, ...prev]);
    setSelectedNoteId(id);
    if (view === 'archive') setView('active');

    if (vaultMode === 'fs-access' && vaultHandle) {
      try {
        setSyncStatus('saving');
        await writeNoteToVault(vaultHandle, newNote);
        setSyncStatus('saved');
        setLastSynced(Date.now());
      } catch (error) {
        console.error('Failed to create note in vault:', error);
        setSyncStatus('error');
      }
    }
  };

  // Auto-refresh vault silently on window focus when no local edits are pending
  useEffect(() => {
    if (vaultMode !== 'fs-access' || !vaultHandle) return;
    const onFocus = () => {
      const now = Date.now();
      if (now - lastFocusRefreshRef.current < 5000) return;
      if (Object.keys(saveTimeoutRef.current).length > 0) return;
      lastFocusRefreshRef.current = now;
      loadFromDirectoryHandle(vaultHandle, true).catch(() => {});
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [vaultMode, vaultHandle]);

  // Global keyboard shortcuts: Ctrl/Cmd+K or O (Quick Switcher), Ctrl+Shift+F (Focus Mode), Esc (Exit Focus), Ctrl/Cmd+S (save now)
  useEffect(() => {
    const onKeyDown = async (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFocusMode && !isQuickSwitcherOpen) {
        setIsFocusMode(false);
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 'k' || key === 'o') {
        e.preventDefault();
        setIsQuickSwitcherOpen((v) => !v);
      } else if (key === 'f' && e.shiftKey) {
        e.preventDefault();
        setIsFocusMode((v) => !v);
      } else if (key === 's') {
        e.preventDefault();
        if (vaultMode === 'fs-access' && vaultHandle && selectedNoteId) {
          if (saveTimeoutRef.current[selectedNoteId]) {
            clearTimeout(saveTimeoutRef.current[selectedNoteId]);
            delete saveTimeoutRef.current[selectedNoteId];
          }
          const latestNote = notesRef.current.find((n) => n.id === selectedNoteId);
          if (latestNote) {
            try {
              setSyncStatus('saving');
              await writeNoteToVault(vaultHandle, latestNote, previousPathRef.current[selectedNoteId]);
              previousPathRef.current[selectedNoteId] = latestNote.filePath;
              setSyncStatus('saved');
              setLastSynced(Date.now());
              showToast('Saved to Obsidian vault');
            } catch {
              setSyncStatus('error');
            }
          }
        } else {
          showToast('Saved locally');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [vaultMode, vaultHandle, selectedNoteId, isFocusMode, isQuickSwitcherOpen]);

  // Keep Workspace Tabs in sync with whichever item is currently active
  useEffect(() => {
    let active: WorkspaceTab | null = null;
    if (selectedCanvasId) active = { kind: 'canvas', id: selectedCanvasId };
    else if (selectedBaseId) active = { kind: 'base', id: selectedBaseId };
    else if (selectedImageId) active = { kind: 'image', id: selectedImageId };
    else if (selectedNoteId) active = { kind: 'note', id: selectedNoteId };
    if (!active) return;
    setOpenTabs((prev) => {
      if (prev.some((t) => t.kind === active!.kind && t.id === active!.id)) return prev;
      return [...prev.slice(-11), active!];
    });
  }, [selectedNoteId, selectedCanvasId, selectedBaseId, selectedImageId]);

  const handleUpdateNote = (id: string, updates: Partial<Note>) => {
    setNotes((prev) => {
      const otherPaths = new Set(
        prev.filter((n) => n.id !== id).map((n) => n.filePath.toLowerCase())
      );
      return prev.map((note) => {
        if (note.id !== id) return note;
        let nextTitle = updates.title !== undefined ? updates.title : note.title;
        const nextFolder = updates.folder !== undefined ? updates.folder : note.folder;
        let nextFilePath =
          updates.title !== undefined || updates.folder !== undefined
            ? buildFilePath(nextFolder, nextTitle)
            : note.filePath;

        // Prevent overwriting another existing .md note on rename/move
        if (
          (updates.title !== undefined || updates.folder !== undefined) &&
          otherPaths.has(nextFilePath.toLowerCase())
        ) {
          const base = nextTitle || 'Untitled Note';
          let counter = 2;
          while (otherPaths.has(buildFilePath(nextFolder, `${base} (${counter})`).toLowerCase())) {
            counter++;
          }
          nextTitle = `${base} (${counter})`;
          nextFilePath = buildFilePath(nextFolder, nextTitle);
        }

        return {
          ...note,
          ...updates,
          title: nextTitle,
          folder: nextFolder,
          filePath: nextFilePath,
          updatedAt: updates.updatedAt ?? note.updatedAt,
        };
      });
    });
    scheduleVaultSave(id);
  };

  const handleDeleteNote = async (id: string) => {
    const note = notesRef.current.find((n) => n.id === id);
    if (!note) return;

    if (note.isTrashed) {
      // Permanent delete
      setNotes((prev) => prev.filter((n) => n.id !== id));
      if (selectedNoteId === id) setSelectedNoteId(null);

      if (vaultMode === 'fs-access' && vaultHandle) {
        try {
          await deleteNoteFromVault(vaultHandle, previousPathRef.current[id] || note.filePath);
          delete previousPathRef.current[id];
          setLastSynced(Date.now());
        } catch (error) {
          console.error('Failed to delete note from vault:', error);
        }
      }
    } else {
      handleUpdateNote(id, { folder: 'Archive', isTrashed: true, isPinned: false });
      if (selectedNoteId === id) setSelectedNoteId(null);
      showToast('Moved to Archive folder');
    }
  };

  const handleArchiveNote = (id: string) => {
    handleUpdateNote(id, { folder: 'Archive', isTrashed: true, isPinned: false });
    if (selectedNoteId === id) setSelectedNoteId(null);
    showToast('Moved to Archive folder');
  };

  const handleRestoreNote = (id: string) => {
    handleUpdateNote(id, { folder: '', isTrashed: false, isSubmittal: false });
    showToast('Restored to Vault Root');
  };

  const handleMoveNoteToFolder = (id: string, targetFolder: string) => {
    const note = notesRef.current.find((n) => n.id === id);
    if (!note || note.folder === targetFolder) return;
    handleUpdateNote(id, { folder: targetFolder, isTrashed: false });
    showToast(targetFolder ? `Moved to "${targetFolder}"` : 'Moved to Vault Root');
  };

  const handleDuplicateNote = async (id: string) => {
    const src = notesRef.current.find((n) => n.id === id);
    if (!src) return;
    const existingPaths = new Set(notesRef.current.map((n) => n.filePath.toLowerCase()));
    const baseTitle = `${src.title || 'Untitled Note'} Copy`;
    let title = baseTitle;
    let filePath = buildFilePath(src.folder, title);
    let counter = 2;
    while (existingPaths.has(filePath.toLowerCase())) {
      title = `${baseTitle} (${counter++})`;
      filePath = buildFilePath(src.folder, title);
    }

    const newId = generateId();
    const copy: Note = {
      ...src,
      id: newId,
      title,
      filePath,
      isPinned: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    previousPathRef.current[newId] = filePath;
    setNotes((prev) => [copy, ...prev]);
    setSelectedNoteId(newId);

    if (vaultMode === 'fs-access' && vaultHandle) {
      try {
        await writeNoteToVault(vaultHandle, copy);
        setLastSynced(Date.now());
        showToast(`Duplicated "${src.title}"`);
      } catch (err) {
        console.error('Failed to duplicate note:', err);
      }
    }
  };

  const handleTagNote = (id: string, tag: string) => {
    const note = notesRef.current.find((n) => n.id === id);
    if (!note) return;
    if (tag === 'submittals') {
      handleUpdateNote(id, { isSubmittal: true, isTrashed: false, color: '#A78BFA' });
    } else if (!note.tags.includes(tag)) {
      handleUpdateNote(id, { tags: [...note.tags, tag] });
    }
  };

  const handleOpenWikilink = (target: string) => {
    const normalized = target.trim().toLowerCase();
    const match = notesRef.current.find(
      (n) =>
        n.title.toLowerCase() === normalized ||
        n.filePath.toLowerCase() === `${normalized}.md` ||
        n.filePath.toLowerCase().endsWith(`/${normalized}.md`)
    );
    if (match) {
      if (match.isTrashed) setView('archive');
      else setView('active');
      setSelectedNoteId(match.id);
    } else if (confirm(`Note "${target}" doesn't exist yet. Create it in your vault?`)) {
      handleAddNote(target);
    }
  };

  const handleAddReminder = async (text: string, dueDate: number, icon?: string) => {
    const newReminder: Reminder = {
      id: generateId(),
      text,
      dueDate,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      icon,
    };
    const next = [...reminders, newReminder].sort((a, b) => a.dueDate - b.dueDate);
    setReminders(next);
    if (vaultMode === 'fs-access' && vaultHandle) {
      await writeRemindersToVault(vaultHandle, next);
    }
  };

  const handleDeleteReminder = async (id: string) => {
    const next = reminders.filter((r) => r.id !== id);
    setReminders(next);
    if (vaultMode === 'fs-access' && vaultHandle) {
      await writeRemindersToVault(vaultHandle, next);
    }
  };

  if (vaultMode === 'none') {
    if (isAutoConnecting) {
      return (
        <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-950 text-slate-500 dark:text-slate-400 gap-3">
          <div className="w-7 h-7 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
          <span className="text-xs font-medium">Opening last vault...</span>
        </div>
      );
    }
    return (
      <VaultWelcome
        savedVaultName={savedVaultHandle?.name || null}
        onReconnectSavedVault={handleReconnectSavedVault}
        onOpenVaultPicker={handleOpenVaultPicker}
        onFallbackFolderSelect={handleFallbackFolderSelect}
        onUseBrowserStorage={handleUseBrowserStorage}
        errorMessage={vaultError}
      />
    );
  }

  const handleOpenDailyNote = async () => {
    const todayTitle = format(new Date(), 'yyyy-MM-dd');
    const existing = notesRef.current.find(
      (n) => !n.isTrashed && n.title.toLowerCase() === todayTitle.toLowerCase()
    );
    setIsGraphViewOpen(false);
    setSelectedImageId(null);
    setSelectedBaseId(null);
    setSelectedCanvasId(null);
    if (existing) {
      setView('active');
      setSelectedNoteId(existing.id);
      return;
    }

    const folder = folders.includes('Daily Notes') ? 'Daily Notes' : '';
    const filePath = buildFilePath(folder, todayTitle);
    const id = generateId();
    const newNote: Note = {
      id,
      filePath,
      folder,
      title: todayTitle,
      content: `<h2>${format(new Date(), 'EEEE, MMMM do, yyyy')}</h2><p></p>`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      color: 'default',
      tags: ['daily'],
      icon: 'Calendar',
      isPinned: false,
      isTrashed: false,
      isSubmittal: false,
    };

    previousPathRef.current[id] = filePath;
    setNotes((prev) => [newNote, ...prev]);
    setSelectedNoteId(id);
    setView('active');

    if (vaultMode === 'fs-access' && vaultHandle) {
      try {
        setSyncStatus('saving');
        await writeNoteToVault(vaultHandle, newNote);
        setSyncStatus('saved');
        setLastSynced(Date.now());
        showToast(`Created Daily Note ${todayTitle}`);
      } catch (err) {
        console.error('Failed to create daily note:', err);
        setSyncStatus('error');
      }
    }
  };

  const templates: NoteTemplate[] = [
    ...notes
      .filter((n) => !n.isTrashed && n.folder.toLowerCase().split('/')[0] === 'templates')
      .map((n) => ({
        id: `vault-tpl-${n.id}`,
        name: n.title,
        content: n.content,
        color: n.color,
        tags: n.tags,
        icon: n.icon,
        fromVault: true,
      })),
    ...BUILTIN_TEMPLATES,
  ];

  const handleCreateFromTemplate = async (tpl: NoteTemplate) => {
    const today = format(new Date(), 'yyyy-MM-dd');
    const baseTitle = `${tpl.name} — ${today}`;
    const existingPaths = new Set(notesRef.current.map((n) => n.filePath.toLowerCase()));
    let title = baseTitle;
    let filePath = buildFilePath('', title);
    let counter = 2;
    while (existingPaths.has(filePath.toLowerCase())) {
      title = `${baseTitle} (${counter++})`;
      filePath = buildFilePath('', title);
    }

    const id = generateId();
    const content = tpl.content.replace(/\{\{date\}\}/gi, today);
    const newNote: Note = {
      id,
      filePath,
      folder: '',
      title,
      content,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      color: tpl.color || 'default',
      tags: tpl.tags ? [...tpl.tags] : [],
      icon: tpl.icon || 'FileText',
      isPinned: false,
      isTrashed: false,
      isSubmittal: false,
    };

    previousPathRef.current[id] = filePath;
    setNotes((prev) => [newNote, ...prev]);
    setIsGraphViewOpen(false);
    setSelectedImageId(null);
    setSelectedBaseId(null);
    setSelectedCanvasId(null);
    setSelectedNoteId(id);
    setView('active');

    if (vaultMode === 'fs-access' && vaultHandle) {
      try {
        setSyncStatus('saving');
        await writeNoteToVault(vaultHandle, newNote);
        setSyncStatus('saved');
        setLastSynced(Date.now());
        showToast(`Created from "${tpl.name}"`);
      } catch (err) {
        console.error('Failed to save template note:', err);
        setSyncStatus('error');
      }
    }
  };

  const handleToggleSplitPane = () => {
    if (splitNoteId) {
      setSplitNoteId(null);
      return;
    }
    const other = notes.find((n) => !n.isTrashed && n.id !== selectedNoteId);
    setSplitNoteId(other?.id || selectedNoteId || null);
  };

  const selectedNote = notes.find((n) => n.id === selectedNoteId);
  const splitNote = splitNoteId ? notes.find((n) => n.id === splitNoteId) : null;
  const selectedImage = vaultImages.find((img) => img.id === selectedImageId);
  const selectedBase = vaultBases.find((b) => b.id === selectedBaseId);
  const selectedCanvas = vaultCanvases.find((c) => c.id === selectedCanvasId);
  const allTags = Array.from(new Set(notes.flatMap((n) => n.tags)));

  const resolvedTabs: ResolvedWorkspaceTab[] = openTabs
    .map((tab): ResolvedWorkspaceTab | null => {
      if (tab.kind === 'note') {
        const n = notes.find((x) => x.id === tab.id && !x.isTrashed);
        return n ? { ...tab, title: n.title || 'Untitled Note', color: n.color } : null;
      }
      if (tab.kind === 'canvas') {
        const c = vaultCanvases.find((x) => x.id === tab.id);
        return c ? { ...tab, title: c.name } : null;
      }
      if (tab.kind === 'base') {
        const b = vaultBases.find((x) => x.id === tab.id);
        return b ? { ...tab, title: b.name } : null;
      }
      if (tab.kind === 'image') {
        const img = vaultImages.find((x) => x.id === tab.id);
        return img ? { ...tab, title: img.name } : null;
      }
      return null;
    })
    .filter((t): t is ResolvedWorkspaceTab => t !== null);

  const activeTabKey = isGraphViewOpen
    ? null
    : selectedCanvasId
    ? `canvas:${selectedCanvasId}`
    : selectedBaseId
    ? `base:${selectedBaseId}`
    : selectedImageId
    ? `image:${selectedImageId}`
    : selectedNoteId
    ? `note:${selectedNoteId}`
    : null;

  const activateTab = (tab: WorkspaceTab) => {
    setIsGraphViewOpen(false);
    setSelectedNoteId(tab.kind === 'note' ? tab.id : null);
    setSelectedCanvasId(tab.kind === 'canvas' ? tab.id : null);
    setSelectedBaseId(tab.kind === 'base' ? tab.id : null);
    setSelectedImageId(tab.kind === 'image' ? tab.id : null);
  };

  const handleCloseTab = (tab: WorkspaceTab) => {
    const key = `${tab.kind}:${tab.id}`;
    const idx = resolvedTabs.findIndex((t) => `${t.kind}:${t.id}` === key);
    const remaining = resolvedTabs.filter((t) => `${t.kind}:${t.id}` !== key);
    setOpenTabs(remaining.map(({ kind, id }) => ({ kind, id })));

    if (activeTabKey === key) {
      const next = remaining[Math.max(0, idx - 1)] || remaining[0];
      if (next) {
        activateTab(next);
      } else {
        setSelectedNoteId(null);
        setSelectedCanvasId(null);
        setSelectedBaseId(null);
        setSelectedImageId(null);
      }
    }
  };

  const quickCommands: QuickSwitcherCommand[] = [
    { id: 'cmd-new-note', label: 'New Note', hint: 'Create a blank note', icon: 'note', action: () => handleAddNote() },
    { id: 'cmd-new-canvas', label: 'New Canvas', hint: 'Create an Obsidian .canvas file', icon: 'canvas', action: () => handleCreateCanvas() },
    { id: 'cmd-daily', label: "Open Today's Daily Note", hint: format(new Date(), 'yyyy-MM-dd'), icon: 'daily', action: () => handleOpenDailyNote() },
    { id: 'cmd-focus', label: isFocusMode ? 'Exit Focus Mode' : 'Enter Focus / Zen Mode', hint: 'Ctrl+Shift+F', icon: 'focus', action: () => setIsFocusMode((v) => !v) },
    { id: 'cmd-graph', label: isGraphViewOpen ? 'Close Graph View' : 'Open Graph View', hint: 'Visualize linked notes', icon: 'graph', action: () => setIsGraphViewOpen((v) => !v) },
    { id: 'cmd-split', label: splitNoteId ? 'Close Split Pane' : 'Toggle Split Pane', hint: 'Side-by-side notes', icon: 'split', action: () => handleToggleSplitPane() },
    { id: 'cmd-vault', label: 'Switch Obsidian Vault', hint: vaultName || 'Local', icon: 'vault', action: () => handleOpenVaultPicker() },
    { id: 'cmd-settings', label: 'Open Settings', hint: 'Themes, fonts & widgets', icon: 'settings', action: () => setIsSettingsOpen(true) },
  ];

  return (
    <div
      className={cn(
        'flex h-screen font-sans text-slate-900 dark:text-slate-100 overflow-hidden transition-colors duration-300',
        theme === 'black' ? 'bg-black' : 'bg-slate-200/70 dark:bg-slate-950',
        !isMobile && 'p-2.5 gap-2.5'
      )}
    >
      {!isFocusMode && (!isMobile || (!selectedNoteId && !selectedImageId && !selectedBaseId && !selectedCanvasId && !isGraphViewOpen)) && (
        <div className={cn('no-print h-full shrink-0 flex', isMobile ? 'w-full' : '')}>
          <Sidebar
            notes={notes}
            selectedNoteId={selectedNoteId}
            onSelectNote={(id) => {
              setIsGraphViewOpen(false);
              setSelectedImageId(null);
              setSelectedBaseId(null);
              setSelectedCanvasId(null);
              setSelectedNoteId(id);
            }}
            onAddNote={() => {
              setIsGraphViewOpen(false);
              setSelectedImageId(null);
              setSelectedBaseId(null);
              setSelectedCanvasId(null);
              handleAddNote();
            }}
            sortBy={sortBy}
            onSortChange={setSortBy}
            groupBy={groupBy}
            onGroupChange={setGroupBy}
            theme={theme}
            view={view}
            onViewChange={setView}
            folders={folders}
            onMoveNoteToFolder={handleMoveNoteToFolder}
            onCreateFolder={handleCreateFolder}
            vaultImages={vaultImages}
            selectedImageId={selectedImageId}
            onSelectImage={(id) => {
              setIsGraphViewOpen(false);
              setSelectedNoteId(null);
              setSelectedBaseId(null);
              setSelectedCanvasId(null);
              setSelectedImageId(id);
            }}
            vaultBases={vaultBases}
            selectedBaseId={selectedBaseId}
            onSelectBase={(id) => {
              setIsGraphViewOpen(false);
              setSelectedNoteId(null);
              setSelectedImageId(null);
              setSelectedCanvasId(null);
              setSelectedBaseId(id);
            }}
            vaultCanvases={vaultCanvases}
            selectedCanvasId={selectedCanvasId}
            onSelectCanvas={(id) => {
              setIsGraphViewOpen(false);
              setSelectedNoteId(null);
              setSelectedImageId(null);
              setSelectedBaseId(null);
              setSelectedCanvasId(id);
            }}
            searchInputRef={searchInputRef}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onArchiveNote={handleArchiveNote}
            onRestoreNote={handleRestoreNote}
            onDeleteNote={handleDeleteNote}
            onUpdateNote={handleUpdateNote}
            onDuplicateNote={handleDuplicateNote}
            onOpenInSplitPane={(id) => {
              setIsGraphViewOpen(false);
              setSelectedImageId(null);
              setSelectedBaseId(null);
              setSelectedCanvasId(null);
              if (!selectedNoteId) setSelectedNoteId(id);
              else setSplitNoteId(id);
            }}
            onTagNote={handleTagNote}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={() => {
              setIsSidebarCollapsed((prev) => {
                const next = !prev;
                manualCollapseRef.current = next;
                return next;
              });
            }}
            onOpenSettings={() => setIsSettingsOpen(true)}
            reminders={reminders}
            onAddReminder={handleAddReminder}
            onDeleteReminder={handleDeleteReminder}
            noteStyle={noteStyle}
            reminderStyle={reminderStyle}
            useWhiteText={useWhiteText}
            coloredHeader={coloredEditorHeader}
            showWeather={showWeather}
            showMoonPhase={showMoonPhase}
            showSunTimes={showSunTimes}
            vaultName={vaultName}
            vaultMode={vaultMode}
            syncStatus={syncStatus}
            lastSynced={lastSynced}
            onOpenVault={handleOpenVaultPicker}
            onRefreshVault={handleRefreshVault}
            onOpenDailyNote={handleOpenDailyNote}
            onCreateCanvas={handleCreateCanvas}
            onDeleteBase={handleDeleteBase}
            onDeleteCanvas={handleDeleteCanvas}
            onToggleGraphView={() => setIsGraphViewOpen((v) => !v)}
            onOpenQuickSwitcher={() => setIsQuickSwitcherOpen(true)}
            onToggleFocusMode={() => setIsFocusMode((v) => !v)}
            isFocusMode={isFocusMode}
            imageMap={imageMap}
            templates={templates}
            onCreateFromTemplate={handleCreateFromTemplate}
            isGraphViewOpen={isGraphViewOpen}
            isMobile={isMobile}
            sidebarWidth={sidebarWidth}
            version={VERSION}
          />
          {!isMobile && !isSidebarCollapsed && (
            <div
              onMouseDown={(e) => {
                e.preventDefault();
                setIsResizingSidebar(true);
              }}
              title="Drag to resize sidebar"
              className={cn(
                'w-1.5 -mr-1.5 ml-1 h-full cursor-col-resize rounded-full transition-colors shrink-0',
                isResizingSidebar ? 'bg-sky-400/70' : 'hover:bg-sky-400/40'
              )}
            />
          )}
        </div>
      )}

      <main className="flex-1 relative min-w-0 h-full flex flex-col gap-2">
        {!isMobile && !isFocusMode && resolvedTabs.length > 0 && (
          <div className="no-print">
            <WorkspaceTabs
              tabs={resolvedTabs}
              activeKey={activeTabKey}
              onSelectTab={activateTab}
              onCloseTab={handleCloseTab}
              onAddNote={() => {
                setIsGraphViewOpen(false);
                setSelectedImageId(null);
                setSelectedBaseId(null);
                setSelectedCanvasId(null);
                handleAddNote();
              }}
              isFocusMode={isFocusMode}
              onToggleFocusMode={() => setIsFocusMode((v) => !v)}
            />
          </div>
        )}
        {isFocusMode && (
          <button
            type="button"
            onClick={() => setIsFocusMode(false)}
            className="no-print fixed bottom-10 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 shadow-xl opacity-40 hover:opacity-100 transition-opacity cursor-pointer"
          >
            Exit Focus (Esc)
          </button>
        )}
        <div className="flex-1 min-h-0 relative">
        <AnimatePresence mode="wait">
          {isGraphViewOpen ? (
            <motion.div
              key="graph-view"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="h-full"
            >
              <GraphView
                notes={notes}
                onOpenNote={(id) => {
                  setIsGraphViewOpen(false);
                  setSelectedImageId(null);
                  setSelectedBaseId(null);
                  setSelectedCanvasId(null);
                  setSelectedNoteId(id);
                }}
                onClose={() => setIsGraphViewOpen(false)}
              />
            </motion.div>
          ) : selectedCanvas ? (
            <motion.div
              key={selectedCanvas.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="h-full"
            >
              <CanvasViewer
                canvas={selectedCanvas}
                notes={notes}
                imageMap={imageMap}
                onSaveCanvas={handleSaveCanvas}
                onDelete={() => handleDeleteCanvas(selectedCanvas.id)}
                onOpenFilePath={(filePath) => {
                  const lower = filePath.toLowerCase();
                  const noteMatch = notes.find(
                    (n) => n.filePath.toLowerCase() === lower || `${n.title.toLowerCase()}.md` === lower
                  );
                  if (noteMatch) {
                    setSelectedCanvasId(null);
                    setSelectedNoteId(noteMatch.id);
                    return;
                  }
                  const imgMatch = vaultImages.find((i) => i.filePath.toLowerCase() === lower);
                  if (imgMatch) {
                    setSelectedCanvasId(null);
                    setSelectedImageId(imgMatch.id);
                  }
                }}
                isMobile={isMobile}
                onBack={() => setSelectedCanvasId(null)}
              />
            </motion.div>
          ) : selectedBase ? (
            <motion.div
              key={selectedBase.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="h-full"
            >
              <BaseViewer
                base={selectedBase}
                vaultFiles={vaultFiles}
                onDelete={() => handleDeleteBase(selectedBase.id)}
                onOpenFile={(file) => {
                  const ext = file.ext.toLowerCase();
                  if (ext === 'md') {
                    const match = notes.find((n) => n.filePath === file.filePath);
                    if (match) {
                      setSelectedBaseId(null);
                      setSelectedImageId(null);
                      setSelectedNoteId(match.id);
                    }
                  } else {
                    const img = vaultImages.find((i) => i.filePath === file.filePath);
                    if (img) {
                      setSelectedBaseId(null);
                      setSelectedNoteId(null);
                      setSelectedImageId(img.id);
                    }
                  }
                }}
                onReadTextFile={
                  vaultMode === 'fs-access' && vaultHandle
                    ? (filePath) => readVaultTextFile(vaultHandle, filePath)
                    : undefined
                }
                isMobile={isMobile}
                onBack={() => setSelectedBaseId(null)}
              />
            </motion.div>
          ) : selectedImage ? (
            <motion.div
              key={selectedImage.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="h-full flex flex-col border border-slate-300 dark:border-slate-700 rounded-xl shadow-md overflow-hidden bg-white dark:bg-[#07080a]"
            >
              <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {selectedImage.name} <span className="opacity-40 mx-0.5">&bull;</span> {selectedImage.ext}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(`![[${selectedImage.filePath}]]`);
                    }}
                    className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 hover:opacity-90 text-[11px] font-medium text-slate-800 dark:text-slate-100 transition-opacity"
                    title="Copy Obsidian embed syntax"
                  >
                    Copy ![[Embed]]
                  </button>
                  {isMobile && (
                    <button
                      onClick={() => setSelectedImageId(null)}
                      className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[11px]"
                    >
                      Back
                    </button>
                  )}
                </div>
              </div>
              <div className="flex-1 overflow-auto flex items-center justify-center p-6 bg-slate-50 dark:bg-[#07080a]">
                <img
                  src={selectedImage.url}
                  alt={selectedImage.name}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
                />
              </div>
            </motion.div>
          ) : selectedNote ? (
            <motion.div
              key={
                splitNote && !isMobile
                  ? `split-${selectedNote.id}-${splitNote.id}-${vaultGen}`
                  : `${selectedNote.id}-${vaultGen}`
              }
              initial={isMobile ? { x: '100%' } : { opacity: 0, y: 6 }}
              animate={{ x: 0, opacity: 1, y: 0 }}
              exit={isMobile ? { x: '100%' } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className={cn('h-full', splitNote && !isMobile && 'grid grid-cols-2 gap-2.5')}
            >
              <Editor
                note={selectedNote}
                notes={notes}
                folders={folders}
                imageMap={imageMap}
                onSaveImage={vaultMode === 'fs-access' ? handleSaveVaultImage : undefined}
                onSaveAttachment={vaultMode === 'fs-access' ? handleSaveVaultAttachment : undefined}
                onChange={(updates) => handleUpdateNote(selectedNote.id, updates)}
                onDelete={() => handleDeleteNote(selectedNote.id)}
                onRestore={() => handleRestoreNote(selectedNote.id)}
                onOpenWikilink={handleOpenWikilink}
                onSelectNote={(id) => {
                  setIsGraphViewOpen(false);
                  setSelectedImageId(null);
                  setSelectedBaseId(null);
                  setSelectedCanvasId(null);
                  setSelectedNoteId(id);
                }}
                onCreateFolder={handleCreateFolder}
                onAddNote={() => handleAddNote()}
                onOpenSettings={() => setIsSettingsOpen(true)}
                onNotify={showToast}
                onToggleSplitPane={handleToggleSplitPane}
                isSplitActive={Boolean(splitNote)}
                allTags={allTags}
                coloredHeader={coloredEditorHeader}
                editorFont={editorFont}
                editorFontSize={editorFontSize}
                editorWidth={isFocusMode ? 'prose' : editorWidth}
                isFocusMode={isFocusMode}
                isMobile={isMobile}
                onBack={() => setSelectedNoteId(null)}
              />
              {splitNote && !isMobile && (
                <Editor
                  note={splitNote}
                  notes={notes}
                  folders={folders}
                  imageMap={imageMap}
                  onSaveImage={vaultMode === 'fs-access' ? handleSaveVaultImage : undefined}
                  onSaveAttachment={vaultMode === 'fs-access' ? handleSaveVaultAttachment : undefined}
                  onChange={(updates) => handleUpdateNote(splitNote.id, updates)}
                  onDelete={() => handleDeleteNote(splitNote.id)}
                  onRestore={() => handleRestoreNote(splitNote.id)}
                  onOpenWikilink={handleOpenWikilink}
                  onSelectNote={(id) => setSplitNoteId(id)}
                  onCreateFolder={handleCreateFolder}
                  onAddNote={() => handleAddNote()}
                  onOpenSettings={() => setIsSettingsOpen(true)}
                  onNotify={showToast}
                  isSecondaryPane
                  onCloseSplitPane={() => setSplitNoteId(null)}
                  allTags={allTags}
                  coloredHeader={coloredEditorHeader}
                  editorFont={editorFont}
                  editorFontSize={editorFontSize}
                  editorWidth={editorWidth}
                  isMobile={false}
                />
              )}
            </motion.div>
          ) : !isMobile ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 gap-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#07080a]"
            >
              <div className="w-16 h-16 rounded-2xl bg-slate-200/50 dark:bg-slate-800/50 flex items-center justify-center shadow-inner">
                <svg
                  className="w-8 h-8 text-slate-400 dark:text-slate-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                  />
                </svg>
              </div>
              <p className="text-lg font-medium">Select a note or create a new one</p>
            </motion.div>
          ) : null}
        </AnimatePresence>
        </div>
      </main>

      <QuickSwitcherModal
        isOpen={isQuickSwitcherOpen}
        onClose={() => setIsQuickSwitcherOpen(false)}
        notes={notes}
        vaultCanvases={vaultCanvases}
        vaultBases={vaultBases}
        vaultImages={vaultImages}
        commands={quickCommands}
        onSelectNote={(id) => activateTab({ kind: 'note', id })}
        onSelectCanvas={(id) => activateTab({ kind: 'canvas', id })}
        onSelectBase={(id) => activateTab({ kind: 'base', id })}
        onSelectImage={(id) => activateTab({ kind: 'image', id })}
        onCreateNoteWithTitle={(title) => {
          setIsGraphViewOpen(false);
          setSelectedImageId(null);
          setSelectedBaseId(null);
          setSelectedCanvasId(null);
          handleAddNote(title);
        }}
      />

      {needsReconnect && savedVaultHandle && (
        <div className="no-print fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-900 border border-sky-400/70 shadow-2xl text-xs text-slate-100">
          <span>Viewing cached <strong>{savedVaultHandle.name}</strong></span>
          <button
            onClick={handleReconnectSavedVault}
            className="px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold transition-colors cursor-pointer"
          >
            Resume Live Sync
          </button>
        </div>
      )}

      <AnimatePresence>
        {toastMessage && (
          <motion.div
            key={toastMessage}
            initial={{ opacity: 0, y: 14, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 460, damping: 30 }}
            className="no-print fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 border border-slate-700 text-xs font-medium text-white shadow-2xl overflow-hidden"
          >
            <span>{toastMessage}</span>
            <motion.div
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: 2.5, ease: 'linear' }}
              className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-400 origin-left"
            />
          </motion.div>
        )}
      </AnimatePresence>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        geminiKey={geminiKey}
        onGeminiKeyChange={setGeminiKey}
        theme={theme}
        onThemeChange={setTheme}
        noteStyle={noteStyle}
        onNoteStyleChange={setNoteStyle}
        reminderStyle={reminderStyle}
        onReminderStyleChange={setReminderStyle}
        useWhiteText={useWhiteText}
        onWhiteTextChange={setUseWhiteText}
        coloredEditorHeader={coloredEditorHeader}
        onColoredEditorHeaderChange={setColoredEditorHeader}
        showWeather={showWeather}
        onShowWeatherChange={setShowWeather}
        showMoonPhase={showMoonPhase}
        onShowMoonPhaseChange={setShowMoonPhase}
        showSunTimes={showSunTimes}
        onShowSunTimesChange={setShowSunTimes}
        accentColor={accentColor}
        onAccentColorChange={setAccentColor}
        editorFont={editorFont}
        onEditorFontChange={setEditorFont}
        editorFontSize={editorFontSize}
        onEditorFontSizeChange={setEditorFontSize}
        editorWidth={editorWidth}
        onEditorWidthChange={setEditorWidth}
        attachmentFolder={attachmentFolder}
        onAttachmentFolderChange={setAttachmentFolder}
        vaultFolders={folders}
        vaultName={vaultName}
        vaultMode={vaultMode}
        noteCount={notes.length}
        onOpenVault={handleOpenVaultPicker}
        onRefreshVault={handleRefreshVault}
        onDisconnectVault={handleDisconnectVault}
      />
    </div>
  );
}
