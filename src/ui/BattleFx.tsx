// Draws the battle effects (BATTLE_VISUALS_PLAN B1) inside the map's SVG, over the figures: what battleEffects.ts picks for
// each new cue (projectiles, beams, bursts, glows, clouds) as small square "pixels" and streaks, animated with CSS
// (styles.css, .fx-*). Each effect is dropped when it ends. Cues already in the state when the map opens (a reload, a
// rewind) don't replay. Settings → Battle effects: full, reduced (short flashes on the squares, nothing travels), off.
import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Cue } from '../engine/combat';
import type { Pos } from '../engine/types';
import { animMs } from './animTime';
import { fxFor, fxLength, waves, type FxPart, type PosOf } from './battleEffects';

export type FxMode = 'full' | 'reduced' | 'off';
/** Where a square's centre is in the map's view units, and the size of a square. */
export interface FxGeom { at: (p: Pos) => { x: number; y: number }; cell: number }
interface Live { id: number; parts: FxPart[]; until: number }

/** Small deterministic "random" numbers, so a burst looks scattered but never jumps between renders. */
const rnd = (n: number) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
const timing = (p: FxPart, extra = 0): CSSProperties => ({ animationDuration: `${p.dur}ms`, animationDelay: `${p.delay + extra}ms` });
const vars = (o: Record<string, string | number>) => o as CSSProperties;

/** A square "pixel" (art pixels are 1.25 view units at 40 units a square). */
const Px = ({ x, y, s = 2.5, c }: { x: number; y: number; s?: number; c: string }) => <rect x={x - s / 2} y={y - s / 2} width={s} height={s} fill={c} />;

/** A thing that flies from one square to another (arrow, bolt, stone, thrown weapon, flask on an arc, dart, orb). */
function Flight({ p, g, k }: { p: FxPart; g: FxGeom; k: number }) {
  const a = g.at(p.from!), b = g.at(p.to!);
  const dx = b.x - a.x, dy = b.y - a.y, ang = (Math.atan2(dy, dx) * 180) / Math.PI;
  const [c0, c1, c2, c3] = p.palette;
  const body = (() => {
    switch (p.style) {
      case 'arrow': return <g transform={`rotate(${ang})`}><rect x={-9} y={-0.6} width={14} height={1.25} fill={c2} /><polygon points="5,-2.5 9,0 5,2.5" fill="#e6eef5" /><rect x={-10} y={-2} width={2.5} height={4} fill="#d9d9d9" /></g>;
      case 'bolt': return <g transform={`rotate(${ang})`}><rect x={-6} y={-0.8} width={10} height={1.6} fill={c2} /><polygon points="4,-2.2 8,0 4,2.2" fill="#e6eef5" /></g>;
      case 'stone': return <circle r={2.2} fill={c1} stroke={c3} strokeWidth={0.8} />;
      case 'javelin': return <g transform={`rotate(${ang})`}><rect x={-12} y={-0.7} width={18} height={1.4} fill={c2} /><polygon points="6,-2 11,0 6,2" fill="#e6eef5" /></g>;
      case 'spin': return <g className="fx-spin" style={{ animationDuration: '220ms' }}><rect x={-5} y={-1} width={10} height={2} fill={c1} /><rect x={-1.5} y={-3} width={3} height={6} fill={c2} /></g>;
      case 'flask': return <g className="fx-spin" style={{ animationDuration: '300ms' }}><rect x={-2.5} y={-1.5} width={5} height={5} rx={1} fill={c2} stroke={c3} strokeWidth={0.6} /><rect x={-1} y={-4} width={2} height={2.5} fill="#e8e2d6" /></g>;
      case 'dart': return <g transform={`rotate(${ang})`}><Px x={0} y={0} s={3} c={c0} /><Px x={-3} y={0} s={2.5} c={c1} /><Px x={-6} y={0} s={2} c={c2} /><Px x={-8.5} y={0} s={1.5} c={c3} /></g>;
      default: return <g transform={`rotate(${ang})`}><circle r={7} fill={c2} opacity={0.35} /><circle r={4.5} fill={c1} /><circle r={2.5} fill={c0} /><Px x={-7} y={0} s={2.5} c={c1} /><Px x={-11} y={1} s={2} c={c2} /><Px x={-14} y={-1} s={1.5} c={c3} /></g>; // orb, with a trail
    }
  })();
  const n = p.count ?? 1;
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        // several darts fan out a little and leave one after another
        const off = n > 1 ? (i - (n - 1) / 2) * 7 : 0;
        const t = { ...timing(p, i * 70), ...vars({ '--dx': `${dx}px`, '--dy': `${dy}px` }) };
        return (
          <g key={`${k}-${i}`} transform={`translate(${a.x}, ${a.y - 8 + off})`}>
            <g className="fx-fly" style={t}>
              <g className={p.style === 'flask' || p.style === 'stone' || p.style === 'spin' ? 'fx-arc' : undefined} style={timing(p, i * 70)}>{body}</g>
            </g>
          </g>
        );
      })}
    </>
  );
}

/** A ray: a beam that strikes from the caster to the target. */
function Beam({ p, g }: { p: FxPart; g: FxGeom }) {
  const a = g.at(p.from!), b = g.at(p.to!);
  return (
    <g className="fx-beam" style={timing(p)}>
      <line x1={a.x} y1={a.y - 8} x2={b.x} y2={b.y - 8} stroke={p.palette[2]} strokeWidth={5} strokeLinecap="square" pathLength={1} />
      <line x1={a.x} y1={a.y - 8} x2={b.x} y2={b.y - 8} stroke={p.palette[0]} strokeWidth={2} strokeLinecap="square" pathLength={1} />
    </g>
  );
}

/** What plays on one square. */
function OnSquare({ p, x, y, seed, cell }: { p: FxPart; x: number; y: number; seed: number; cell: number }) {
  const [c0, c1, c2, c3] = p.palette;
  const h = cell / 2;
  const pick = (i: number) => p.palette[i % p.palette.length];
  const spread = (n: number, r: number, cls: string, size = 2.5, up = 0) => Array.from({ length: n }, (_, i) => {
    const a = rnd(seed + i) * Math.PI * 2, d = r * (0.5 + rnd(seed + i + 50) * 0.5);
    return <g key={i} className={cls} style={{ ...timing(p, i * 25), ...vars({ '--dx': `${Math.cos(a) * d}px`, '--dy': `${Math.sin(a) * d - up}px` }) }}><Px x={x} y={y} s={size} c={pick(i)} /></g>;
  });
  const rise = (n: number, cls = 'fx-rise', size = 2.5, w = h * 1.2) => Array.from({ length: n }, (_, i) => (
    <g key={i} className={cls} style={{ ...timing(p, rnd(seed + i * 3) * p.dur * 0.4), ...vars({ '--dy': `${-(10 + rnd(seed + i) * 14)}px` }) }}>
      <Px x={x + (rnd(seed + i + 9) - 0.5) * w} y={y + 4 - rnd(seed + i + 4) * 8} s={size} c={pick(i)} />
    </g>
  ));
  const pop = (r: number, c: string, o = 0.85) => <circle className="fx-pop" style={timing(p)} cx={x} cy={y} r={r} fill={c} opacity={o} />;
  const ring = (r: number, c: string, w = 2) => <circle className="fx-ring" style={timing(p)} cx={x} cy={y} r={r} fill="none" stroke={c} strokeWidth={w} />;
  const star = (sx: number, sy: number, s: number, c: string, i: number) => (
    <g key={i} className="fx-twinkle" style={timing(p, rnd(seed + i) * p.dur * 0.5)}>
      <rect x={sx - s / 2} y={sy - 0.6} width={s} height={1.25} fill={c} /><rect x={sx - 0.6} y={sy - s / 2} width={1.25} height={s} fill={c} />
    </g>
  );
  switch (p.style) {
    case 'flame': return <g>{[0, 1, 2].map((i) => <circle key={i} className="fx-pop" style={timing(p, i * 50)} cx={x + (rnd(seed + i) - 0.5) * h * 0.7} cy={y + (rnd(seed + i + 4) - 0.5) * h * 0.5} r={h * (0.3 + rnd(seed + i + 8) * 0.3)} fill={pick(i + 1)} opacity={0.75} />)}{pop(h * 0.3, c0, 0.9)}{rise(10)}</g>;
    case 'frost': return <g>{pop(h * 0.7, c1, 0.5)}{spread(10, h * 0.9, 'fx-out', 2.5)}</g>;
    case 'acid': return <g>{pop(h * 0.6, c2, 0.6)}{rise(7, 'fx-rise', 3)}{spread(6, h * 0.7, 'fx-out', 2)}</g>;
    case 'spark': return (
      <g>
        <polyline className="fx-flicker" style={timing(p)} points={`${x - 8},${y - 12} ${x - 1},${y - 5} ${x - 5},${y} ${x + 3},${y + 8}`} fill="none" stroke={c1} strokeWidth={2} />
        <polyline className="fx-flicker" style={timing(p, 60)} points={`${x + 7},${y - 11} ${x + 2},${y - 3} ${x + 6},${y + 1} ${x},${y + 9}`} fill="none" stroke={c0} strokeWidth={1.5} />
        {spread(6, h * 0.8, 'fx-out', 2)}
      </g>
    );
    case 'ring': return <g>{ring(h * 0.9, c2, 2.5)}{ring(h * 0.6, c1, 1.5)}</g>;
    case 'force': return <g>{pop(h * 0.5, c1, 0.7)}{ring(h * 0.8, c2)}{spread(8, h * 0.8, 'fx-out', 2.5)}</g>;
    case 'light': return <g><rect className="fx-pillar" style={timing(p)} x={x - 5} y={y - cell * 1.4} width={10} height={cell * 1.5} fill={c1} opacity={0.7} /><rect className="fx-pillar" style={timing(p)} x={x - 2} y={y - cell * 1.4} width={4} height={cell * 1.5} fill={c0} />{pop(h * 0.6, c2, 0.5)}</g>;
    case 'glow': return <g>{pop(h * 0.7, c2, 0.35)}{rise(8, 'fx-rise-slow', 2.5)}{star(x - 6, y - 10, 5, c0, 99)}{star(x + 7, y - 4, 4, c1, 98)}</g>;
    case 'drain': return <g>{pop(h * 0.7, c3, 0.45)}{spread(9, h * 0.9, 'fx-in', 2.5)}</g>;
    case 'shimmer': return <g>{Array.from({ length: 6 }, (_, i) => star(x + (rnd(seed + i) - 0.5) * h * 1.4, y - 4 - rnd(seed + i + 7) * h * 1.2, 4 + rnd(seed + i + 3) * 3, pick(i), i))}</g>;
    case 'swirl': return (
      <g>
        {Array.from({ length: 6 }, (_, i) => (
          <g key={i} transform={`translate(${x}, ${y - 10})`}><g className="fx-orbit" style={{ ...timing(p), ...vars({ '--a0': `${i * 60}deg` }) }}><Px x={h * 0.55} y={0} s={2.5} c={pick(i)} /></g></g>
        ))}
        {pop(h * 0.5, c2, 0.3)}
      </g>
    );
    case 'cloud': return <g>{[0, 1, 2].map((i) => <circle key={i} className="fx-cloud" style={timing(p, i * 80)} cx={x + (rnd(seed + i) - 0.5) * h} cy={y + (rnd(seed + i + 5) - 0.5) * h * 0.6} r={h * (0.55 + rnd(seed + i + 2) * 0.3)} fill={pick(i + 1)} />)}</g>;
    case 'web': return <g className="fx-fade" style={timing(p)} stroke={c1} strokeWidth={1}><line x1={x - h} y1={y - h} x2={x + h} y2={y + h} /><line x1={x + h} y1={y - h} x2={x - h} y2={y + h} /><line x1={x - h} y1={y} x2={x + h} y2={y} /><circle cx={x} cy={y} r={h * 0.5} fill="none" /></g>;
    case 'slick': return <ellipse className="fx-fade" style={timing(p)} cx={x} cy={y + 4} rx={h * 0.9} ry={h * 0.45} fill={c2} opacity={0.55} />;
    case 'glue': return <g>{[0, 1, 2, 3].map((i) => <circle key={i} className="fx-pop" style={timing(p, i * 40)} cx={x + (rnd(seed + i) - 0.5) * h} cy={y + (rnd(seed + i + 3) - 0.5) * h * 0.8} r={3 + rnd(seed + i + 6) * 4} fill={pick(i + 1)} />)}</g>;
    case 'bubbles': return <g>{Array.from({ length: 7 }, (_, i) => <g key={i} className="fx-rise" style={{ ...timing(p, i * 70), ...vars({ '--dy': `${-(12 + rnd(seed + i) * 10)}px` }) }}><circle cx={x + (rnd(seed + i + 2) - 0.5) * 10} cy={y - 6} r={1.5 + rnd(seed + i + 4) * 1.5} fill="none" stroke={pick(i + 1)} strokeWidth={1} /></g>)}</g>;
    case 'slash': return <path className="fx-slash" style={timing(p)} d={`M ${x - 10} ${y - 16} Q ${x + 6} ${y - 10} ${x + 8} ${y + 6}`} fill="none" stroke={c0} strokeWidth={2.5} strokeLinecap="square" pathLength={1} />;
    case 'glitter': return <g>{Array.from({ length: 10 }, (_, i) => <g key={i} className="fx-fall" style={{ ...timing(p, rnd(seed + i) * 200), ...vars({ '--dy': `${10 + rnd(seed + i + 1) * 12}px` }) }}><Px x={x + (rnd(seed + i + 2) - 0.5) * cell} y={y - h - rnd(seed + i + 3) * 6} s={2} c={pick(i)} /></g>)}</g>;
    case 'prism': return <g>{spread(12, h * 0.95, 'fx-out', 3)}{pop(h * 0.4, '#ffffff', 0.6)}</g>;
    default: return <g>{pop(h * 0.5, c1, 0.5)}{c3 ? null : null}</g>;
  }
}

/** One part of an effect. */
function Part({ p, g, k, reduced }: { p: FxPart; g: FxGeom; k: number; reduced: boolean }) {
  if (p.from && p.to) {
    if (reduced) return null; // nothing travels in the reduced mode
    return p.style === 'beam' ? <Beam p={p} g={g} /> : <Flight p={p} g={g} k={k} />;
  }
  const squares = p.squares ?? [];
  const q = reduced ? { ...p, delay: Math.min(p.delay, 200), dur: Math.min(p.dur, 300) } : p;
  // an area ripples out from its middle: the squares further out start a little later
  const w = waves(squares);
  return <>{squares.map((s, i) => {
    const c = g.at(s), wave = reduced ? 0 : w[i];
    return <OnSquare key={i} p={wave ? { ...q, delay: q.delay + wave } : q} x={c.x} y={c.y} seed={k * 31 + i * 7} cell={g.cell} />;
  })}</>;
}

/** Plays the effects of new cues. */
export const BattleFx = memo(function BattleFx({ cues, posOf, geom, mode }: { cues?: Cue[]; posOf: PosOf; geom: FxGeom; mode: FxMode }) {
  const seen = useRef<number | null>(null);
  const [live, setLive] = useState<Live[]>([]);
  const newest = cues?.length ? cues[cues.length - 1].id : 0;
  useEffect(() => {
    // the first time (and after a rewind to older cues) only remember where we are
    if (seen.current === null || newest < seen.current) { seen.current = newest; return; }
    if (mode === 'off') { seen.current = newest; return; }
    const fresh = (cues ?? []).filter((q) => q.id > seen.current!);
    seen.current = newest;
    if (!fresh.length) return;
    const now = Date.now();
    // several cues at once (a full attack, two darts): one after another
    const add: Live[] = fresh.map((q, i) => {
      const parts = fxFor(q, posOf).map((p) => ({ ...p, delay: animMs(p.delay + i * 260), dur: animMs(p.dur) }));
      return { id: q.id, parts, until: now + fxLength(parts) + 100 };
    }).filter((l) => l.parts.length);
    if (!add.length) return;
    setLive((old) => [...old.filter((l) => l.until > now), ...add]);
    const end = Math.max(...add.map((l) => l.until)) - now;
    const t = setTimeout(() => setLive((old) => old.filter((l) => l.until > Date.now())), end + 50);
    return () => clearTimeout(t);
  }, [newest]); // eslint-disable-line react-hooks/exhaustive-deps
  if (mode === 'off' || !live.length) return null;
  return (
    <g className="battle-fx" pointerEvents="none">
      {live.map((l) => <g key={l.id}>{l.parts.map((p, i) => <Part key={i} p={p} g={geom} k={l.id * 13 + i} reduced={mode === 'reduced'} />)}</g>)}
    </g>
  );
});
