import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  build: { chunkSizeWarningLimit: 6000 },
  plugins: [{
    name: 'stamp-offline-worker', // each build gets its own offline store, so players never keep stale files
    apply: 'build',
    closeBundle() {
      const file = 'dist/sw.js';
      try { writeFileSync(file, readFileSync(file, 'utf8').replace('__BUILD__', Date.now().toString(36))); } catch { /* no worker in this build */ }
    },
  }],
});
