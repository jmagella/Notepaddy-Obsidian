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
} from 'lucide-react';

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
  fromSide?: 'top' | 'right' | 'bottom' | 'left';
  toNode: string;
  toSide?: 'top' | 'right' | 'bottom' | 'left';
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

const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

interface CanvasViewerProps {
  canvas: VaultCanvas;
  notes?: Note[];
  imageMap?: Map<string, string>;
  onOpenFilePath?: (filePath: string) => void;
  isMobile?: boolean;
  onBack?: () => void;
}

function getAnchorPoint(node: CanvasNode, side: 'top' | 'right' | 'bottom' | 'left' | undefined, minX: number, minY: number) {
  const x = node.x - minX;
  const y = node.y - minY;
  switch (side) {
    case 'top':
      return { x: x + node.width / 2, y };
    case 'bottom':
      return { x: x + node.width / 2, y: y + node.height };
    case 'left':
      return { x, y: y + node.height / 2 };
    case 'right':
      return { x: x + node.width, y: y + node.height / 2 };
    default:
      return { x: x + node.width / 2, y: y + node.height / 2 };
  }
}

function getControlOffset(side?: 'top' | 'right' | 'bottom' | 'left', dist = 60) {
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

export function CanvasViewer({
  canvas,
  notes = [],
  imageMap,
  onOpenFilePath,
  isMobile = false,
  onBack,
}: CanvasViewerProps) {
  const [showRaw, setShowRaw] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const [dragging, setDragging] = useState<{ x: number; y: number; startPanX: number; startPanY: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  const parsed = useMemo(() => {
    try {
      const trimmed = (canvas.rawContent || '').trim();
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

      let minX = 0;
      let minY = 0;
      let maxX = 0;
      let maxY = 0;
      if (nodes.length > 0) {
        minX = Math.min(...nodes.map((n) => n.x));
        minY = Math.min(...nodes.map((n) => n.y));
        maxX = Math.max(...nodes.map((n) => n.x + n.width));
        maxY = Math.max(...nodes.map((n) => n.y + n.height));
      }

      return {
        nodes,
        edges,
        minX,
        minY,
        contentWidth: Math.max(1, maxX - minX),
        contentHeight: Math.max(1, maxY - minY),
        error: null as string | null,
      };
    } catch (e: any) {
      return {
        nodes: [] as CanvasNode[],
        edges: [] as CanvasEdge[],
        minX: 0,
        minY: 0,
        contentWidth: 1,
        contentHeight: 1,
        error: e?.message || 'Invalid JSON Canvas file',
      };
    }
  }, [canvas.rawContent]);

  const fitToView = useCallback(() => {
    const el = viewportRef.current;
    if (!el || parsed.nodes.length === 0) {
      setZoom(1);
      setPan({ x: 40, y: 40 });
      return;
    }
    const pad = 48;
    const vw = Math.max(200, el.clientWidth - pad * 2);
    const vh = Math.max(200, el.clientHeight - pad * 2);
    const scale = Math.min(1, Math.max(0.2, Math.min(vw / parsed.contentWidth, vh / parsed.contentHeight)));
    const offsetX = (el.clientWidth - parsed.contentWidth * scale) / 2;
    const offsetY = (el.clientHeight - parsed.contentHeight * scale) / 2;
    setZoom(+scale.toFixed(2));
    setPan({ x: Math.round(offsetX), y: Math.round(offsetY) });
  }, [parsed.nodes.length, parsed.contentWidth, parsed.contentHeight]);

  useEffect(() => {
    const t = setTimeout(fitToView, 20);
    return () => clearTimeout(t);
  }, [canvas.id, fitToView]);

  const nodeMap = useMemo(() => new Map(parsed.nodes.map((n) => [n.id, n])), [parsed.nodes]);
  const groupNodes = useMemo(() => parsed.nodes.filter((n) => n.type === 'group'), [parsed.nodes]);
  const itemNodes = useMemo(() => parsed.nodes.filter((n) => n.type !== 'group'), [parsed.nodes]);

  const getColor = (c?: string) => {
    if (!c) return undefined;
    return CANVAS_COLORS[c] || c;
  };

  const resolveImage = (filePath: string) => {
    if (!imageMap) return undefined;
    const clean = filePath.replace(/\\/g, '/').trim().toLowerCase();
    return imageMap.get(clean) || imageMap.get(clean.split('/').pop() || '');
  };

  const getNotePreview = (filePath: string) => {
    const lower = filePath.toLowerCase();
    const match = notes.find(
      (n) => n.filePath.toLowerCase() === lower || `${n.title.toLowerCase()}.md` === lower
    );
    if (!match) return null;
    const plain = match.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return { title: match.title, snippet: plain.slice(0, 220) };
  };

  return (
    <div className="h-full flex flex-col border border-slate-300 dark:border-slate-700 rounded-xl shadow-md overflow-hidden bg-white dark:bg-[#07080a]">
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
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            &bull; {parsed.nodes.length} {parsed.nodes.length === 1 ? 'node' : 'nodes'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {!showRaw && (
            <>
              <button
                onClick={() => setZoom((z) => Math.max(0.2, +(z - 0.15).toFixed(2)))}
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
                onClick={fitToView}
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 mr-1"
                title="Fit Canvas to View"
              >
                <Maximize2 size={13} />
              </button>
            </>
          )}
          <button
            onClick={() => setShowRaw(!showRaw)}
            className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 hover:opacity-90 text-[11px] font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1"
          >
            <FileCode2 size={12} />
            {showRaw ? 'Canvas View' : 'JSON'}
          </button>
        </div>
      </div>

      {showRaw ? (
        <pre className="flex-1 overflow-auto p-5 font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
          {canvas.rawContent || '{}'}
        </pre>
      ) : parsed.error ? (
        <div className="flex-1 flex flex-col items-center justify-center text-xs text-red-400 gap-2 p-6 text-center">
          <span>Could not parse Canvas file: {parsed.error}</span>
          <button
            onClick={() => setShowRaw(true)}
            className="px-2.5 py-1 rounded bg-slate-800 text-slate-200 text-xs"
          >
            Inspect Raw JSON
          </button>
        </div>
      ) : parsed.nodes.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 text-xs gap-1">
          <LayoutDashboard size={28} className="opacity-30 mb-1" />
          <span>This Obsidian Canvas is empty.</span>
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
            setZoom((z) => Math.min(2.5, Math.max(0.2, +(z + delta).toFixed(2))));
          }}
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('[data-canvas-interactive]')) return;
            setDragging({ x: e.clientX, y: e.clientY, startPanX: pan.x, startPanY: pan.y });
          }}
          onMouseMove={(e) => {
            if (!dragging) return;
            setPan({
              x: dragging.startPanX + (e.clientX - dragging.x),
              y: dragging.startPanY + (e.clientY - dragging.y),
            });
          }}
          onMouseUp={() => setDragging(null)}
          onMouseLeave={() => setDragging(null)}
        >
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
              position: 'absolute',
              inset: 0,
            }}
          >
            {/* 1. Group nodes (always behind everything) */}
            {groupNodes.map((node) => {
              const borderColor = getColor(node.color);
              return (
                <div
                  key={node.id}
                  style={{
                    position: 'absolute',
                    left: node.x - parsed.minX,
                    top: node.y - parsed.minY,
                    width: node.width,
                    height: node.height,
                    borderColor: borderColor || '#334155',
                    backgroundColor: borderColor ? `${borderColor}12` : 'rgba(148,163,184,0.05)',
                  }}
                  className="rounded-xl border-2 border-dashed p-2.5 pointer-events-none"
                >
                  {node.label && (
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                      {node.label}
                    </span>
                  )}
                </div>
              );
            })}

            {/* 2. Smooth Curved Edges SVG */}
            <svg className="overflow-visible absolute inset-0 pointer-events-none" width="1" height="1">
              <defs>
                <marker id="canvas-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                  <path d="M0,1 L7,4 L0,7 Z" fill="#64748b" />
                </marker>
              </defs>
              {parsed.edges.map((edge) => {
                const from = nodeMap.get(edge.fromNode);
                const to = nodeMap.get(edge.toNode);
                if (!from || !to) return null;
                const p1 = getAnchorPoint(from, edge.fromSide, parsed.minX, parsed.minY);
                const p2 = getAnchorPoint(to, edge.toSide, parsed.minX, parsed.minY);
                const dist = Math.min(100, Math.max(40, Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.35));
                const c1 = getControlOffset(edge.fromSide, dist);
                const c2 = getControlOffset(edge.toSide, dist);
                const pathD = `M ${p1.x} ${p1.y} C ${p1.x + c1.dx} ${p1.y + c1.dy}, ${p2.x + c2.dx} ${p2.y + c2.dy}, ${p2.x} ${p2.y}`;
                const strokeColor = getColor(edge.color) || '#64748b';
                return (
                  <g key={edge.id}>
                    <path
                      d={pathD}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth="2"
                      markerEnd="url(#canvas-arrow)"
                    />
                    {edge.label && (
                      <text
                        x={(p1.x + p2.x) / 2}
                        y={(p1.y + p2.y) / 2 - 6}
                        fill="#cbd5e1"
                        fontSize="11"
                        textAnchor="middle"
                      >
                        {edge.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* 3. Foreground item nodes */}
            {itemNodes.map((node) => {
              const borderColor = getColor(node.color);
              const left = node.x - parsed.minX;
              const top = node.y - parsed.minY;

              const isImageFile = node.type === 'file' && node.file && IMAGE_EXT_RE.test(node.file);
              const imageUrl = isImageFile && node.file ? resolveImage(node.file) : undefined;
              const notePreview = node.type === 'file' && node.file && !isImageFile ? getNotePreview(node.file) : null;

              return (
                <div
                  key={node.id}
                  data-canvas-interactive="true"
                  style={{
                    position: 'absolute',
                    left,
                    top,
                    width: node.width,
                    height: node.height,
                    borderColor: borderColor || undefined,
                  }}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg overflow-hidden flex flex-col text-xs text-slate-800 dark:text-slate-100"
                >
                  {isImageFile && imageUrl ? (
                    <button
                      onClick={() => onOpenFilePath?.(node.file!)}
                      className="w-full h-full flex flex-col bg-black/20 hover:opacity-95 transition-opacity"
                      title={`Open ${node.file}`}
                    >
                      <img src={imageUrl} alt={node.file} className="w-full h-full object-contain" />
                    </button>
                  ) : node.type === 'file' && node.file ? (
                    <div className="p-3 flex flex-col gap-1.5 h-full overflow-auto">
                      <button
                        onClick={() => onOpenFilePath?.(node.file!)}
                        className="flex items-center gap-1.5 font-semibold text-sky-500 hover:underline text-left shrink-0"
                      >
                        <FileText size={13} className="shrink-0" />
                        <span className="truncate">{notePreview?.title || node.file}</span>
                      </button>
                      {notePreview?.snippet && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-6">
                          {notePreview.snippet}
                        </p>
                      )}
                    </div>
                  ) : node.type === 'link' && node.url ? (
                    <div className="p-3 h-full overflow-auto">
                      <a
                        href={node.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-sky-500 hover:underline break-all"
                      >
                        <LinkIcon size={13} className="shrink-0" />
                        <span>{node.url}</span>
                      </a>
                    </div>
                  ) : (
                    <div className="p-3 h-full overflow-auto whitespace-pre-wrap leading-relaxed">
                      {node.text || ''}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
