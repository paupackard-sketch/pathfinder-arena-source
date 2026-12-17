// Vite plugin: the game posts its live bout log to /__pfarena/log, and this writes it to logs/bouts/<id>.md (and
// logs/latest.md) in the project folder, so Claude can read every bout played on this computer while testing
// (2026-12-17). Works in the dev server and in `vite preview` (the .bat file on 4173, the agents' preview on 4174).
// Loopback requests only. The portal is a static copy: nothing listens there, and the game keeps its logs in the browser.
import fs from 'node:fs';
import path from 'node:path';
import type { Connect, Plugin } from 'vite';

const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const safe = (s: string) => s.replace(/[^a-zA-Z0-9_.-]+/g, '-').slice(0, 120) || 'bout';

export function logMiddleware(root: string): Connect.NextHandleFunction {
  return (req, res, next) => {
    if (!req.url || !req.url.split('?')[0].endsWith('/__pfarena/log')) return next();
    const send = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
    if (!LOCAL.has(req.socket.remoteAddress ?? '')) return send(403, { error: 'local only' });
    if (req.method !== 'POST') return send(405, { error: 'POST only' });
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 3_000_000) req.destroy(); });
    req.on('end', () => {
      try {
        const { id, text, kind } = JSON.parse(body) as { id?: string; text?: string; kind?: string };
        if (typeof id !== 'string' || typeof text !== 'string') return send(400, { error: 'expected {id, text}' });
        const dir = path.resolve(root, 'logs', kind === 'sim' ? 'sims' : 'bouts');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `${safe(id)}.md`), text);
        fs.writeFileSync(path.resolve(root, 'logs', 'latest.md'), text);
        send(200, { saved: `logs/${kind === 'sim' ? 'sims' : 'bouts'}/${safe(id)}.md` });
      } catch (err) { send(400, { error: String(err) }); }
    });
  };
}

export function logPlugin(): Plugin {
  return {
    name: 'pfarena-bout-log',
    configureServer(server) { server.middlewares.use(logMiddleware(server.config.root)); },
    configurePreviewServer(server) { server.middlewares.use(logMiddleware(server.config.root)); },
  };
}
