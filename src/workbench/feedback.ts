// Workbench feedback: one entry per reviewed item. Pure helpers (no DOM), shared by the page and the dev-server plugin.
// Stored in localStorage `pfarena.workbench.v1`; in dev also written to planning/workbench-feedback.json.

export const STATUSES = ['undecided', 'keep', 'change', 'replace'] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<Status, string> = { undecided: 'Undecided', keep: 'Keep', change: 'Change', replace: 'Replace' };

export interface Entry {
  id: string;
  section: string;
  title: string;
  status: Status;
  comment: string;
  /** Art candidates only: what the picture is meant for. */
  useFor?: string;
  /** Art candidates only: a picture to match other art to. */
  styleRef?: boolean;
  updated: string;
  /** Written by a Claude session after acting on the entry. */
  claudeStatus?: 'open' | 'done' | 'wontfix';
  claudeReply?: string;
}

export const STORAGE_KEY = 'pfarena.workbench.v1';
export const FEEDBACK_FILE = 'planning/workbench-feedback.json';

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Keep only known fields with sane lengths. Returns null when the input isn't a list. */
export function cleanEntries(raw: unknown): Entry[] | null {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { entries?: unknown }).entries) ? (raw as { entries: unknown[] }).entries : null;
  if (!list) return null;
  const out: Entry[] = [];
  for (const e of list.slice(0, 5000) as Record<string, unknown>[]) {
    const id = str(e?.id, 200);
    if (!id) continue;
    const status = (STATUSES as readonly string[]).includes(e.status as string) ? (e.status as Status) : 'undecided';
    const entry: Entry = { id, section: str(e.section, 80), title: str(e.title, 200), status, comment: str(e.comment, 4000), updated: str(e.updated, 40) };
    const useFor = str(e.useFor, 120); if (useFor) entry.useFor = useFor;
    if (e.styleRef === true) entry.styleRef = true;
    if (e.claudeStatus === 'open' || e.claudeStatus === 'done' || e.claudeStatus === 'wontfix') entry.claudeStatus = e.claudeStatus;
    const reply = str(e.claudeReply, 4000); if (reply) entry.claudeReply = reply;
    out.push(entry);
  }
  return out;
}

/** An entry that carries a decision or a comment (an untouched "Undecided" blank isn't worth storing). */
export const isReviewed = (e?: Entry) => !!e && (e.status !== 'undecided' || e.comment.trim() !== '' || !!e.styleRef || !!e.useFor);

/** Merge two lists by id; for the same id the more recently updated copy wins (keeps replies Claude wrote into the file). */
export function mergeEntries(a: Entry[], b: Entry[]): Entry[] {
  const byId = new Map<string, Entry>();
  for (const e of [...a, ...b]) {
    const old = byId.get(e.id);
    if (!old || e.updated > old.updated) byId.set(e.id, e);
  }
  return [...byId.values()].sort((x, y) => x.section.localeCompare(y.section) || x.id.localeCompare(y.id));
}

/** The file written for Claude: reviewed entries only, with a how-to header. */
export function fileContents(entries: Entry[], now = new Date().toISOString()) {
  return {
    about: 'Pathfinder Arena Workbench feedback (art and assets). Written by workbench.html; read it at session start. status: keep / change / replace / undecided. ' +
      'To answer an entry set claudeStatus (open|done|wontfix) and claudeReply, and set updated to the current ISO time (the newest updated wins when the page merges).',
    savedAt: now,
    entries: entries.filter(isReviewed),
  };
}
