import type { Pos } from '../engine/types';

export interface ThreatLine { id: string; kind: 'aoo' | 'reach' }

/**
 * Threat lines (Triangle Strategy-style, 2026-12-16): who matters for a planned move.
 * - 'aoo': a foe threatening a square you leave along the path gets an attack of opportunity (PF1: leaving a
 *   threatened square provokes; a withdraw's first square doesn't). Each foe once.
 * - 'reach': a foe threatening the square you stop on (it can attack you there; moving out later provokes).
 * `path` includes the start square, as pathTo returns it.
 */
export function threatLines(path: Pos[], threat: (p: Pos) => string[], endThreat: (p: Pos) => string[], freeFirstLeave = false): ThreatLine[] {
  const out: ThreatLine[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < path.length - 1; i++) {
    if (i === 0 && freeFirstLeave) continue;
    for (const id of threat(path[i])) if (!seen.has(id)) { seen.add(id); out.push({ id, kind: 'aoo' }); }
  }
  if (path.length) for (const id of endThreat(path[path.length - 1])) if (!seen.has(id)) { seen.add(id); out.push({ id, kind: 'reach' }); }
  return out;
}
