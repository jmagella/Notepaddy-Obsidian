import { useEffect, useMemo, useRef, useState } from 'react';
import { Note } from '../types';
import { Network, ZoomIn, ZoomOut, RotateCcw, Tag as TagIcon, Search, X } from 'lucide-react';

interface GraphNode {
  id: string;
  label: string;
  kind: 'note' | 'tag';
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  degree: number;
}

interface GraphEdge {
  source: string;
  target: string;
  kind: 'wikilink' | 'tag';
}

interface GraphViewProps {
  notes: Note[];
  onOpenNote: (noteId: string) => void;
  onClose: () => void;
}

function extractWikilinks(html: string): string[] {
  const results = new Set<string>();
  const attrRe = /data-wikilink="([^"]+)"/gi;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(html)) !== null) {
    results.add(m[1].trim().toLowerCase());
  }
  const bracketRe = /\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g;
  while ((m = bracketRe.exec(html)) !== null) {
    results.add(m[1].trim().toLowerCase());
  }
  return Array.from(results);
}

export function GraphView({ notes, onOpenNote, onClose }: GraphViewProps) {
  const [showTags, setShowTags] = useState(true);
  const [search, setSearch] = useState('');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panDrag, setPanDrag] = useState<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [, forceRender] = useState(0);

  const activeNotes = useMemo(() => notes.filter((n) => !n.isTrashed), [notes]);

  const { nodesRef, edges } = useMemo(() => {
    const nodeMap = new Map<string, GraphNode>();
    const edgeList: GraphEdge[] = [];
    const titleToId = new Map<string, string>();

    activeNotes.forEach((n, idx) => {
      const angle = (idx / Math.max(1, activeNotes.length)) * Math.PI * 2;
      const radius = 140 + (idx % 3) * 45;
      nodeMap.set(n.id, {
        id: n.id,
        label: n.title || 'Untitled',
        kind: 'note',
        color: n.color && n.color !== 'default' ? n.color : '#38bdf8',
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
        degree: 0,
      });
      titleToId.set(n.title.trim().toLowerCase(), n.id);
    });

    activeNotes.forEach((n) => {
      const links = extractWikilinks(n.content);
      links.forEach((targetLower) => {
        const targetId = titleToId.get(targetLower);
        if (targetId && targetId !== n.id) {
          edgeList.push({ source: n.id, target: targetId, kind: 'wikilink' });
          nodeMap.get(n.id)!.degree += 1;
          nodeMap.get(targetId)!.degree += 1;
        }
      });

      if (showTags) {
        n.tags.forEach((tag) => {
          const tagId = `tag:${tag}`;
          if (!nodeMap.has(tagId)) {
            const angle = Math.random() * Math.PI * 2;
            nodeMap.set(tagId, {
              id: tagId,
              label: `#${tag}`,
              kind: 'tag',
              color: '#a78bfa',
              x: Math.cos(angle) * 210,
              y: Math.sin(angle) * 210,
              vx: 0,
              vy: 0,
              degree: 0,
            });
          }
          edgeList.push({ source: n.id, target: tagId, kind: 'tag' });
          nodeMap.get(n.id)!.degree += 1;
          nodeMap.get(tagId)!.degree += 1;
        });
      }
    });

    return { nodesRef: { current: Array.from(nodeMap.values()) }, edges: edgeList };
  }, [activeNotes, showTags]);

  // Lightweight force-directed layout simulation
  useEffect(() => {
    const nodes = nodesRef.current;
    if (nodes.length === 0) return;
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    let frame = 0;
    let rafId = 0;

    const tick = () => {
      frame++;
      const repulsion = 2600;
      const springLen = 115;
      const springK = 0.035;
      const centerK = 0.012;
      const damping = 0.82;

      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dx = b.x - a.x || 0.1;
          const dy = b.y - a.y || 0.1;
          const distSq = dx * dx + dy * dy + 25;
          const dist = Math.sqrt(distSq);
          const force = repulsion / distSq;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }

      for (const e of edges) {
        const a = nodeById.get(e.source);
        const b = nodeById.get(e.target);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const diff = dist - springLen;
        const fx = (dx / dist) * diff * springK;
        const fy = (dy / dist) * diff * springK;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }

      for (const n of nodes) {
        if (n.id === draggedNodeId) {
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        n.vx = (n.vx - n.x * centerK) * damping;
        n.vy = (n.vy - n.y * centerK) * damping;
        n.x += n.vx;
        n.y += n.vy;
      }

      forceRender((v) => v + 1);
      if (frame < 160) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [nodesRef, edges, draggedNodeId]);

  const nodes = nodesRef.current;
  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes, nodes.length]);

  const connectedToHovered = useMemo(() => {
    if (!hoveredId) return null;
    const set = new Set<string>([hoveredId]);
    edges.forEach((e) => {
      if (e.source === hoveredId) set.add(e.target);
      if (e.target === hoveredId) set.add(e.source);
    });
    return set;
  }, [hoveredId, edges]);

  const q = search.trim().toLowerCase();

  return (
    <div className="h-full flex flex-col border border-slate-300 dark:border-slate-700 rounded-xl shadow-md overflow-hidden bg-white dark:bg-[#07080a]">
      {/* Header */}
      <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <Network size={14} className="text-sky-400" />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Vault <span className="opacity-40 mx-0.5">&bull;</span> Graph View
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            &bull; {activeNotes.length} notes, {edges.length} links
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative hidden sm:block">
            <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Highlight node..."
              className="pl-6 pr-2 py-0.5 text-[11px] rounded bg-white dark:bg-[#0b0d11] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-400 w-36"
            />
          </div>

          <button
            onClick={() => setShowTags(!showTags)}
            className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors ${
              showTags
                ? 'bg-violet-500/20 border-violet-500/50 text-violet-700 dark:text-violet-300'
                : 'bg-slate-200 dark:bg-slate-700 border-transparent text-slate-600 dark:text-slate-300'
            }`}
            title="Toggle Tag Nodes"
          >
            <TagIcon size={11} />
            Tags
          </button>

          <button
            onClick={() => setZoom((z) => Math.max(0.3, +(z - 0.15).toFixed(2)))}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
            title="Zoom Out"
          >
            <ZoomOut size={13} />
          </button>
          <button
            onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.15).toFixed(2)))}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
            title="Zoom In"
          >
            <ZoomIn size={13} />
          </button>
          <button
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
            title="Center Graph"
          >
            <RotateCcw size={13} />
          </button>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            title="Close Graph View"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div
        ref={containerRef}
        className="flex-1 relative overflow-hidden cursor-grab active:cursor-grabbing select-none"
        style={{
          backgroundImage: 'radial-gradient(rgba(148,163,184,0.14) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.1 : -0.1;
          setZoom((z) => Math.min(2.5, Math.max(0.3, +(z + delta).toFixed(2))));
        }}
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest('[data-graph-node]')) return;
          setPanDrag({ x: e.clientX, y: e.clientY, startX: pan.x, startY: pan.y });
        }}
        onMouseMove={(e) => {
          if (draggedNodeId && containerRef.current) {
            const rect = containerRef.current.getBoundingClientRect();
            const cx = rect.width / 2 + pan.x;
            const cy = rect.height / 2 + pan.y;
            const node = nodeById.get(draggedNodeId);
            if (node) {
              node.x = (e.clientX - rect.left - cx) / zoom;
              node.y = (e.clientY - rect.top - cy) / zoom;
              forceRender((v) => v + 1);
            }
            return;
          }
          if (panDrag) {
            setPan({
              x: panDrag.startX + (e.clientX - panDrag.x),
              y: panDrag.startY + (e.clientY - panDrag.y),
            });
          }
        }}
        onMouseUp={() => {
          setPanDrag(null);
          setDraggedNodeId(null);
        }}
        onMouseLeave={() => {
          setPanDrag(null);
          setDraggedNodeId(null);
        }}
      >
        <svg className="w-full h-full">
          <g
            transform={`translate(${(containerRef.current?.clientWidth || 600) / 2 + pan.x}, ${
              (containerRef.current?.clientHeight || 420) / 2 + pan.y
            }) scale(${zoom})`}
          >
            {/* Edges */}
            {edges.map((edge, idx) => {
              const a = nodeById.get(edge.source);
              const b = nodeById.get(edge.target);
              if (!a || !b) return null;
              const isHighlighted =
                !connectedToHovered || (connectedToHovered.has(edge.source) && connectedToHovered.has(edge.target));
              return (
                <line
                  key={`${edge.source}-${edge.target}-${idx}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={edge.kind === 'wikilink' ? '#38bdf8' : '#a78bfa'}
                  strokeOpacity={isHighlighted ? (edge.kind === 'wikilink' ? 0.55 : 0.3) : 0.08}
                  strokeWidth={edge.kind === 'wikilink' ? 1.5 : 1}
                  strokeDasharray={edge.kind === 'tag' ? '3 3' : undefined}
                />
              );
            })}

            {/* Nodes */}
            {nodes.map((node) => {
              const r = node.kind === 'tag' ? 5 : Math.min(13, 6 + node.degree * 1.4);
              const matchesSearch = !q || node.label.toLowerCase().includes(q);
              const isDimmed =
                (connectedToHovered && !connectedToHovered.has(node.id)) || (q && !matchesSearch);
              const isHovered = hoveredId === node.id;

              return (
                <g
                  key={node.id}
                  data-graph-node="true"
                  transform={`translate(${node.x}, ${node.y})`}
                  className="cursor-pointer"
                  opacity={isDimmed ? 0.18 : 1}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setDraggedNodeId(node.id);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (node.kind === 'note') {
                      onOpenNote(node.id);
                    }
                  }}
                >
                  {isHovered && <circle r={r + 5} fill={node.color} opacity={0.22} />}
                  <circle
                    r={r}
                    fill={node.color}
                    stroke={isHovered ? '#ffffff' : '#0f172a'}
                    strokeWidth={isHovered ? 2 : 1.5}
                  />
                  <text
                    y={r + 12}
                    textAnchor="middle"
                    fontSize={node.kind === 'tag' ? 9 : 10}
                    fill={isHovered || (q && matchesSearch) ? '#ffffff' : '#94a3b8'}
                    fontWeight={isHovered ? 600 : 400}
                    className="pointer-events-none select-none"
                  >
                    {node.label.length > 26 ? `${node.label.slice(0, 25)}…` : node.label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-700/80 text-[10px] text-slate-400 pointer-events-none">
          Click a note node to open &bull; Drag nodes to arrange &bull; Scroll to zoom
        </div>
      </div>
    </div>
  );
}
