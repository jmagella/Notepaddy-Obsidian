import Image from '@tiptap/extension-image';
import { NodeViewWrapper, ReactNodeViewRenderer, NodeViewProps } from '@tiptap/react';
import { useState, useRef, useEffect } from 'react';

const ResizableImageComponent = (props: NodeViewProps) => {
  const { node, updateAttributes, selected } = props;
  const { src, alt, title, width } = node.attrs;
  const [isResizing, setIsResizing] = useState(false);
  const [liveWidth, setLiveWidth] = useState<number | null>(width ? Number(width) : null);
  const imageRef = useRef<HTMLImageElement>(null);
  const startWidth = useRef(0);
  const startX = useRef(0);

  useEffect(() => {
    setLiveWidth(width ? Number(width) : null);
  }, [width]);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const currentW = imageRef.current?.getBoundingClientRect().width || Number(width) || 300;
    startWidth.current = currentW;
    startX.current = e.clientX;
    setLiveWidth(Math.round(currentW));
    setIsResizing(true);
  };

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      e.preventDefault();
      const deltaX = e.clientX - startX.current;
      const newWidth = Math.max(48, Math.round(startWidth.current + deltaX));
      setLiveWidth(newWidth);
      updateAttributes({ width: newWidth });
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing, updateAttributes]);

  const displayWidth = liveWidth ? `${liveWidth}px` : undefined;

  return (
    <NodeViewWrapper
      as="span"
      className="relative inline-block align-bottom max-w-full group select-none leading-none mx-0.5"
      style={{
        width: displayWidth || 'auto',
        outline: selected || isResizing ? '1px solid rgba(56, 189, 248, 0.55)' : 'none',
        borderRadius: '4px',
      }}
    >
      <img
        ref={imageRef}
        src={src}
        alt={alt}
        title={title}
        draggable={false}
        className="max-w-full rounded block m-0"
        style={{ width: displayWidth ? '100%' : 'auto', height: 'auto' }}
      />

      {/* Live pixel width badge only while actively resizing */}
      {isResizing && liveWidth && (
        <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-mono z-20 pointer-events-none">
          {liveWidth}px
        </span>
      )}

      {/* Subtle translucent bottom-right resize corner (only visible on hover or while resizing) */}
      <span
        onMouseDown={handleMouseDown}
        title="Drag to resize"
        className={`absolute bottom-0.5 right-0.5 w-3.5 h-3.5 cursor-nwse-resize z-20 flex items-end justify-end transition-opacity ${
          isResizing ? 'opacity-100' : 'opacity-0 group-hover:opacity-90'
        }`}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" className="drop-shadow">
          <path d="M9 1L1 9M9 5L5 9" stroke="rgba(255,255,255,0.85)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </span>
    </NodeViewWrapper>
  );
};

export const ResizableImage = Image.extend({
  inline: true,
  group: 'inline',
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (element) => {
          const w = element.getAttribute('width');
          return w ? parseInt(w, 10) || null : null;
        },
        renderHTML: (attributes) => {
          if (!attributes.width) {
            return {};
          }
          return { width: String(Math.round(Number(attributes.width))) };
        },
      },
      obsidianEmbed: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-obsidian-embed'),
        renderHTML: (attributes) => {
          if (!attributes.obsidianEmbed) {
            return {};
          }
          return { 'data-obsidian-embed': attributes.obsidianEmbed };
        },
      },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(ResizableImageComponent);
  },
});
