// LPC trial figures (task A3a): Universal LPC Spritesheet Character Generator output, recoloured, cropped to the walk
// rows + the hurt row by hand. Licences: CC-BY-SA 3.0 / GPL 3.0 / OGA-BY 3.0 (see CREDITS.md). Files are relative paths.
import { memo, useEffect, useRef, useState } from 'react';
import type { Pos } from '../engine/types';
import type { AttackAnim } from './lpcRecipe';
import { ATTACK, SHEET, attackRowY } from './lpcCompose';
import { IMPACT, animMs, walkMs } from './animTime';

const files = import.meta.glob('../../assets/generated/sprites/lpc/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const LPC_URL = Object.fromEntries(Object.entries(files).map(([p, u]) => [p.replace(/^.*\//, '').replace(/\.png$/, ''), u])) as Record<LpcFigure, string>;

/** A figure is named after its class id: every PNG in assets/generated/sprites/lpc/ is one figure (add a file and the class gets it). */
export type LpcFigure = string;
export const LPC_FIGURES: LpcFigure[] = Object.keys(LPC_URL).sort();
/** Classes drawn with another class's figure. */
const SHARED: Record<string, LpcFigure> = { warrior: 'fighter', commoner: 'ranger' };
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

/** One frame of a sheet drawn into an SVG at (x, y), `scale` times the native 64 px, hard pixel edges.
 *  `href` = a figure built from race and gear (SHEET layout, with attack rows); else the class sheet (walk + hurt only).
 *  `attack` draws a 128 px attack frame centred on the same spot. `hurtFrame` picks a frame of the hurt row (5 = lying). */
export const LpcFrame = memo(function LpcFrame({ fig, href, facing = 'down', frame = 0, hurt, hurtFrame, attack, x, y, scale, opacity }: { fig: LpcFigure; href?: string; facing?: Facing; frame?: number; hurt?: boolean; hurtFrame?: number; attack?: { kind: AttackAnim; right: boolean; frame: number }; x: number; y: number; scale: number; opacity?: number }) {
  const w = href ? SHEET.w : SHEET_W, h = href ? SHEET.h : SHEET_H;
  if (attack && href) {
    const A = ATTACK.size, off = (A - FRAME) / 2;
    return (
      <svg x={x - off * scale} y={y - off * scale} width={A * scale} height={A * scale} viewBox={`${attack.frame * A} ${attackRowY(attack.kind, attack.right)} ${A} ${A}`} opacity={opacity} overflow="hidden" pointerEvents="none">
        <image href={href} width={w} height={h} style={{ imageRendering: 'pixelated' }} />
      </svg>
    );
  }
  const hf = hurtFrame ?? (hurt ? 5 : undefined);
  const sx = (hf ?? frame) * FRAME, sy = (hf !== undefined ? 4 : ROW[facing]) * FRAME;
  return (
    <svg x={x} y={y} width={FRAME * scale} height={FRAME * scale} viewBox={`${sx} ${sy} ${FRAME} ${FRAME}`} opacity={opacity} overflow="hidden" pointerEvents="none">
      <image href={href ?? LPC_URL[fig]} width={w} height={h} style={{ imageRendering: 'pixelated' }} />
    </svg>
  );
});

function facingTo(from: Pos, to: Pos): Facing {
  const dx = to.x - from.x, dy = to.y - from.y;
  return Math.abs(dx) >= Math.abs(dy) && dx !== 0 ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : dy < 0 ? 'up' : 'right';
}

/** One attack to play (P2): `key` changes for each new attack; `at` = where the target stands. */
export interface FigureAct { key: number; kind: AttackAnim; at?: Pos }
/** Frame time of the attack, hit and fall animations (ms). */
export const ANIM_MS = 70;

/** A map token: idle = walk frame 0, walks (all 9 frames) while it moves, faces its team's side / its last move / its target,
 *  lying-down frame when it is down or prone. P2: plays its attack (`act`), flinches when hit (`hitKey`), and falls
 *  through the hurt frames when it goes down. Class sheets have no attack rows: they lunge instead. */
export function LpcToken({ fig, href, pos, team, down, look, x, y, scale, act, hitKey, fx = 'off', wait = 0, cheer = false }: { fig: LpcFigure; href?: string; pos: Pos; team: string; down: boolean; look?: Pos; x: number; y: number; scale: number; act?: FigureAct; hitKey?: number; fx?: 'full' | 'reduced' | 'off';
  /** The figure is still walking for this long (ms): its attack waits until it arrives. */ wait?: number;
  /** The bout is won: it jumps for joy, arms up at the top of each jump. */ cheer?: boolean }) {
  const prev = useRef(pos);
  const [facing, setFacing] = useState<Facing>(team === 'B' ? 'left' : 'right');
  const [walking, setWalking] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (prev.current.x === pos.x && prev.current.y === pos.y) return;
    const ms = Math.max(400, animMs(walkMs(Math.max(Math.abs(pos.x - prev.current.x), Math.abs(pos.y - prev.current.y)))));
    setFacing(facingTo(prev.current, pos)); prev.current = pos; setWalking(true);
    const t = setTimeout(() => { setWalking(false); setFacing((f) => (f === 'up' || f === 'down' ? (team === 'B' ? 'left' : 'right') : f)); }, ms);
    return () => clearTimeout(t);
  }, [pos.x, pos.y, team]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (look && (look.x !== pos.x || look.y !== pos.y)) { const f = facingTo(pos, look); setFacing(f === 'up' || f === 'down' ? (look.x >= pos.x ? 'right' : 'left') : f); } }, [look?.x, look?.y]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!walking) return;
    const i = setInterval(() => setTick((n) => n + 1), 80);
    return () => clearInterval(i);
  }, [walking]);
  // attack: step through its frames once, facing the target (left or right)
  const [playing, setPlaying] = useState<{ kind: AttackAnim; right: boolean; frame: number } | null>(null);
  const lastAct = useRef(act?.key);
  useEffect(() => {
    if (!act || act.key === lastAct.current) return;
    lastAct.current = act.key;
    if (down) return;
    const right = act.at ? (act.at.x === pos.x ? facing !== 'left' : act.at.x > pos.x) : facing !== 'left';
    setFacing(right ? 'right' : 'left');
    const n = href ? ATTACK.frames[act.kind] : 4;
    let i = 0, t: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      setWalking(false);
      setPlaying({ kind: act.kind, right, frame: 0 });
      t = setInterval(() => { i++; if (i >= n + 2) { clearInterval(t); setPlaying(null); } else setPlaying({ kind: act.kind, right, frame: Math.min(i, n - 1) }); }, animMs(ANIM_MS * (href ? 1 : 1.5)));
    };
    const w = setTimeout(start, wait);
    return () => { clearTimeout(w); clearInterval(t); setPlaying(null); };
  }, [act?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // hit: a short flinch (hurt frame 1) and blink
  const [hit, setHit] = useState(false);
  const lastHit = useRef(hitKey);
  useEffect(() => {
    if (hitKey === undefined || hitKey === lastHit.current) return;
    lastHit.current = hitKey;
    const t0 = setTimeout(() => setHit(true), animMs(IMPACT));
    const t = setTimeout(() => setHit(false), animMs(IMPACT + ANIM_MS * 5));
    return () => { clearTimeout(t0); clearTimeout(t); setHit(false); };
  }, [hitKey]);
  // falling: the hurt frames once, then lying (frame 5) while down
  const [fall, setFall] = useState<number | null>(null);
  const wasDown = useRef(down);
  useEffect(() => {
    if (down === wasDown.current) return;
    wasDown.current = down;
    if (!down) { setFall(null); return; }
    let i = 0, t: ReturnType<typeof setInterval> | undefined; setFall(0);
    // it stays up until the blow lands, then falls
    const w = setTimeout(() => { t = setInterval(() => { i++; if (i >= 6) { clearInterval(t); setFall(null); } else setFall(i); }, animMs(ANIM_MS * 1.5)); }, animMs(IMPACT));
    return () => { clearTimeout(w); clearInterval(t); };
  }, [down]);
  // victory: jumping on the spot (the same figure that fought); reduced motion or no effects: it stands with its arms up
  const [hop, setHop] = useState(0);
  useEffect(() => {
    if (!cheer) { setHop(0); return; }
    if (fx !== 'full' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setHop(1); return; }
    let f = 0;
    const i = setInterval(() => { f++; setHop(Math.max(0, Math.sin((f % 16) / 10 * Math.PI))); }, 50);
    return () => clearInterval(i);
  }, [cheer, fx]);
  const frame = walking ? 1 + (tick % 8) : 0;
  if (cheer && !down && !playing) {
    const up = fx === 'full' ? hop * 14 * scale : 0;
    return hop > 0.35 && href ? <LpcFrame fig={fig} href={href} attack={{ kind: 'spellcast', right: facing !== 'left', frame: 4 }} x={x} y={y - up} scale={scale} />
      : <LpcFrame fig={fig} href={href} facing="down" x={x} y={y - up} scale={scale} />;
  }
  if (playing && href && !down) return <LpcFrame fig={fig} href={href} attack={playing} x={x} y={y} scale={scale} />;
  const lunge = playing && !href ? (playing.right ? 1 : -1) * [0, 3, 6, 3, 0][Math.min(playing.frame, 4)] * scale : 0;
  // B6.4: standing still, a figure breathes (a one-pixel bob, out of step with its neighbours); dropping raises dust
  const idle = fx === 'full' && !walking && !playing && !down && !hit && fall === null;
  const feetX = x + 32 * scale, feetY = y + 60 * scale;
  return (
    <g className={[hit && 'lpc-hit', idle && 'lpc-idle'].filter(Boolean).join(' ') || undefined} style={idle ? { animationDelay: `${-((pos.x * 7 + pos.y * 13) % 10) * 0.16}s` } : undefined}>
      <LpcFrame fig={fig} href={href} facing={playing ? (playing.right ? 'right' : 'left') : facing} frame={frame} hurt={down} hurtFrame={fall ?? (hit && !down ? 1 : undefined)} x={x + lunge} y={y} scale={scale} />
      {fx !== 'off' && fall !== null && fall >= 2 && (
        <g className={`ko-dust${fx === 'full' ? ' ko-move' : ''}`} pointerEvents="none">
          {[-1, 1].flatMap((d) => [0, 1].map((k) => (
            <ellipse key={`${d}${k}`} cx={feetX + d * (8 + k * 7) * scale} cy={feetY - k * 2 * scale} rx={(5 - k) * scale} ry={(3 - k) * scale} fill={k ? '#d9c8a6' : '#b9a782'} style={{ ['--dx' as string]: `${d * (6 + k * 4)}px` }} />
          )))}
        </g>
      )}
    </g>
  );
}
