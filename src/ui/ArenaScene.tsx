// The pictures of the campaign's Arena tab (feedback of 2026-12-23): fighters built from their own sheets, the living
// colosseum banner, and the small arena pictures behind the opponents. Only art that is already in the game: the title
// painting (assets/generated/title), the arena tiles, the LPC figures and the lion.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { CharacterSheet, StatBlock } from '../engine/types';
import { ARENAS, type ArenaDef, type Terrain } from '../engine/data/arenas';
import { bondedWeaponOf } from '../engine/data/schools';
import { figureInputFor, lpcRecipe, type AttackAnim } from './lpcRecipe';
import { ATTACK, recipeDrawable, useLpcFigure } from './lpcCompose';
import { LpcFrame, lpcFigureFor, type Facing } from './lpcFigures';
import { ArenaTile, type ArenaTileName } from './arenaTiles';
import { Tile, charTile } from './tiles';
import { loadSettings } from './settings';
import { TITLE_BG } from './titleArt';
import lionUrl from '../../assets/generated/sprites/creatures/lion.png?url';

/** A media query as a live true/false. */
export function useMedia(query: string): boolean {
  const mq = useMemo(() => (typeof matchMedia === 'function' ? matchMedia(query) : null), [query]);
  const [on, setOn] = useState(!!mq?.matches);
  useEffect(() => {
    if (!mq) return;
    const f = () => setOn(mq.matches);
    f(); mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [mq]);
  return on;
}
export const useStill = () => useMedia('(prefers-reduced-motion: reduce)');

/** The weapon a fighter starts a bout with in hand, as the battle picks it (combat.ts): the first one, or a wizard's bonded weapon. */
export function weaponInHand(s: CharacterSheet, sb: StatBlock): string | undefined {
  const b = bondedWeaponOf(s);
  return (sb.weapons.find((w) => w.key === `w${b}`) ?? sb.weapons[0])?.weaponId;
}

const FRAME_MS = 95;
type Move = { kind: AttackAnim; frame: number };

/**
 * One fighter standing, drawn from their own sheet, so it is the same figure as on the battle map (a commoner has no LPC
 * figure there either, and gets the same small token here). `scale` = screen px per art px; small races use one step less.
 * They breathe; `perform` adds a practice swing or a cheer now and then; a new `cue` number plays one swing.
 */
export function Fighter({ sheet, weaponId, scale, facing = 'left', perform, cue = 0, delay = 0 }: { sheet: CharacterSheet; weaponId?: string; scale: number; facing?: Facing; perform?: boolean; cue?: number; delay?: number }) {
  const still = useStill();
  const own = useMemo(() => loadSettings().figures !== 'lpcClass', []);
  const input = own ? figureInputFor(sheet, weaponId) : null;
  const recipe = input ? lpcRecipe(input) : null;
  const mine = useLpcFigure(input);
  const fig = lpcFigureFor(sheet.classId);
  const [move, setMove] = useState<Move | null>(null);
  const href = mine?.href, attack = mine?.attack;
  const timers = useRef<{ wait?: ReturnType<typeof setTimeout>; step?: ReturnType<typeof setInterval> }>({});
  const play = (kind: AttackAnim) => {
    clearInterval(timers.current.step);
    let f = 0;
    setMove({ kind, frame: 0 });
    timers.current.step = setInterval(() => {
      f++;
      if (f > ATTACK.frames[kind] + 2) { clearInterval(timers.current.step); setMove(null); } else setMove({ kind, frame: Math.min(f, ATTACK.frames[kind] - 1) });
    }, FRAME_MS);
  };
  useEffect(() => () => { clearInterval(timers.current.step); clearTimeout(timers.current.wait); }, []);
  useEffect(() => {
    if (!perform || still || !href) { setMove(null); clearInterval(timers.current.step); return; }
    let n = 0;
    const next = () => { timers.current.wait = setTimeout(() => { play(n++ % 3 === 2 ? 'spellcast' : attack ?? 'slash'); next(); }, 4500 + Math.random() * 3500); };
    next();
    return () => clearTimeout(timers.current.wait);
  }, [perform, still, href, attack]); // eslint-disable-line react-hooks/exhaustive-deps
  const seen = useRef(cue);
  useEffect(() => {
    if (cue === seen.current) return;
    seen.current = cue;
    if (!still && href && attack) play(attack);
  }, [cue]); // eslint-disable-line react-hooks/exhaustive-deps

  const small = !!(mine?.small ?? recipe?.small);
  const s = Math.max(1, small ? scale - 1 : scale), px = 64 * s;
  if (!fig) {
    const k = scale * 32;
    return <svg className="fighter" width={k} height={k} viewBox="0 0 16 16" aria-hidden><ellipse cx={8} cy={15} rx={6} ry={1.2} fill="#0006" /><Tile index={charTile(sheet.classId, undefined, sheet.portrait.hue)} x={0} y={0} size={16} flip={facing === 'left'} /></svg>;
  }
  const pending = !href && !!recipe && recipeDrawable(recipe); // still being put together: only the shadow, never another figure
  const frame = <LpcFrame fig={fig} href={href} facing={facing} frame={0} x={0} y={0} scale={1} />;
  return (
    <svg className="fighter" width={px} height={px} viewBox="0 0 64 64" aria-hidden>
      <ellipse cx={32} cy={61} rx={15} ry={3} fill="#0006" />
      {pending ? null : move && href ? (
        <LpcFrame fig={fig} href={href} attack={{ kind: move.kind, right: facing !== 'left', frame: move.frame }} x={0} y={0} scale={1} />
      ) : (<>
        <svg x={0} y={44} width={64} height={20} viewBox="0 44 64 20" overflow="hidden">{frame}</svg>
        <g className="fighter-breath" style={{ animationDelay: `${-delay}s` }}><svg x={0} y={0} width={64} height={44} viewBox="0 0 64 44" overflow="hidden">{frame}</svg></g>
      </>)}
    </svg>
  );
}

// ---------------- the colosseum ----------------

const BG = { w: 688, h: 384 };
/** The painting's own two fighters stand here; a soft-edged copy of the sand beside them covers them. */
const HOLE = { x: 322, y: 236, w: 108, h: 58, from: 112 };
/** Torches in the painting (the middle of each flame). */
const TORCHES: [number, number][] = [[284, 115], [318, 121], [360, 127], [402, 133], [501, 134], [559, 126], [594, 117], [633, 104]];
/** Blocks of seats where the people can bob. */
const SEATS = [{ x: 50, y: 144, w: 118, h: 67 }, { x: 292, y: 178, w: 148, h: 33 }, { x: 356, y: 158, w: 84, h: 14 }, { x: 492, y: 178, w: 76, h: 33 }, { x: 492, y: 158, w: 76, h: 14 }];
/** Banners in the painting: their lower halves sway. */
const CLOTHS = [{ x: 174, y: 227, w: 23, h: 18 }, { x: 287, y: 135, w: 12, h: 14 }, { x: 195, y: 118, w: 14, h: 15 }, { x: 221, y: 122, w: 12, h: 12 }, { x: 403, y: 217, w: 9, h: 9 }];

/** The seats cut into head-sized cells; each cell belongs to one of three groups that bob in turn. */
const CROWD: string[] = [0, 1, 2].map((g) => SEATS.flatMap((s) => {
  const out: string[] = [];
  for (let r = 0; r * 11 < s.h; r++) for (let c = 0; c * 9 < s.w; c++) {
    if ((c * 7 + r * 5) % 3 === g) out.push(`M${s.x + c * 9} ${s.y + r * 11}h${Math.min(9, s.w - c * 9)}v${Math.min(11, s.h - r * 11)}h${-Math.min(9, s.w - c * 9)}z`);
  }
  return out;
}).join(''));

const Painting = ({ x = 0 }: { x?: number }) => <image href={TITLE_BG} x={x} y={0} width={BG.w} height={BG.h} style={{ imageRendering: 'pixelated' }} />;
const EmptySand = ({ id }: { id: string }) => (<>
  <defs>
    <filter id={`${id}-soft`}><feGaussianBlur stdDeviation="4" /></filter>
    <mask id={`${id}-hole`}><rect x={HOLE.x} y={HOLE.y} width={HOLE.w} height={HOLE.h} fill="#fff" filter={`url(#${id}-soft)`} /></mask>
  </defs>
  <Painting />
  <g mask={`url(#${id}-hole)`}><Painting x={-HOLE.from} /></g>
</>);

/** A flame, drawn around its middle, `u` art px per pixel: three shapes shown in turn. */
const FLAMES = ['M-1 -4h2v1h1v3h-1v1h-2v-1h-1v-2h1z', 'M0 -5h1v2h1v3h-1v1h-2v-1h-1v-3h1v-1h1z', 'M-2 -4h1v1h2v1h1v2h-1v1h-2v-1h-1z'];
const Flame = ({ x, y, u = 1, i }: { x: number; y: number; u?: number; i: number }) => (
  <g transform={`translate(${x} ${y}) scale(${u})`}>
    <circle r={6} cy={-1} fill="#ff9a2e" opacity={0.22} className="flame-glow" style={{ animationDelay: `${-i * 0.37}s` }} />
    {FLAMES.map((d, k) => <path key={k} d={d} fill={k === 1 ? '#ffc24a' : '#ff9a2e'} className={`flame f${k}`} style={{ animationDelay: `${-i * 0.13 - k * 0.2}s` }} />)}
    <rect x={-1} y={-2} width={2} height={2} fill="#fff2b0" />
  </g>
);

/** A long banner hanging in front of the scene, cut into slices that sway one after the other. */
const Hanging = ({ x, colour, dark }: { x: number; colour: string; dark: string }) => (
  <g transform={`translate(${x} 0)`}>
    <rect x={-2} y={0} width={30} height={3} fill="#5a3820" /><rect x={-2} y={0} width={30} height={1} fill="#b8862f" />
    {Array.from({ length: 9 }, (_, i) => (
      <g key={i} className="cloth-slice" style={{ animationDelay: `${i * 0.18 - 3}s` }}>
        {i < 8 ? (<>
          <rect x={0} y={3 + i * 6} width={26} height={6} fill={colour} />
          <rect x={0} y={3 + i * 6} width={2} height={6} fill="#f2c14e" /><rect x={24} y={3 + i * 6} width={2} height={6} fill="#b8862f" />
          <rect x={18} y={3 + i * 6} width={6} height={6} fill={dark} opacity={0.5} />
          {/* a sword on the cloth: blade, guard, grip */}
          {i > 0 && i < 5 && <rect x={12} y={3 + i * 6} width={2} height={6} fill="#ffe9a0" />}
          {i === 5 && <><rect x={8} y={33} width={10} height={2} fill="#f2c14e" /><rect x={12} y={35} width={2} height={4} fill="#b8862f" /></>}
        </>) : <path d="M0 51h26v2h-2v2h-3v2h-3v2h-3v2h-4v-2h-3v-2h-3v-2h-3v-2h-2z" fill={dark} />}
      </g>
    ))}
  </g>
);

/** The living colosseum, 2 screen px per art px, centred in its box; `top` = the first art row that shows. */
export const Colosseum = memo(function Colosseum({ top }: { top: number }) {
  return (
    <svg className="ah-paint" width={BG.w * 2} height={(BG.h - top) * 2} viewBox={`0 ${top} ${BG.w} ${BG.h - top}`} aria-hidden>
      <EmptySand id="ahs" />
      <defs>
        {CROWD.map((d, i) => <clipPath key={i} id={`ahs-crowd${i}`}><path d={d} /></clipPath>)}
        {CLOTHS.map((c, i) => <clipPath key={i} id={`ahs-cloth${i}`}><rect x={c.x} y={c.y} width={c.w} height={c.h} /></clipPath>)}
      </defs>
      {CROWD.map((_, i) => <g key={i} className="crowd-bob" style={{ animationDelay: `${-i * 0.45}s` }}><g clipPath={`url(#ahs-crowd${i})`}><Painting /></g></g>)}
      {CLOTHS.map((_, i) => <g key={i} className="cloth-slice" style={{ animationDelay: `${-i * 0.7}s` }}><g clipPath={`url(#ahs-cloth${i})`}><Painting /></g></g>)}
      {TORCHES.map(([x, y], i) => <Flame key={i} x={x} y={y} i={i} />)}
      <g transform={`translate(0 ${top})`}><Hanging x={246} colour="#a83228" dark="#5e1a18" /><Hanging x={452} colour="#2440a8" dark="#142270" /></g>
      {[236, 436].map((x, i) => <g key={x}><ArenaTile name="brazier" x={x} y={246} size={32} /><Flame x={x + 16} y={254} u={2} i={i + 9} /></g>)}
    </svg>
  );
});

// ---------------- the picture behind an opponent ----------------

/** What stands about in an arena's picture, from the arena's own squares (so a new arena gets a fitting picture by itself). */
function setPieces(a: ArenaDef): { name: ArenaTileName; x: number; y: number }[] {
  const n = (t: Terrain) => a.cells.flat().filter((c) => c === t).length;
  const out: { name: ArenaTileName; x: number; y: number }[] = [];
  if (n('stairs')) for (let y = 1; y < 3; y++) out.push({ name: 'stairs', x: 1, y }, { name: 'stairs', x: 2, y });
  if (n('pit')) out.push({ name: 'pit', x: 2, y: 2 });
  if (n('difficult')) out.push({ name: 'rubble', x: 2, y: 1 }, { name: 'rubble', x: 7, y: 2 }, { name: 'rubble', x: 8, y: 1 });
  if (a.style === 'stone') out.push({ name: a.width > 17 ? 'pillar' : 'brazier', x: 7, y: 1 }, ...(n('stairs') ? [] : [{ name: a.width > 17 ? 'pillar' as const : 'brazier' as const, x: 2, y: 1 }]));
  return out;
}

/** A strip of the arena at 2 screen px per art px, 10 x 3 squares, centred in its box: its walls, floor and pieces. The
 *  Colosseum shows its stands, an open-air sand arena its ruins. */
export const ArenaBackdrop = memo(function ArenaBackdrop({ arenaId, seat = 0 }: { arenaId: string; seat?: number }) {
  const a = ARENAS[arenaId];
  if (arenaId === 'colosseum') {
    const x = [410, 210, 310][seat % 3]; // each card looks at another part of the stands
    return <svg className="fc-back" width={640} height={192} viewBox={`${x} 164 320 96`} aria-hidden><EmptySand id={`fcb${seat}`} /></svg>;
  }
  const open = a.style === 'sand', hash = (x: number, y: number) => ((x * 73 + y * 151 + 17) % 31) / 31;
  return (
    <svg className="fc-back" width={640} height={192} viewBox="0 0 320 96" aria-hidden>
      {Array.from({ length: 30 }, (_, i) => {
        const x = i % 10, y = Math.floor(i / 10), h = hash(x, y);
        const name: ArenaTileName = !open ? (y === 0 ? 'wall_front' : 'stone_paving') : h < 0.6 ? 'sand_a' : h < 0.8 ? 'sand_b' : 'sand_pebbles';
        return <ArenaTile key={i} name={name} x={x * 32} y={y * 32} size={32} />;
      })}
      {open && ([[0, 'wall_front'], [1, 'wall_front'], [2, 'bush'], [4, 'rubble'], [5, 'bush'], [7, 'pillar'], [8, 'wall_front'], [9, 'bush']] as [number, ArenaTileName][]).map(([x, name]) => <ArenaTile key={`o${x}`} name={name} x={x * 32} y={0} size={32} />)}
      {setPieces(a).map((p) => <ArenaTile key={`${p.name}${p.x},${p.y}`} name={p.name} x={p.x * 32} y={p.y * 32} size={32} />)}
      {!open && <rect width={320} height={96} fill="#10143a" opacity={0.28} />}
    </svg>
  );
});

const CELL: Record<Terrain, string> = { wall: '#4a4560', floor: '', stairs: '#b9b3c8', difficult: '#8a6a3a', pit: '#0a0814' };
/** The arena's real map, 3 px a square (6 for a tiny arena): walls, stairs, rough ground, and where you (blue) and they (red) start. */
export const MiniMap = memo(function MiniMap({ arenaId }: { arenaId: string }) {
  const a = ARENAS[arenaId], floor = a.style === 'sand' ? '#d9a860' : '#77809c', px = a.width < 12 ? 6 : 3;
  return (
    <svg className="fc-map" width={a.width * px} height={a.height * px} viewBox={`0 0 ${a.width} ${a.height}`} shapeRendering="crispEdges" role="img" aria-label={`Map of ${a.name}: blue is your start, red is theirs`}>
      <title>{`${a.name}: blue is your start, red is theirs`}</title>
      {a.cells.flatMap((row, y) => row.map((c, x) => <rect key={`${x},${y}`} x={x} y={y} width={1} height={1} fill={CELL[c] || floor} />))}
      {a.starts.A.map((p) => <rect key={`a${p.x},${p.y}`} x={p.x} y={p.y} width={1} height={1} fill="#4f8ff7" />)}
      {a.starts.B.map((p) => <rect key={`b${p.x},${p.y}`} x={p.x} y={p.y} width={1} height={1} fill="#ff4a34" />)}
    </svg>
  );
});

/** The arena lion, waiting beside an opponent. */
export const StageLion = () => (
  <svg className="fc-lion" width={128} height={128} viewBox="0 64 64 64" aria-hidden><image href={lionUrl} width={320} height={256} style={{ imageRendering: 'pixelated' }} /></svg>
);
