// vite.config.js
import { defineConfig } from 'vite';
// 🔑 use the named import, not default
import { viteSingleFile } from 'vite-plugin-singlefile';
import fs from 'node:fs';
import path from 'node:path';

// Standalone pages published beside the register as they are: the minutes
// converter, the handover guide (with its pictures), and the editor for the
// Constitution and Regulations (built in another repository; see README). They are copied after
// the bundle is written, so neither Vite nor the single-file plugin rewrites
// them, and they keep working when opened straight from the folder.
// 404.html is what GitHub Pages shows for an address that doesn't exist.
const STATIC = ['tools/minutes-converter.html', 'guide', 'editor', '404.html'];
function publishStatic() {
  return {
    name: 'publish-static',
    apply: 'build',
    writeBundle(options) {
      for (const src of STATIC) {
        if (!fs.existsSync(src)) continue;
        fs.cpSync(src, path.join(options.dir, src), { recursive: true });
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    viteSingleFile(),      // ← call the named export
    publishStatic(),
  ],
  build: {
    outDir: 'dist',
    // Inline the logo so the single-file build stays self-contained.
    assetsInlineLimit: 100000,
    rollupOptions: {
      input: 'index.html'
    }
  }
});
