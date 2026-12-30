import { useEffect, useState } from 'react';
import { Note, VaultBase, VaultCanvas, VaultImage } from '../types';
import { ResolvedWorkspaceTab, WorkspaceTab } from '../components/WorkspaceTabs';

interface UseWorkspaceTabsOptions {
  notes: Note[];
  vaultCanvases: VaultCanvas[];
  vaultBases: VaultBase[];
  vaultImages: VaultImage[];
  selectedNoteId: string | null;
  selectedCanvasId: string | null;
  selectedBaseId: string | null;
  selectedImageId: string | null;
  isGraphViewOpen: boolean;
  onActivate: (tab: WorkspaceTab | null) => void;
}

export function useWorkspaceTabs({
  notes,
  vaultCanvases,
  vaultBases,
  vaultImages,
  selectedNoteId,
  selectedCanvasId,
  selectedBaseId,
  selectedImageId,
  isGraphViewOpen,
  onActivate,
}: UseWorkspaceTabsOptions) {
  const [openTabs, setOpenTabs] = useState<WorkspaceTab[]>([]);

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

  const handleCloseTab = (tab: WorkspaceTab) => {
    const key = `${tab.kind}:${tab.id}`;
    const idx = resolvedTabs.findIndex((t) => `${t.kind}:${t.id}` === key);
    const remaining = resolvedTabs.filter((t) => `${t.kind}:${t.id}` !== key);
    setOpenTabs(remaining.map(({ kind, id }) => ({ kind, id })));

    if (activeTabKey === key) {
      const next = remaining[Math.max(0, idx - 1)] || remaining[0] || null;
      onActivate(next);
    }
  };

  return { resolvedTabs, activeTabKey, handleCloseTab };
}
