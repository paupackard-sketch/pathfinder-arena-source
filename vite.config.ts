import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { workbenchPlugin } from './tools/workbench-plugin';
import { logPlugin } from './tools/log-plugin';

export default defineConfig({
  plugins: [react(), workbenchPlugin(), logPlugin()],
  server: { port: 5173 },
  // scan only the two real pages (the reference/ and planning/ folders hold unrelated .html files)
  optimizeDeps: { entries: ['index.html', 'workbench.html'] },
  test: { globals: true, environment: 'node', include: ['src/**/*.test.ts'] },
  assetsInclude: ['**/*.mid'],
  // the small LPC part images (lpc-parts, P1) stay files: inlined as base64 they would all land in the main script
  build: { assetsInlineLimit: (file: string) => (file.includes('lpc-parts') ? false : undefined) },
} as any);
