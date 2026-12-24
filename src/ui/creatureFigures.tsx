// VISUAL_PLAN P5: creature figures on the map (arena lion, animal companions, familiars), from LPC-style animal packs
// (see CREDITS.md). Sheets are baked by art-samples/lpc-trial/bake-creatures.cjs into one layout: rows walk
// up/left/down/right, then attack u/l/d/r and die u/l/d/r when the source has them. Creatures without art keep the
// round token.
import { useEffect, useRef, useState } from 'react';
import type { Pos } from '../engine/types';
import { ANIM_MS, type FigureAct } from './lpcFigures';
import { IMPACT, animMs } from './animTime';

const files = import.meta.glob('../../assets/generated/sprites/creatures/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const URL_OF = Object.fromEntries(Object.entries(files).map(([p, u]) => [p.replace(/^.*\//, '').replace(/\.png$/, ''), u]));

type Dir = 'up' | 'left' | 'down' | 'right';
const ROW: Record<Dir, number> = { up: 0, left: 1, down: 2, right: 3 };
export interface CreatureArt {
  frame: number;
  /** frames per direction (up, left, down, right) for walk, then attack and die when the sheet has them */
  groups: number[][];
  /** how many of its own squares the frame spans (1 = the frame fills the creature's space) */
  fill: number;
}
export const CREATURE_ART: Record<string, CreatureArt> = {
  lion: { frame: 64, groups: [[4, 5, 4, 5]], fill: 1 },
  bear: { frame: 64, groups: [[4, 5, 4, 5], [4, 3, 4, 3], [4, 4, 4, 4]], fill: 1 },
  rat: { frame: 32, groups: [[3, 3, 3, 3]], fill: 1 },
  cat: { frame: 32, groups: [[3, 3, 3, 3]], fill: 1 },
  viper: { frame: 64, groups: [[3, 3, 3, 3], [4, 4, 4, 4]], fill: 2 },
};

/** The creature art for a monster id ('lion', 'companion_bear', 'familiar_cat' ...), or null to keep the round token. */
export function creatureFor(monsterId?: string): string | null {
  if (!monsterId) return null;
  const id = monsterId.includes('lion') ? 'lion' : monsterId.replace(/^(familiar|companion)_/, '');
  return CREATURE_ART[id] && URL_OF[id] ? id : null;
}

function sheetSize(a: CreatureArt) {
  return { w: Math.max(...a.groups.flat()) * a.frame, h: a.groups.length * 4 * a.frame };
}

/** One frame of a creature sheet at (x, y), `size` view units square. */
function CreatureFrame({ kind, group, dir, frame, x, y, size, rotate }: { kind: string; group: number; dir: Dir; frame: number; x: number; y: number; size: number; rotate?: boolean }) {
  const a = CREATURE_ART[kind], F = a.frame, { w, h } = sheetSize(a);
  const sx = frame * F, sy = (group * 4 + ROW[dir]) * F;
  return (
    <g transform={rotate ? `rotate(90 ${x + size / 2} ${y + size * 0.75})` : undefined} opacity={rotate ? 0.7 : 1}>
      <svg x={x} y={y} width={size} height={size} viewBox={`${sx} ${sy} ${F} ${F}`} overflow="hidden" pointerEvents="none">
        <image href={URL_OF[kind]} width={w} height={h} style={{ imageRendering: 'pixelated' }} />
      </svg>
    </g>
  );
}

/** A creature on the map: walks while it moves, faces its target, plays its attack (or lunges), blinks when hit, and
 *  plays its death row (or lies on its side) when it goes down. `cx` and `bottom` = centre and bottom edge of its space. */
export function CreatureToken({ kind, pos, team, n, down, look, act, hitKey, cx, bottom, cell }: {
  kind: string; pos: Pos; team: string; n: number; down: boolean; look?: Pos; act?: FigureAct; hitKey?: number; cx: number; bottom: number; cell: number;
}) {
  const a = CREATURE_ART[kind];
  const size = cell * n * a.fill;
  const side: Dir = team === 'B' || team === 'beast' ? 'left' : 'right';
  const prev = useRef(pos);
  const [dir, setDir] = useState<Dir>(side);
  const [walking, setWalking] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (prev.current.x === pos.x && prev.current.y === pos.y) return;
    const dx = pos.x - prev.current.x, dy = pos.y - prev.current.y; prev.current = pos;
    setDir(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'); setWalking(true);
    const t = setTimeout(() => { setWalking(false); setDir((d) => (d === 'up' || d === 'down' ? side : d)); }, 600);
    return () => clearTimeout(t);
  }, [pos.x, pos.y]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (look && look.x !== pos.x) setDir(look.x > pos.x ? 'right' : 'left'); }, [look?.x, look?.y]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!walking) return; const i = setInterval(() => setTick((k) => k + 1), 100); return () => clearInterval(i); }, [walking]);
  // attack: its attack row once, facing the target; without one, a short lunge
  const [attack, setAttack] = useState<{ right: boolean; frame: number } | null>(null);
  const lastAct = useRef(act?.key);
  useEffect(() => {
    if (!act || act.key === lastAct.current) return;
    lastAct.current = act.key;
    if (down) return;
    const right = act.at ? (act.at.x === pos.x ? dir !== 'left' : act.at.x > pos.x) : dir !== 'left';
    setDir(right ? 'right' : 'left');
    const count = a.groups[1]?.[right ? 3 : 1] ?? 5;
    let i = 0; setAttack({ right, frame: 0 });
    const t = setInterval(() => { i++; if (i >= count + 1) { clearInterval(t); setAttack(null); } else setAttack({ right, frame: Math.min(i, count - 1) }); }, animMs(ANIM_MS * 1.4));
    return () => { clearInterval(t); setAttack(null); };
  }, [act?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [hit, setHit] = useState(false);
  const lastHit = useRef(hitKey);
  useEffect(() => {
    if (hitKey === undefined || hitKey === lastHit.current) return;
    lastHit.current = hitKey;
    const t0 = setTimeout(() => setHit(true), animMs(IMPACT)), t = setTimeout(() => setHit(false), animMs(IMPACT + ANIM_MS * 5));
    return () => { clearTimeout(t0); clearTimeout(t); setHit(false); };
  }, [hitKey]);
  // dying: the death row once, then its last frame while down (no death row: lies on its side)
  const [fall, setFall] = useState<number | null>(null);
  const wasDown = useRef(down);
  useEffect(() => {
    if (down === wasDown.current) return;
    wasDown.current = down;
    if (!down || !a.groups[2]) { setFall(null); return; }
    let i = 0; setFall(0);
    const t = setInterval(() => { i++; if (i >= 4) clearInterval(t); else setFall(i); }, animMs(ANIM_MS * 2));
    return () => clearInterval(t);
  }, [down]); // eslint-disable-line react-hooks/exhaustive-deps

  const x = cx - size / 2, y = bottom - size;
  const faceDir: Dir = attack ? (attack.right ? 'right' : 'left') : dir;
  let body;
  if (down && a.groups[2]) body = <CreatureFrame kind={kind} group={2} dir={dir} frame={fall ?? a.groups[2][ROW[dir]] - 1} x={x} y={y} size={size} />;
  else if (down) body = <CreatureFrame kind={kind} group={0} dir={side} frame={0} x={x} y={y} size={size} rotate />;
  else if (attack && a.groups[1]) body = <CreatureFrame kind={kind} group={1} dir={faceDir} frame={attack.frame} x={x} y={y} size={size} />;
  else {
    const lunge = attack ? (attack.right ? 1 : -1) * [0, 3, 6, 3, 0][Math.min(attack.frame, 4)] * (cell / 40) : 0;
    const count = a.groups[0][ROW[faceDir]];
    body = <CreatureFrame kind={kind} group={0} dir={faceDir} frame={walking ? tick % count : 0} x={x + lunge} y={y} size={size} />;
  }
  return <g className={hit ? 'lpc-hit' : undefined}>{body}</g>;
}
