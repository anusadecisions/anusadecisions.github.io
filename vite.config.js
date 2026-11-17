// vite.config.js
import { defineConfig } from 'vite';
// 🔑 use the named import, not default
import { viteSingleFile } from 'vite-plugin-singlefile';
import fs from 'node:fs';
import path from 'node:path';

// The minutes converter is a standalone page, not part of the app. Copy it
// into the build as it is, after the bundle is written, so it is published at
// /tools/minutes-converter.html without Vite or the single-file plugin
// rewriting it.
const CONVERTER = 'tools/minutes-converter.html';
function publishConverter() {
  return {
    name: 'publish-converter',
    apply: 'build',
    writeBundle(options) {
      const out = path.join(options.dir, CONVERTER);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.copyFileSync(CONVERTER, out);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    viteSingleFile(),      // ← call the named export
    publishConverter(),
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
