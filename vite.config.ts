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
} as any);
