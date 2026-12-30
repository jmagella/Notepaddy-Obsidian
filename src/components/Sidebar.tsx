import { Note, Reminder, VaultBase, VaultCanvas, VaultImage, VaultMode } from '../types';
import { format } from 'date-fns';
import {
  Plus,
  Search,
  ArrowDownAZ,
  CalendarDays,
  Layers,
  Tag as TagIcon,
  Circle,
  Archive,
  FileText,
  Pin,
  ChevronLeft,
  ChevronRight,
  Settings,
  Palette,
  Bell,
  X,
  Calendar,
  Folder,
  FolderOpen,
  RefreshCw,
  Check,
  Loader2,
  Sun,
  Image as ImageIcon,
  Table,
  LayoutDashboard,
  Network,
  CalendarCheck,
  MoreHorizontal,
  SlidersHorizontal,
  ChevronDown,
  FolderPlus,
  Columns2,
  Copy,
  Trash2,
  RotateCcw,
  FilePlus2,
  Maximize2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../utils';
import { safeGetItem, safeSetItem } from '../utils/storage';
import { NoteIcon } from './NoteIcon';
import { Tooltip } from './Tooltip';
import { WeatherWidget } from './WeatherWidget';
import { MoonPhaseWidget, getMoonPhaseEmoji } from './MoonPhaseWidget';
import { SunTimesWidget, getCompactSunRange } from './SunTimesWidget';

const COLOR_NAMES: Record<string, string> = {
  default: 'Uncolored',
  '#FACC15': 'Lemon',
  '#FB923C': 'Orange',
  '#F87171': 'Cherry',
  '#A78BFA': 'Grape',
  '#60A5FA': 'Blueberry',
  '#22D3EE': 'Cyan',
  '#A3E635': 'Lime Green',
};

const TAG_DOT_COLORS = ['#F87171', '#A78BFA', '#60A5FA', '#22D3EE', '#4ADE80', '#A3E635', '#FACC15', '#FB923C'];
const NOTE_COLORS = ['default', '#FACC15', '#FB923C', '#F87171', '#A78BFA', '#60A5FA', '#22D3EE', '#A3E635'];

export interface NoteTemplate {
  id: string;
  name: string;
  content: string;
  color?: string;
  tags?: string[];
  icon?: string;
  fromVault?: boolean;
}

function getSearchSnippet(html: string, query: string): { before: string; match: string; after: string } | null {
  const q = query.trim();
  if (!q) return null;
  const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!plain) return null;
  const idx = plain.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return null;
  const start = Math.max(0, idx - 22);
  const end = Math.min(plain.length, idx + q.length + 34);
  return {
    before: (start > 0 ? '…' : '') + plain.slice(start, idx),
    match: plain.slice(idx, idx + q.length),
    after: plain.slice(idx + q.length, end) + (end < plain.length ? '…' : ''),
  };
}

function extractFirstImageUrl(html: string, imageMap?: Map<string, string>): string | null {
  if (!html) return null;
  const imgMatch = html.match(/<img[^>]*>/i);
  if (!imgMatch) return null;
  const tag = imgMatch[0];
  const obsMatch = tag.match(/data-obsidian-src="([^"]+)"/i);
  if (obsMatch && imageMap) {
    const key = obsMatch[1].replace(/\\/g, '/').trim().toLowerCase();
    const resolved = imageMap.get(key) || imageMap.get(key.split('/').pop() || '');
    if (resolved) return resolved;
  }
  const srcMatch = tag.match(/\bsrc="([^"]+)"/i);
  if (srcMatch && srcMatch[1] && !srcMatch[1].startsWith('data:image/svg+xml')) {
    return srcMatch[1];
  }
  return null;
}

interface SidebarProps {
  notes: Note[];
  selectedNoteId: string | null;
  onSelectNote: (id: string) => void;
  onAddNote: () => void;
  sortBy: 'dateDesc' | 'dateAsc' | 'title' | 'color';
  onSortChange: (sort: 'dateDesc' | 'dateAsc' | 'title' | 'color') => void;
  groupBy: 'none' | 'color' | 'tag' | 'folder';
  onGroupChange: (group: 'none' | 'color' | 'tag' | 'folder') => void;
  theme: 'light' | 'medium' | 'dark' | 'black';
  view: 'active' | 'archive' | 'images';
  onViewChange: (view: 'active' | 'archive' | 'images') => void;
  folders: string[];
  onMoveNoteToFolder: (noteId: string, folder: string) => void;
  onCreateFolder: (folderName: string) => Promise<string | null>;
  vaultImages: VaultImage[];
  selectedImageId: string | null;
  onSelectImage: (id: string) => void;
  vaultBases: VaultBase[];
  selectedBaseId: string | null;
  onSelectBase: (id: string) => void;
  onDeleteBase: (id: string) => void;
  vaultCanvases: VaultCanvas[];
  selectedCanvasId: string | null;
  onSelectCanvas: (id: string) => void;
  onCreateCanvas: () => void;
  onDeleteCanvas: (id: string) => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onArchiveNote: (id: string) => void;
  onRestoreNote: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onUpdateNote: (id: string, updates: Partial<Note>) => void;
  onDuplicateNote: (id: string) => void;
  onOpenInSplitPane?: (id: string) => void;
  onTagNote: (id: string, tag: string) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenSettings: () => void;
  reminders: Reminder[];
  onAddReminder: (text: string, dueDate: number, icon?: string) => void;
  onDeleteReminder: (id: string) => void;
  noteStyle: 'modern' | 'bordered';
  reminderStyle: 'modern' | 'bordered';
  useWhiteText: boolean;
  coloredHeader?: boolean;
  showWeather?: boolean;
  showMoonPhase?: boolean;
  showSunTimes?: boolean;
  vaultName: string | null;
  vaultMode: VaultMode;
  syncStatus: 'idle' | 'saving' | 'saved' | 'error';
  lastSynced: number | null;
  onOpenVault: () => void;
  onRefreshVault: () => void;
  onOpenDailyNote: () => void;
  onToggleGraphView: () => void;
  onOpenQuickSwitcher?: () => void;
  onToggleFocusMode?: () => void;
  isFocusMode?: boolean;
  imageMap?: Map<string, string>;
  templates: NoteTemplate[];
  onCreateFromTemplate: (template: NoteTemplate) => void;
  isGraphViewOpen?: boolean;
  isMobile?: boolean;
  sidebarWidth?: number;
  version?: string;
}

export function Sidebar({
  notes,
  selectedNoteId,
  onSelectNote,
  onAddNote,
  sortBy,
  onSortChange,
  groupBy,
  onGroupChange,
  theme,
  view,
  onViewChange,
  folders,
  onMoveNoteToFolder,
  onCreateFolder,
  vaultImages,
  selectedImageId,
  onSelectImage,
  vaultBases,
  selectedBaseId,
  onSelectBase,
  onDeleteBase,
  vaultCanvases,
  selectedCanvasId,
  onSelectCanvas,
  onCreateCanvas,
  onDeleteCanvas,
  searchInputRef,
  searchQuery,
  onSearchChange,
  onArchiveNote,
  onRestoreNote,
  onDeleteNote,
  onUpdateNote,
  onDuplicateNote,
  onOpenInSplitPane,
  onTagNote,
  isCollapsed,
  onToggleCollapse,
  onOpenSettings,
  reminders,
  onAddReminder,
  onDeleteReminder,
  noteStyle,
  reminderStyle,
  useWhiteText,
  showWeather = true,
  showMoonPhase = true,
  showSunTimes = true,
  vaultName,
  vaultMode,
  syncStatus,
  lastSynced,
  onOpenVault,
  onRefreshVault,
  onOpenDailyNote,
  onToggleGraphView,
  onOpenQuickSwitcher,
  onToggleFocusMode,
  isFocusMode = false,
  imageMap,
  templates,
  onCreateFromTemplate,
  isGraphViewOpen = false,
  isMobile = false,
  sidebarWidth = 290,
  version,
}: SidebarProps) {
  const [isDraggingOverArchive, setIsDraggingOverArchive] = useState(false);
  const [isDraggingOverActive, setIsDraggingOverActive] = useState(false);
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);
  const [draggedNoteId, setDraggedNoteId] = useState<string | null>(null);
  const [dragOverPinId, setDragOverPinId] = useState<string | null>(null);
  const [pinnedOrder, setPinnedOrder] = useState<string[]>(() => {
    try {
      const saved = safeGetItem('notepaddy_pinned_order');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>(() => {
    try {
      const saved = safeGetItem('notepaddy_collapsed_folders');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [isAddingFolder, setIsAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [isAddingReminder, setIsAddingReminder] = useState(false);
  const [newReminderText, setNewReminderText] = useState('');
  const [newReminderIcon, setNewReminderIcon] = useState('Bell');
  const [newReminderDate, setNewReminderDate] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);
  const [showNavMenu, setShowNavMenu] = useState(false);
  const [showTemplateMenu, setShowTemplateMenu] = useState(false);
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [noteMenu, setNoteMenu] = useState<{ noteId: string; x: number; y: number } | null>(null);
  const [showMoveSubmenu, setShowMoveSubmenu] = useState(false);
  const [widgetsCollapsed, setWidgetsCollapsed] = useState<boolean>(
    () => safeGetItem('notepaddy_widgets_collapsed') === 'true'
  );
  const [listDensity, setListDensity] = useState<'card' | 'compact'>(
    () => (safeGetItem('notepaddy_list_density') === 'compact' ? 'compact' : 'card')
  );
  const [cachedTemp, setCachedTemp] = useState<string | null>(() => safeGetItem('notepaddy_weather_last_temp'));
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const onTemp = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (typeof detail === 'number' || typeof detail === 'string') {
        setCachedTemp(String(detail));
      }
    };
    window.addEventListener('notepaddy:weather-temp', onTemp);
    return () => window.removeEventListener('notepaddy:weather-temp', onTemp);
  }, []);
  const navMenuRef = useRef<HTMLDivElement>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const noteMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const interval = setInterval(() => setNowTick(Date.now()), 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (navMenuRef.current && !navMenuRef.current.contains(e.target as Node)) setShowNavMenu(false);
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) setShowSortMenu(false);
      if (noteMenuRef.current && !noteMenuRef.current.contains(e.target as Node)) {
        setNoteMenu(null);
        setShowMoveSubmenu(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const reorderPinnedNotes = (sourceId: string, targetId: string | null) => {
    const sourceNote = notes.find((n) => n.id === sourceId);
    if (!sourceNote) return;

    // Ensure the dragged note is pinned
    if (!sourceNote.isPinned) {
      onUpdateNote(sourceId, { isPinned: true, isTrashed: false });
    }

    const currentPinnedPaths = notes
      .filter((n) => n.isPinned || n.id === sourceId)
      .sort((a, b) => {
        const ia = pinnedOrder.indexOf(a.filePath);
        const ib = pinnedOrder.indexOf(b.filePath);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return b.updatedAt - a.updatedAt;
      })
      .map((n) => n.filePath);

    const withoutSource = currentPinnedPaths.filter((p) => p !== sourceNote.filePath);
    let insertIdx = 0;
    if (targetId) {
      const targetNote = notes.find((n) => n.id === targetId);
      const targetIdx = targetNote ? withoutSource.indexOf(targetNote.filePath) : -1;
      insertIdx = targetIdx !== -1 ? targetIdx : withoutSource.length;
    }

    withoutSource.splice(insertIdx, 0, sourceNote.filePath);
    setPinnedOrder(withoutSource);
    safeSetItem('notepaddy_pinned_order', JSON.stringify(withoutSource));
  };

  const toggleFolderCollapse = (folderKey: string) => {
    setCollapsedFolders((prev) => {
      const next = { ...prev, [folderKey]: !prev[folderKey] };
      safeSetItem('notepaddy_collapsed_folders', JSON.stringify(next));
      return next;
    });
  };

  const toggleWidgetsCollapsed = () => {
    setWidgetsCollapsed((prev) => {
      const next = !prev;
      safeSetItem('notepaddy_widgets_collapsed', String(next));
      return next;
    });
  };

  const SORT_LABELS: Record<string, string> = {
    dateDesc: 'Newest',
    dateAsc: 'Oldest',
    title: 'Title',
    color: 'Color',
  };
  const GROUP_LABELS: Record<string, string> = {
    none: 'None',
    folder: 'Folder',
    color: 'Color',
    tag: 'Tag',
  };

  const handleDateClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const input = e.currentTarget.querySelector('input');
    if (input) {
      try {
        (input as any).showPicker();
      } catch {
        input.focus();
      }
    }
  };

  const REMINDER_ICONS = [
    { name: 'Bell', icon: Bell },
    { name: 'Calendar', icon: Calendar },
    { name: 'FileText', icon: FileText },
    { name: 'Pin', icon: Pin },
    { name: 'Tag', icon: TagIcon },
    { name: 'Circle', icon: Circle },
  ];

  const getReminderColor = (dueDate: number) => {
    const diffHours = (dueDate - nowTick) / (1000 * 60 * 60);

    const isBordered = reminderStyle === 'bordered';
    const isLight = theme === 'light';
    const textClass = useWhiteText ? (isLight ? 'text-slate-900' : 'text-white') : '';

    if (isBordered) {
      if (diffHours < 24) return cn('bg-red-500/15 border border-red-500/50', textClass || 'text-red-500 dark:text-red-300');
      if (diffHours < 72) return cn('bg-orange-500/15 border border-orange-500/50', textClass || 'text-orange-500 dark:text-orange-300');
      return cn('bg-sky-500/15 border border-sky-500/50', textClass || 'text-sky-600 dark:text-sky-300');
    } else {
      if (diffHours < 24) return cn('bg-red-500/15 border border-transparent hover:bg-red-500/20', textClass || 'text-red-500 dark:text-red-300');
      if (diffHours < 72) return cn('bg-orange-500/15 border border-transparent hover:bg-orange-500/20', textClass || 'text-orange-500 dark:text-orange-300');
      return cn('bg-sky-500/15 border border-transparent hover:bg-sky-500/20', textClass || 'text-sky-600 dark:text-sky-300');
    }
  };

  const getIconComponent = (iconName?: string) => {
    const iconObj = REMINDER_ICONS.find((i) => i.name === iconName) || REMINDER_ICONS[0];
    const IconComp = iconObj.icon;
    return <IconComp size={12} />;
  };

  const allTags = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => {
      if (!n.isTrashed) n.tags.forEach((t) => set.add(t));
    });
    return Array.from(set).sort();
  }, [notes]);

  const filteredNotes = useMemo(() => {
    return notes.filter((note) => {
      let isMatch = false;
      if (view === 'active') isMatch = !note.isTrashed;
      else if (view === 'archive') isMatch = !!note.isTrashed;

      if (!isMatch) return false;
      if (activeTagFilter && !note.tags.includes(activeTagFilter)) return false;
      if (!searchQuery) return true;

      const q = searchQuery.toLowerCase();
      return (
        note.title.toLowerCase().includes(q) ||
        note.content.toLowerCase().includes(q) ||
        note.folder.toLowerCase().includes(q) ||
        note.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [notes, searchQuery, view, activeTagFilter]);

  const sortedNotes = useMemo(() => {
    return [...filteredNotes].sort((a, b) => {
      if (sortBy === 'dateDesc') return b.updatedAt - a.updatedAt;
      if (sortBy === 'dateAsc') return a.updatedAt - b.updatedAt;
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'color') {
        const colorOrder = Object.keys(COLOR_NAMES);
        const indexA = colorOrder.indexOf(a.color || 'default');
        const indexB = colorOrder.indexOf(b.color || 'default');
        if (indexA !== indexB) return indexA - indexB;
        return b.updatedAt - a.updatedAt;
      }
      return 0;
    });
  }, [filteredNotes, sortBy]);

  const groupedNotes = useMemo(() => {
    const groups: Record<string, Note[]> = {};

    const unpinnedNotes = view === 'active' ? sortedNotes.filter((n) => !n.isPinned) : sortedNotes;
    const pinnedNotes =
      view === 'active'
        ? [...sortedNotes.filter((n) => n.isPinned)].sort((a, b) => {
            const ia = pinnedOrder.indexOf(a.filePath);
            const ib = pinnedOrder.indexOf(b.filePath);
            if (ia !== -1 && ib !== -1) return ia - ib;
            if (ia !== -1) return -1;
            if (ib !== -1) return 1;
            return 0;
          })
        : [];

    if (pinnedNotes.length > 0) {
      groups['Pinned'] = pinnedNotes;
    }

    if (groupBy === 'none') {
      if (unpinnedNotes.length > 0) {
        groups['Notes'] = unpinnedNotes;
      }
      return groups;
    }

    if (groupBy === 'color') {
      unpinnedNotes.forEach((note) => {
        const key = note.color || 'default';
        if (!groups[key]) groups[key] = [];
        groups[key].push(note);
      });
    } else if (groupBy === 'tag') {
      unpinnedNotes.forEach((note) => {
        if (note.tags.length === 0) {
          if (!groups['Untagged']) groups['Untagged'] = [];
          groups['Untagged'].push(note);
        } else {
          note.tags.forEach((tag) => {
            if (!groups[tag]) groups[tag] = [];
            groups[tag].push(note);
          });
        }
      });
    } else if (groupBy === 'folder') {
      const rootNotes = unpinnedNotes.filter((n) => !n.folder);
      const hasSubfolders = folders.some((f) => f !== 'Archive' && !f.startsWith('Archive/')) || unpinnedNotes.some((n) => Boolean(n.folder));
      const rootLabel = hasSubfolders ? 'Vault Root' : 'Notes';
      if (rootNotes.length > 0 || hasSubfolders) {
        groups[rootLabel] = rootNotes;
      }
      // Include all real Obsidian folders (except Archive) so users can drag notes into empty folders too
      if (view === 'active' && !searchQuery && !activeTagFilter) {
        folders
          .filter((f) => f !== 'Archive' && !f.startsWith('Archive/'))
          .forEach((f) => {
            if (!groups[f]) groups[f] = [];
          });
      }
      unpinnedNotes.forEach((note) => {
        if (note.folder) {
          if (!groups[note.folder]) groups[note.folder] = [];
          groups[note.folder].push(note);
        }
      });
    }

    return groups;
  }, [sortedNotes, groupBy, view, folders, searchQuery, activeTagFilter, pinnedOrder]);

  if (isCollapsed) {
    return (
      <div
        className={cn(
          'w-12 h-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 flex flex-col items-center py-2.5 gap-1.5 transition-colors duration-300 shrink-0 overflow-hidden',
          isMobile ? 'rounded-none border-none' : 'rounded-xl shadow-md'
        )}
      >
        <Tooltip content="Expand Navigator" position="right">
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

  return (
    <div
      className={cn('h-full flex flex-col shrink-0', isMobile ? 'w-full gap-0' : 'gap-2.5')}
      style={!isMobile ? { width: `${sidebarWidth}px` } : undefined}
    >
      {/* TOP FLOATING CARD: Notepaddy • Navigator */}
      <div
        className={cn(
          'flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 flex flex-col overflow-hidden transition-colors duration-300',
          isMobile ? 'rounded-none border-none' : 'rounded-xl shadow-md'
        )}
      >
        {/* Panel Title Bar */}
        <div className="px-3 py-2 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <Tooltip content="Collapse Navigator" position="bottom">
              <button
                onClick={onToggleCollapse}
                className="p-0.5 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors rounded"
              >
                <ChevronLeft size={15} />
              </button>
            </Tooltip>
            <FileText size={14} className="text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
              Notepaddy <span className="opacity-40 mx-0.5">&bull;</span> Navigator
            </span>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <Tooltip content="Graph View" position="bottom">
              <button
                onClick={onToggleGraphView}
                className={cn(
                  'p-1 transition-colors rounded',
                  isGraphViewOpen
                    ? 'bg-sky-500/20 text-sky-400'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                )}
              >
                <Network size={13} />
              </button>
            </Tooltip>

            <div className="relative" ref={navMenuRef}>
              <Tooltip content="Vault & App Menu" position="bottom">
                <button
                  onClick={() => setShowNavMenu(!showNavMenu)}
                  className={cn(
                    'p-1 transition-colors rounded flex items-center gap-0.5',
                    showNavMenu
                      ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  )}
                >
                  <MoreHorizontal size={14} />
                  {syncStatus === 'saving' && <Loader2 size={9} className="animate-spin text-sky-400" />}
                  {syncStatus === 'saved' && (
                    <motion.span
                      key={lastSynced || 'saved'}
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                      className="inline-flex text-emerald-400"
                    >
                      <Check size={9} />
                    </motion.span>
                  )}
                </button>
              </Tooltip>

              <AnimatePresence>
              {showNavMenu && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -4 }}
                  transition={{ duration: 0.13, ease: 'easeOut' }}
                  className="absolute top-full right-0 mt-1.5 w-48 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-xl p-1 z-40 text-xs flex flex-col gap-0.5 origin-top-right"
                >
                  <button
                    onClick={() => {
                      onOpenDailyNote();
                      setShowNavMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                  >
                    <CalendarCheck size={13} className="text-sky-400" />
                    Today&apos;s Daily Note
                  </button>
                  <button
                    onClick={() => {
                      onCreateCanvas();
                      setShowNavMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                  >
                    <LayoutDashboard size={13} className="text-amber-400" />
                    New Canvas
                  </button>
                  <button
                    onClick={() => setShowTemplateMenu((v) => !v)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2">
                      <FilePlus2 size={13} className="text-violet-400" />
                      New from Template
                    </span>
                    <ChevronDown size={11} className={cn('text-slate-400 transition-transform', showTemplateMenu && 'rotate-180')} />
                  </button>
                  {showTemplateMenu && (
                    <div className="pl-3 pr-1 py-1 space-y-0.5 max-h-36 overflow-y-auto border-l border-slate-200 dark:border-slate-700 ml-3">
                      {templates.map((tpl) => (
                        <button
                          key={tpl.id}
                          onClick={() => {
                            onCreateFromTemplate(tpl);
                            setShowTemplateMenu(false);
                            setShowNavMenu(false);
                          }}
                          className="w-full text-left px-2 py-1 rounded text-[11px] hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-between gap-1 truncate"
                        >
                          <span className="truncate">{tpl.name}</span>
                          {tpl.fromVault && (
                            <span className="text-[9px] text-sky-400 shrink-0">Vault</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                  {vaultMode === 'fs-access' && (
                    <button
                      onClick={() => {
                        onRefreshVault();
                        setShowNavMenu(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                    >
                      <RefreshCw size={13} className="text-slate-400" />
                      Reload Vault
                    </button>
                  )}
                  <button
                    onClick={() => {
                      onOpenVault();
                      setShowNavMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                  >
                    <FolderOpen size={13} className="text-slate-400" />
                    Switch Vault
                  </button>
                  <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
                  <button
                    onClick={() => {
                      onOpenSettings();
                      setShowNavMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                  >
                    <Settings size={13} className="text-slate-400" />
                    Settings
                  </button>
                </motion.div>
              )}
              </AnimatePresence>
            </div>

            <Tooltip content="New Note" position="bottom">
              <button
                onClick={onAddNote}
                className="ml-0.5 p-1 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded hover:opacity-90 transition-opacity"
              >
                <Plus size={13} />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Search, Tabs & Controls */}
        <div className="p-2.5 space-y-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="relative flex items-center">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Filter sidebar..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pl-8 pr-14 py-1.5 bg-slate-50 dark:bg-[#0b0d11] border border-slate-300 dark:border-sky-500/40 rounded-lg text-xs focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-400/50 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors"
            />
            {onOpenQuickSwitcher && (
              <button
                type="button"
                onClick={onOpenQuickSwitcher}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-[9px] font-mono text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                title="Open Quick Switcher & Command Palette"
              >
                Ctrl+K
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0b0d11] p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <button
              onClick={() => onViewChange('active')}
              onDragOver={(e) => {
                e.preventDefault();
                if (view !== 'active') setIsDraggingOverActive(true);
              }}
              onDragLeave={() => setIsDraggingOverActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingOverActive(false);
                const noteId = e.dataTransfer.getData('text/plain');
                if (noteId && view !== 'active') onRestoreNote(noteId);
              }}
              className={cn(
                'relative flex-1 flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium rounded-md transition-colors',
                view === 'active'
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200',
                isDraggingOverActive && 'bg-sky-500/20 text-sky-300 border border-dashed border-sky-400 animate-pulse'
              )}
            >
              {view === 'active' && (
                <motion.div
                  layoutId="sidebar-view-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 bg-white dark:bg-slate-700 rounded-md shadow-sm"
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                <FileText size={11} />
                Notes
              </span>
            </button>
            <button
              onClick={() => onViewChange('archive')}
              onDragOver={(e) => {
                e.preventDefault();
                if (view !== 'archive') setIsDraggingOverArchive(true);
              }}
              onDragLeave={() => setIsDraggingOverArchive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingOverArchive(false);
                const noteId = e.dataTransfer.getData('text/plain');
                if (noteId && view !== 'archive') onArchiveNote(noteId);
              }}
              className={cn(
                'relative flex-1 flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium rounded-md transition-colors',
                view === 'archive'
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200',
                isDraggingOverArchive && 'bg-red-500/20 text-red-300 border border-dashed border-red-400 animate-pulse'
              )}
            >
              {view === 'archive' && (
                <motion.div
                  layoutId="sidebar-view-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 bg-white dark:bg-slate-700 rounded-md shadow-sm"
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                <Archive size={11} />
                Archive
              </span>
            </button>
            <button
              onClick={() => onViewChange('images')}
              className={cn(
                'relative flex-1 flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium rounded-md transition-colors',
                view === 'images'
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              )}
              title="Vault Images"
            >
              {view === 'images' && (
                <motion.div
                  layoutId="sidebar-view-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 bg-white dark:bg-slate-700 rounded-md shadow-sm"
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                <ImageIcon size={11} />
                Images {vaultImages.length > 0 && <span className="opacity-60">{vaultImages.length}</span>}
              </span>
            </button>
          </div>

          {/* Single Compact Sort & Group Pill + New Folder */}
          <div className="relative flex items-center justify-between gap-1" ref={sortMenuRef}>
            <button
              onClick={() => setShowSortMenu(!showSortMenu)}
              className="flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
            >
              <SlidersHorizontal size={11} />
              <span>
                Sort: <strong className="font-medium text-slate-700 dark:text-slate-200">{SORT_LABELS[sortBy]}</strong>
                {' · '}
                Group: <strong className="font-medium text-slate-700 dark:text-slate-200">{GROUP_LABELS[groupBy]}</strong>
              </span>
              <ChevronDown size={11} className={cn('transition-transform', showSortMenu && 'rotate-180')} />
            </button>

            <button
              onClick={() => setIsAddingFolder((v) => !v)}
              className={cn(
                'flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors',
                isAddingFolder
                  ? 'bg-sky-500/20 text-sky-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
              )}
              title="Create a new Obsidian folder"
            >
              <FolderPlus size={12} />
              <span>Folder</span>
            </button>

            <AnimatePresence>
            {showSortMenu && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -4 }}
                transition={{ duration: 0.13, ease: 'easeOut' }}
                className="absolute top-full left-0 mt-1 w-52 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-xl p-2 z-40 space-y-2 text-xs origin-top-left"
              >
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 mb-1">Sort By</div>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        ['dateDesc', 'Newest'],
                        ['dateAsc', 'Oldest'],
                        ['title', 'Title'],
                        ['color', 'Color'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        onClick={() => onSortChange(id)}
                        className={cn(
                          'px-2 py-1 rounded-md text-left transition-colors',
                          sortBy === id
                            ? 'bg-sky-500/20 text-sky-600 dark:text-sky-300 font-medium'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="h-px bg-slate-200 dark:bg-slate-700" />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 mb-1">Group By</div>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        ['none', 'None'],
                        ['folder', 'Folder'],
                        ['color', 'Color'],
                        ['tag', 'Tag'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        onClick={() => onGroupChange(id)}
                        className={cn(
                          'px-2 py-1 rounded-md text-left transition-colors',
                          groupBy === id
                            ? 'bg-sky-500/20 text-sky-600 dark:text-sky-300 font-medium'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="h-px bg-slate-200 dark:bg-slate-700" />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 mb-1">List Density</div>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        ['card', 'Cards'],
                        ['compact', 'Compact'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        onClick={() => {
                          setListDensity(id);
                          safeSetItem('notepaddy_list_density', id);
                        }}
                        className={cn(
                          'px-2 py-1 rounded-md text-left transition-colors',
                          listDensity === id
                            ? 'bg-sky-500/20 text-sky-600 dark:text-sky-300 font-medium'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
            </AnimatePresence>
          </div>

          {isAddingFolder && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newFolderName.trim()) return;
                await onCreateFolder(newFolderName.trim());
                if (groupBy !== 'folder') onGroupChange('folder');
                setNewFolderName('');
                setIsAddingFolder(false);
              }}
              className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#0b0d11] p-1.5 rounded-lg border border-sky-400/60"
            >
              <Folder size={12} className="text-sky-400 shrink-0 ml-1" />
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name (e.g. Submittals)"
                autoFocus
                className="flex-1 min-w-0 bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                className="px-2 py-0.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[10px] font-semibold hover:opacity-90"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAddingFolder(false);
                  setNewFolderName('');
                }}
                className="p-0.5 text-slate-400 hover:text-white"
              >
                <X size={12} />
              </button>
            </form>
          )}
        </div>

        {/* Scrollable Note or Image List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
          {view === 'images' ? (
            <div className="space-y-1.5">
              <h3 className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1 flex items-center gap-1.5">
                <ImageIcon size={10} />
                <span>Vault Images</span>
                <span className="text-slate-400 dark:text-slate-500 font-medium ml-auto">{vaultImages.length}</span>
              </h3>
              {vaultImages
                .filter((img) =>
                  !searchQuery ||
                  img.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  img.filePath.toLowerCase().includes(searchQuery.toLowerCase())
                )
                .map((img) => {
                  const isSelected = selectedImageId === img.id;
                  return (
                    <button
                      key={img.id}
                      onClick={() => onSelectImage(img.id)}
                      className={cn(
                        'w-full text-left p-1.5 rounded-lg transition-all flex items-center gap-2.5 bg-slate-50/80 dark:bg-[#181b20]',
                        isSelected
                          ? 'border-2 border-slate-500 dark:border-slate-300 shadow-sm'
                          : 'border border-slate-200/80 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
                      )}
                    >
                      <img
                        src={img.url}
                        alt={img.name}
                        className="w-9 h-9 rounded object-cover shrink-0 bg-black/20"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-slate-900 dark:text-white truncate">{img.name}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <span className="px-1 py-0.2 rounded bg-slate-200 dark:bg-slate-800 text-[9px] font-mono">
                            {img.ext}
                          </span>
                          <span className="truncate">{img.folder || 'Vault Root'}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              {vaultImages.length === 0 && (
                <div className="text-center py-6 px-3 text-slate-500 dark:text-slate-400 text-xs">
                  No image files found in this vault.
                </div>
              )}
            </div>
          ) : (
            <>
          {Object.entries(groupedNotes).map(([groupName, groupNotes]) => {
            const isFolderGroup = groupBy === 'folder' && groupName !== 'Pinned';
            const targetFolder = groupName === 'Vault Root' || groupName === 'Notes' ? '' : groupName;
            const isCollapsedGroup = isFolderGroup && Boolean(collapsedFolders[groupName]);
            const isDropTarget = isFolderGroup && dragOverFolder === groupName;
            const showHeader = !(groupBy === 'none' && groupName === 'Notes' && !groupedNotes['Pinned']);

            return (
            <div key={groupName} className="space-y-1.5">
              {showHeader && (
                <div
                  onClick={() => isFolderGroup && toggleFolderCollapse(groupName)}
                  onDragOver={(e) => {
                    if (view !== 'active') return;
                    if (isFolderGroup || groupName === 'Pinned') {
                      e.preventDefault();
                      setDragOverFolder(groupName);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverFolder === groupName) setDragOverFolder(null);
                  }}
                  onDrop={(e) => {
                    if (view !== 'active') return;
                    if (groupName === 'Pinned') {
                      e.preventDefault();
                      setDragOverFolder(null);
                      const noteId = e.dataTransfer.getData('text/plain');
                      if (noteId) reorderPinnedNotes(noteId, null);
                      return;
                    }
                    if (!isFolderGroup) return;
                    e.preventDefault();
                    setDragOverFolder(null);
                    const noteId = e.dataTransfer.getData('text/plain');
                    if (noteId) {
                      onMoveNoteToFolder(noteId, targetFolder);
                    }
                  }}
                  className={cn(
                    'text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1.5 py-0.5 rounded-md flex items-center gap-1.5 transition-colors',
                    isFolderGroup && 'cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60',
                    (isDropTarget || (groupName === 'Pinned' && dragOverFolder === 'Pinned')) &&
                      'bg-sky-500/20 text-sky-400 border border-dashed border-sky-400'
                  )}
                >
                  {isFolderGroup && (
                    <ChevronDown
                      size={11}
                      className={cn('shrink-0 transition-transform opacity-70', isCollapsedGroup && '-rotate-90')}
                    />
                  )}
                  {groupName === 'Pinned' && <Pin size={10} className="fill-current" />}
                  {groupBy === 'color' && groupName !== 'default' && groupName !== 'Pinned' && (
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: groupName }} />
                  )}
                  {groupBy === 'tag' && groupName !== 'Pinned' && <TagIcon size={10} />}
                  {isFolderGroup && <Folder size={10} className="shrink-0" />}
                  <span className="truncate">{groupBy === 'color' ? COLOR_NAMES[groupName] || groupName : groupName}</span>
                  <span className="text-slate-400 dark:text-slate-500 font-medium ml-auto">{groupNotes.length}</span>
                </div>
              )}

              <AnimatePresence initial={false}>
              {!isCollapsedGroup && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.17, ease: 'easeOut' }}
                className={cn('overflow-hidden', listDensity === 'compact' ? 'space-y-0.5' : 'space-y-1.5')}
              >
                {groupNotes.length === 0 && isFolderGroup && (
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 italic px-2 py-1">
                    Drag a note here to move into {groupName}
                  </div>
                )}
                {groupNotes.map((note) => {
                  const hasColor = note.color && note.color !== 'default';
                  const isSelected = selectedNoteId === note.id;
                  const isBordered = noteStyle === 'bordered';
                  const thumbUrl = listDensity === 'card' ? extractFirstImageUrl(note.content, imageMap) : null;

                  if (listDensity === 'compact') {
                    return (
                      <div
                        key={note.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', note.id);
                          setDraggedNoteId(note.id);
                        }}
                        onDragEnd={() => {
                          setDraggedNoteId(null);
                          setDragOverPinId(null);
                          setDragOverFolder(null);
                        }}
                        onDragOver={(e) => {
                          if (groupName === 'Pinned' && draggedNoteId && draggedNoteId !== note.id) {
                            e.preventDefault();
                            setDragOverPinId(note.id);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverPinId === note.id) setDragOverPinId(null);
                        }}
                        onDrop={(e) => {
                          if (groupName === 'Pinned') {
                            e.preventDefault();
                            e.stopPropagation();
                            const sourceId = e.dataTransfer.getData('text/plain');
                            setDragOverPinId(null);
                            setDraggedNoteId(null);
                            if (sourceId && sourceId !== note.id) {
                              reorderPinnedNotes(sourceId, note.id);
                            }
                          }
                        }}
                        onClick={() => onSelectNote(note.id)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setShowMoveSubmenu(false);
                          setNoteMenu({ noteId: note.id, x: e.clientX, y: e.clientY });
                        }}
                        className={cn(
                          'w-full text-left px-2 py-1 rounded-md transition-all cursor-pointer flex items-center justify-between gap-2 text-xs group',
                          isSelected
                            ? hasColor
                              ? 'text-slate-900 dark:text-white font-medium border'
                              : 'bg-sky-500/15 text-slate-900 dark:text-white font-medium border border-sky-400/50'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 border border-transparent',
                          dragOverPinId === note.id && 'ring-1 ring-sky-400',
                          draggedNoteId === note.id && 'opacity-50'
                        )}
                        style={
                          isSelected && hasColor
                            ? {
                                borderColor: `${note.color}99`,
                                backgroundColor: `${note.color}22`,
                              }
                            : undefined
                        }
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: hasColor ? note.color : '#64748b' }}
                          />
                          <span className="truncate">{note.title || 'Untitled Note'}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 group-hover:hidden">
                            {format(note.updatedAt, 'MMM d')}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              setShowMoveSubmenu(false);
                              setNoteMenu({ noteId: note.id, x: rect.right + 4, y: rect.top });
                            }}
                            className="hidden group-hover:flex p-0.5 rounded hover:bg-black/15 dark:hover:bg-white/15 text-slate-500 dark:text-slate-300"
                            title="Note actions"
                          >
                            <MoreHorizontal size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={note.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', note.id);
                        setDraggedNoteId(note.id);
                      }}
                      onDragEnd={() => {
                        setDraggedNoteId(null);
                        setDragOverPinId(null);
                        setDragOverFolder(null);
                      }}
                      onDragOver={(e) => {
                        if (groupName === 'Pinned' && draggedNoteId && draggedNoteId !== note.id) {
                          e.preventDefault();
                          setDragOverPinId(note.id);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverPinId === note.id) setDragOverPinId(null);
                      }}
                      onDrop={(e) => {
                        if (groupName === 'Pinned') {
                          e.preventDefault();
                          e.stopPropagation();
                          const sourceId = e.dataTransfer.getData('text/plain');
                          setDragOverPinId(null);
                          setDraggedNoteId(null);
                          if (sourceId && sourceId !== note.id) {
                            reorderPinnedNotes(sourceId, note.id);
                          }
                        }
                      }}
                      onClick={() => onSelectNote(note.id)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setShowMoveSubmenu(false);
                        setNoteMenu({ noteId: note.id, x: e.clientX, y: e.clientY });
                      }}
                      className={cn(
                        'w-full text-left px-2.5 py-2 rounded-lg transition-all relative overflow-hidden group cursor-pointer flex items-center justify-between gap-2',
                        isSelected
                          ? 'border-2 bg-slate-50/80 dark:bg-[#181b20] border-slate-500 dark:border-slate-300 shadow-sm'
                          : 'border bg-slate-50/80 dark:bg-[#181b20] border-slate-200/80 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600',
                        dragOverPinId === note.id && 'ring-2 ring-sky-400 -translate-y-0.5',
                        draggedNoteId === note.id && 'opacity-50'
                      )}
                      style={
                        isBordered && hasColor
                          ? {
                              borderColor: isSelected ? note.color : `${note.color}88`,
                              backgroundColor: `${note.color}24`,
                            }
                          : {}
                      }
                    >
                      {/* Left color bar accent */}
                      {hasColor && (
                        <span
                          className="absolute left-1.5 top-2 bottom-2 w-1 rounded-full"
                          style={{ backgroundColor: note.color }}
                        />
                      )}

                      {hasColor && !isBordered && (
                        <div
                          className="absolute inset-0 opacity-20 dark:opacity-25 transition-opacity group-hover:opacity-30"
                          style={{ backgroundColor: note.color }}
                        />
                      )}

                      <div className={cn('relative z-10 min-w-0 flex-1', hasColor && 'pl-2.5')}>
                        <h4
                          className={cn(
                            'font-medium text-xs leading-snug overflow-wrap-anywhere flex items-center gap-1.5',
                            useWhiteText || !hasColor
                              ? 'text-slate-900 dark:text-white'
                              : ''
                          )}
                          style={!useWhiteText && hasColor ? { color: note.color } : undefined}
                        >
                          {note.icon && note.icon !== 'FileText' && (
                            <NoteIcon name={note.icon} size={12} className="shrink-0 opacity-80" />
                          )}
                          <span className="truncate">{note.title || 'Untitled Note'}</span>
                        </h4>
                        <div className="flex items-center justify-between text-[10px] mt-0.5 gap-1 text-slate-500 dark:text-slate-400">
                          <span className="truncate">
                            {note.folder && groupBy !== 'folder' ? `${note.folder} · ` : ''}
                            {format(note.updatedAt, 'MMM d, yyyy')}
                          </span>
                          {note.tags.length > 0 && (
                            <span className="truncate max-w-[80px] opacity-80">#{note.tags[0]}</span>
                          )}
                        </div>
                        {searchQuery.trim() && (() => {
                          const snip = getSearchSnippet(note.content, searchQuery);
                          if (!snip) return null;
                          return (
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate leading-tight">
                              {snip.before}
                              <mark className="bg-sky-500/25 text-sky-900 dark:text-sky-200 rounded px-0.5">
                                {snip.match}
                              </mark>
                              {snip.after}
                            </p>
                          );
                        })()}
                      </div>

                      {thumbUrl && (
                        <img
                          src={thumbUrl}
                          alt=""
                          className="relative z-10 w-9 h-9 rounded-md object-cover shrink-0 border border-slate-300/60 dark:border-white/10 bg-black/20"
                        />
                      )}

                      {/* Left-click quick menu trigger on hover */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          setShowMoveSubmenu(false);
                          setNoteMenu({ noteId: note.id, x: rect.right + 4, y: rect.top });
                        }}
                        className="relative z-10 opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-black/15 dark:hover:bg-white/15 text-slate-500 dark:text-slate-300 transition-opacity shrink-0"
                        title="Note actions"
                      >
                        <MoreHorizontal size={14} />
                      </button>
                    </div>
                  );
                })}
              </motion.div>
              )}
              </AnimatePresence>
            </div>
            );
          })}

          {filteredNotes.length === 0 && (
            <div className="text-center py-6 px-3 text-slate-500 dark:text-slate-400 text-xs">
              {notes.length === 0 ? 'No notes yet. Click + to create one.' : 'No matching notes in this view.'}
            </div>
          )}

          {/* Collapsible Obsidian Bases & Canvases (.base / .canvas files) */}
          {view === 'active' && (() => {
            const isBasesCollapsed = Boolean(collapsedFolders['__BASES_CANVASES__']);
            const totalItems = vaultBases.length + vaultCanvases.length;
            return (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleFolderCollapse('__BASES_CANVASES__')}
                    className="flex-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1.5 py-0.5 rounded-md flex items-center gap-1.5 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <ChevronDown
                      size={11}
                      className={cn('shrink-0 transition-transform opacity-70', isBasesCollapsed && '-rotate-90')}
                    />
                    <Table size={10} />
                    <span>Bases &amp; Canvases</span>
                    <span className="text-slate-400 dark:text-slate-500 font-medium ml-auto">
                      {totalItems}
                    </span>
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
                {!isBasesCollapsed && totalItems > 0 && (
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
          })()}
            </>
          )}
        </div>

        {/* Pinned Bottom Tag Quick-Filter Bar with Divider */}
        {view !== 'images' && allTags.length > 0 && (
          <div className="shrink-0 px-2.5 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[#0e1116]/60 flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
            {allTags.map((tag, idx) => {
              const dotColor = TAG_DOT_COLORS[idx % TAG_DOT_COLORS.length];
              const isActive = activeTagFilter === tag;
              return (
                <button
                  key={tag}
                  onClick={() => setActiveTagFilter(isActive ? null : tag)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors',
                    isActive
                      ? 'bg-sky-500/20 border-sky-400 text-sky-900 dark:text-white'
                      : 'bg-slate-100 dark:bg-[#1a1e24] border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500'
                  )}
                >
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
                  {tag}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* BOTTOM FLOATING CARD: Collapsible Widgets & Reminders */}
      <div
        className={cn(
          'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 flex flex-col overflow-hidden shrink-0 transition-colors duration-300',
          isMobile ? 'rounded-none border-t border-x-0 border-b-0' : 'rounded-xl shadow-md'
        )}
      >
        <button
          type="button"
          onClick={toggleWidgetsCollapsed}
          className={cn(
            'w-full px-3 py-1.5 bg-slate-100 dark:bg-slate-800 flex items-center justify-between text-left hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors',
            !widgetsCollapsed && 'border-b border-slate-200 dark:border-slate-700'
          )}
        >
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 shrink-0">
            <ChevronDown size={13} className={cn('text-slate-400 transition-transform', widgetsCollapsed && '-rotate-90')} />
            {widgetsCollapsed ? 'Widgets' : 'Widgets & Reminders'}
          </span>
          {widgetsCollapsed ? (
            <span className="text-[10px] text-slate-500 dark:text-slate-300 flex items-center gap-1.5 truncate ml-2">
              {showWeather && cachedTemp && <span>{cachedTemp}&deg;F</span>}
              {showMoonPhase && <span>{getMoonPhaseEmoji()}</span>}
              {showSunTimes && <span className="opacity-80">{getCompactSunRange()}</span>}
              {reminders.length > 0 && (
                <span className="px-1 py-0.2 rounded bg-sky-500/20 text-sky-400 font-medium">
                  {reminders.length}
                </span>
              )}
            </span>
          ) : (
            <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate max-w-[115px]">
              {vaultName || 'Local'}
            </span>
          )}
        </button>

        <AnimatePresence initial={false}>
        {!widgetsCollapsed && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="overflow-hidden"
        >
        <div className="p-2.5 space-y-2.5">
          {/* Reminders Section */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Bell size={10} />
                Reminders
              </h3>
              <button
                onClick={() => setIsAddingReminder(!isAddingReminder)}
                className="p-0.5 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                title="Add Reminder"
              >
                <Plus size={13} />
              </button>
            </div>

            {isAddingReminder && (
              <div className="mb-2 space-y-1.5 bg-slate-50 dark:bg-[#0b0d11] p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                <input
                  type="text"
                  placeholder="Reminder text..."
                  value={newReminderText}
                  onChange={(e) => setNewReminderText(e.target.value)}
                  className="w-full text-xs p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:border-sky-400 text-slate-900 dark:text-white"
                  autoFocus
                />

                <div className="flex flex-wrap gap-1">
                  {REMINDER_ICONS.map((icon) => (
                    <button
                      key={icon.name}
                      onClick={() => setNewReminderIcon(icon.name)}
                      className={cn(
                        'p-1 rounded transition-colors',
                        newReminderIcon === icon.name
                          ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                          : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                      )}
                      title={icon.name}
                    >
                      <icon.icon size={11} />
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 cursor-pointer" onClick={handleDateClick}>
                    <Calendar size={10} className="absolute left-1.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="datetime-local"
                      value={newReminderDate}
                      onChange={(e) => setNewReminderDate(e.target.value)}
                      className="w-full text-[10px] pl-5 pr-1 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none cursor-pointer text-slate-900 dark:text-white"
                    />
                  </div>
                  <button
                    onClick={() => {
                      if (newReminderText.trim()) {
                        onAddReminder(newReminderText, new Date(newReminderDate).getTime(), newReminderIcon);
                        setNewReminderText('');
                        setIsAddingReminder(false);
                      }
                    }}
                    className="px-2 py-1 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[10px] font-bold rounded hover:opacity-90"
                  >
                    Add
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              {reminders.slice(0, 3).map((reminder) => (
                <div
                  key={reminder.id}
                  className={cn(
                    'px-2.5 py-1.5 rounded-lg text-xs flex items-start gap-2 group transition-all',
                    getReminderColor(reminder.dueDate)
                  )}
                >
                  <div className="mt-0.5 opacity-80">{getIconComponent(reminder.icon)}</div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-xs leading-tight overflow-wrap-anywhere">{reminder.text}</p>
                    <p className="text-[10px] opacity-75 mt-0.5">Due: {format(reminder.dueDate, 'MMM d, h:mm a')}</p>
                  </div>
                  <button
                    onClick={() => onDeleteReminder(reminder.id)}
                    className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-black/15 rounded transition-opacity"
                  >
                    <X size={11} />
                  </button>
                </div>
              ))}
              {reminders.length === 0 && !isAddingReminder && (
                <div className="text-[11px] text-slate-400 dark:text-slate-500 px-1">No reminders yet</div>
              )}
            </div>
          </div>

          {/* Weather Section */}
          {showWeather && (
            <div>
              <h3 className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1 mb-1.5">
                <Sun size={10} />
                Weather
              </h3>
              <WeatherWidget />
            </div>
          )}

          {/* Moon Phase Section */}
          {showMoonPhase && (
            <div>
              <MoonPhaseWidget />
            </div>
          )}

          {/* Sunrise & Sunset Section */}
          {showSunTimes && (
            <div>
              <SunTimesWidget />
            </div>
          )}

          {/* Compact Footer */}
          <div className="pt-1 flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500">
            <span>{lastSynced ? `Synced ${format(lastSynced, 'h:mm a')}` : 'Local mode'}</span>
            {version && <span className="opacity-70">{version}</span>}
          </div>
        </div>
        </motion.div>
        )}
        </AnimatePresence>
      </div>
      {/* Note Quick / Context Menu */}
      {noteMenu && (() => {
        const menuNote = notes.find((n) => n.id === noteMenu.noteId);
        if (!menuNote) return null;
        const left = Math.min(noteMenu.x, window.innerWidth - 220);
        const top = Math.min(noteMenu.y, window.innerHeight - 280);
        const activeFolders = folders.filter((f) => f !== 'Archive' && !f.startsWith('Archive/'));

        return (
          <div
            ref={noteMenuRef}
            style={{ left, top }}
            className="fixed z-50 w-52 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 shadow-2xl rounded-xl p-1.5 text-xs flex flex-col gap-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Quick Color Swatches */}
            <div className="px-2 py-1.5 flex items-center justify-between gap-1 border-b border-slate-200 dark:border-slate-700 mb-1">
              {NOTE_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => {
                    onUpdateNote(menuNote.id, { color });
                    setNoteMenu(null);
                  }}
                  className={cn(
                    'w-4 h-4 rounded-full border hover:scale-115 transition-transform',
                    color === 'default'
                      ? 'bg-white dark:bg-slate-700 border-slate-300 dark:border-slate-500'
                      : 'border-transparent',
                    menuNote.color === color && 'ring-2 ring-sky-400 ring-offset-1 dark:ring-offset-slate-800'
                  )}
                  style={{ backgroundColor: color !== 'default' ? color : undefined }}
                  title={COLOR_NAMES[color] || color}
                />
              ))}
            </div>

            {!menuNote.isTrashed && (
              <>
                <button
                  onClick={() => {
                    onUpdateNote(menuNote.id, { isPinned: !menuNote.isPinned });
                    setNoteMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                >
                  <Pin size={13} className={menuNote.isPinned ? 'text-sky-400 fill-current' : 'text-slate-400'} />
                  {menuNote.isPinned ? 'Unpin Note' : 'Pin Note'}
                </button>

                {!isMobile && onOpenInSplitPane && (
                  <button
                    onClick={() => {
                      onOpenInSplitPane(menuNote.id);
                      setNoteMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                  >
                    <Columns2 size={13} className="text-slate-400" />
                    Open in Split Pane
                  </button>
                )}

                <button
                  onClick={() => setShowMoveSubmenu((v) => !v)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2">
                    <Folder size={13} className="text-slate-400" />
                    Move to Folder
                  </span>
                  <ChevronDown size={12} className={cn('text-slate-400 transition-transform', showMoveSubmenu && 'rotate-180')} />
                </button>

                {showMoveSubmenu && (
                  <div className="pl-3 pr-1 py-1 space-y-0.5 max-h-32 overflow-y-auto border-l border-slate-200 dark:border-slate-700 ml-3">
                    <button
                      onClick={() => {
                        onMoveNoteToFolder(menuNote.id, '');
                        setNoteMenu(null);
                      }}
                      className={cn(
                        'w-full text-left px-2 py-1 rounded text-[11px] hover:bg-slate-100 dark:hover:bg-slate-700 truncate',
                        !menuNote.folder ? 'text-sky-400 font-medium' : 'text-slate-600 dark:text-slate-300'
                      )}
                    >
                      Vault Root
                    </button>
                    {activeFolders.map((f) => (
                      <button
                        key={f}
                        onClick={() => {
                          onMoveNoteToFolder(menuNote.id, f);
                          setNoteMenu(null);
                        }}
                        className={cn(
                          'w-full text-left px-2 py-1 rounded text-[11px] hover:bg-slate-100 dark:hover:bg-slate-700 truncate',
                          menuNote.folder === f ? 'text-sky-400 font-medium' : 'text-slate-600 dark:text-slate-300'
                        )}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  onClick={() => {
                    onDuplicateNote(menuNote.id);
                    setNoteMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                >
                  <Copy size={13} className="text-slate-400" />
                  Duplicate Note
                </button>

                <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />

                <button
                  onClick={() => {
                    onArchiveNote(menuNote.id);
                    setNoteMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center gap-2"
                >
                  <Archive size={13} />
                  Archive Note
                </button>
              </>
            )}

            {menuNote.isTrashed && (
              <>
                <button
                  onClick={() => {
                    onRestoreNote(menuNote.id);
                    setNoteMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                >
                  <RotateCcw size={13} className="text-sky-400" />
                  Restore Note
                </button>
                <button
                  onClick={() => {
                    onDeleteNote(menuNote.id);
                    setNoteMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center gap-2"
                >
                  <Trash2 size={13} />
                  Delete Permanently
                </button>
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
}
