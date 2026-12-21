// LPC trial figures (task A3a): Universal LPC Spritesheet Character Generator output, recoloured, cropped to the walk
// rows + the hurt row by hand. Licences: CC-BY-SA 3.0 / GPL 3.0 / OGA-BY 3.0 (see CREDITS.md). Files are relative paths.
import { memo, useEffect, useRef, useState } from 'react';
import type { Pos } from '../engine/types';

const files = import.meta.glob('../../assets/generated/sprites/lpc/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const LPC_URL = Object.fromEntries(Object.entries(files).map(([p, u]) => [p.replace(/^.*\//, '').replace(/\.png$/, ''), u])) as Record<LpcFigure, string>;

/** A figure is named after its class id: every PNG in assets/generated/sprites/lpc/ is one figure (add a file and the class gets it). */
export type LpcFigure = string;
export const LPC_FIGURES: LpcFigure[] = Object.keys(LPC_URL).sort();
/** Classes drawn with another class's figure. */
const SHARED: Record<string, LpcFigure> = { warrior: 'fighter' };
export type Facing = 'up' | 'left' | 'down' | 'right';
/** Crop sheet: 9 columns x 64 px; rows: walk up, left, down, right, then hurt (6 frames, the last one lying down). */
const ROW: Record<Facing, number> = { up: 0, left: 1, down: 2, right: 3 };
const SHEET_W = 576, SHEET_H = 320, FRAME = 64;

/** Which LPC figure a class gets: its own sheet when there is one, else a shared one; null keeps the Kenney token. */
export function lpcFigureFor(classId?: string, monsterId?: string): LpcFigure | null {
  if (monsterId || !classId) return null;
  const id = SHARED[classId] ?? classId;
  return LPC_URL[id] ? id : null;
}

/** One frame of a sheet drawn into an SVG at (x, y), `scale` times the native 64 px, hard pixel edges. */
export const LpcFrame = memo(function LpcFrame({ fig, href, facing = 'down', frame = 0, hurt, x, y, scale, opacity }: { fig: LpcFigure; href?: string; facing?: Facing; frame?: number; hurt?: boolean; x: number; y: number; scale: number; opacity?: number }) {
  const sx = (hurt ? 5 : frame) * FRAME, sy = (hurt ? 4 : ROW[facing]) * FRAME;
  return (
    <svg x={x} y={y} width={FRAME * scale} height={FRAME * scale} viewBox={`${sx} ${sy} ${FRAME} ${FRAME}`} opacity={opacity} overflow="hidden" pointerEvents="none">
      <image href={href ?? LPC_URL[fig]} width={SHEET_W} height={SHEET_H} style={{ imageRendering: 'pixelated' }} />
    </svg>
  );
});

function facingTo(from: Pos, to: Pos): Facing {
  const dx = to.x - from.x, dy = to.y - from.y;
  return Math.abs(dx) >= Math.abs(dy) && dx !== 0 ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : dy < 0 ? 'up' : 'right';
}

/** A map token: idle = walk frame 0, walks (all 9 frames) while it moves, faces its team's side / its last move / its target,
 *  lying-down frame when it is down or prone. */
export function LpcToken({ fig, href, pos, team, down, look, x, y, scale }: { fig: LpcFigure; href?: string; pos: Pos; team: string; down: boolean; look?: Pos; x: number; y: number; scale: number }) {
  const prev = useRef(pos);
  const [facing, setFacing] = useState<Facing>(team === 'B' ? 'left' : 'right');
  const [walking, setWalking] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (prev.current.x === pos.x && prev.current.y === pos.y) return;
    setFacing(facingTo(prev.current, pos)); prev.current = pos; setWalking(true);
    const t = setTimeout(() => { setWalking(false); setFacing((f) => (f === 'up' || f === 'down' ? (team === 'B' ? 'left' : 'right') : f)); }, 600);
    return () => clearTimeout(t);
  }, [pos.x, pos.y, team]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (look && (look.x !== pos.x || look.y !== pos.y)) { const f = facingTo(pos, look); setFacing(f === 'up' || f === 'down' ? (look.x >= pos.x ? 'right' : 'left') : f); } }, [look?.x, look?.y]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!walking) return;
    const i = setInterval(() => setTick((n) => n + 1), 80);
    return () => clearInterval(i);
  }, [walking]);
  const frame = walking ? 1 + (tick % 8) : 0;
  return <LpcFrame fig={fig} href={href} facing={facing} frame={frame} hurt={down} x={x} y={y} scale={scale} />;
}
