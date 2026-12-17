import type { ArenaDef, Terrain } from './data/arenas';
import type { Pos, Size } from './types';

export const footprint = (size: Size) => (size === 'large' ? 2 : 1);
export const key = (p: Pos) => `${p.x},${p.y}`;

export interface Body { id: string; pos: Pos; size: Size; team: string }

export function squaresOf(b: { pos: Pos; size: Size }): Pos[] {
  const n = footprint(b.size);
  const out: Pos[] = [];
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) out.push({ x: b.pos.x + dx, y: b.pos.y + dy });
  return out;
}

/** Gap in squares between two footprints along each axis (0 = overlapping/adjacent rows). */
function gaps(aPos: Pos, aSize: Size, bPos: Pos, bSize: Size) {
  const aw = footprint(aSize), bw = footprint(bSize);
  const dx = Math.max(0, aPos.x - (bPos.x + bw - 1), bPos.x - (aPos.x + aw - 1));
  const dy = Math.max(0, aPos.y - (bPos.y + bw - 1), bPos.y - (aPos.y + aw - 1));
  return { dx, dy };
}

/** PF1 distance in feet (alternating 5/10 diagonals) between the nearest squares of two bodies. */
export function distanceFt(aPos: Pos, aSize: Size, bPos: Pos, bSize: Size): number {
  const { dx, dy } = gaps(aPos, aSize, bPos, bSize);
  return 5 * (Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2));
}

/** Can a creature with this melee reach hit the target? Handles the 10-ft-reach diagonal exception. */
export function inReach(aPos: Pos, aSize: Size, bPos: Pos, bSize: Size, reach: number, reachOnly: boolean): boolean {
  const { dx, dy } = gaps(aPos, aSize, bPos, bSize);
  if (dx === 0 && dy === 0) return false; // overlapping (shouldn't happen)
  const adjacent = dx <= 1 && dy <= 1;
  let d = 5 * (Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2));
  if (reach === 10 && dx === 2 && dy === 2) d = 10; // PF exception: 10-ft reach threatens the 2nd diagonal
  if (reachOnly && adjacent) return false;
  // Core p.194: "Large or larger creatures using reach weapons can strike up to double their natural reach but can't
  // strike at their natural reach or less" (a Large tall creature's natural reach is 10 ft). A reach weapon is the only
  // reachOnly attack, and only humanoids (tall) wield them here.
  if (reachOnly && aSize === 'large' && d <= 10) return false;
  return d <= reach;
}

export function terrainAt(a: ArenaDef, p: Pos): Terrain {
  if (p.x < 0 || p.y < 0 || p.x >= a.width || p.y >= a.height) return 'wall';
  return a.cells[p.y][p.x];
}

export const blocksMove = (t: Terrain) => t === 'wall' || t === 'pit';
export const blocksSight = (t: Terrain) => t === 'wall';

/**
 * Flanking: the line between the centers of the two flankers passes through opposite
 * borders (or opposite corners) of the defender's space. Liang–Barsky clip against the box.
 */
export function isFlanking(attacker: Body, ally: Body, defender: Body): boolean {
  const c = (b: Body) => ({ x: b.pos.x + footprint(b.size) / 2, y: b.pos.y + footprint(b.size) / 2 });
  const p0 = c(attacker), p1 = c(ally);
  const n = footprint(defender.size);
  const box = { x0: defender.pos.x, x1: defender.pos.x + n, y0: defender.pos.y, y1: defender.pos.y + n };
  const d = { x: p1.x - p0.x, y: p1.y - p0.y };
  let tIn = 0, tOut = 1;
  const inEdges = new Set<string>(), outEdges = new Set<string>();
  const clip = (p: number, q: number, edge: string): boolean => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > tIn + 1e-9) { tIn = t; inEdges.clear(); inEdges.add(edge); }
      else if (Math.abs(t - tIn) <= 1e-9) inEdges.add(edge);
    } else {
      if (t < tOut - 1e-9) { tOut = t; outEdges.clear(); outEdges.add(edge); }
      else if (Math.abs(t - tOut) <= 1e-9) outEdges.add(edge);
    }
    return true;
  };
  if (!clip(-d.x, p0.x - box.x0, 'L')) return false;
  if (!clip(d.x, box.x1 - p0.x, 'R')) return false;
  if (!clip(-d.y, p0.y - box.y0, 'T')) return false;
  if (!clip(d.y, box.y1 - p0.y, 'B')) return false;
  if (tIn >= tOut - 1e-9) return false; // misses the box or only grazes a corner
  const opp = (a: string, b: string) => (a === 'L' && b === 'R') || (a === 'R' && b === 'L') || (a === 'T' && b === 'B') || (a === 'B' && b === 'T');
  for (const a of inEdges) for (const b of outEdges) if (opp(a, b)) return true;
  return false;
}

/** Samples a segment in grid space; returns the set of cells crossed (excluding the ends' own footprints). */
function cellsOnSegment(x0: number, y0: number, x1: number, y1: number): Pos[] {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(2, Math.ceil(len * 8));
  const seen = new Map<string, Pos>();
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const p = { x: Math.floor(x0 + (x1 - x0) * t), y: Math.floor(y0 + (y1 - y0) * t) };
    seen.set(key(p), p);
  }
  return [...seen.values()];
}

const center = (b: { pos: Pos; size: Size }) => ({ x: b.pos.x + footprint(b.size) / 2, y: b.pos.y + footprint(b.size) / 2 });

export function inside(b: { pos: Pos; size: Size }, p: Pos): boolean {
  const n = footprint(b.size);
  return p.x >= b.pos.x && p.x < b.pos.x + n && p.y >= b.pos.y && p.y < b.pos.y + n;
}

export function hasLineOfSight(a: ArenaDef, from: Body, to: Body): boolean {
  const c0 = center(from), c1 = center(to);
  return !cellsOnSegment(c0.x, c0.y, c1.x, c1.y).some((p) => !inside(from, p) && !inside(to, p) && blocksSight(terrainAt(a, p)));
}

/** Ranged cover: walls between attacker center and target corners (+4, or total), creatures in between (soft +4). */
export function rangedCover(a: ArenaDef, from: Body, to: Body, others: Body[]): { cover: 0 | 4; total: boolean; soft: boolean; reason?: string } {
  const c0 = center(from);
  const n = footprint(to.size);
  const corners = [
    { x: to.pos.x + 0.05, y: to.pos.y + 0.05 }, { x: to.pos.x + n - 0.05, y: to.pos.y + 0.05 },
    { x: to.pos.x + 0.05, y: to.pos.y + n - 0.05 }, { x: to.pos.x + n - 0.05, y: to.pos.y + n - 0.05 },
  ];
  let blocked = 0;
  for (const k of corners) {
    if (cellsOnSegment(c0.x, c0.y, k.x, k.y).some((p) => !inside(from, p) && !inside(to, p) && blocksSight(terrainAt(a, p)))) blocked++;
  }
  if (blocked === 4) return { cover: 4, total: true, soft: false, reason: 'total cover' };
  if (blocked > 0) return { cover: 4, total: false, soft: false, reason: 'cover (wall)' };
  const c1 = center(to);
  const line = cellsOnSegment(c0.x, c0.y, c1.x, c1.y);
  const blocker = others.find((o) => o.id !== from.id && o.id !== to.id && line.some((p) => inside(o, p)));
  if (blocker) return { cover: 4, total: false, soft: true, reason: 'soft cover (creature)' };
  return { cover: 0, total: false, soft: false };
}

export interface MoveCtx {
  arena: ArenaDef;
  mover: Body;
  others: Body[]; // all other creatures (conscious or not — bodies block)
  /** Squares (keys) from which leaving provokes, with the list of enemy ids threatening them. */
  threat: (p: Pos) => string[];
  startDiagParity: number;
}

export function canStand(ctx: MoveCtx, p: Pos, endHere: boolean): boolean {
  const body = { pos: p, size: ctx.mover.size };
  for (const s of squaresOf(body)) if (blocksMove(terrainAt(ctx.arena, s))) return false;
  for (const o of ctx.others) {
    const overlap = squaresOf(o).some((s) => inside(body, s));
    if (!overlap) continue;
    if (endHere) return false;
    if (o.team !== ctx.mover.team) return false; // can pass through allies, not enemies
  }
  return true;
}

export interface Reach { cost: number; parity: number; prev: string | null; provokes: number }

/**
 * Dijkstra over squares with PF1 movement costs: orthogonal 5 ft, diagonals alternate 5/10,
 * difficult terrain doubles, no cutting wall corners. With `safe`, paths that provoke fewer
 * attacks of opportunity are preferred (each provoking step weighs like 1000 ft).
 */
export function reachable(ctx: MoveCtx, budget: number, safe: boolean, freeFirstLeave = false): Map<string, Reach> {
  const best = new Map<string, Reach & { w: number }>();
  const start = ctx.mover.pos;
  const sk = key(start);
  best.set(sk, { cost: 0, parity: ctx.startDiagParity, prev: null, provokes: 0, w: 0 });
  const open: string[] = [sk];
  while (open.length) {
    open.sort((a, b) => best.get(a)!.w - best.get(b)!.w);
    const cur = open.shift()!;
    const node = best.get(cur)!;
    const [cx, cy] = cur.split(',').map(Number);
    const leaving = cur === sk && freeFirstLeave ? 0 : ctx.threat({ x: cx, y: cy }).length > 0 ? 1 : 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const np = { x: cx + dx, y: cy + dy };
      if (!canStand(ctx, np, false)) continue;
      if (dx && dy) {
        // no squeezing past wall corners
        if (!canStand(ctx, { x: cx + dx, y: cy }, false) || !canStand(ctx, { x: cx, y: cy + dy }, false)) continue;
      }
      const difficult = squaresOf({ pos: np, size: ctx.mover.size }).some((s) => terrainAt(ctx.arena, s) === 'difficult');
      let step: number, parity = node.parity;
      if (dx && dy) {
        step = difficult ? 15 : node.parity ? 10 : 5;
        if (!difficult) parity = 1 - node.parity;
      } else step = difficult ? 10 : 5;
      const cost = node.cost + step;
      if (cost > budget) continue;
      const provokes = node.provokes + leaving;
      const w = cost + (safe ? provokes * 1000 : 0);
      const nk = key(np);
      const prev = best.get(nk);
      if (!prev || w < prev.w) {
        best.set(nk, { cost, parity, prev: cur, provokes, w });
        if (!open.includes(nk)) open.push(nk);
      }
    }
  }
  // Remove squares you can't end in (but remember them: paths may pass through an ally's square).
  const full = new Map(best);
  for (const [k] of best) {
    const [x, y] = k.split(',').map(Number);
    if (k !== sk && !canStand(ctx, { x, y }, true)) best.delete(k);
  }
  CHAINS.set(best, full);
  return best;
}

const CHAINS = new WeakMap<object, Map<string, { prev?: string | null }>>();

export function pathTo(map: Map<string, { prev?: string | null }>, target: Pos): Pos[] | null {
  let k: string | null = key(target);
  if (!map.has(k)) return null;
  const chain = CHAINS.get(map) ?? map;
  const out: Pos[] = [];
  while (k) {
    const [x, y] = k.split(',').map(Number);
    out.unshift({ x, y });
    k = chain.get(k)?.prev ?? null;
  }
  return out;
}

/**
 * Every square touched by any line from the mover's starting space to its ending space (PF1 charge: "if any line from your
 * starting space to the ending space passes through a square that blocks movement…"). Lines run from matching points of
 * the two footprints (corners just inside the edges, and the centre), so a diagonal past a wall corner touches the wall.
 */
export function chargeCorridor(a: Pos, b: Pos, size: Size): Pos[] {
  const n = footprint(size);
  const e = 0.02;
  const offs = [{ x: e, y: e }, { x: n - e, y: e }, { x: e, y: n - e }, { x: n - e, y: n - e }, { x: n / 2, y: n / 2 }];
  const seen = new Map<string, Pos>();
  const startBody = { pos: a, size }, endBody = { pos: b, size };
  for (const o of offs) {
    const x0 = a.x + o.x, y0 = a.y + o.y, x1 = b.x + o.x, y1 = b.y + o.y;
    const steps = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 20));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = { x: Math.floor(x0 + (x1 - x0) * t), y: Math.floor(y0 + (y1 - y0) * t) };
      if (inside(startBody, p)) continue;
      seen.set(key(p), p);
    }
  }
  void endBody;
  return [...seen.values()];
}

/** Straight-line squares from a to b (for charges), excluding the start. */
export function lineSquares(a: Pos, b: Pos): Pos[] {
  const out: Pos[] = [];
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  for (let i = 1; i <= n; i++) {
    out.push({ x: Math.round(a.x + ((b.x - a.x) * i) / n), y: Math.round(a.y + ((b.y - a.y) * i) / n) });
  }
  return out;
}

export function pathCostFt(path: Pos[], startParity = 0): number {
  let cost = 0, parity = startParity;
  for (let i = 1; i < path.length; i++) {
    const diag = path[i].x !== path[i - 1].x && path[i].y !== path[i - 1].y;
    if (diag) { cost += parity ? 10 : 5; parity = 1 - parity; } else cost += 5;
  }
  return cost;
}
