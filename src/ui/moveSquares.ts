// Move squares for figures bigger than one square (M1, playtest 2026-12-17). The engine lists where a mover can end by
// its top-left square (its "anchor"). For a Large (2×2) figure, lighting only those anchors hid moves: the square under
// its own token was skipped, so "one step down" was invisible. Here every square the figure would cover is lit, and a
// click or hover on any lit square picks the cheapest place whose space covers it. Pure, so it is unit-tested.
import type { Pos } from '../engine/types';

export interface ReachCell { cost: number; provokes: number }
const k = (p: Pos) => `${p.x},${p.y}`;

/** Every square covered by some legal end space: the cheapest cost and whether getting there can provoke. */
export function coveredSquares(reach: Map<string, ReachCell>, n: number): Map<string, ReachCell> {
  if (n <= 1) return reach;
  const out = new Map<string, ReachCell>();
  for (const [key, r] of reach) {
    const [x, y] = key.split(',').map(Number);
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
      const c = k({ x: x + dx, y: y + dy });
      const o = out.get(c);
      // a square is "safe" if any way to cover it is safe
      if (!o) out.set(c, { cost: r.cost, provokes: r.provokes });
      else out.set(c, { cost: Math.min(o.cost, r.cost), provokes: Math.min(o.provokes, r.provokes) });
    }
  }
  return out;
}

/**
 * The end space (anchor) for a pointed square: the square itself if it is an anchor, else the cheapest anchor whose
 * space covers it; ties go to the anchor closest to where the figure stands (the smallest shift).
 */
export function anchorFor(reach: Map<string, ReachCell>, p: Pos, n: number, from: Pos): Pos | null {
  if (reach.has(k(p))) return p;
  if (n <= 1) return null;
  let best: { pos: Pos; cost: number; shift: number } | null = null;
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
    const q = { x: p.x - dx, y: p.y - dy };
    const r = reach.get(k(q));
    if (!r) continue;
    const shift = Math.max(Math.abs(q.x - from.x), Math.abs(q.y - from.y));
    if (!best || r.cost < best.cost || (r.cost === best.cost && shift < best.shift)) best = { pos: q, cost: r.cost, shift };
  }
  return best?.pos ?? null;
}
