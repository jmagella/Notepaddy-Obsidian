import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { FileText, Box, Layers, ExternalLink, ChevronDown, RotateCw } from 'lucide-react';
import { parseStlBuffer, parse3dmPreview, type StlMesh, type Rhino3dmInfo } from '../utils/filePreviews';

function StlCanvasPreview({ url }: { url: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mesh, setMesh] = useState<StlMesh | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rot, setRot] = useState({ rx: -0.55, ry: 0.65 });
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

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cosX = Math.cos(rot.rx),
      sinX = Math.sin(rot.rx);
    const cosY = Math.cos(rot.ry),
      sinY = Math.sin(rot.ry);
    const scale = (Math.min(w, h) * 0.42) / mesh.radius;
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
      let ax = pos[base] - cx,
        ay = pos[base + 1] - cy,
        az = pos[base + 2] - cz;
      let bx = pos[base + 3] - cx,
        by = pos[base + 4] - cy,
        bz = pos[base + 5] - cz;
      let dx = pos[base + 6] - cx,
        dy = pos[base + 7] - cy,
        dz = pos[base + 8] - cz;

      // Rotate Y then X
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

      // Compute face normal in view space for shading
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
      // Directional light from top-front-right
      const dot = Math.abs((nx * 0.35 + ny * -0.5 + nz * 0.79) / nLen);

      tris.push({
        x1: w / 2 + rx1 * scale,
        y1: h / 2 - ry1 * scale,
        x2: w / 2 + rx2 * scale,
        y2: h / 2 - ry2 * scale,
        x3: w / 2 + rx3 * scale,
        y3: h / 2 - ry3 * scale,
        z: (fz1 + fz2 + fz3) / 3,
        shade: 0.25 + dot * 0.75,
      });
    }

    // Painter's algorithm sort (back to front)
    tris.sort((a, b) => a.z - b.z);

    for (const t of tris) {
      const r = Math.round(56 * t.shade + 20);
      const g = Math.round(189 * t.shade + 25);
      const b = Math.round(248 * t.shade + 35);
      ctx.fillStyle = `rgb(${Math.min(255, r)}, ${Math.min(255, g)}, ${Math.min(255, b)})`;
      ctx.beginPath();
      ctx.moveTo(t.x1, t.y1);
      ctx.lineTo(t.x2, t.y2);
      ctx.lineTo(t.x3, t.y3);
      ctx.closePath();
      ctx.fill();
    }
  }, [mesh, rot]);

  if (error) {
    return <div className="p-3 text-xs text-slate-400">{error}</div>;
  }

  return (
    <div className="relative bg-[#0b0e14] rounded-b-lg overflow-hidden">
      <canvas
        ref={canvasRef}
        width={420}
        height={220}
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
            ry: dragRef.current.ry + dx * 0.012,
            rx: dragRef.current.rx + dy * 0.012,
          });
        }}
        onMouseUp={() => {
          dragRef.current = null;
        }}
        onMouseLeave={() => {
          dragRef.current = null;
        }}
        className="w-full h-[220px] block cursor-grab active:cursor-grabbing"
      />
      {mesh && (
        <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] text-slate-400 pointer-events-none">
          <span className="flex items-center gap-1 bg-black/60 px-2 py-0.5 rounded">
            <RotateCw size={10} /> Drag to orbit
          </span>
          <span className="font-mono bg-black/60 px-2 py-0.5 rounded">
            {mesh.size.x.toFixed(1)} × {mesh.size.y.toFixed(1)} × {mesh.size.z.toFixed(1)} &bull;{' '}
            {mesh.triangleCount.toLocaleString()} tris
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
    return <div className="p-3 text-[11px] text-slate-400">Loading Rhino 3DM preview...</div>;
  }

  return (
    <div className="bg-[#0b0e14] p-3 flex items-center justify-center flex-col gap-2">
      {info.thumbnailUrl ? (
        <img
          src={info.thumbnailUrl}
          alt="Rhino 3DM preview"
          className="max-h-[220px] max-w-full rounded object-contain shadow"
        />
      ) : (
        <div className="py-6 text-xs text-slate-400 text-center">
          No embedded preview thumbnail found in this .3dm file
        </div>
      )}
      {info.version && (
        <div className="text-[10px] font-mono text-slate-400">{info.version} OpenNURBS Model</div>
      )}
    </div>
  );
}

const AttachmentEmbedComponent = (props: NodeViewProps) => {
  const { node } = props;
  const fileName: string = node.attrs.fileName || 'Attachment';
  const fileUrl: string = node.attrs.fileUrl || '';
  const ext: string = (node.attrs.ext || fileName.split('.').pop() || '').toLowerCase();
  const [isOpen, setIsOpen] = useState(true);

  const badgeColor =
    ext === 'pdf'
      ? 'bg-red-500/20 text-red-400 border-red-500/30'
      : ext === 'stl'
      ? 'bg-sky-500/20 text-sky-400 border-sky-500/30'
      : 'bg-amber-500/20 text-amber-400 border-amber-500/30';

  const Icon = ext === 'pdf' ? FileText : ext === 'stl' ? Box : Layers;

  return (
    <NodeViewWrapper className="my-2.5 select-none max-w-xl" contentEditable={false}>
      <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 overflow-hidden shadow-sm">
        {/* Card Header */}
        <div className="px-3 py-2 bg-slate-100 dark:bg-slate-800/90 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            className="flex items-center gap-2 min-w-0 flex-1 text-left group"
          >
            <ChevronDown
              size={13}
              className={`text-slate-400 shrink-0 transition-transform ${!isOpen ? '-rotate-90' : ''}`}
            />
            <Icon size={15} className="shrink-0 text-slate-500 dark:text-slate-300" />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
              {fileName}
            </span>
            <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono uppercase shrink-0 ${badgeColor}`}>
              {ext}
            </span>
          </button>

          {fileUrl && (
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={ext === 'pdf' ? undefined : fileName}
              className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors shrink-0"
              title={ext === 'pdf' ? 'Open PDF in new tab' : `Download ${fileName}`}
            >
              <ExternalLink size={13} />
            </a>
          )}
        </div>

        {/* Live Preview Body */}
        {isOpen && fileUrl && (
          <div className="border-t border-slate-200 dark:border-slate-700/80">
            {ext === 'pdf' ? (
              <iframe
                src={fileUrl}
                title={fileName}
                className="w-full h-[380px] border-0 bg-white"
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
        renderHTML: (attrs) => ({ 'data-file-url': attrs.fileUrl }),
      },
      ext: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-file-ext') || '',
        renderHTML: (attrs) => ({ 'data-file-ext': attrs.ext }),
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
