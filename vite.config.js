// vite.config.js
import { defineConfig } from 'vite';
// 🔑 use the named import, not default
import { viteSingleFile } from 'vite-plugin-singlefile';
import fs from 'node:fs';
import path from 'node:path';

// Standalone pages published beside the register as they are: the minutes
// converter and the handover guide (with its pictures). They are copied after
// the bundle is written, so neither Vite nor the single-file plugin rewrites
// them, and they keep working when opened straight from the folder.
const STATIC = ['tools/minutes-converter.html', 'guide'];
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
