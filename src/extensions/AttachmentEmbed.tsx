import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Box,
  Layers,
  ExternalLink,
  ChevronDown,
  RotateCw,
  Trash2,
  FolderOpen,
  Check,
  Copy,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Grid,
  HardDrive,
} from 'lucide-react';
import { parseStlBuffer, parse3dmPreview, type StlMesh, type Rhino3dmInfo } from '../utils/filePreviews';

function StlCanvasPreview({ url }: { url: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mesh, setMesh] = useState<StlMesh | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rot, setRot] = useState({ rx: -0.55, ry: 0.65 });
  const [zoom, setZoom] = useState(1);
  const [wireframe, setWireframe] = useState(false);
  const dragRef = useRef<{ x: number; y: number; rx: number; ry: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(url)
      .then((r) => r.arrayBuffer())
      .then((buf) => {
        if (!cancelled) setMesh(parseStlBuffer(buf));
      })
      .catch(() => {
        if (!cancelled) setError('Could not load STL mesh');
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !mesh) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = 316;
    const cssH = 170;
    if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
      canvas.width = cssW * dpr;
      canvas.height = cssH * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const cosX = Math.cos(rot.rx),
      sinX = Math.sin(rot.rx);
    const cosY = Math.cos(rot.ry),
      sinY = Math.sin(rot.ry);
    const scale = ((Math.min(cssW, cssH) * 0.44) / mesh.radius) * zoom;
    const cx = mesh.center.x,
      cy = mesh.center.y,
      cz = mesh.center.z;

    const tris: Array<{
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      x3: number;
      y3: number;
      z: number;
      shade: number;
    }> = [];

    const pos = mesh.positions;
    for (let i = 0; i < mesh.triangleCount; i++) {
      const base = i * 9;
      const ax = pos[base] - cx,
        ay = pos[base + 1] - cy,
        az = pos[base + 2] - cz;
      const bx = pos[base + 3] - cx,
        by = pos[base + 4] - cy,
        bz = pos[base + 5] - cz;
      const dx = pos[base + 6] - cx,
        dy = pos[base + 7] - cy,
        dz = pos[base + 8] - cz;

      const rx1 = ax * cosY - az * sinY;
      const rz1 = ax * sinY + az * cosY;
      const ry1 = ay * cosX - rz1 * sinX;
      const fz1 = ay * sinX + rz1 * cosX;

      const rx2 = bx * cosY - bz * sinY;
      const rz2 = bx * sinY + bz * cosY;
      const ry2 = by * cosX - rz2 * sinX;
      const fz2 = by * sinX + rz2 * cosX;

      const rx3 = dx * cosY - dz * sinY;
      const rz3 = dx * sinY + dz * cosY;
      const ry3 = dy * cosX - rz3 * sinX;
      const fz3 = dy * sinX + rz3 * cosX;

      const ux = rx2 - rx1,
        uy = ry2 - ry1,
        uz = fz2 - fz1;
      const vx = rx3 - rx1,
        vy = ry3 - ry1,
        vz = fz3 - fz1;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      const dot = Math.abs((nx * 0.35 + ny * -0.5 + nz * 0.79) / nLen);

      tris.push({
        x1: cssW / 2 + rx1 * scale,
        y1: cssH / 2 - ry1 * scale,
        x2: cssW / 2 + rx2 * scale,
        y2: cssH / 2 - ry2 * scale,
        x3: cssW / 2 + rx3 * scale,
        y3: cssH / 2 - ry3 * scale,
        z: (fz1 + fz2 + fz3) / 3,
        shade: 0.28 + dot * 0.72,
      });
    }

    tris.sort((a, b) => a.z - b.z);

    if (wireframe) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      for (const t of tris) {
        ctx.moveTo(t.x1, t.y1);
        ctx.lineTo(t.x2, t.y2);
        ctx.lineTo(t.x3, t.y3);
        ctx.closePath();
      }
      ctx.stroke();
    } else {
      for (const t of tris) {
        const r = Math.round(70 * t.shade + 25);
        const g = Math.round(185 * t.shade + 30);
        const b = Math.round(240 * t.shade + 40);
        ctx.fillStyle = `rgb(${Math.min(255, r)}, ${Math.min(255, g)}, ${Math.min(255, b)})`;
        ctx.beginPath();
        ctx.moveTo(t.x1, t.y1);
        ctx.lineTo(t.x2, t.y2);
        ctx.lineTo(t.x3, t.y3);
        ctx.closePath();
        ctx.fill();
      }
    }
  }, [mesh, rot, zoom, wireframe]);

  if (error) {
    return <div className="p-2.5 text-[11px] text-slate-400">{error}</div>;
  }

  return (
    <div className="relative bg-[#0b0e14] overflow-hidden">
      {/* STL Controls: Wireframe, Zoom In/Out, Reset Camera */}
      <div className="absolute top-1.5 right-1.5 z-10 flex items-center gap-0.5 bg-black/65 border border-slate-700/80 rounded-md p-0.5">
        <button
          type="button"
          onClick={() => setWireframe((w) => !w)}
          className={`p-1 rounded transition-colors ${
            wireframe ? 'bg-sky-500/30 text-sky-300' : 'text-slate-400 hover:text-white'
          }`}
          title={wireframe ? 'Solid Shading' : 'Wireframe'}
        >
          <Grid size={11} />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.2).toFixed(2)))}
          className="p-1 rounded text-slate-400 hover:text-white"
          title="Zoom Out"
        >
          <ZoomOut size={11} />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(2)))}
          className="p-1 rounded text-slate-400 hover:text-white"
          title="Zoom In"
        >
          <ZoomIn size={11} />
        </button>
        <button
          type="button"
          onClick={() => {
            setRot({ rx: -0.55, ry: 0.65 });
            setZoom(1);
          }}
          className="p-1 rounded text-slate-400 hover:text-white"
          title="Reset Camera"
        >
          <RotateCcw size={11} />
        </button>
      </div>

      <canvas
        ref={canvasRef}
        onWheel={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const delta = e.deltaY < 0 ? 0.15 : -0.15;
          setZoom((z) => Math.min(3, Math.max(0.4, +(z + delta).toFixed(2))));
        }}
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dragRef.current = { x: e.clientX, y: e.clientY, rx: rot.rx, ry: rot.ry };
        }}
        onMouseMove={(e) => {
          if (!dragRef.current) return;
          const dx = e.clientX - dragRef.current.x;
          const dy = e.clientY - dragRef.current.y;
          setRot({
            ry: dragRef.current.ry + dx * 0.014,
            rx: dragRef.current.rx + dy * 0.014,
          });
        }}
        onMouseUp={() => {
          dragRef.current = null;
        }}
        onMouseLeave={() => {
          dragRef.current = null;
        }}
        className="w-full h-[170px] block cursor-grab active:cursor-grabbing"
      />
      {mesh && (
        <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between text-[9px] text-slate-400 pointer-events-none">
          <span className="flex items-center gap-1 bg-black/60 px-1.5 py-0.5 rounded">
            <RotateCw size={9} /> Orbit · Scroll to zoom
          </span>
          <span className="font-mono bg-black/60 px-1.5 py-0.5 rounded">
            {mesh.size.x.toFixed(1)}×{mesh.size.y.toFixed(1)}×{mesh.size.z.toFixed(1)}
          </span>
        </div>
      )}
    </div>
  );
}

function Rhino3dmPreview({ url }: { url: string }) {
  const [info, setInfo] = useState<Rhino3dmInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;
    fetch(url)
      .then((r) => r.arrayBuffer())
      .then((buf) => {
        if (cancelled) return;
        const parsed = parse3dmPreview(buf);
        createdUrl = parsed.thumbnailUrl;
        setInfo(parsed);
      })
      .catch(() => {
        if (!cancelled) setInfo({ version: null, thumbnailUrl: null });
      });
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [url]);

  if (!info) {
    return <div className="p-2.5 text-[11px] text-slate-400">Reading 3DM...</div>;
  }

  if (!info.thumbnailUrl) {
    return (
      <div className="bg-[#0b0e14] px-3 py-2.5 flex items-center justify-between text-[11px] text-slate-400">
        <span>{info.version ? `${info.version} Model` : 'Rhino 3DM Model'}</span>
        <span className="text-[10px] opacity-60">No PNG thumbnail</span>
      </div>
    );
  }

  return (
    <div className="bg-[#0b0e14] p-2 flex items-center justify-center flex-col gap-1">
      <img
        src={info.thumbnailUrl}
        alt="Rhino 3DM preview"
        className="max-h-[140px] max-w-full rounded object-contain"
      />
      {info.version && <div className="text-[9px] font-mono text-slate-400">{info.version}</div>}
    </div>
  );
}

function toFileUrl(localPath: string): string {
  const normalized = localPath.replace(/\\/g, '/').trim();
  if (/^file:\/\//i.test(normalized)) return normalized;
  if (/^[a-zA-Z]:\//.test(normalized)) return `file:///${encodeURI(normalized)}`;
  if (normalized.startsWith('/')) return `file://${encodeURI(normalized)}`;
  return `file:///${encodeURI(normalized)}`;
}

const AttachmentEmbedComponent = (props: NodeViewProps) => {
  const { node, deleteNode, updateAttributes } = props;
  const fileName: string = node.attrs.fileName || 'Attachment';
  const fileUrl: string = node.attrs.fileUrl || '';
  const sourcePath: string = node.attrs.sourcePath || '';
  const isLocalOnly: boolean = Boolean(node.attrs.isLocalOnly);
  const ext: string = (node.attrs.ext || fileName.split('.').pop() || '').toLowerCase();
  const [isOpen, setIsOpen] = useState(!isLocalOnly && ext === 'stl');
  const [copiedPath, setCopiedPath] = useState(false);

  const badgeColor =
    ext === 'pdf'
      ? 'bg-red-500/20 text-red-400 border-red-500/30'
      : ext === 'stl'
      ? 'bg-sky-500/20 text-sky-400 border-sky-500/30'
      : ext === '3dm'
      ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
      : 'bg-slate-500/20 text-slate-300 border-slate-500/30';

  const Icon = isLocalOnly ? HardDrive : ext === 'pdf' ? FileText : ext === 'stl' ? Box : Layers;

  const handleSetOrCopyPath = () => {
    if (sourcePath) {
      navigator.clipboard?.writeText(sourcePath);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1500);
      return;
    }
    const entered = window.prompt('Paste original local file path (e.g. C:\\Projects\\Model.3dm):', '');
    if (entered && entered.trim()) {
      updateAttributes({ sourcePath: entered.trim() });
    }
  };

  return (
    <NodeViewWrapper className="my-2 select-none max-w-[340px]" contentEditable={false}>
      <div className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 overflow-hidden shadow-sm">
        {/* Compact Card Header */}
        <div className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800/90 flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => !isLocalOnly && setIsOpen((v) => !v)}
            className={`flex items-center gap-1.5 min-w-0 flex-1 text-left ${isLocalOnly ? 'cursor-default' : ''}`}
            title={isLocalOnly ? 'Local file link (this computer only)' : isOpen ? 'Collapse preview' : 'Show preview'}
          >
            {!isLocalOnly && (
              <ChevronDown
                size={12}
                className={`text-slate-400 shrink-0 transition-transform ${!isOpen ? '-rotate-90' : ''}`}
              />
            )}
            <Icon size={13} className="shrink-0 text-slate-500 dark:text-slate-300" />
            <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
              {fileName}
            </span>
            {ext && (
              <span className={`px-1 py-0.2 rounded border text-[8px] font-mono uppercase shrink-0 ${badgeColor}`}>
                {ext}
              </span>
            )}
            {isLocalOnly && (
              <span
                className="px-1.5 py-0.2 rounded bg-amber-500/15 border border-amber-500/40 text-amber-400 text-[8px] font-semibold uppercase tracking-wide shrink-0"
                title="Only accessible on the computer where this path exists"
              >
                Local Only
              </span>
            )}
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={handleSetOrCopyPath}
              className="p-1 rounded text-slate-500 dark:text-slate-400 hover:text-sky-400 hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
              title={sourcePath ? `Copy path: ${sourcePath}` : 'Link original folder/file path'}
            >
              {copiedPath ? <Check size={12} className="text-emerald-400" /> : sourcePath ? <Copy size={12} /> : <FolderOpen size={12} />}
            </button>

            {(fileUrl || (isLocalOnly && sourcePath)) && (
              <a
                href={isLocalOnly ? toFileUrl(sourcePath) : fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={!isLocalOnly && ext !== 'pdf' ? fileName : undefined}
                className="p-1 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                title={
                  isLocalOnly
                    ? 'Open local file link (works best from local HTML; or copy path)'
                    : ext === 'pdf'
                    ? 'Open PDF in new tab'
                    : `Download ${fileName}`
                }
              >
                <ExternalLink size={12} />
              </a>
            )}

            <button
              type="button"
              onClick={() => deleteNode()}
              className="p-1 rounded text-slate-500 dark:text-slate-400 hover:text-red-400 hover:bg-red-500/15 transition-colors"
              title="Remove link from note"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>

        {/* Saved Original Path Strip */}
        {sourcePath && (
          <div className="px-2.5 py-1 bg-slate-100/60 dark:bg-[#0e1116] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
            <span className="truncate" title={sourcePath}>
              {sourcePath}
            </span>
            <button
              type="button"
              onClick={() => {
                const edited = window.prompt('Edit local file path:', sourcePath);
                if (edited !== null) updateAttributes({ sourcePath: edited.trim() });
              }}
              className="text-[9px] text-sky-400 hover:underline shrink-0"
            >
              Edit
            </button>
          </div>
        )}

        {/* Compact Preview Body (for Vault-backed PDF / STL / 3DM) */}
        {!isLocalOnly && isOpen && fileUrl && (
          <div className="border-t border-slate-200 dark:border-slate-700/80">
            {ext === 'pdf' ? (
              <embed
                src={`${fileUrl}#toolbar=0&navpanes=0&view=FitH`}
                type="application/pdf"
                className="w-full h-[180px] block bg-white"
              />
            ) : ext === 'stl' ? (
              <StlCanvasPreview url={fileUrl} />
            ) : ext === '3dm' ? (
              <Rhino3dmPreview url={fileUrl} />
            ) : null}
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
};

export const AttachmentEmbed = Node.create({
  name: 'attachmentEmbed',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      fileName: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-obsidian-file') || '',
        renderHTML: (attrs) => ({ 'data-obsidian-file': attrs.fileName }),
      },
      fileUrl: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-file-url') || '',
        renderHTML: (attrs) => (attrs.fileUrl ? { 'data-file-url': attrs.fileUrl } : {}),
      },
      ext: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-file-ext') || '',
        renderHTML: (attrs) => (attrs.ext ? { 'data-file-ext': attrs.ext } : {}),
      },
      sourcePath: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-source-path') || '',
        renderHTML: (attrs) => (attrs.sourcePath ? { 'data-source-path': attrs.sourcePath } : {}),
      },
      isLocalOnly: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-local-only') === 'true',
        renderHTML: (attrs) => (attrs.isLocalOnly ? { 'data-local-only': 'true' } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-obsidian-file]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AttachmentEmbedComponent);
  },
});
