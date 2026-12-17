// The game's bout log book (2026-12-17): the text logs of the last bouts, kept in the browser under their own key
// (pfarena.logs.v1, new; no existing save key changes), plus the live copy sent to a local server for Claude to read
// while testing (tools/log-plugin.ts writes it to logs/bouts/). Pure helpers take the storage, so they are tested.
import type { KeyValue } from './boutSave';

export const LOGS_KEY = 'pfarena.logs.v1';
/** How many bouts are kept (oldest dropped first). */
export const LOGS_KEPT = 10;
/** Longest text kept per bout; longer logs keep their start and end. */
export const LOG_MAX_CHARS = 150_000;

export interface SavedLog { id: string; playerId: string; at: number; title: string; text: string; over: boolean }
interface LogBook { version: 1; logs: SavedLog[] }

function read(storage: Pick<Storage, 'getItem'>): LogBook {
  try {
    const raw = storage.getItem(LOGS_KEY);
    const b = raw ? JSON.parse(raw) : null;
    if (b && b.version === 1 && Array.isArray(b.logs)) return b as LogBook;
  } catch { /* unreadable: start a new book */ }
  return { version: 1, logs: [] };
}

export function clip(text: string, max = LOG_MAX_CHARS): string {
  if (text.length <= max) return text;
  const half = Math.floor(max / 2) - 40;
  return `${text.slice(0, half)}\n\n… (${text.length - 2 * half} characters cut) …\n\n${text.slice(-half)}`;
}

/** Keeps (or replaces, same id) one bout's log; the newest first, at most LOGS_KEPT. Returns false if storage failed. */
export function keepLog(storage: KeyValue, log: SavedLog): boolean {
  const b = read(storage);
  const entry = { ...log, text: clip(log.text) };
  const logs = [entry, ...b.logs.filter((l) => l.id !== log.id)].slice(0, LOGS_KEPT);
  for (let n = logs.length; n > 0; n--) {
    try { storage.setItem(LOGS_KEY, JSON.stringify({ version: 1, logs: logs.slice(0, n) })); return true; } catch { /* full: drop the oldest and retry */ }
  }
  return false;
}

/** The kept logs, newest first (all players, or one player's). */
export function listLogs(storage: Pick<Storage, 'getItem'>, playerId?: string): SavedLog[] {
  return read(storage).logs.filter((l) => !playerId || l.playerId === playerId);
}

/** True where a local log server may be listening: the game served from this computer (the .bat file, the agents'
 *  preview, the dev server), never the portal. */
export function localServer(loc: { hostname: string } | undefined): boolean {
  return !!loc && ['127.0.0.1', 'localhost', '[::1]'].includes(loc.hostname);
}

/** Sends the live log to the local log server (logs/bouts/<id>.md). Fire and forget; silent when there's no server. */
export function sendLog(id: string, text: string, kind: 'bout' | 'sim' = 'bout') {
  if (typeof location === 'undefined' || !localServer(location) || typeof fetch === 'undefined') return;
  fetch(`${import.meta.env?.BASE_URL ?? '/'}__pfarena/log`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, text, kind }),
  }).catch(() => { /* no log server here (a static copy): the browser copy is enough */ });
}

/** Lets the player save a log as a text file. */
export function downloadLog(log: SavedLog) {
  const blob = new Blob([log.text], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `pathfinder-arena-${log.id}.md`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
