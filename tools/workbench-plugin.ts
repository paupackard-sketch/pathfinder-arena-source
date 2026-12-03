// Vite dev-server plugin: the Workbench page saves its feedback to planning/workbench-feedback.json.
// GET /__workbench/feedback reads it, POST writes it (merged by id, newest `updated` wins).
// Dev server only (apply: 'serve'); does nothing in `vite build`. Loopback requests only; no network calls.
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { cleanEntries, fileContents, mergeEntries, FEEDBACK_FILE } from '../src/workbench/feedback';

const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export function workbenchPlugin(): Plugin {
  return {
    name: 'pfarena-workbench-feedback',
    apply: 'serve',
    configureServer(server) {
      const file = path.resolve(server.config.root, FEEDBACK_FILE);
      const read = () => { try { return cleanEntries(JSON.parse(fs.readFileSync(file, 'utf8'))) ?? []; } catch { return []; } };
      server.middlewares.use('/__workbench/feedback', (req, res) => {
        const send = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
        if (!LOCAL.has(req.socket.remoteAddress ?? '')) return send(403, { error: 'local only' });
        if (req.method === 'GET') return send(200, { entries: read() });
        if (req.method !== 'POST') return send(405, { error: 'GET or POST only' });
        let body = '';
        req.on('data', (c) => { body += c; if (body.length > 2_000_000) req.destroy(); });
        req.on('end', () => {
          try {
            const incoming = cleanEntries(JSON.parse(body));
            if (!incoming) return send(400, { error: 'expected {entries: [...]}' });
            const merged = mergeEntries(read(), incoming);
            // the page is the source of truth for what the user typed: its entries replace same-id file entries unless the file's are newer (handled by merge)
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, JSON.stringify(fileContents(merged), null, 2));
            send(200, { saved: merged.length, entries: merged });
          } catch (err) { send(400, { error: String(err) }); }
        });
      });
    },
  };
}
