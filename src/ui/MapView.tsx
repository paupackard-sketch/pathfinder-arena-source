import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { arenaOf, describeHp, has, hpBarForViewer, hpForViewer, isConscious, isDead, type BattleState } from '../engine/combat';
import type { PopView } from './popups';
import { PixelSprite, spriteFor } from './sprites';
import { TERRAIN_TILE, Tile, charTile } from './tiles';
import { ARENA_TILE_URL, ArenaTile, sandFloorFor } from './arenaTiles';
import { cageSquares, colLabel, rowLabel } from '../engine/data/arenas';
import { coveredSquares } from './moveSquares';
import { buffIcons, plateText, statusWords } from './statusWords';
import { footprint, key } from '../engine/grid';
import type { Pos } from '../engine/types';
import { ZONE_STYLE } from '../engine/zones';
import { hasFlag } from '../engine/effects';
import { sideTag } from './nextUnit';
import { LpcToken, lpcFigureFor, type FigureAct, type LpcFigure } from './lpcFigures';
import { CreatureToken, creatureFor } from './creatureFigures';
import { figureInputFor, type AttackAnim } from './lpcRecipe';
import type { Cue } from '../engine/combat';
import { BattleFx, type FxMode } from './BattleFx';
import { weaponGlow } from './battleEffects';
import { useLpcFigure } from './lpcCompose';
import { IMPACT, animMs, walkMs } from './animTime';
import type { Combatant } from '../engine/combat';
import { startZoom, zoomLevels } from './camera';
import { BattleBanners } from './BattleBanners';
import { joltFor, type AbilityBanner } from './bannerPick';

export type MapArt = 'arena' | 'tiles' | 'drawn';
const CELL = 40;
/** Highlight colours for the tactics look; the colour-blind set is Okabe-Ito (suggested by the 2026-12-15 Perplexity review). */
const PAL = {
  tactics: { move: '#3f8fe0', moveEdge: '#7fc0ff', provoke: '#e0483a', target: '#c8dc4a', aimed: '#ff9a2e', range: '#c8dc4a' },
  cb: { move: '#56b4e9', moveEdge: '#56b4e9', provoke: '#d55e00', target: '#009e73', aimed: '#f0e442', range: '#009e73' },
};
const PAD = 22;

export interface Overlay {
  reach?: Map<string, { cost: number; provokes: number; prev?: string | null }>;
  threat?: Set<string>;
  targets?: Set<string>;
  path?: Pos[];
  pending?: Pos;
  area?: Pos[];
  aimed?: string; // the target locked by the first click (orange)
  kbCursor?: Pos; // keyboard / gamepad cursor square (white, dashed): arrows move it, Enter acts on it
  /** M1: the mover's footprint (2 for Large): its end spaces are lit whole and the cursor covers its space. */
  moverSize?: number;
  /** M4: the lit squares are 5-foot steps (own colour, "5 ft" on each). */
  step?: boolean;
  /** M2: squares only a double move reaches, shown paler around the normal move range (not clickable here). */
  farBand?: Set<string>;
  /** M5: where a charge at each chargeable foe would end (the aimed one gets the full path and cursor). */
  chargeEnds?: Pos[];
  cursor?: Pos; // tactics colours: the square under the pointer / the charge's end square (orange outline)
  range?: { near: Set<string>; far: Set<string> }; // ranged attack: within the first range increment / out to maximum range
  blocked?: Set<string>; // figures the chosen card can't be used on (greyed dotted ring; the reason shows on hover)
  threatLines?: { id: string; kind: 'aoo' | 'reach' }[]; // drawn from each foe to the cursor square (needs cursor)
  /** P3: flanking: a line from where the mover would stand (`at`) to the ally across the foe (`ally`). */
  flank?: { at: Pos; ally: string; foe: string }[];
  /** P3: ranged targets behind cover: a shield pip on the side facing the shooter (`soft` = a creature in the way). */
  cover?: { id: string; from: Pos; soft: boolean }[];
  cb?: boolean; // Settings → Map highlight colours: Colour-blind friendly (Okabe-Ito: sky blue, vermilion, bluish green, yellow)
  classic?: boolean; // Settings → Map highlight colours: Classic (pre-redesign colours, kept on purpose)
}

function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Re-renders only when the arena changes (memo compares arenaId; st is read for the arena).
const Terrain = memo(function Terrain({ st, art }: { arenaId: string; st: BattleState; art: MapArt }) {
  const a = arenaOf(st);
  const cage = cageSquares(a); // the death-ward cage (forum rule) glows faintly
  const sand = a.style === 'sand';
  const cells = [];
  const shadows: JSX.Element[] = [];
  const tt = TERRAIN_TILE[sand ? 'sand' : 'stone'];
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const t = a.cells[y][x];
      const h = hash(x, y);
      const px = PAD + x * CELL, py = PAD + y * CELL;
      if (art === 'arena') {
        // new arena tileset (32 px native tiles, AI-generated; see CREDITS.md)
        const floor = sand ? sandFloorFor(h, hash((x >> 1) + 97, (y >> 1) + 31)) : 'stone_paving';
        if (t === 'wall') {
          const below = y + 1 < a.height ? a.cells[y + 1][x] : 'wall';
          cells.push(<ArenaTile key={`${x},${y}`} name={below === 'wall' ? 'wall_top' : 'wall_front'} x={px} y={py} size={CELL} />);
          if (below !== 'wall') cells.push(<rect key={`${x},${y},rim`} x={px} y={py + CELL - 3} width={CELL} height={3} fill="#0b0814" opacity={0.45} />);
          if (cage.has(`${x},${y}`)) cells.push(<rect key={`${x},${y},c`} x={px + 1} y={py + 1} width={CELL - 2} height={CELL - 2} fill="#7a4fd6" opacity={0.18} />);
          continue;
        }
        cells.push(<ArenaTile key={`${x},${y}`} name={floor} x={px} y={py} size={CELL} />);
        if (t === 'pit') cells.push(<ArenaTile key={`${x},${y},p`} name="pit" x={px} y={py} size={CELL} />);
        if (t === 'stairs') cells.push(<ArenaTile key={`${x},${y},s`} name="stairs" x={px} y={py} size={CELL} />);
        if (t === 'difficult') cells.push(<ArenaTile key={`${x},${y},r`} name="rubble" x={px} y={py} size={CELL} />);
        // depth (2026-12-08): light from the top left, so walls above and to the left cast soft shadows onto the floor
        const wallAt = (dx: number, dy: number) => { const yy = y + dy, xx = x + dx; return yy >= 0 && xx >= 0 && yy < a.height && xx < a.width && a.cells[yy][xx] === 'wall'; };
        if (wallAt(0, -1)) shadows.push(<rect key={`${x},${y},sh`} x={px} y={py} width={CELL} height={CELL * 0.55} fill="url(#shade-down)" />);
        if (wallAt(-1, 0)) shadows.push(<rect key={`${x},${y},sl`} x={px} y={py} width={CELL * 0.35} height={CELL} fill="url(#shade-right)" />);
        else if (wallAt(-1, -1) && !wallAt(0, -1)) shadows.push(<path key={`${x},${y},sc`} d={`M${px} ${py}h${CELL * 0.35}l${-CELL * 0.35} ${CELL * 0.35}z`} fill="#0b0814" opacity={0.35} />);
        continue;
      }
      if (art === 'tiles') {
        // Kenney Tiny Dungeon tiles (CC0)
        if (t === 'pit') { cells.push(<rect key={`${x},${y}`} x={px} y={py} width={CELL} height={CELL} fill="#050403" />); continue; }
        if (t === 'wall') {
          cells.push(<Tile key={`${x},${y}`} index={tt.wall} x={px} y={py} size={CELL} />);
          if (cage.has(`${x},${y}`)) cells.push(<rect key={`${x},${y},c`} x={px + 1} y={py + 1} width={CELL - 2} height={CELL - 2} fill="#7a4fd6" opacity={0.18} />);
          else cells.push(<rect key={`${x},${y},d`} x={px} y={py} width={CELL} height={CELL} fill="#000" opacity={0.25} />);
          continue;
        }
        cells.push(<Tile key={`${x},${y}`} index={tt.floor[Math.floor(h * tt.floor.length)]} x={px} y={py} size={CELL} />);
        if (t === 'stairs') cells.push(<Tile key={`${x},${y},s`} index={tt.stairs} x={px} y={py} size={CELL} />);
        if (t === 'difficult') cells.push(<Tile key={`${x},${y},r`} index={tt.rubble} x={px} y={py} size={CELL} />);
        continue;
      }
      if (t === 'wall') {
        cells.push(
          <g key={`${x},${y}`}>
            <rect x={px} y={py} width={CELL} height={CELL} fill={`hsl(30 ${8 + h * 6}% ${16 + h * 7}%)`} />
            <path d={`M${px} ${py + CELL / 2}H${px + CELL}M${px + (h > 0.5 ? CELL / 3 : (2 * CELL) / 3)} ${py}V${py + CELL / 2}M${px + (h > 0.5 ? (2 * CELL) / 3 : CELL / 3)} ${py + CELL / 2}V${py + CELL}`} stroke="#0d0a07" strokeWidth="1.2" opacity="0.6" />
            {cage.has(`${x},${y}`) && <rect x={px + 1} y={py + 1} width={CELL - 2} height={CELL - 2} fill="#7a4fd6" opacity={0.12} />}
          </g>,
        );
      } else {
        const base = sand ? `hsl(${36 + h * 6} ${42 + h * 10}% ${62 + h * 8}%)` : `hsl(30 ${6 + h * 5}% ${38 + h * 8}%)`;
        cells.push(<rect key={`${x},${y}`} x={px} y={py} width={CELL} height={CELL} fill={base} />);
        if (t === 'stairs') {
          for (let i = 1; i < 4; i++) cells.push(<line key={`${x},${y},s${i}`} x1={px + 3} x2={px + CELL - 3} y1={py + (i * CELL) / 4} y2={py + (i * CELL) / 4} stroke="#2a2118" strokeWidth="2" opacity="0.55" />);
        }
        if (t === 'difficult') cells.push(<circle key={`${x},${y},d`} cx={px + CELL / 2} cy={py + CELL / 2} r={4} fill="#6b5a3a" />);
        if (sand && h > 0.82) cells.push(<circle key={`${x},${y},p`} cx={px + 6 + h * 26} cy={py + 8 + (1 - h) * 24} r={1.4} fill="#8a6a3c" opacity="0.5" />);
      }
    }
  }
  const labels = [];
  for (let x = 0; x < a.width; x++) labels.push(<text key={`c${x}`} x={PAD + x * CELL + CELL / 2} y={PAD - 7} className="coord">{colLabel(a, x)}</text>);
  for (let y = 0; y < a.height; y++) labels.push(<text key={`r${y}`} x={PAD - 11} y={PAD + y * CELL + CELL / 2 + 4} className="coord">{rowLabel(a, y)}</text>);
  const fw = a.width * CELL, fh = a.height * CELL;
  return (
    <g>
      <defs>
        <linearGradient id="shade-down" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0b0814" stopOpacity="0.55" /><stop offset="1" stopColor="#0b0814" stopOpacity="0" /></linearGradient>
        <linearGradient id="shade-right" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#0b0814" stopOpacity="0.4" /><stop offset="1" stopColor="#0b0814" stopOpacity="0" /></linearGradient>
        <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stopColor="#0b0814" stopOpacity="0" /><stop offset="1" stopColor="#0b0814" stopOpacity="0.5" /></radialGradient>
        <radialGradient id="sun" cx="0.3" cy="0.2" r="0.9"><stop offset="0" stopColor="#ffcf7a" stopOpacity="0.18" /><stop offset="1" stopColor="#ffcf7a" stopOpacity="0" /></radialGradient>
        <pattern id="threatHatch" patternUnits="userSpaceOnUse" width={10} height={10} patternTransform="rotate(45)"><rect width={3} height={10} fill="#e0483a" opacity={0.5} /></pattern>
      </defs>
      {cells}
      {shadows}
      {/* mood (Sea of Stars direction): warm light from the top left and a dark vignette at the edges */}
      {art === 'arena' && <rect x={PAD} y={PAD} width={fw} height={fh} fill="url(#sun)" opacity={sand ? 1 : 0.6} pointerEvents="none" />}
      {art === 'arena' && <rect x={PAD} y={PAD} width={fw} height={fh} fill="url(#vignette)" pointerEvents="none" />}
      {labels}
    </g>
  );
}, (a, b) => a.arenaId === b.arenaId && a.art === b.art);

/**
 * Size of the map in CSS px so that it fills its box (keeping the aspect). A square is CELL view units; on a big screen
 * the square snaps to whole multiples of the 32 px art (64, 96 ...) or halves (48) so pixels stay crisp. On a narrow
 * screen a square never gets smaller than MIN_CELL px: the box scrolls instead.
 */
const MIN_CELL = 26;
/** Full-screen battle: pixels kept free above the arena for the turn order (and the prompt under it on phones). */
const hudTop = () => (window.innerWidth <= 760 ? 130 : 56);
function useFit(vbW: number, vbH: number, fill = false) {
  const box = useRef<HTMLDivElement>(null);
  const [fitInfo, setFit] = useState<{ cell: number; cw: number; ch: number; tall: boolean } | null>(null);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const tall = window.matchMedia('(min-width: 1100px)'); // the one-screen layout gives the box a fixed height
    const fit = () => {
      const cw = el.clientWidth, ch = tall.matches ? el.clientHeight : Math.round(window.innerHeight * 0.72);
      if (cw < 10 || ch < 10) return;
      if (fill) {
        // full-screen battle: the whole arena as big as the screen allows (whole pixels a square, so every tile is the same size)
        const c = Math.max(8, Math.floor(CELL * Math.min(cw / vbW, (el.clientHeight - hudTop()) / vbH)));
        const next = { cell: c, cw, ch: el.clientHeight, tall: true };
        setFit((o) => (o && o.cell === next.cell && o.cw === next.cw && o.ch === next.ch && o.tall ? o : next));
        return;
      }
      let cell = CELL * Math.min(cw / vbW, ch / vbH);
      if (!tall.matches && cell < MIN_CELL) cell = MIN_CELL;
      // P3: whole multiples of the 32 px art only, so every art pixel is a whole number of screen pixels; the 1.5x step
      // stays only for narrow screens (phones), where dropping to 1x would waste too much room
      const k = cell / 32;
      if (k >= 2) cell = 32 * Math.floor(k); else if (k >= 1) cell = tall.matches ? 32 : 32 * (Math.floor(k * 2) / 2);
      const next = { cell, cw, ch, tall: tall.matches };
      setFit((o) => (o && o.cell === next.cell && o.cw === next.cw && o.ch === next.ch && o.tall === next.tall ? o : next));
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, [vbW, vbH, fill]);
  return { box, fit: fitInfo };
}


/** P1: a fighter's LPC figure, built from race, class, armour, shield and the weapon in hand when `own` (falls back to the
 *  class sheet while it is drawn or when the race/class is not in the first subset). Small races stand smaller. */
// Small folk are drawn proportionately smaller (user, 2026-12-23): about 70% of a Medium figure (a halfling or gnome
// stands half to two-thirds as tall as a human), tiny about half. Not whole-pixel scaling; the user chose proportion.
const FIGURE_SCALE: Partial<Record<string, number>> = { tiny: 0.6, small: 0.9, medium: 1.25, large: 2.5, huge: 3.75 };
/** P5: figure sizes the LPC figures are drawn at (1 = a Medium square, 2 = a Large 2x2 space). */
const LPC_MAX_FOOTPRINT = 2;

/** B2: a hit: a white star of pixels on the figure; a critical hit is bigger, gold, with a ring. */
function HitSpark({ x, y, crit }: { x: number; y: number; crit: boolean }) {
  const n = crit ? 12 : 8, len = crit ? 24 : 16, col = crit ? '#ffd34d' : '#ffffff';
  return (
    <g className={`hit-spark${crit ? ' crit' : ''}`} pointerEvents="none">
      {crit && <circle className="hit-ring" cx={x} cy={y} r={18} fill="none" stroke="#ffd34d" strokeWidth={3} />}
      <circle className="hit-core" cx={x} cy={y} r={crit ? 9 : 6} fill={col} />
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + 0.3;
        return <rect key={i} className="hit-ray" x={x - 2} y={y - 2} width={4} height={4} fill={i % 2 ? col : '#ffffff'} style={{ ['--dx' as string]: `${Math.cos(a) * len}px`, ['--dy' as string]: `${Math.sin(a) * len}px` }} />;
      })}
    </g>
  );
}
/** B2: a miss: two quick white curves past the figure, like a blade cutting air. */
function MissWhiff({ x, y }: { x: number; y: number }) {
  return (
    <g className="miss-whiff" pointerEvents="none" fill="none" stroke="#e6f4ff" strokeWidth={1.5} strokeLinecap="round">
      <path d={`M ${x - 14} ${y - 10} q 10 4 18 -2`} pathLength={1} />
      <path d={`M ${x - 12} ${y - 3} q 10 4 18 -2`} pathLength={1} style={{ animationDelay: '60ms' }} />
    </g>
  );
}

function FighterFigure({ c, fig, own, down, look, cx, footY, cueNow, hitKey, st, fx = 'full', wait, cheer }: { wait?: number; cheer?: boolean; c: Combatant; fig: LpcFigure; own: boolean; down: boolean; look?: Pos; cx: number; footY: number; cueNow?: Cue; hitKey?: number; st: BattleState; fx?: FxMode }) {
  const sh = c.sheet;
  const weaponId = c.sb.weapons.find((w) => w.key === c.wielded)?.weaponId;
  const mine = useLpcFigure(own && sh && !c.monster ? figureInputFor(sh, weaponId) : null);
  // scale by the size the fighter is now (P5): Enlarge Person draws the same figure 2x on its 2x2 space, Reduce Person
  // draws it small; at 32 px squares Medium is 1:1 and Large 2:1 art pixels
  const s = FIGURE_SCALE[c.sb.size] ?? (mine?.small ? 0.9 : 1.25);
  // P2: the attack animation for the latest cue: a cast, or the weapon's own swing / thrust / shot
  const own_ = mine?.attack ?? 'slash';
  const kind: AttackAnim | undefined = !cueNow || cueNow.kind === 'item' ? undefined : cueNow.kind === 'cast' ? 'spellcast' : cueNow.kind === 'melee' ? (own_ === 'shoot' ? 'slash' : own_) : own_ === 'slash' ? 'thrust' : own_;
  const act: FigureAct | undefined = cueNow && kind ? { key: cueNow.id, kind, at: cueNow.target ? st.combatants[cueNow.target]?.pos : undefined } : undefined;
  const token = <LpcToken fig={fig} href={mine?.href} pos={c.pos} team={c.team} down={down} look={look} x={cx - 32 * s} y={footY - 60 * s} scale={s} act={act} hitKey={hitKey} fx={fx} wait={wait} cheer={cheer} />;
  // B5: a magic weapon glows: a soft rim of its colour round the figure and motes drifting up at the weapon side
  const glow = fx === 'off' || down ? undefined : weaponGlow(c);
  if (!glow) return token;
  const side = c.team === 'B' ? -1 : 1, motes = Math.min(5, 1 + glow.level);
  return (
    <g className={`weapon-glow wg-${glow.source}`} style={{ ['--wg' as string]: glow.colour }}>
      <g style={{ filter: `drop-shadow(0 0 1px ${glow.colour}) drop-shadow(0 0 ${2 + glow.level}px ${glow.colour})` }}>{token}</g>
      {fx === 'full' && Array.from({ length: motes }, (_, i) => (
        <rect key={i} className="wg-mote" x={cx + side * (10 + (i % 3) * 5) * s - 1} y={footY - (22 + (i * 7) % 18) * s} width={3} height={3} fill={glow.colour} style={{ animationDelay: `${(i * 0.37).toFixed(2)}s` }} />
      ))}
    </g>
  );
}

export function MapView({ st, overlay, selectedId, onSquare, onToken, onHover, onBack, actorMenu, flash, labels = true, art = 'arena', figures = 'lpc', nums, aimTags, caption, sides, statusPlates = true, actorMenuCols = 1, hover, fx = 'full', banner = null, fill = false }: {
  /** The full-screen battle layout: the arena fills its box and its surroundings are drawn out to the edges. */
  fill?: boolean;
  st: BattleState; overlay: Overlay; selectedId?: string;
  onSquare: (p: Pos) => void; onToken: (id: string) => void; onHover: (p: Pos | null) => void;
  /** Right-click on the map: go back one step (like Esc). Returns false when there was nothing to go back from (the browser menu then shows). */
  onBack?: () => boolean;
  /** D8 phase 4: a small command menu drawn beside the acting figure (FFT-style); kept the same size at every zoom. */
  actorMenu?: ReactNode;
  /** Results of the latest step, floated over the tokens. */
  flash?: PopView[];
  /** B6.1: the latest spell or special action, for the banner over the map. */
  banner?: AbilityBanner | null;
  /** B1: battle effects (projectiles, spells, items): full, reduced or off. */
  fx?: FxMode;
  /** B4: status words over the figures (off: the older emoji icons). */
  statusPlates?: boolean;
  /** P4: the square under the pointer: a tall figure standing just below it fades so the square shows. */
  hover?: Pos | null;
  /** B1: how many cascading windows the actor menu has open (each about 168 px wide). */
  actorMenuCols?: number;
  /** Pixel sprites, name tags and status icons. */
  labels?: boolean;
  /** New arena tileset, Kenney pixel tiles, or the simple drawn map. */
  art?: MapArt;
  /** Figures on the arena tileset: LPC figures (one per class that has a sheet) or the Kenney tokens. */
  figures?: 'lpc' | 'lpcClass' | 'kenney';
  /** Turn numbers (1 = acting now), drawn on each figure's corner. */
  nums?: Record<string, number>;
  /** Odds shown over each figure that can be aimed at (e.g. "45%"). */
  aimTags?: Record<string, string>;
  /** The action name that floats over the figure that just acted. */
  caption?: { id: string; text: string; key: number } | null;
  /** Sides view: tint each visible figure's square blue (your side) or red, and tag it You / Ally / Foe. `me` is the viewing figure. */
  sides?: { me: string } | null;
}) {
  const a = arenaOf(st);
  const W = PAD * 2 + a.width * CELL, H = PAD * 2 + a.height * CELL;
  const toPos = (e: React.MouseEvent<SVGSVGElement>): Pos | null => {
    const svg = e.currentTarget;
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const m = svg.getScreenCTM(); if (!m) return null;
    const p = pt.matrixTransform(m.inverse());
    const x = Math.floor((p.x - PAD) / CELL), y = Math.floor((p.y - PAD) / CELL);
    return x >= 0 && y >= 0 && x < a.width && y < a.height ? { x, y } : null;
  };
  const actor = st.turn.actorId;
  const pal = overlay.cb ? PAL.cb : PAL.tactics;
  const lpcOn = art === 'arena' && (figures === 'lpc' || figures === 'lpcClass') && labels;
  const [tick, setTick] = useState(0); // B4: cycles the status words
  // B6.3: a crit or a heavy hit jolts the map (a shake on Full, a white flash on Full and Reduced)
  const [jolt, setJolt] = useState<{ key: number; kind: 'crit' | 'heavy' } | null>(null);
  const lastJolt = useRef(0);
  useEffect(() => {
    const fresh = (flash ?? []).filter((p) => p.id > lastJolt.current);
    if (!fresh.length || fx === 'off') return;
    lastJolt.current = Math.max(...fresh.map((p) => p.id));
    const kind = joltFor(fresh, st);
    if (!kind) return;
    setJolt({ key: lastJolt.current, kind });
    const t = setTimeout(() => setJolt(null), 450);
    return () => clearTimeout(t);
  }, [flash]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const id = setInterval(() => setTick((n) => n + 1), 1300); return () => clearInterval(id); }, []);
  const EXTRA = lpcOn ? 20 : 0; // room above the top row for the taller LPC figures
  const { box, fit } = useFit(W, H + EXTRA, fill);
  const levels = fit ? zoomLevels(fit.cell, fit.cw, fit.ch) : [CELL];
  const [zoomIdx, setZoomIdx] = useState<number | null>(null); // null = not chosen yet
  useEffect(() => { setZoomIdx(null); }, [a.id]);
  const zi = Math.min(zoomIdx ?? (fit ? startZoom(levels, fit.cw) : 0), levels.length - 1);
  const cellPx = fit ? levels[zi] : CELL;
  const scale = cellPx / CELL;
  // full-screen battle: the drawing reaches the edges of its box; the arena sits in the middle of its surroundings
  const edgeX = fill && fit ? Math.max(0, (fit.cw / scale - W) / 2) : 0;
  // above the arena there is always room for the turn order, so it never hides a figure in the top rows
  const spareY = fill && fit ? fit.ch / scale - H - EXTRA : 0, edgeY = fill && fit ? Math.max(hudTop() / scale, spareY / 2) : 0, edgeB = Math.max(0, spareY - edgeY);
  const size = fit ? { w: Math.floor((W + 2 * edgeX) * scale), h: Math.floor((H + EXTRA + edgeY + edgeB) * scale) } : null;
  const zoomed = zi > 0;
  const anchor = useRef<{ fx: number; fy: number; ox: number; oy: number } | null>(null);
  const drag = useRef<{ x: number; y: number; sl: number; st: number; moved: boolean; id: number } | null>(null);
  const dragged = useRef(false);
  const setZoom = (i: number, at?: { clientX: number; clientY: number }) => {
    const el = box.current; const n = Math.max(0, Math.min(levels.length - 1, i));
    if (!el || n === zi) return;
    const r = el.getBoundingClientRect();
    const ox = at ? at.clientX - r.left : el.clientWidth / 2, oy = at ? at.clientY - r.top : el.clientHeight / 2;
    const svg = el.querySelector('svg'); const sr = svg?.getBoundingClientRect();
    if (sr && sr.width > 0) anchor.current = { fx: (r.left + ox - sr.left) / sr.width, fy: (r.top + oy - sr.top) / sr.height, ox, oy };
    setZoomIdx(n);
  };
  // keep the point under the cursor (or the centre) still while zooming
  useLayoutEffect(() => {
    const el = box.current, an = anchor.current; anchor.current = null;
    if (!el || !an || !size) return;
    const svg = el.querySelector('svg'); if (!svg) return;
    const offX = svg.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
    const offY = svg.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
    el.scrollLeft = offX + an.fx * size.w - an.ox;
    el.scrollTop = offY + an.fy * size.h - an.oy;
  }, [cellPx]); // eslint-disable-line react-hooks/exhaustive-deps
  // mouse wheel zooms (only on the one-screen layout, where the page itself never scrolls)
  const zoomRef = useRef({ zi, setZoom, tall: false });
  zoomRef.current = { zi, setZoom, tall: !!fit?.tall };
  useEffect(() => {
    const el = box.current; if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const z = zoomRef.current;
      if (!z.tall && !e.ctrlKey) return;
      e.preventDefault();
      z.setZoom(z.zi + (e.deltaY < 0 ? 1 : -1), e);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [box]);
  // + / - / 0 keys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) || e.ctrlKey || e.metaKey || e.altKey) return;
      const z = zoomRef.current;
      if (e.key === '+' || e.key === '=') z.setZoom(z.zi + 1);
      else if (e.key === '-' || e.key === '_') z.setZoom(z.zi - 1);
      else if (e.key === '0') z.setZoom(0);
      else if (e.key === ' ' && !(t && t.tagName === 'BUTTON')) setRecenter((n) => n + 1); // Space = back to you: the camera follows
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // camera: keep the figure that acts (or the one you are looking at) in view
  const focusId = selectedId ?? st.turn.actorId;
  const focus = focusId ? st.combatants[focusId] : undefined;
  const glideId = useRef(0);
  /** Scroll the camera to (x, y) over ms milliseconds (our own glide: smooth scrollTo is not reliable everywhere). */
  const glide = (el: HTMLDivElement, x: number, y: number, ms: number) => {
    const id = ++glideId.current;
    const tx = Math.max(0, Math.min(x, el.scrollWidth - el.clientWidth)), ty = Math.max(0, Math.min(y, el.scrollHeight - el.clientHeight));
    const x0 = el.scrollLeft, y0 = el.scrollTop, t0 = performance.now();
    if (ms <= 0) { el.scrollLeft = tx; el.scrollTop = ty; return; }
    const step = () => {
      if (id !== glideId.current) return; // a newer glide or a drag took over
      const k = Math.min(1, (performance.now() - t0) / ms), e = 1 - (1 - k) ** 3;
      el.scrollLeft = x0 + (tx - x0) * e; el.scrollTop = y0 + (ty - y0) * e;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const lastFocus = useRef<string | undefined>(undefined);
  const [recenter, setRecenter] = useState(0);
  const lastRecenter = useRef(0);
  useEffect(() => {
    const el = box.current;
    if (!el || !zoomed || !focus || !size) { lastFocus.current = focus?.id; return; }
    const n = footprint(focus.sb.size);
    const svg = el.querySelector('svg'); if (!svg) return;
    const offX = svg.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
    const offY = svg.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
    const fx = offX + (edgeX + PAD + (focus.pos.x + n / 2) * CELL) * scale, fy = offY + (edgeY + EXTRA + PAD + (focus.pos.y + n / 2) * CELL) * scale;
    const vx = fx - el.scrollLeft, vy = fy - el.scrollTop, mx = el.clientWidth * 0.2, my = el.clientHeight * 0.2;
    const changed = lastFocus.current !== focus.id || lastRecenter.current !== recenter; lastFocus.current = focus.id; lastRecenter.current = recenter;
    if (!changed && vx > mx && vx < el.clientWidth - mx && vy > my && vy < el.clientHeight - my) return;
    glide(el, fx - el.clientWidth / 2, fy - el.clientHeight / 2, changed ? 260 : 0);
  }, [focus?.id, focus?.pos.x, focus?.pos.y, cellPx, zoomed, recenter]); // eslint-disable-line react-hooks/exhaustive-deps
  // keyboard / gamepad cursor: keep it in view when zoomed in
  useEffect(() => {
    const el = box.current, p = overlay.kbCursor;
    if (!el || !zoomed || !p || !size) return;
    const svg = el.querySelector('svg'); if (!svg) return;
    const offX = svg.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
    const offY = svg.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
    const fx = offX + (edgeX + PAD + (p.x + 0.5) * CELL) * scale, fy = offY + (edgeY + EXTRA + PAD + (p.y + 0.5) * CELL) * scale;
    const vx = fx - el.scrollLeft, vy = fy - el.scrollTop, mx = el.clientWidth * 0.15, my = el.clientHeight * 0.15;
    if (vx > mx && vx < el.clientWidth - mx && vy > my && vy < el.clientHeight - my) return;
    glide(el, fx - el.clientWidth / 2, fy - el.clientHeight / 2, 120);
  }, [overlay.kbCursor?.x, overlay.kbCursor?.y, zoomed, cellPx]); // eslint-disable-line react-hooks/exhaustive-deps
  // P2: each figure's latest attack cue (a cast in the same burst wins: touch spells also roll an attack) and latest hit
  const cueNow: Record<string, Cue> = {};
  for (const q of st.cues ?? []) { const prev = cueNow[q.by]; cueNow[q.by] = prev && prev.kind === 'cast' && q.id - prev.id <= 2 ? { ...prev, id: q.id } : q; }
  // P4: LPC figures are taller than their square and cover the square above (behind) them. A figure fades when that
  // square is pointed at or holds the actor, the aimed foe, a target or the selected figure; a figure standing behind
  // another tall figure gets an outline in its team colour so it is never lost.
  const tall = (c: Combatant) => lpcOn && footprint(c.sb.size) <= LPC_MAX_FOOTPRINT && !!lpcFigureFor(c.sheet?.classId, c.monster?.id);
  const occupant = new Map<string, Combatant>();
  for (const c of Object.values(st.combatants)) { const n = footprint(c.sb.size); for (let dx = 0; dx < n; dx++) for (let dy = 0; dy < n; dy++) occupant.set(`${c.pos.x + dx},${c.pos.y + dy}`, c); }
  const seeThrough = new Set<string>(), behind = new Set<string>();
  for (const c of Object.values(st.combatants)) {
    if (st.over || !tall(c) || isDead(c)) continue; // after the bout nothing is aimed at: no see-through winner
    for (let dx = 0; dx < footprint(c.sb.size); dx++) {
      const o = occupant.get(`${c.pos.x + dx},${c.pos.y - 1}`);
      const hovered = hover && hover.x === c.pos.x + dx && hover.y === c.pos.y - 1;
      const key = o && o.id !== c.id && (o.id === actor || o.id === overlay.aimed || o.id === selectedId || overlay.targets?.has(o.id));
      if (hovered || key) seeThrough.add(c.id);
      if (o && o.id !== c.id && tall(o) && !(o.controller !== 'human' && hasFlag(o.effects, 'invisible'))) behind.add(o.id);
    }
  }
  // B1: effects are drawn at a creature's centre (its whole footprint); hidden foes give nothing away
  const fxPosOf = (id: string): Pos | undefined => { const c = st.combatants[id]; if (!c || (c.controller !== 'human' && hasFlag(c.effects, 'invisible'))) return undefined; const n = footprint(c.sb.size); return { x: c.pos.x + (n - 1) / 2, y: c.pos.y + (n - 1) / 2 }; };
  const fxGeom = { at: (p: Pos) => ({ x: PAD + (p.x + 0.5) * CELL, y: PAD + (p.y + 0.5) * CELL }), cell: CELL };
  const hitKeys: Record<string, number> = {};
  for (const p of flash ?? []) if (p.tone === 'dmg' || p.tone === 'crit' || p.tone === 'hits') hitKeys[p.target] = Math.max(hitKeys[p.target] ?? 0, p.id);
  // figures glide to their new square instead of jumping there; an attack after a move waits for the figure to arrive
  const walk = useRef<Record<string, { x: number; y: number; from: Pos; key: number; until: number; ms: number }>>({});
  for (const c of Object.values(st.combatants)) {
    const w = walk.current[c.id];
    if (w && w.x === c.pos.x && w.y === c.pos.y) continue;
    const d = w ? Math.max(Math.abs(w.x - c.pos.x), Math.abs(w.y - c.pos.y)) : 0;
    const ms = w && fx === 'full' ? animMs(walkMs(d)) : 0;
    walk.current[c.id] = { x: c.pos.x, y: c.pos.y, from: w ? { x: w.x, y: w.y } : c.pos, key: (w?.key ?? 0) + 1, until: Date.now() + ms, ms };
  }
  const waitOf = (id?: string) => Math.max(0, (id ? walk.current[id]?.until ?? 0 : 0) - Date.now());
  // when each result shows: once the blow lands (fixed when it first appears, so a redraw never restarts it)
  const popAt = useRef<Record<number, number>>({});
  for (const p of flash ?? []) popAt.current[p.id] ??= p.by && p.by !== p.target ? waitOf(p.by) + animMs(IMPACT) : 0;
  const looks: Record<string, Pos> = {};
  for (const p of flash ?? []) { const t = st.combatants[p.target]; if (p.by && p.by !== p.target && t) looks[p.by] = t.pos; }

  return (
    <div className={`map-view${fx !== 'off' ? ' fx-on' : ''}`}>
    <BattleBanners st={st} banner={banner} fx={fx} />
    {jolt && <div key={jolt.key} className={`map-jolt-flash jolt-${jolt.kind}`} aria-hidden />}
    <div className="map-zoom" role="group" aria-label="Map zoom and scale">
        <span className="map-scale small" title="Grid scale">1 square = 5 ft</span>
        {levels.length > 1 && <>
        <button type="button" className="ghost small" onClick={() => setZoom(zi - 1)} disabled={zi === 0} title="Zoom out (−, or the mouse wheel)" aria-label="Zoom out">−</button>
        <button type="button" className="ghost small" onClick={() => setZoom(0)} disabled={zi === 0} title="Show the whole arena (0)">Fit</button>
        <button type="button" className="ghost small" onClick={() => setZoom(zi + 1)} disabled={zi === levels.length - 1} title="Zoom in (+, or the mouse wheel). Drag the map to look around." aria-label="Zoom in">+</button>
        </>}
    </div>
    <div className={`map-fit${zoomed ? ' zoomed' : ''}${jolt && fx === 'full' ? ` jolt-shake jolt-${jolt.kind}` : ''}`} ref={box}
      onPointerDown={(e) => { if (!zoomed || e.button !== 0) return; const el = box.current!; glideId.current++; drag.current = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop, moved: false, id: e.pointerId }; dragged.current = false; }}
      onPointerMove={(e) => {
        const d = drag.current; if (!d) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 6) return;
        if (!d.moved) { d.moved = true; box.current!.setPointerCapture(d.id); }
        box.current!.scrollLeft = d.sl - dx; box.current!.scrollTop = d.st - dy;
      }}
      onPointerUp={() => { if (drag.current?.moved) dragged.current = true; drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onClickCapture={(e) => { if (dragged.current) { dragged.current = false; e.stopPropagation(); } }}>
    <svg className={`map${overlay.cb ? ' cb' : ''}`} style={size ? { width: size.w, height: size.h } : undefined} viewBox={`${-edgeX} ${-EXTRA - edgeY} ${W + 2 * edgeX} ${H + EXTRA + edgeY + edgeB}`} role="img" aria-label={`${a.name} battle map`}
      onMouseMove={(e) => onHover(toPos(e))} onMouseLeave={() => onHover(null)}
      onClick={(e) => { const p = toPos(e); if (p) onSquare(p); }}
      onContextMenu={(e) => { if (onBack?.()) e.preventDefault(); }}>
      <rect x={-edgeX} y={-EXTRA - edgeY} width={W + 2 * edgeX} height={H + EXTRA + edgeY + edgeB} fill="#120e0a" />
      {fill && art === 'arena' && <Surround arenaId={a.id} sand={a.style === 'sand'} x={-edgeX} y={-EXTRA - edgeY} w={W + 2 * edgeX} h={H + EXTRA + edgeY + edgeB} aw={a.width * CELL} ah={a.height * CELL} />}
      <Terrain arenaId={a.id} st={st} art={art} />
      {/* grid */}
      <g opacity={art === 'arena' ? 0.09 : 0.22}>
        {Array.from({ length: a.width + 1 }, (_, i) => <line key={`gx${i}`} x1={PAD + i * CELL} x2={PAD + i * CELL} y1={PAD} y2={PAD + a.height * CELL} stroke={art === 'arena' ? '#14121f' : '#000'} strokeWidth={art === 'arena' ? 0.6 : 1} />)}
        {Array.from({ length: a.height + 1 }, (_, i) => <line key={`gy${i}`} y1={PAD + i * CELL} y2={PAD + i * CELL} x1={PAD} x2={PAD + a.width * CELL} stroke={art === 'arena' ? '#14121f' : '#000'} strokeWidth={art === 'arena' ? 0.6 : 1} />)}
      </g>
      {/* lingering spell areas */}
      {(st.zones ?? []).map((z) => (
        <g key={z.id} pointerEvents="none">
          {z.squares.map((k) => {
            const [x, y] = k.split(',').map(Number);
            return (
              <g key={k}>
                <rect x={PAD + x * CELL} y={PAD + y * CELL} width={CELL} height={CELL} fill={ZONE_STYLE[z.kind].fill} />
                {z.kind === 'web' && <path d={`M${PAD + x * CELL} ${PAD + y * CELL}L${PAD + (x + 1) * CELL} ${PAD + (y + 1) * CELL}M${PAD + (x + 1) * CELL} ${PAD + y * CELL}L${PAD + x * CELL} ${PAD + (y + 1) * CELL}`} stroke="#eee" strokeWidth={0.8} opacity={0.6} />}
              </g>
            );
          })}
          {(() => { const [x, y] = z.squares[0].split(',').map(Number); return <text x={PAD + x * CELL + 3} y={PAD + y * CELL + 11} className="zone-label">{ZONE_STYLE[z.kind].label} {z.rounds}r</text>; })()}
        </g>
      ))}
      {/* overlays */}
      {overlay.farBand && [...overlay.farBand].map((k) => {
        const [x, y] = k.split(',').map(Number);
        return <rect key={`fb${k}`} pointerEvents="none" x={PAD + x * CELL + 3} y={PAD + y * CELL + 3} width={CELL - 6} height={CELL - 6} rx={4} fill={pal.move} fillOpacity={0.12} stroke={pal.moveEdge} strokeOpacity={0.35} strokeDasharray="3 3" />;
      })}
      {overlay.reach && [...coveredSquares(overlay.reach, overlay.moverSize ?? 1)].map(([k, r]) => {
        const [x, y] = k.split(',').map(Number);
        if ((overlay.moverSize ?? 1) <= 1 && x === st.combatants[actor]?.pos.x && y === st.combatants[actor]?.pos.y) return null;
        if (overlay.step && !overlay.classic) return (
          <g key={`r${k}`} pointerEvents="none" className="step-sq">
            <rect x={PAD + x * CELL + 3} y={PAD + y * CELL + 3} width={CELL - 6} height={CELL - 6} rx={6} fill="#5fe0c0" fillOpacity={0.28} stroke="#a8fff0" strokeWidth={2} strokeDasharray="5 3" />
            <text x={PAD + x * CELL + CELL / 2} y={PAD + y * CELL + CELL / 2 + 4} className="step-label">5 ft</text>
          </g>
        );
        return (
          <g key={`r${k}`} pointerEvents="none">
            <rect x={PAD + x * CELL + 2} y={PAD + y * CELL + 2} width={CELL - 4} height={CELL - 4} rx={4} {...(overlay.classic ? { fill: r.provokes ? '#d4882c' : '#4f9e6a', opacity: 0.33, stroke: r.provokes ? '#d4882c' : '#4f9e6a' } : { fill: pal.move, fillOpacity: 0.3, stroke: r.provokes ? pal.provoke : pal.moveEdge, strokeWidth: r.provokes ? (overlay.cb ? 3 : 2) : 1, strokeOpacity: 0.9 })} />
            {r.provokes > 0 && <text x={PAD + x * CELL + CELL - 9} y={PAD + y * CELL + 13} className="warn-glyph">!</text>}
          </g>
        );
      })}
      {overlay.range && [...overlay.range.far].map((k) => {
        const [x, y] = k.split(',').map(Number); const near = overlay.range!.near.has(k);
        return <rect key={`g${k}`} pointerEvents="none" x={PAD + x * CELL + 1} y={PAD + y * CELL + 1} width={CELL - 2} height={CELL - 2} fill={pal.range} opacity={near ? 0.22 : 0.09} />;
      })}
      {overlay.area?.map((p) => (
        <rect key={`a${p.x},${p.y}`} pointerEvents="none" x={PAD + p.x * CELL + 1} y={PAD + p.y * CELL + 1} width={CELL - 2} height={CELL - 2} fill="#ff8a2a" opacity={0.32} />
      ))}
      {/* P3: threatened squares are hatched over the move / range / spell tints, so both read (Classic keeps the old red tint) */}
      {overlay.threat && [...overlay.threat].map((k) => {
        const [x, y] = k.split(',').map(Number);
        return overlay.classic ? <rect key={`t${k}`} x={PAD + x * CELL} y={PAD + y * CELL} width={CELL} height={CELL} fill="#b8432f" opacity="0.22" pointerEvents="none" />
          : <rect key={`t${k}`} x={PAD + x * CELL} y={PAD + y * CELL} width={CELL} height={CELL} fill="url(#threatHatch)" pointerEvents="none" />;
      })}
      {overlay.path && overlay.path.length > 1 && (
        <polyline pointerEvents="none" points={overlay.path.map((p) => `${PAD + p.x * CELL + CELL / 2},${PAD + p.y * CELL + CELL / 2}`).join(' ')} fill="none" stroke="#f3e6c8" strokeWidth={3} strokeDasharray="6 5" opacity={0.9} />
      )}
      {overlay.kbCursor && <rect pointerEvents="none" x={PAD + overlay.kbCursor.x * CELL + 2} y={PAD + overlay.kbCursor.y * CELL + 2} width={CELL - 4} height={CELL - 4} fill="#ffffff" fillOpacity={0.12} stroke="#ffffff" strokeWidth={2} strokeDasharray="6 3" className="kb-cursor" />}
      {overlay.chargeEnds?.map((p) => <rect key={`ce${p.x},${p.y}`} pointerEvents="none" x={PAD + p.x * CELL + 3} y={PAD + p.y * CELL + 3} width={(overlay.moverSize ?? 1) * CELL - 6} height={(overlay.moverSize ?? 1) * CELL - 6} rx={3} fill={pal.aimed} fillOpacity={0.18} stroke={pal.aimed} strokeOpacity={0.7} strokeDasharray="4 3" />)}
      {overlay.cursor && !overlay.pending && <rect pointerEvents="none" x={PAD + overlay.cursor.x * CELL + 1} y={PAD + overlay.cursor.y * CELL + 1} width={(overlay.moverSize ?? 1) * CELL - 2} height={(overlay.moverSize ?? 1) * CELL - 2} fill="none" stroke={pal.aimed} strokeWidth={2.5} />}
      {overlay.pending && <rect pointerEvents="none" x={PAD + overlay.pending.x * CELL} y={PAD + overlay.pending.y * CELL} width={(overlay.moverSize ?? 1) * CELL} height={(overlay.moverSize ?? 1) * CELL} fill="none" stroke={overlay.classic ? '#f3e6c8' : pal.aimed} strokeWidth={3} />}

      {/* tokens, back rows first so a figure lower on the map is drawn in front (P4) */}
      {Object.values(st.combatants).sort((p, q) => (p.pos.y + footprint(p.sb.size)) - (q.pos.y + footprint(q.sb.size)) || p.pos.x - q.pos.x).map((c) => {
        const n = footprint(c.sb.size);
        const cx = PAD + (c.pos.x + n / 2) * CELL, cy = PAD + (c.pos.y + n / 2) * CELL;
        const r = c.sb.size === 'tiny' ? CELL / 3 : (n * CELL) / 2 - 4;
        const dormant = c.dormantUntilRound && st.round < c.dormantUntilRound;
        const ring = c.team === 'A' ? '#5b93d6' : c.team === 'B' ? '#d9573f' : '#d4a24c';
        const down = !isConscious(c);
        const lying = down || (has(c, 'prone') && !(st.over && st.over.winner === c.team)); // a tripped winner gets up to celebrate
        const isTarget = overlay.targets?.has(c.id);
        const isBlocked = !isTarget && overlay.blocked?.has(c.id);
        const tgtStroke = overlay.classic ? '#ff5a3c' : overlay.aimed === c.id ? pal.aimed : pal.target; // orange = aimed, yellow-green = can be targeted
        const hpPct = hpBarForViewer(st, c);
        const hidden = c.controller !== 'human' && hasFlag(c.effects, 'invisible'); // never give away a hidden foe
        const isActor = c.id === actor && !st.over;
        const proneBadge = has(c, 'prone') && !down;
        const viewer = sides ? st.combatants[sides.me] : undefined;
        const lpcFig = lpcOn && n <= LPC_MAX_FOOTPRINT ? lpcFigureFor(c.sheet?.classId, c.monster?.id) : null;
        const crit = lpcOn ? creatureFor(c.monster?.id) : null; // P5: creature art (lion, companions, familiars)
        const footY = PAD + (c.pos.y + n) * CELL - 4; // feet of an LPC figure
        const topY = lpcFig ? cy - r - 24 * n : cy - r; // above the head for label stacks
        const sideBox = viewer && !hidden && !down && !dormant ? { tag: sideTag(c, viewer) } : null;
        const held = statusPlates && c.effects.some((e) => e.flags?.helpless || e.flags?.noActions);
        return (
          <Glide key={c.id} walk={walk.current[c.id]}><g className={`token ${held ? 'held ' : ''}${isTarget ? `targetable${overlay.classic ? '' : overlay.aimed === c.id ? ' tgt-aimed' : ' tgt-tactics'}` : ''}`} opacity={dormant ? 0.45 : hasFlag(c.effects, 'invisible') ? 0.35 : isActor && overlay.reach && (overlay.moverSize ?? 1) > 1 ? 0.6 : lpcFig && seeThrough.has(c.id) ? 0.4 : 1}
            onClick={(e) => { e.stopPropagation(); onToken(c.id); }} style={{ cursor: 'pointer' }}>
            {sideBox && <rect x={PAD + c.pos.x * CELL} y={PAD + c.pos.y * CELL} width={n * CELL} height={n * CELL} fill={sideBox.tag === 'Foe' ? '#d9573f' : '#5b93d6'} opacity={0.3} pointerEvents="none" className="side-tint" />}
            {lpcFig || crit ? (<>
              {c.id === actor && !st.over && <ellipse cx={cx} cy={footY} rx={r + 3} ry={(r + 3) * 0.42} fill="none" stroke="#f3e6c8" strokeWidth={2.5} className="pulse" />}
              {isBlocked && <ellipse cx={cx} cy={footY} rx={r + 4} ry={(r + 4) * 0.42} fill="none" stroke="#8a90a3" strokeWidth={2} strokeDasharray="2 4" />}
              {isTarget && <ellipse cx={cx} cy={footY} rx={r + 4} ry={(r + 4) * 0.42} fill="none" stroke={tgtStroke} strokeWidth={overlay.cb && overlay.aimed === c.id ? 4.5 : 3} strokeDasharray={overlay.aimed === c.id && !overlay.classic ? undefined : '5 4'} />}
              {isTarget && !overlay.classic && <TargetCorners x={PAD + c.pos.x * CELL} y={lpcFig ? footY - 50 * n : PAD + c.pos.y * CELL} w={n * CELL} h={lpcFig ? 54 * n : n * CELL} aimed={overlay.aimed === c.id} colour={tgtStroke} />}
              {c.id === selectedId && <ellipse cx={cx} cy={footY} rx={r + 1} ry={(r + 1) * 0.42} fill="none" stroke="#fff" strokeWidth={1} />}
              {/* P3: an invisible figure you can see (your own side) is faded with a dashed outline */}
              {hasFlag(c.effects, 'invisible') && !hidden && <rect x={cx - CELL * 0.45 * n} y={footY - CELL * 1.55 * n} width={CELL * 0.9 * n} height={CELL * 1.7 * n} rx={10} fill="none" stroke="#e8f0ff" strokeWidth={2.5} strokeDasharray="4 4" />}
              <ellipse cx={cx} cy={footY} rx={r - 1} ry={(r - 1) * 0.4} fill="#14121f" fillOpacity={0.45} stroke={ring} strokeWidth={2} />
              {crit ? <g className={st.over && st.over.winner === c.team && !down ? 'victory-hop' : undefined}><CreatureToken kind={crit} pos={c.pos} team={c.team} n={n} down={lying} look={looks[c.id]} cx={cx} bottom={footY + 2} cell={CELL}
                act={cueNow[c.id] ? { key: cueNow[c.id].id, kind: 'slash', at: cueNow[c.id].target ? st.combatants[cueNow[c.id].target!]?.pos : undefined } : undefined} hitKey={hitKeys[c.id]} /></g>
              : <g style={lpcFig && behind.has(c.id) ? { filter: `drop-shadow(1px 0 0 ${ring}) drop-shadow(-1px 0 0 ${ring}) drop-shadow(0 -1px 0 ${ring})` } : undefined}><FighterFigure c={c} fig={lpcFig!} own={figures === 'lpc'} down={lying} look={looks[c.id]} cx={cx} footY={footY} cueNow={cueNow[c.id]} hitKey={hitKeys[c.id]} st={st} fx={fx} wait={waitOf(c.id)} cheer={!!st.over && st.over.winner === c.team && !down} /></g>}
              {/* the figure is taller than its square: an invisible box over head and body so a click there picks this figure, not the square above */}
              {lpcFig && <rect className="figure-hit" x={PAD + c.pos.x * CELL + 4} y={footY - 58 * n} width={n * CELL - 8} height={PAD + (c.pos.y + n) * CELL - (footY - 58 * n)} fill="transparent" pointerEvents="all"
                onMouseMove={(e) => { e.stopPropagation(); onHover(c.pos); }} />}
            </>) : (<>
            {c.id === actor && !st.over && <circle cx={cx} cy={cy} r={r + 5} fill="none" stroke="#f3e6c8" strokeWidth={2.5} className="pulse" />}
            {isBlocked && <circle cx={cx} cy={cy} r={r + 6} fill="none" stroke="#8a90a3" strokeWidth={2} strokeDasharray="2 4" />}
            {isTarget && <circle cx={cx} cy={cy} r={r + 6} fill="none" stroke={tgtStroke} strokeWidth={overlay.cb && overlay.aimed === c.id ? 4.5 : 3} strokeDasharray={overlay.aimed === c.id && !overlay.classic ? undefined : '5 4'} />}
            {isTarget && !overlay.classic && <TargetCorners x={PAD + c.pos.x * CELL} y={PAD + c.pos.y * CELL} w={n * CELL} h={n * CELL} aimed={overlay.aimed === c.id} colour={tgtStroke} />}
            {c.id === selectedId && <circle cx={cx} cy={cy} r={r + 2} fill="none" stroke="#fff" strokeWidth={1} />}
            <circle cx={cx} cy={cy} r={r} fill={labels ? `hsl(${c.sb.portrait.hue} 25% ${down ? 10 : 16}%)` : `hsl(${c.sb.portrait.hue} 45% ${down ? 18 : 32}%)`} stroke={ring} strokeWidth={4} transform={has(c, 'prone') ? `rotate(90 ${cx} ${cy})` : undefined} />
            {lpcFig ? null : labels && art !== 'drawn' ? (
              <Tile index={charTile(c.sheet?.classId, c.monster?.id, c.sb.portrait.hue)} x={cx - r * 0.82} y={cy - r * 0.86} size={r * 1.64} flip={c.team === 'B'} opacity={down ? 0.5 : 1} />
            ) : labels ? (
              <PixelSprite kind={spriteFor(c.sheet?.classId, c.monster?.id)} hue={c.sb.portrait.hue} team={c.team} x={cx - r * 0.78} y={cy - r * 0.8} size={r * 1.56} flip={c.team === 'B'} down={down || has(c, 'prone')} />
            ) : (
              <text x={cx} y={cy + (c.sb.portrait.glyph.length > 2 ? 6 : 5)} className="token-label" fontSize={c.sb.portrait.glyph.length <= 2 ? r : 13}>
                {c.sb.portrait.glyph.length <= 2 ? c.sb.portrait.glyph : c.sb.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}
              </text>
            )}
            </>)}
            {!statusPlates && labels && statusIcons(c).length > 0 && <text x={cx + r - 2} y={lpcFig ? topY + 6 : cy - r + 4} className="status-icons">{statusIcons(c).slice(0, 3).join('')}</text>}
            {!statusPlates && proneBadge && <text x={cx} y={topY - 3} className="badge">PRONE</text>}
            {!hidden && caption?.id === c.id && (
              <text key={caption.key} x={cx} y={topY - 24 - (proneBadge ? 10 : 0)} className="map-caption" pointerEvents="none">{caption.text}</text>
            )}
            {!hidden && isActor && <text x={cx} y={topY - (proneBadge ? 16 : 6)} className="turn-mark" pointerEvents="none">▼</text>}
            {down && <text x={cx} y={lpcFig ? footY - 8 : cy + 6} className="down-x">{isDead(c) ? '☠' : '✕'}</text>}
            <rect x={cx - r} y={cy + r + 2} width={2 * r} height={5} fill="#000" opacity={0.6} rx={2} />
            {!overlay.classic && !hidden && <rect x={cx - r - 1} y={cy + r + 1} width={2 * r + 2} height={7} fill="none" stroke={ring} strokeWidth={1.2} rx={2.5} pointerEvents="none" />/* D8 phase 5: team edge on the HP bar (blue you/allies, red foes) */}
            {fx !== 'off' ? <>
              {/* B2: the bar drains: the lost part shows as a pale strip that follows a moment later */}
              <rect className="hp-lag" x={cx - r} y={cy + r + 2} width={2 * r} height={5} fill="#f4e8b0" rx={2} style={{ transform: `scaleX(${hpPct})` }} />
              <rect className="hp-now" x={cx - r} y={cy + r + 2} width={2 * r} height={5} fill={hpPct > 0.5 ? '#5f9e4f' : hpPct > 0.25 ? '#d4a24c' : '#b8432f'} rx={2} style={{ transform: `scaleX(${hpPct})` }} />
            </> : <rect x={cx - r} y={cy + r + 2} width={2 * r * hpPct} height={5} fill={hpPct > 0.5 ? '#5f9e4f' : hpPct > 0.25 ? '#d4a24c' : '#b8432f'} rx={2} />}
            {/* B2: sleepers get drifting Zs (FFT_UI_NOTES §3) */}
            {fx !== 'off' && !hidden && c.effects.some((e) => e.id === 'asleep') && (
              <g className="zzz" pointerEvents="none">
                {['z', 'z', 'Z'].map((z, i) => <text key={i} x={cx + 6 + i * 5} y={topY - 4 - i * 6} className="zzz-z" style={{ animationDelay: `${i * 0.5}s` }}>{z}</text>)}
              </g>
            )}
            <title>{`${c.sb.name} — ${hpForViewer(st, c)}`}</title>
          </g></Glide>
        );
      })}
      {/* the odds over each foe, in a layer of their own so no figure covers them */}
      {aimTags && Object.values(st.combatants).map((c) => {
        const text = aimTags[c.id];
        if (!text || (c.controller !== 'human' && hasFlag(c.effects, 'invisible'))) return null;
        const n = footprint(c.sb.size), cx = PAD + (c.pos.x + n / 2) * CELL, cy = PAD + (c.pos.y + n / 2) * CELL;
        const r = c.sb.size === 'tiny' ? CELL / 3 : (n * CELL) / 2 - 4;
        const topY = lpcOn && n <= LPC_MAX_FOOTPRINT && lpcFigureFor(c.sheet?.classId, c.monster?.id) ? cy - r - 24 * n : cy - r;
        const w = text.length * 7 + 10, ty = topY - (c.id === actor && !st.over ? 26 : has(c, 'prone') && isConscious(c) ? 20 : 8);
        return (
          <g key={`aim${c.id}`} pointerEvents="none" className="aim-tag">
            <rect x={cx - w / 2} y={ty - 12} width={w} height={15} rx={5} fill="#1a130c" stroke="#d4a24c" strokeWidth={1} />
            <text x={cx} y={ty - 1}>{text}</text>
          </g>
        );
      })}
      {/* P3: flanking: a gold line from where you would stand, through the foe, to the ally across; "+2" over the foe */}
      {overlay.flank?.map((fl) => {
        const al = st.combatants[fl.ally], foe = st.combatants[fl.foe]; if (!al || !foe) return null;
        const m = st.combatants[actor], mn = m ? footprint(m.sb.size) : 1, an = footprint(al.sb.size), fn = footprint(foe.sb.size);
        const ax = PAD + (fl.at.x + mn / 2) * CELL, ay = PAD + (fl.at.y + mn / 2) * CELL, bx = PAD + (al.pos.x + an / 2) * CELL, by = PAD + (al.pos.y + an / 2) * CELL;
        const fx0 = PAD + (foe.pos.x + fn / 2) * CELL, fy0 = PAD + foe.pos.y * CELL;
        return (
          <g key={`fl${fl.foe}${fl.ally}`} pointerEvents="none" className="flank-line">
            <line x1={ax} y1={ay} x2={bx} y2={by} stroke="#1a1208" strokeWidth={5} opacity={0.5} />
            <line x1={ax} y1={ay} x2={bx} y2={by} stroke="#f8c848" strokeWidth={2.5} strokeDasharray="7 4" />
            <circle cx={ax} cy={ay} r={4} fill="#f8c848" /><circle cx={bx} cy={by} r={4} fill="#f8c848" />
            <text x={fx0} y={fy0 - (lpcOn ? 30 : 6)} className="flank-tag">FLANK +2</text>
          </g>
        );
      })}
      {/* P3: cover: a shield pip on the target's side that faces the shooter (grey = a wall, gold = a creature: soft cover) */}
      {overlay.cover?.map((cv) => {
        const t = st.combatants[cv.id]; if (!t) return null;
        const n = footprint(t.sb.size), cx0 = PAD + (t.pos.x + n / 2) * CELL, cy0 = PAD + (t.pos.y + n / 2) * CELL;
        const dx = cv.from.x - t.pos.x, dy = cv.from.y - t.pos.y, d = Math.hypot(dx, dy) || 1;
        const px = cx0 + (dx / d) * n * CELL * 0.5, py = cy0 + (dy / d) * n * CELL * 0.5;
        return (
          <g key={`cv${cv.id}`} pointerEvents="none" className="cover-pip" transform={`translate(${px},${py})`}>
            <title>{cv.soft ? 'Soft cover (+4 AC): a creature is in the way' : 'Cover (+4 AC): a wall is in the way'}</title>
            <path d="M-7,-8 L7,-8 L7,0 Q7,6 0,10 Q-7,6 -7,0 Z" fill={cv.soft ? '#e0b040' : '#b8bcc8'} stroke="#14121f" strokeWidth={2} />
            <path d="M0,-8 L0,10" stroke="#14121f" strokeWidth={1.2} opacity={0.6} />
          </g>
        );
      })}
      {overlay.threatLines && (overlay.cursor ?? overlay.kbCursor) && (() => {
        const to = (overlay.cursor ?? overlay.kbCursor)!;
        const tx = PAD + to.x * CELL + CELL / 2, ty = PAD + to.y * CELL + CELL / 2;
        return overlay.threatLines.map((l) => {
          const f = st.combatants[l.id]; if (!f || (f.controller !== 'human' && hasFlag(f.effects, 'invisible'))) return null;
          const n = footprint(f.sb.size), fx0 = PAD + (f.pos.x + n / 2) * CELL, fy0 = PAD + (f.pos.y + n / 2) * CELL;
          // a gentle arc (bulging upwards) so lines from two foes don't overlap
          const mx = (fx0 + tx) / 2, my = (fy0 + ty) / 2 - Math.max(18, Math.hypot(tx - fx0, ty - fy0) * 0.22);
          const col = l.kind === 'aoo' ? pal.provoke : '#f0b43c';
          return (
            <g key={`tl${l.id}`} pointerEvents="none" className={`threat-line ${l.kind}`}>
              <path d={`M${fx0},${fy0} Q${mx},${my} ${tx},${ty}`} fill="none" stroke="#000" strokeOpacity={0.5} strokeWidth={5} />
              <path d={`M${fx0},${fy0} Q${mx},${my} ${tx},${ty}`} fill="none" stroke={col} strokeWidth={2.5} strokeDasharray={l.kind === 'aoo' ? undefined : '7 5'} />
              <circle cx={fx0} cy={fy0} r={4} fill={col} />
              <circle cx={fx0} cy={fy0} r={(n * CELL) / 2 - 1} fill="none" stroke={col} strokeWidth={2.5} strokeDasharray={l.kind === 'aoo' ? undefined : '7 5'} />
            </g>
          );
        });
      })()}
      {/* name tags, side tags, DYING/STABLE and turn numbers sit in their own layer above every figure, so a neighbour's
          sprite never hides them; each has a dark plate and a name is cut to the width of its square */}
      {Object.values(st.combatants).map((c) => {
        const n = footprint(c.sb.size);
        const cx = PAD + (c.pos.x + n / 2) * CELL, cy = PAD + (c.pos.y + n / 2) * CELL;
        const r = c.sb.size === 'tiny' ? CELL / 3 : (n * CELL) / 2 - 4;
        const dormant = c.dormantUntilRound && st.round < c.dormantUntilRound;
        const down = !isConscious(c);
        const hidden = c.controller !== 'human' && hasFlag(c.effects, 'invisible');
        const viewer = sides ? st.combatants[sides.me] : undefined;
        const lpcFig = lpcOn && n <= LPC_MAX_FOOTPRINT ? lpcFigureFor(c.sheet?.classId, c.monster?.id) : null;
        const topY = lpcFig ? cy - r - 24 * n : cy - r;
        const ring = c.team === 'A' ? '#5b93d6' : c.team === 'B' ? '#d9573f' : '#d4a24c';
        const side = viewer && !hidden && !down && !dormant ? sideTag(c, viewer) : null;
        const maxCh = Math.max(4, Math.floor((n * CELL - 6) / 6.2));
        const first = c.sb.name.split(/\s+/)[0];
        const nm = first.length > maxCh ? `${first.slice(0, maxCh - 1)}…` : first;
        const plate = (len: number, y: number, w = 6.2) => { const pw = Math.min(n * CELL - 2, len * w + 6); return <rect x={cx - pw / 2} y={y - 9} width={pw} height={12} rx={3} fill="#120e0a" opacity={0.78} />; };
        const fall = !hidden && c.hp < 0 && !isDead(c) ? describeHp(c).toUpperCase() : '';
        return (
          <Glide key={`lab${c.id}`} walk={walk.current[c.id]}><g pointerEvents="none" opacity={dormant ? 0.45 : hasFlag(c.effects, 'invisible') ? 0.35 : 1}>
            {labels && <>{plate(nm.length, cy + r + 17)}<text x={cx} y={cy + r + 17} className="name-tag">{nm}</text></>}
            {side && <>{plate(side.length, cy + r + 28, 5.4)}<text x={cx} y={cy + r + 28} className="side-tag">{side}</text></>}
            {statusPlates && !hidden && !dormant && (() => {
              // B4: one status word above the head (over the turn number), cycling through them, coloured by kind;
              // drawn in this layer so a neighbour's sprite never covers it
              const words = statusWords(c); const p = plateText(words, tick);
              if (!p) return null;
              const pw = p.text.length * 6.6 + 8;
              return (
                <g pointerEvents="auto">
                  <title>{words.map((w) => `${w.word}${w.rounds !== undefined ? ` (${w.rounds} rd)` : ''}: ${w.what}`).join('\n')}</title>
                  <rect x={cx - pw / 2} y={topY - 19} width={pw} height={13} rx={3} fill="#120e0a" opacity={0.8} />
                  <text x={cx} y={topY - 9} className={`status-plate plate-${p.tone}`}>{p.text}</text>
                </g>
              );
            })()}
            {statusPlates && labels && !hidden && !dormant && !down && (() => {
              // B6.5: what is helping, as small spell icons down the right shoulder (the words show what is wrong)
              const b = buffIcons(c); if (!b.icons.length) return null;
              const s = 10, x0 = cx + r - s + 3, y0 = topY + 12;
              return (
                <g className="buff-icons" pointerEvents="auto">
                  <title>{b.icons.map((i) => `${i.name}${i.rounds !== undefined ? ` (${i.rounds} rd)` : ''}`).join('\n')}{b.more ? `\n+${b.more} more` : ''}</title>
                  {b.icons.map((i, k) => (
                    <g key={i.id}>
                      <rect x={x0 - 1} y={y0 + k * (s + 2) - 1} width={s + 2} height={s + 2} rx={2} fill="#120e0a" opacity={0.85} />
                      <image href={i.src} x={x0} y={y0 + k * (s + 2)} width={s} height={s} style={{ imageRendering: 'pixelated' }} />
                    </g>
                  ))}
                  {b.more > 0 && <text x={x0 + s / 2} y={y0 + b.icons.length * (s + 2) + 7} className="buff-more">+{b.more}</text>}
                </g>
              );
            })()}
            {fall && <>{plate(fall.length, cy + r - 4, 6.4)}<text x={cx} y={cy + r - 4} className={`fall-label${fall === 'DYING' ? ' dying' : ''}`}>{fall}</text></>}
            {!hidden && nums?.[c.id] && (
              <g>
                <circle cx={cx - r + 2} cy={topY + 2} r={8} fill="#1a130c" stroke={ring} strokeWidth={2} />
                <text x={cx - r + 2} y={topY + 5.5} className="turn-num">{nums[c.id]}</text>
              </g>
            )}
          </g></Glide>
        );
      })}
      {/* B1: what flies and what bursts (battleEffects.ts) */}
      <BattleFx cues={st.cues} mode={fx} posOf={fxPosOf} geom={fxGeom} />
      {/* who just attacked whom: an arrow, then the results float up from the target */}
      {flash && (() => {
        const seen = new Set<string>();
        return flash.filter((p) => p.by && p.by !== p.target && !seen.has(`${p.by}>${p.target}`) && seen.add(`${p.by}>${p.target}`)).map((p) => {
          const a0 = st.combatants[p.by!], b0 = st.combatants[p.target];
          if (!a0 || !b0 || [a0, b0].some((x) => x.controller !== 'human' && hasFlag(x.effects, 'invisible'))) return null;
          const c0 = { x: PAD + (a0.pos.x + footprint(a0.sb.size) / 2) * CELL, y: PAD + (a0.pos.y + footprint(a0.sb.size) / 2) * CELL };
          const c1 = { x: PAD + (b0.pos.x + footprint(b0.sb.size) / 2) * CELL, y: PAD + (b0.pos.y + footprint(b0.sb.size) / 2) * CELL };
          const d = Math.hypot(c1.x - c0.x, c1.y - c0.y) || 1, ux = (c1.x - c0.x) / d, uy = (c1.y - c0.y) / d;
          const s = { x: c0.x + ux * 16, y: c0.y + uy * 16 }, e = { x: c1.x - ux * 18, y: c1.y - uy * 18 };
          return (
            <g key={`arrow${p.id}`} className="attack-arrow" pointerEvents="none" style={{ animationDelay: `${Math.max(0, popAt.current[p.id] - animMs(IMPACT))}ms` }}>
              <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke="#fcfcfc" strokeWidth={2.5} strokeDasharray="5 4" />
              <polygon points={`${e.x},${e.y} ${e.x - ux * 9 - uy * 5},${e.y - uy * 9 + ux * 5} ${e.x - ux * 9 + uy * 5},${e.y - uy * 9 - ux * 5}`} fill="#fcfcfc" />
            </g>
          );
        });
      })()}
      {flash?.map((p, i) => {
        const t = st.combatants[p.target];
        if (!t || (t.controller !== 'human' && hasFlag(t.effects, 'invisible'))) return null; // don't give away a hidden foe
        const n = footprint(t.sb.size);
        const plate = p.tone === 'action' || p.tone === 'aoo';
        const before = flash.slice(0, i).filter((q) => q.target === p.target && (q.tone === 'action' || q.tone === 'aoo') === plate).length;
        // B2: the action's name (or an AoO) is a plate under the figure, the results rise above it
        const lpcT = lpcOn && n <= LPC_MAX_FOOTPRINT && lpcFigureFor(t.sheet?.classId, t.monster?.id);
        const below = PAD + (t.pos.y + n) * CELL + (sides ? 38 : 27) + before * 16;
        const headTop = PAD + t.pos.y * CELL - (lpcT ? 24 * n : 0) - (statusPlates && statusWords(t).length ? 16 : 0);
        const x = PAD + (t.pos.x + n / 2) * CELL, y = plate ? (below <= H - 2 ? below : headTop - 8 - before * 16) : headTop - 4 - before * 15;
        if (plate) return <text key={`pop${p.id}`} x={x} y={y} className={`map-plate plate-${p.tone}`}>{p.text}</text>;
        // B2: an impact on the figure: a spark for a hit (bigger and gold for a crit), a whiff of air for a miss
        const cxT = x, cyT = PAD + (t.pos.y + n / 2) * CELL - (lpcT ? 8 : 0);
        const spark = fx === 'off' || before > 0 ? null : p.tone === 'dmg' || p.tone === 'hits' || p.tone === 'crit' ? <HitSpark key={`spk${p.id}`} x={cxT} y={cyT} crit={p.tone === 'crit'} /> : p.tone === 'miss' ? <MissWhiff key={`wf${p.id}`} x={cxT} y={cyT} /> : null;
        return <g key={`pop${p.id}`} style={{ ['--hit-at' as string]: `${popAt.current[p.id]}ms` }}>{spark}<text x={x} y={y} className={`map-pop pop-${p.tone}`} style={{ animationDelay: `${popAt.current[p.id] + before * 160}ms` }}>{p.text}</text></g>;
      })}
      {actorMenu && st.combatants[actor] && (() => {
        // counter-scale so the menu keeps its CSS size at every zoom; flip to the left / upwards near the edges
        const c = st.combatants[actor], n = footprint(c.sb.size), k = 1 / (scale || 1);
        const menuW = 168 * actorMenuCols + 4 * (actorMenuCols - 1) + (actorMenuCols === 3 ? 56 : 0); // B4: the cards window is wider
        // the side and the height are chosen for the widest menu, so opening a further window never moves the first one
        const w = menuW * k, wMax = (168 * 3 + 8 + 56) * k, h = 330 * k;
        const right = PAD + (c.pos.x + n) * CELL + 6 * k, left = PAD + c.pos.x * CELL - 6 * k - w;
        const clampY = (v: number) => Math.max(-EXTRA - edgeY + (fill ? hudTop() * k : 0), Math.min(v, H + edgeB - h));
        // the first window goes where it covers the fewest other fighters (a foe under it can't be clicked): on the other
        // side, or a little lower or higher on the same side
        const w1 = 168 * k, h1 = 200 * k, leftWall = PAD + c.pos.x * CELL - 6 * k;
        const others = Object.values(st.combatants).filter((o) => o.id !== c.id && o.hp > 0 && (o.controller === 'human' || !hasFlag(o.effects, 'invisible')))
          .map((o) => { const m = footprint(o.sb.size) * CELL, ox = PAD + o.pos.x * CELL, oy = PAD + o.pos.y * CELL; return { l: ox, r: ox + m, t: oy, b: oy + m }; });
        const y0 = clampY(PAD + c.pos.y * CELL - 10 * k);
        const ys = [y0, ...others.flatMap((o) => [clampY(o.b + 4 * k), clampY(o.t - h1)]).filter((v) => Math.abs(v - y0) <= 2.5 * CELL).sort((a, b) => Math.abs(a - y0) - Math.abs(b - y0))];
        const fitsR = right + wMax <= W + edgeX, fitsL = leftWall - wMax >= -edgeX;
        const sidesOk = fitsR && fitsL ? [false, true] : [!fitsR && left >= -edgeX];
        let best = { goLeft: sidesOk[0], y: y0, n: Infinity };
        for (const v of ys) for (const l of sidesOk) {
          const x0 = l ? leftWall - w1 : Math.max(-edgeX, Math.min(right, W + edgeX - w1));
          const covered = others.filter((o) => o.l < x0 + w1 && o.r > x0 && o.t < v + h1 && o.b > v).length;
          if (covered < best.n) best = { goLeft: l, y: v, n: covered };
        }
        const { goLeft, y } = best;
        const x = goLeft ? left : Math.max(-edgeX, Math.min(right, W + edgeX - w));
        return (
          <foreignObject x={x} y={y} width={w} height={h} className="actor-menu-fo">
            <div className="actor-menu-wrap" style={{ transform: `scale(${k})`, transformOrigin: '0 0', width: menuW }}
              onClick={(e) => e.stopPropagation()} onMouseMove={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}>
              {actorMenu}
            </div>
          </foreignObject>
        );
      })()}
    </svg>
    </div>
    </div>
  );
}

/** Moves what it holds from the figure's last square to its new one (a glide in place of a jump). */
function Glide({ walk, children }: { walk: { from: Pos; x: number; y: number; key: number; ms: number }; children: ReactNode }) {
  const g = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const el = g.current;
    if (!el?.animate || !walk.ms || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const a = el.animate([{ transform: `translate(${(walk.from.x - walk.x) * CELL}px, ${(walk.from.y - walk.y) * CELL}px)` }, { transform: 'translate(0px, 0px)' }], { duration: walk.ms, easing: 'linear' });
    return () => a.cancel();
  }, [walk.key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <g ref={g}>{children}</g>;
}

/** Corner brackets round a figure that can be attacked (16-bit RPG target cursor); they pulse until it is aimed at. */
function TargetCorners({ x, y, w, h, aimed, colour }: { x: number; y: number; w: number; h: number; aimed: boolean; colour: string }) {
  const s = 9, x2 = x + w, y2 = y + h;
  const d = `M${x},${y + s}V${y}H${x + s} M${x2 - s},${y}H${x2}V${y + s} M${x2},${y2 - s}V${y2}H${x2 - s} M${x + s},${y2}H${x}V${y2 - s}`;
  return <g className={`tgt-corners${aimed ? ' aimed' : ''}`} pointerEvents="none"><path d={d} fill="none" stroke="#14121f" strokeWidth={6} /><path d={d} fill="none" stroke={aimed ? colour : '#ffffff'} strokeWidth={3} /></g>;
}

/** What lies around the arena in the full-screen battle: the stands with their crowd on sand, bare stone indoors, darker
 *  towards the edges of the screen. */
const Surround = memo(function Surround({ arenaId, sand, x, y, w, h, aw, ah }: { arenaId: string; sand: boolean; x: number; y: number; w: number; h: number; aw: number; ah: number }) {
  const crowd: JSX.Element[] = [];
  if (sand && arenaId === 'colosseum') {
    const skin = ['#e8b88a', '#c98f62', '#8f5a3a', '#f2cda4'], cloth = ['#b8433a', '#3f6fb0', '#d8b04a', '#5f8f4f', '#8a5aa0', '#d8d0bc'];
    for (let r = Math.floor((y - PAD) / CELL); r * CELL + PAD < y + h; r++) for (let c = Math.floor((x - PAD) / CELL); c * CELL + PAD < x + w; c++) {
      if (r >= -1 && r <= ah / CELL && c >= -1 && c <= aw / CELL) continue;
      for (let i = 0; i < 2; i++) {
        const q = hash(c * 2 + i, r + 77); if (q < 0.3) continue;
        const px = PAD + c * CELL + 5 + i * 20, py = PAD + r * CELL + 11 + Math.floor(q * 6);
        crowd.push(<g key={`${c},${r},${i}`} className={`crowd crowd-${Math.floor(q * 97) % 4}`}><rect x={px} y={py + 7} width={12} height={10} fill={cloth[Math.floor(q * 991) % 6]} /><rect x={px + 2} y={py} width={8} height={8} fill={skin[Math.floor(q * 577) % 4]} /></g>);
      }
    }
  }
  return (
    <g pointerEvents="none">
      <defs>
        <pattern id="surround-tile" patternUnits="userSpaceOnUse" x={PAD} y={PAD} width={CELL} height={CELL}><image href={ARENA_TILE_URL.wall_top} width={CELL} height={CELL} style={{ imageRendering: 'pixelated' }} /></pattern>
        <radialGradient id="surround-dark" gradientUnits="userSpaceOnUse" cx={PAD + aw / 2} cy={PAD + ah / 2} r={Math.max(w, h) * 0.6}><stop offset="0.35" stopColor="#0b0814" stopOpacity="0.35" /><stop offset="1" stopColor="#0b0814" stopOpacity="0.85" /></radialGradient>
      </defs>
      <rect x={x} y={y} width={w} height={h} fill="url(#surround-tile)" />
      {crowd}
      <rect x={x} y={y} width={w} height={h} fill="url(#surround-dark)" />
      <rect x={PAD - 3} y={PAD - 3} width={aw + 6} height={ah + 6} fill="#0b0814" opacity={0.6} />
    </g>
  );
});

/** Small icons over a token for the conditions that matter most at a glance. */
function statusIcons(c: BattleState['combatants'][string]): string[] {
  const out: string[] = [];
  const ids = new Set(c.effects.map((e) => e.id));
  if (ids.has('asleep')) out.push('💤');
  if (c.effects.some((e) => e.flags?.helpless) && !ids.has('asleep')) out.push('🧊');
  if (c.effects.some((e) => e.flags?.noActions) && !c.effects.some((e) => e.flags?.helpless)) out.push('💫');
  if (ids.has('rage')) out.push('😡');
  if (ids.has('webbed')) out.push('🕸');
  if (ids.has('entangled')) out.push('🪢');
  if (c.effects.some((e) => e.dot)) out.push('🔥');
  if (c.effects.some((e) => e.flags?.blind)) out.push('🌑');
  if (ids.has('nauseated') || ids.has('sickened')) out.push('🤢');
  if (c.effects.some((e) => e.flags?.mustFlee) || ids.has('shaken')) out.push('😨');
  if (c.grapple) out.push('🤼');
  if (ids.has('mutagen')) out.push('⚗');
  if (c.effects.some((e) => !e.harmful && e.mods.some((m) => m.target === 'ac' && m.value > 0))) out.push('🛡');
  return out;
}

export { key };
