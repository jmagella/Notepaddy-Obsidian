import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import fs from 'node:fs';
import path from 'node:path';

/**
 * After vite-plugin-singlefile writes dist/index.html, converts the inlined
 * <script type="module" crossorigin> in <head> into a classic <script> at the end
 * of <body> so it runs cleanly on file:// in all browsers (Chrome, Edge, Safari, Firefox).
 */
function classicFileProtocolPlugin(): Plugin {
  return {
    name: 'classic-file-protocol',
    closeBundle() {
      const distIndex = path.resolve(__dirname, 'dist/index.html');
      if (!fs.existsSync(distIndex)) return;
      let html = fs.readFileSync(distIndex, 'utf8');
      const openTagMatch = html.match(/<script\s+type="module"[^>]*>/i);
      if (openTagMatch && openTagMatch.index !== undefined) {
        const startIdx = openTagMatch.index;
        const contentStart = startIdx + openTagMatch[0].length;
        const closeIdx = html.indexOf('</script>', contentStart);
        if (closeIdx !== -1) {
          const scriptContent = html.slice(contentStart, closeIdx);
          html = html.slice(0, startIdx) + html.slice(closeIdx + '</script>'.length);
          const bodyEnd = html.lastIndexOf('</body>');
          if (bodyEnd !== -1) {
            html = html.slice(0, bodyEnd) + `<script>${scriptContent}</script>\n  ` + html.slice(bodyEnd);
          }
          fs.writeFileSync(distIndex, html, 'utf8');
          fs.writeFileSync(path.resolve(__dirname, 'dist/Notepaddy-Obsidian.html'), html, 'utf8');
          fs.writeFileSync(path.resolve(__dirname, 'Notepaddy-Obsidian.html'), html, 'utf8');
          const docsDir = path.resolve(__dirname, 'docs');
          if (!fs.existsSync(docsDir)) fs.mkdirSync(docsDir, { recursive: true });
          fs.writeFileSync(path.join(docsDir, 'index.html'), html, 'utf8');
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile(),
    classicFileProtocolPlugin(),
  ],
  build: {
    target: 'es2020',
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 100000000,
    cssCodeSplit: false,
    outDir: 'dist',
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
      },
    },
  },
});
