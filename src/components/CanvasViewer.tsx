import { useMemo, useState, useRef, useEffect, useCallback } from 'react';
import { Note, VaultCanvas } from '../types';
import {
  LayoutDashboard,
  FileCode2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ChevronLeft,
  FileText,
  Link as LinkIcon,
  SquareDashed,
  Trash2,
  Type,
  Tag,
  ExternalLink,
} from 'lucide-react';
import { generateId } from '../utils';

export type CanvasSide = 'top' | 'right' | 'bottom' | 'left';

interface CanvasNode {
  id: string;
  type: 'text' | 'file' | 'link' | 'group';
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  file?: string;
  subpath?: string;
  url?: string;
  label?: string;
  color?: string;
}

interface CanvasEdge {
  id: string;
  fromNode: string;
  fromSide?: CanvasSide;
  toNode: string;
  toSide?: CanvasSide;
  color?: string;
  label?: string;
}

const CANVAS_COLORS: Record<string, string> = {
  '1': '#ef4444',
  '2': '#f97316',
  '3': '#eab308',
  '4': '#22c55e',
  '5': '#06b6d4',
  '6': '#a855f7',
};

const COLOR_KEYS = ['', '1', '2', '3', '4', '5', '6'];
const SIDES: CanvasSide[] = ['top', 'right', 'bottom', 'left'];
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

interface CanvasViewerProps {
  canvas: VaultCanvas;
  notes?: Note[];
  imageMap?: Map<string, string>;
  onOpenFilePath?: (filePath: string) => void;
  onSaveCanvas?: (canvasId: string, newRawJson: string) => void;
  onDelete?: () => void;
  isMobile?: boolean;
  onBack?: () => void;
}

function getAnchorPoint(node: CanvasNode, side: CanvasSide | undefined) {
  switch (side) {
    case 'top':
      return { x: node.x + node.width / 2, y: node.y };
    case 'bottom':
      return { x: node.x + node.width / 2, y: node.y + node.height };
    case 'left':
      return { x: node.x, y: node.y + node.height / 2 };
    case 'right':
      return { x: node.x + node.width, y: node.y + node.height / 2 };
    default:
      return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
  }
}

function getControlOffset(side?: CanvasSide, dist = 60) {
  switch (side) {
    case 'top':
      return { dx: 0, dy: -dist };
    case 'bottom':
      return { dx: 0, dy: dist };
    case 'left':
      return { dx: -dist, dy: 0 };
    case 'right':
      return { dx: dist, dy: 0 };
    default:
      return { dx: 0, dy: 0 };
  }
}

function parseCanvasJson(raw: string): { nodes: CanvasNode[]; edges: CanvasEdge[]; error: string | null } {
  try {
    const trimmed = (raw || '').trim();
    const data = trimmed ? JSON.parse(trimmed) : {};
    const rawNodes: CanvasNode[] = Array.isArray(data.nodes) ? data.nodes : [];
    const edges: CanvasEdge[] = Array.isArray(data.edges) ? data.edges : [];
    const nodes = rawNodes.map((n) => ({
      ...n,
      x: typeof n.x === 'number' ? n.x : 0,
      y: typeof n.y === 'number' ? n.y : 0,
      width: typeof n.width === 'number' && n.width > 0 ? n.width : 260,
      height: typeof n.height === 'number' && n.height > 0 ? n.height : 120,
    }));
    return { nodes, edges, error: null };
  } catch (e: any) {
    return { nodes: [], edges: [], error: e?.message || 'Invalid JSON Canvas file' };
  }
}

export function CanvasViewer({
  canvas,
  notes = [],
  imageMap,
  onOpenFilePath,
  onSaveCanvas,
  onDelete,
  isMobile = false,
  onBack,
}: CanvasViewerProps) {
  const initial = useMemo(() => parseCanvasJson(canvas.rawContent), [canvas.id]);
  const [nodes, setNodes] = useState<CanvasNode[]>(initial.nodes);
  const [edges, setEdges] = useState<CanvasEdge[]>(initial.edges);
  const [parseError, setParseError] = useState<string | null>(initial.error);

  const [showRaw, setShowRaw] = useState(false);
  const [rawDraft, setRawDraft] = useState(canvas.rawContent);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 80, y: 80 });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [showNotePicker, setShowNotePicker] = useState(false);

  const [panDrag, setPanDrag] = useState<{ x: number; y: number; startPanX: number; startPanY: number } | null>(null);
  const [nodeDrag, setNodeDrag] = useState<{
    id: string;
    startX: number;
    startY: number;
    items: Array<{ id: string; origX: number; origY: number }>;
  } | null>(null);
  const [nodeResize, setNodeResize] = useState<{
    id: string;
    startX: number;
    startY: number;
    origW: number;
    origH: number;
  } | null>(null);
  const [connecting, setConnecting] = useState<{
    fromNode: string;
    fromSide: CanvasSide;
    cursorX: number;
    cursorY: number;
  } | null>(null);

  const viewportRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSaveRef = useRef(onSaveCanvas);
  onSaveRef.current = onSaveCanvas;
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const edgesRef = useRef(edges);
  edgesRef.current = edges;

  // Reset state when switching to a different canvas file
  useEffect(() => {
    const p = parseCanvasJson(canvas.rawContent);
    setNodes(p.nodes);
    setEdges(p.edges);
    setParseError(p.error);
    setRawDraft(canvas.rawContent);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setEditingNodeId(null);
    setShowRaw(false);
  }, [canvas.id]);

  // Auto-save debounced whenever nodes or edges change
  const persistCanvas = useCallback(
    (nextNodes: CanvasNode[], nextEdges: CanvasEdge[]) => {
      const json = JSON.stringify({ nodes: nextNodes, edges: nextEdges }, null, 2);
      setRawDraft(json);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        onSaveRef.current?.(canvas.id, json);
      }, 350);
    },
    [canvas.id]
  );

  const updateGraph = useCallback(
    (updater: (prevNodes: CanvasNode[], prevEdges: CanvasEdge[]) => { nodes: CanvasNode[]; edges: CanvasEdge[] }) => {
      setNodes((prevN) => {
        let nextResult = { nodes: prevN, edges };
        setEdges((prevE) => {
          nextResult = updater(prevN, prevE);
          persistCanvas(nextResult.nodes, nextResult.edges);
          return nextResult.edges;
        });
        return nextResult.nodes;
      });
    },
    [edges, persistCanvas]
  );

  const fitToView = useCallback(
    (targetNodes: CanvasNode[] = nodes) => {
      const el = viewportRef.current;
      if (!el || targetNodes.length === 0) {
        setZoom(1);
        setPan({ x: 80, y: 80 });
        return;
      }
      const minX = Math.min(...targetNodes.map((n) => n.x));
      const minY = Math.min(...targetNodes.map((n) => n.y));
      const maxX = Math.max(...targetNodes.map((n) => n.x + n.width));
      const maxY = Math.max(...targetNodes.map((n) => n.y + n.height));
      const cw = Math.max(1, maxX - minX);
      const ch = Math.max(1, maxY - minY);
      const pad = 64;
      const vw = Math.max(200, el.clientWidth - pad * 2);
      const vh = Math.max(200, el.clientHeight - pad * 2);
      const scale = Math.min(1, Math.max(0.25, Math.min(vw / cw, vh / ch)));
      const offsetX = (el.clientWidth - cw * scale) / 2 - minX * scale;
      const offsetY = (el.clientHeight - ch * scale) / 2 - minY * scale;
      setZoom(+scale.toFixed(2));
      setPan({ x: Math.round(offsetX), y: Math.round(offsetY) });
    },
    [nodes]
  );

  useEffect(() => {
    const t = setTimeout(() => fitToView(initial.nodes), 30);
    return () => clearTimeout(t);
  }, [canvas.id]);

  // Delete selected node or edge with Delete/Backspace key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (editingNodeId || showRaw) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedNodeId) {
          e.preventDefault();
          const delId = selectedNodeId;
          setSelectedNodeId(null);
          updateGraph((ns, es) => ({
            nodes: ns.filter((n) => n.id !== delId),
            edges: es.filter((ed) => ed.fromNode !== delId && ed.toNode !== delId),
          }));
        } else if (selectedEdgeId) {
          e.preventDefault();
          const delEdge = selectedEdgeId;
          setSelectedEdgeId(null);
          updateGraph((ns, es) => ({
            nodes: ns,
            edges: es.filter((ed) => ed.id !== delEdge),
          }));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedNodeId, selectedEdgeId, editingNodeId, showRaw, updateGraph]);

  const screenToCanvas = (clientX: number, clientY: number) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.round((clientX - rect.left - pan.x) / zoom),
      y: Math.round((clientY - rect.top - pan.y) / zoom),
    };
  };

  const getViewportCenter = () => {
    const el = viewportRef.current;
    if (!el) return { x: 100, y: 100 };
    return {
      x: Math.round((el.clientWidth / 2 - pan.x) / zoom),
      y: Math.round((el.clientHeight / 2 - pan.y) / zoom),
    };
  };

  const addTextCard = (at?: { x: number; y: number }) => {
    const pos = at || getViewportCenter();
    const id = generateId().slice(0, 16);
    const newNode: CanvasNode = {
      id,
      type: 'text',
      x: pos.x - 130,
      y: pos.y - 60,
      width: 260,
      height: 120,
      text: '',
    };
    updateGraph((ns, es) => ({ nodes: [...ns, newNode], edges: es }));
    setSelectedNodeId(id);
    setEditingNodeId(id);
  };

  const addGroupCard = () => {
    const pos = getViewportCenter();
    const id = generateId().slice(0, 16);
    const newGroup: CanvasNode = {
      id,
      type: 'group',
      x: pos.x - 220,
      y: pos.y - 160,
      width: 440,
      height: 320,
      label: 'New Group',
    };
    updateGraph((ns, es) => ({ nodes: [newGroup, ...ns], edges: es }));
    setSelectedNodeId(id);
  };

  const addFileCard = (filePath: string) => {
    const pos = getViewportCenter();
    const id = generateId().slice(0, 16);
    const newNode: CanvasNode = {
      id,
      type: 'file',
      x: pos.x - 160,
      y: pos.y - 110,
      width: 320,
      height: 220,
      file: filePath,
    };
    updateGraph((ns, es) => ({ nodes: [...ns, newNode], edges: es }));
    setSelectedNodeId(id);
    setShowNotePicker(false);
  };

  const addLinkCard = () => {
    const url = window.prompt('Enter URL (e.g. https://example.com):');
    if (!url || !url.trim()) return;
    const pos = getViewportCenter();
    const id = generateId().slice(0, 16);
    const newNode: CanvasNode = {
      id,
      type: 'link',
      x: pos.x - 140,
      y: pos.y - 50,
      width: 280,
      height: 90,
      url: url.trim(),
    };
    updateGraph((ns, es) => ({ nodes: [...ns, newNode], edges: es }));
    setSelectedNodeId(id);
  };

  const updateNode = (id: string, patch: Partial<CanvasNode>) => {
    updateGraph((ns, es) => ({
      nodes: ns.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      edges: es,
    }));
  };

  const deleteNodeById = (id: string) => {
    setSelectedNodeId(null);
    setEditingNodeId(null);
    updateGraph((ns, es) => ({
      nodes: ns.filter((n) => n.id !== id),
      edges: es.filter((ed) => ed.fromNode !== id && ed.toNode !== id),
    }));
  };

  const completeConnection = (toNode: string, toSide: CanvasSide) => {
    if (!connecting || connecting.fromNode === toNode) {
      setConnecting(null);
      return;
    }
    const newEdge: CanvasEdge = {
      id: generateId().slice(0, 16),
      fromNode: connecting.fromNode,
      fromSide: connecting.fromSide,
      toNode,
      toSide,
    };
    updateGraph((ns, es) => ({ nodes: ns, edges: [...es, newEdge] }));
    setConnecting(null);
  };

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const groupNodes = useMemo(() => nodes.filter((n) => n.type === 'group'), [nodes]);
  const itemNodes = useMemo(() => nodes.filter((n) => n.type !== 'group'), [nodes]);

  const getColor = (c?: string) => (c ? CANVAS_COLORS[c] || c : undefined);

  const resolveImage = (filePath: string) => {
    if (!imageMap) return undefined;
    const clean = filePath.replace(/\\/g, '/').trim().toLowerCase();
    return imageMap.get(clean) || imageMap.get(clean.split('/').pop() || '');
  };

  const getNotePreview = (filePath: string) => {
    const clean = filePath.replace(/\\/g, '/').trim().toLowerCase();
    const base = clean.split('/').pop() || clean;
    const baseNoExt = base.replace(/\.md$/i, '');
    const match = notes.find((n) => {
      const nPath = n.filePath.replace(/\\/g, '/').trim().toLowerCase();
      const nBase = nPath.split('/').pop() || nPath;
      return (
        nPath === clean ||
        nPath === `${clean}.md` ||
        nBase === base ||
        nBase === `${base}.md` ||
        n.title.trim().toLowerCase() === baseNoExt
      );
    });
    if (!match) return null;
    let html = match.content || '';
    // Render custom Tiptap file embeds (<div data-obsidian-file="..."></div>) as readable badges
    html = html.replace(
      /<div[^>]*data-obsidian-file="([^"]+)"[^>]*>\s*<\/div>/gi,
      (_m, fname) =>
        `<div style="display:inline-flex;align-items:center;gap:4px;padding:2px 7px;margin:2px 0;border-radius:6px;background:rgba(56,189,248,0.12);border:1px solid rgba(56,189,248,0.3);font-size:10px;color:#38bdf8;">&#128206; ${fname}</div>`
    );
    // Ensure any <img> with data-obsidian-src has a live blob URL from imageMap
    if (imageMap && imageMap.size > 0) {
      html = html.replace(/<img([^>]*?)data-obsidian-src="([^"]+)"([^>]*?)>/gi, (full, pre, obsSrc, post) => {
        const resolved = resolveImage(obsSrc);
        if (!resolved) return full;
        if (/src="[^"]*"/i.test(pre + post)) {
          return `<img${pre}data-obsidian-src="${obsSrc}"${post}>`.replace(/src="[^"]*"/i, `src="${resolved}"`);
        }
        return `<img src="${resolved}"${pre}data-obsidian-src="${obsSrc}"${post}>`;
      });
    }
    const hasVisualContent =
      /<(img|div|table|pre|blockquote|ul|ol|h[1-6])/i.test(html) ||
      html.replace(/<[^>]+>/g, '').trim().length > 0;
    return { title: match.title, html, hasVisualContent };
  };

  const getEnclosedNodes = (group: CanvasNode) => {
    return nodes.filter((n) => {
      if (n.id === group.id) return false;
      const cx = n.x + n.width / 2;
      const cy = n.y + n.height / 2;
      return cx >= group.x && cx <= group.x + group.width && cy >= group.y && cy <= group.y + group.height;
    });
  };

  const handleToggleRaw = () => {
    if (showRaw) {
      const p = parseCanvasJson(rawDraft);
      if (p.error) {
        alert(`Invalid JSON: ${p.error}`);
        return;
      }
      setNodes(p.nodes);
      setEdges(p.edges);
      setParseError(null);
      persistCanvas(p.nodes, p.edges);
      setShowRaw(false);
    } else {
      setRawDraft(JSON.stringify({ nodes, edges }, null, 2));
      setShowRaw(true);
    }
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
          <LayoutDashboard size={14} className="text-amber-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
            {canvas.name} <span className="opacity-40 mx-0.5">&bull;</span> Canvas
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
            &bull; {nodes.length} {nodes.length === 1 ? 'card' : 'cards'}, {edges.length}{' '}
            {edges.length === 1 ? 'arrow' : 'arrows'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {!showRaw && (
            <>
              <button
                onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.15).toFixed(2)))}
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                title="Zoom Out"
              >
                <ZoomOut size={13} />
              </button>
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 w-9 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.15).toFixed(2)))}
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                title="Zoom In"
              >
                <ZoomIn size={13} />
              </button>
              <button
                onClick={() => fitToView()}
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 mr-1"
                title="Fit Canvas to View"
              >
                <Maximize2 size={13} />
              </button>
            </>
          )}
          <button
            onClick={handleToggleRaw}
            className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 hover:opacity-90 text-[11px] font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1"
          >
            <FileCode2 size={12} />
            {showRaw ? 'Apply & View' : 'JSON'}
          </button>
          {onDelete && (
            <button
              onClick={onDelete}
              className="p-1 rounded hover:bg-red-500/15 text-slate-400 hover:text-red-400 transition-colors"
              title="Delete Canvas file"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      {showRaw ? (
        <textarea
          value={rawDraft}
          onChange={(e) => setRawDraft(e.target.value)}
          spellCheck={false}
          className="flex-1 w-full p-5 font-mono text-xs bg-slate-50 dark:bg-[#07080a] text-slate-800 dark:text-slate-200 focus:outline-none resize-none"
        />
      ) : parseError ? (
        <div className="flex-1 flex flex-col items-center justify-center text-xs text-red-400 gap-2 p-6 text-center">
          <span>Could not parse Canvas file: {parseError}</span>
          <button onClick={() => setShowRaw(true)} className="px-2.5 py-1 rounded bg-slate-800 text-slate-200 text-xs">
            Edit Raw JSON
          </button>
        </div>
      ) : (
        <div
          ref={viewportRef}
          className="flex-1 relative overflow-hidden cursor-grab active:cursor-grabbing select-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(148,163,184,0.18) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
          onWheel={(e) => {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.1 : -0.1;
            setZoom((z) => Math.min(2.5, Math.max(0.25, +(z + delta).toFixed(2))));
          }}
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest('[data-canvas-interactive]')) return;
            addTextCard(screenToCanvas(e.clientX, e.clientY));
          }}
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('[data-canvas-interactive]')) return;
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
            setEditingNodeId(null);
            setShowNotePicker(false);
            setPanDrag({ x: e.clientX, y: e.clientY, startPanX: pan.x, startPanY: pan.y });
          }}
          onMouseMove={(e) => {
            if (connecting) {
              const pt = screenToCanvas(e.clientX, e.clientY);
              setConnecting((c) => (c ? { ...c, cursorX: pt.x, cursorY: pt.y } : null));
              return;
            }
            if (nodeResize) {
              const dx = (e.clientX - nodeResize.startX) / zoom;
              const dy = (e.clientY - nodeResize.startY) / zoom;
              const w = Math.max(140, Math.round(nodeResize.origW + dx));
              const h = Math.max(64, Math.round(nodeResize.origH + dy));
              setNodes((prev) => prev.map((n) => (n.id === nodeResize.id ? { ...n, width: w, height: h } : n)));
              return;
            }
            if (nodeDrag) {
              const dx = Math.round((e.clientX - nodeDrag.startX) / zoom);
              const dy = Math.round((e.clientY - nodeDrag.startY) / zoom);
              const dragMap = new Map(nodeDrag.items.map((it) => [it.id, it]));
              setNodes((prev) =>
                prev.map((n) => {
                  const it = dragMap.get(n.id);
                  return it ? { ...n, x: it.origX + dx, y: it.origY + dy } : n;
                })
              );
              return;
            }
            if (panDrag) {
              setPan({
                x: panDrag.startPanX + (e.clientX - panDrag.x),
                y: panDrag.startPanY + (e.clientY - panDrag.y),
              });
            }
          }}
          onMouseUp={() => {
            if (nodeDrag || nodeResize) {
              persistCanvas(nodesRef.current, edgesRef.current);
            }
            setPanDrag(null);
            setNodeDrag(null);
            setNodeResize(null);
            setConnecting(null);
          }}
          onMouseLeave={() => {
            if (nodeDrag || nodeResize) {
              persistCanvas(nodesRef.current, edgesRef.current);
            }
            setPanDrag(null);
            setNodeDrag(null);
            setNodeResize(null);
            setConnecting(null);
          }}
        >
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
              position: 'absolute',
              inset: 0,
            }}
          >
            {/* 1. Group nodes (behind cards) */}
            {groupNodes.map((node) => {
              const borderColor = getColor(node.color);
              const isSel = selectedNodeId === node.id;
              const enclosed = getEnclosedNodes(node);
              return (
                <div
                  key={node.id}
                  data-canvas-interactive="true"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setSelectedNodeId(node.id);
                    setSelectedEdgeId(null);
                    const children = getEnclosedNodes(node);
                    setNodeDrag({
                      id: node.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      items: [
                        { id: node.id, origX: node.x, origY: node.y },
                        ...children.map((c) => ({ id: c.id, origX: c.x, origY: c.y })),
                      ],
                    });
                  }}
                  style={{
                    position: 'absolute',
                    left: node.x,
                    top: node.y,
                    width: node.width,
                    height: node.height,
                    borderColor: isSel ? '#38bdf8' : borderColor || '#334155',
                    backgroundColor: borderColor ? `${borderColor}14` : 'rgba(148,163,184,0.06)',
                  }}
                  className={`rounded-xl border-2 border-dashed p-2.5 cursor-move transition-shadow ${
                    nodeDrag?.id === node.id ? 'shadow-2xl ring-2 ring-sky-400/40' : ''
                  }`}
                >
                  {isSel && (
                    <div
                      onMouseDown={(e) => e.stopPropagation()}
                      className="absolute -top-9 left-0 flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 shadow-xl z-30"
                    >
                      {COLOR_KEYS.map((ck) => (
                        <button
                          key={ck || 'default'}
                          type="button"
                          onClick={() => updateNode(node.id, { color: ck || undefined })}
                          className="w-3.5 h-3.5 rounded-full border border-slate-500 hover:scale-110 transition-transform"
                          style={{ backgroundColor: ck ? CANVAS_COLORS[ck] : '#334155' }}
                        />
                      ))}
                      <div className="w-px h-3.5 bg-slate-700 mx-0.5" />
                      <button
                        type="button"
                        onClick={() => deleteNodeById(node.id)}
                        className="p-0.5 text-red-400 hover:text-red-300"
                        title="Delete Group"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={node.label || ''}
                      onMouseDown={(e) => e.stopPropagation()}
                      onChange={(e) => updateNode(node.id, { label: e.target.value })}
                      placeholder="Group Label"
                      className="bg-transparent text-xs font-semibold text-slate-400 uppercase tracking-wider focus:outline-none focus:text-white flex-1 min-w-0"
                    />
                    {enclosed.length > 0 && (
                      <span className="text-[10px] font-medium text-slate-500 bg-slate-800/70 px-1.5 py-0.5 rounded shrink-0">
                        {enclosed.length} {enclosed.length === 1 ? 'item' : 'items'}
                      </span>
                    )}
                  </div>

                  {/* Resize handle */}
                  <div
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setNodeResize({
                        id: node.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origW: node.width,
                        origH: node.height,
                      });
                    }}
                    className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize"
                  />
                </div>
              );
            })}

            {/* 2. Curved Edges SVG + Live Dragging Edge */}
            <svg className="overflow-visible absolute inset-0 pointer-events-none" width="1" height="1">
              <defs>
                <marker id="canvas-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                  <path d="M0,1 L7,4 L0,7 Z" fill="#64748b" />
                </marker>
                <marker id="canvas-arrow-selected" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                  <path d="M0,1 L7,4 L0,7 Z" fill="#38bdf8" />
                </marker>
              </defs>
              {edges.map((edge) => {
                const from = nodeMap.get(edge.fromNode);
                const to = nodeMap.get(edge.toNode);
                if (!from || !to) return null;
                const p1 = getAnchorPoint(from, edge.fromSide);
                const p2 = getAnchorPoint(to, edge.toSide);
                const dist = Math.min(110, Math.max(40, Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.35));
                const c1 = getControlOffset(edge.fromSide, dist);
                const c2 = getControlOffset(edge.toSide, dist);
                const pathD = `M ${p1.x} ${p1.y} C ${p1.x + c1.dx} ${p1.y + c1.dy}, ${p2.x + c2.dx} ${p2.y + c2.dy}, ${p2.x} ${p2.y}`;
                const isSel = selectedEdgeId === edge.id;
                const strokeColor = isSel ? '#38bdf8' : getColor(edge.color) || '#64748b';
                const midX = (p1.x + p2.x) / 2;
                const midY = (p1.y + p2.y) / 2;
                return (
                  <g key={edge.id} className="pointer-events-auto cursor-pointer" data-canvas-interactive="true">
                    {/* Invisible wider hit-area for easy clicking */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke="transparent"
                      strokeWidth="14"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedNodeId(null);
                        setSelectedEdgeId(edge.id);
                      }}
                    />
                    <path
                      d={pathD}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={isSel ? 3 : 2}
                      markerEnd={isSel ? 'url(#canvas-arrow-selected)' : 'url(#canvas-arrow)'}
                    />
                    {edge.label && (
                      <text x={midX} y={midY - 8} fill="#e2e8f0" fontSize="11" textAnchor="middle">
                        {edge.label}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Live preview arrow while dragging from a port */}
              {connecting && (() => {
                const fromNode = nodeMap.get(connecting.fromNode);
                if (!fromNode) return null;
                const p1 = getAnchorPoint(fromNode, connecting.fromSide);
                const c1 = getControlOffset(connecting.fromSide, 60);
                const pathD = `M ${p1.x} ${p1.y} Q ${p1.x + c1.dx} ${p1.y + c1.dy}, ${connecting.cursorX} ${connecting.cursorY}`;
                return (
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    markerEnd="url(#canvas-arrow-selected)"
                  />
                );
              })()}
            </svg>

            {/* 3. Foreground item nodes */}
            {itemNodes.map((node) => {
              const borderColor = getColor(node.color);
              const isSel = selectedNodeId === node.id;
              const isEditing = editingNodeId === node.id;
              const isImageFile = node.type === 'file' && node.file && IMAGE_EXT_RE.test(node.file);
              const imageUrl = isImageFile && node.file ? resolveImage(node.file) : undefined;
              const notePreview = node.type === 'file' && node.file && !isImageFile ? getNotePreview(node.file) : null;

              return (
                <div
                  key={node.id}
                  data-canvas-interactive="true"
                  onMouseDown={(e) => {
                    if (isEditing) return;
                    e.stopPropagation();
                    setSelectedNodeId(node.id);
                    setSelectedEdgeId(null);
                    setNodeDrag({
                      id: node.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      items: [{ id: node.id, origX: node.x, origY: node.y }],
                    });
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (node.type === 'text') setEditingNodeId(node.id);
                  }}
                  style={{
                    position: 'absolute',
                    left: node.x,
                    top: node.y,
                    width: node.width,
                    height: node.height,
                    borderColor: isSel ? '#38bdf8' : borderColor || undefined,
                    transform: nodeDrag?.items.some((it) => it.id === node.id) ? 'scale(1.015)' : undefined,
                  }}
                  className={`rounded-xl border-2 bg-white dark:bg-slate-900 flex flex-col text-xs text-slate-800 dark:text-slate-100 group transition-[box-shadow,transform] duration-150 ${
                    nodeDrag?.items.some((it) => it.id === node.id) ? 'shadow-2xl z-30' : 'shadow-lg'
                  } ${
                    !isSel && !borderColor ? 'border-slate-300 dark:border-slate-700' : ''
                  } ${isEditing ? 'cursor-text' : 'cursor-move'}`}
                >
                  {/* Floating Card Action Toolbar when selected */}
                  {isSel && (
                    <div
                      onMouseDown={(e) => e.stopPropagation()}
                      className="absolute -top-9 left-0 flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 shadow-xl z-30"
                    >
                      {COLOR_KEYS.map((ck) => (
                        <button
                          key={ck || 'default'}
                          type="button"
                          onClick={() => updateNode(node.id, { color: ck || undefined })}
                          className="w-3.5 h-3.5 rounded-full border border-slate-500 hover:scale-110 transition-transform"
                          style={{ backgroundColor: ck ? CANVAS_COLORS[ck] : '#334155' }}
                          title={ck ? `Color ${ck}` : 'Default'}
                        />
                      ))}
                      <div className="w-px h-3.5 bg-slate-700 mx-0.5" />
                      <button
                        type="button"
                        onClick={() => deleteNodeById(node.id)}
                        className="p-0.5 text-red-400 hover:text-red-300"
                        title="Delete Card"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}

                  {/* 4 Connection Ports (drag from any port to another card's port to draw an arrow) */}
                  {SIDES.map((side) => {
                    const posClass =
                      side === 'top'
                        ? '-top-2 left-1/2 -translate-x-1/2'
                        : side === 'bottom'
                        ? '-bottom-2 left-1/2 -translate-x-1/2'
                        : side === 'left'
                        ? '-left-2 top-1/2 -translate-y-1/2'
                        : '-right-2 top-1/2 -translate-y-1/2';
                    return (
                      <div
                        key={side}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          const pt = screenToCanvas(e.clientX, e.clientY);
                          setConnecting({ fromNode: node.id, fromSide: side, cursorX: pt.x, cursorY: pt.y });
                        }}
                        onMouseUp={(e) => {
                          if (connecting) {
                            e.stopPropagation();
                            completeConnection(node.id, side);
                          }
                        }}
                        title="Drag to connect arrow"
                        className={`absolute ${posClass} w-3.5 h-3.5 rounded-full bg-sky-400 border-2 border-slate-950 cursor-crosshair z-20 transition-all ${
                          connecting || isSel ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        } hover:scale-125`}
                      >
                        {connecting && connecting.fromNode !== node.id && (
                          <span className="absolute -inset-1 rounded-full bg-sky-400/50 animate-ping pointer-events-none" />
                        )}
                      </div>
                    );
                  })}

                  {/* Card Body */}
                  <div className="flex-1 overflow-hidden rounded-lg flex flex-col">
                    {isImageFile && imageUrl ? (
                      <button
                        type="button"
                        onDoubleClick={() => onOpenFilePath?.(node.file!)}
                        className="w-full h-full flex flex-col bg-black/20"
                        title="Double-click to preview image"
                      >
                        <img src={imageUrl} alt={node.file} draggable={false} className="w-full h-full object-contain" />
                      </button>
                    ) : node.type === 'file' && node.file ? (
                      <div className="flex flex-col h-full overflow-hidden">
                        <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/40 shrink-0">
                          <button
                            type="button"
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={() => onOpenFilePath?.(node.file!)}
                            className="flex items-center gap-1.5 font-semibold text-sky-400 hover:underline text-left min-w-0 flex-1"
                            title="Open note in editor"
                          >
                            <FileText size={13} className="shrink-0" />
                            <span className="truncate">{notePreview?.title || node.file}</span>
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={() => onOpenFilePath?.(node.file!)}
                            className="p-0.5 text-slate-400 hover:text-sky-400 shrink-0"
                            title="Open note"
                          >
                            <ExternalLink size={11} />
                          </button>
                        </div>
                        <div
                          className="p-3 flex-1 overflow-auto text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed select-text"
                          onWheel={(e) => e.stopPropagation()}
                        >
                          {notePreview?.hasVisualContent ? (
                            <div
                              className="canvas-note-preview space-y-1.5 [&_h1]:text-sm [&_h1]:font-bold [&_h2]:text-xs [&_h2]:font-bold [&_h3]:text-xs [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded [&_img]:my-1 [&_a]:text-sky-400 [&_a]:underline [&_code]:bg-slate-800 [&_code]:px-1 [&_code]:rounded [&_pre]:bg-slate-950 [&_pre]:p-2 [&_pre]:rounded [&_pre]:overflow-x-auto"
                              dangerouslySetInnerHTML={{ __html: notePreview.html }}
                            />
                          ) : (
                            <span className="text-slate-500 italic">
                              {notePreview ? 'Empty note — click title to edit' : `File not found in vault: ${node.file}`}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : node.type === 'link' && node.url ? (
                      <div className="p-3 h-full overflow-auto">
                        <a
                          href={node.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onMouseDown={(e) => e.stopPropagation()}
                          className="flex items-center gap-1.5 text-sky-400 hover:underline break-all"
                        >
                          <LinkIcon size={13} className="shrink-0" />
                          <span>{node.url}</span>
                        </a>
                      </div>
                    ) : isEditing ? (
                      <textarea
                        value={node.text || ''}
                        onChange={(e) => updateNode(node.id, { text: e.target.value })}
                        onBlur={() => setEditingNodeId(null)}
                        onMouseDown={(e) => e.stopPropagation()}
                        autoFocus
                        placeholder="Type card text..."
                        className="w-full h-full p-3 bg-transparent text-xs text-slate-900 dark:text-slate-100 focus:outline-none resize-none leading-relaxed"
                      />
                    ) : (
                      <div className="p-3 h-full overflow-auto whitespace-pre-wrap leading-relaxed">
                        {node.text ? (
                          node.text
                        ) : (
                          <span className="text-slate-500 italic">Double-click to edit...</span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Bottom-right resize handle */}
                  <div
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setNodeResize({
                        id: node.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origW: node.width,
                        origH: node.height,
                      });
                    }}
                    title="Drag to resize"
                    className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 cursor-nwse-resize opacity-0 group-hover:opacity-80 flex items-end justify-end"
                  >
                    <svg width="8" height="8" viewBox="0 0 10 10">
                      <path d="M9 1L1 9M9 5L5 9" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Floating Edge Toolbar when an arrow is selected */}
          {selectedEdgeId && (() => {
            const edge = edges.find((ed) => ed.id === selectedEdgeId);
            if (!edge) return null;
            return (
              <div
                data-canvas-interactive="true"
                className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 shadow-2xl text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    const label = window.prompt('Arrow label:', edge.label || '');
                    if (label !== null) {
                      updateGraph((ns, es) => ({
                        nodes: ns,
                        edges: es.map((ed) => (ed.id === edge.id ? { ...ed, label: label.trim() || undefined } : ed)),
                      }));
                    }
                  }}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1"
                >
                  <Tag size={11} />
                  {edge.label ? 'Edit Label' : 'Add Label'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEdgeId(null);
                    updateGraph((ns, es) => ({
                      nodes: ns,
                      edges: es.filter((ed) => ed.id !== edge.id),
                    }));
                  }}
                  className="px-2 py-0.5 rounded bg-red-500/20 hover:bg-red-500/30 text-red-400 flex items-center gap-1"
                >
                  <Trash2 size={11} />
                  Delete Arrow
                </button>
              </div>
            );
          })()}

          {/* Bottom Floating Obsidian-Style Canvas Dock */}
          <div
            data-canvas-interactive="true"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 bg-white/95 dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700 rounded-xl p-1 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => addTextCard()}
              className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 transition-colors"
              title="Add Text Card (or double-click canvas)"
            >
              <Type size={13} className="text-sky-400" />
              Card
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotePicker((v) => !v)}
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
                        onClick={() => addFileCard(n.filePath)}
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
              onClick={addGroupCard}
              className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 transition-colors"
              title="Add Group Container"
            >
              <SquareDashed size={13} className="text-amber-400" />
              Group
            </button>

            <button
              type="button"
              onClick={addLinkCard}
              className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 transition-colors"
              title="Add Web Link Card"
            >
              <LinkIcon size={13} className="text-emerald-400" />
              Link
            </button>
          </div>

          {nodes.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-slate-500 dark:text-slate-400 text-xs gap-1.5">
              <LayoutDashboard size={28} className="opacity-25" />
              <span>Double-click anywhere or use the dock below to add cards &amp; connect arrows</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
