// The walkable colosseum grounds (HUB_PLAN H1): walk your gladiator between bouts and step up to a place to open it.
// Arrows / WASD / gamepad walk one square, Enter or Space uses the place you stand at (or the person you face), a click
// walks there. H2: the people of the grounds (people.ts) stand at their places and greet you in the talk window.
// H4: life (life.ts): the time of day moves on with every bout (a tint, and lights at the doors after dark), goblins
// sweep, spectators come and go through the south gate, and the arena lion paces behind the bars of its pen.
// The picture is baked by tools/make-hub-map.cjs from LPC Tile Atlas 1 and 2 (CC-BY-SA 3.0 / GPL 3.0).
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { CharacterSheet } from '../../engine/types';
import type { LpcRecipe } from '../lpcRecipe';
import { LpcFrame, lpcFigureFor, type Facing } from '../lpcFigures';
import { useLpcFigure, useRecipeFigure } from '../lpcCompose';
import { useGamepad } from '../gamepad';
import { loadSettings } from '../settings';
import { GROUNDS, greeting, loadPos, pathTo, pathToPlace, personAt, placeAt, placeClicked, savePos, solidGrid, isFree, type Cell, type Place, type PlaceOpen } from './groundsMap';
import { PEOPLE, type Person } from './people';
import { LIGHTS, TIME_LOOK, initWalkers, stepWalkers, timeOfDay, walkerAt, walkerCell, walkersFor, type TimeOfDay, type WalkerDef, type WalkerState } from './life';
import bgUrl from '../../../assets/generated/hub/grounds.png?url';
import frontUrl from '../../../assets/generated/hub/grounds-front.png?url';
import lionUrl from '../../../assets/generated/sprites/creatures/lion.png?url';

const T = GROUNDS.tile, W = GROUNDS.cols * T, H = GROUNDS.rows * T;
/** The camera (H3): a 28x20-square window that follows the walker, Chrono Trigger style, kept inside the map. */
const VW = Math.min(W, 28 * T), VH = Math.min(H, 20 * T);
const camAt = (c: Cell): [number, number] => [
  Math.max(0, Math.min(W - VW, c[0] * T + T / 2 - VW / 2)),
  Math.max(0, Math.min(H - VH, c[1] * T + T / 2 - VH / 2)),
];
const STEP_MS = 150;
const TYPE_MS = 18;
/** The walkers' pace (H4): one square every this many ms, slower than you. */
const LIFE_MS = 480;
const ANIM_MS = 100;
/** Where a figure's frame goes in its square: centred, feet on the square; small folk (gnomes, goblins, the imp) at 0.8. */
const figScale = (small?: boolean) => (small ? 0.8 : 1);
const figOff = (s: number): [number, number] => [16 - 32 * s, 34 - 64 * s];
const AHEAD: Record<Facing, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const TIME_ICON: Record<TimeOfDay, string> = { morning: '🌅', afternoon: '☀️', evening: '🌇', night: '🌙' };

/** Someone who can talk in the talk window: one of the people, or a walker. */
interface Speaker { id: string; name: string; recipe: LpcRecipe }

/** One of the people, standing at their square (drawn from their recipe; nothing until it is composed). */
function PersonFigure({ p, facing }: { p: Person; facing?: Facing }) {
  const fig = useRecipeFigure(p.recipe);
  if (!fig) return null;
  const s = figScale(fig.small), [ox, oy] = figOff(s);
  return <LpcFrame fig="fighter" href={fig.href} facing={facing ?? p.face} frame={0} x={p.at[0] * T + ox} y={p.at[1] * T + oy} scale={s} />;
}
/** A walker (H4): glides from square to square, walking frames while it moves, sweeping (turning side to side, with a
 *  little dust) at its stops; it fades in when it comes through a gate. */
function WalkerFigure({ d, s, anim, facing }: { d: WalkerDef; s: WalkerState; anim: number; facing?: Facing }) {
  const fig = useRecipeFigure(d.recipe);
  if (!fig) return null;
  const sc = figScale(fig.small), [ox, oy] = figOff(sc), [x, y] = walkerCell(d, s);
  const frame = s.moving ? 1 + (anim % 8) : 0;
  return (
    <g className="grounds-walker" style={{ transform: `translate(${x * T + ox}px, ${y * T + oy}px)`, transition: `transform ${LIFE_MS}ms linear` }}>
      <LpcFrame fig="fighter" href={fig.href} facing={facing ?? s.facing} frame={frame} x={0} y={0} scale={sc} />
      {s.sweeping && (
        <g className="grounds-dust" transform={`translate(${32 * sc + (s.facing === 'left' ? -10 : 10)}, ${62 * sc})`}>
          <circle r={2.5} cx={0} cy={0} /><circle r={2} cx={4} cy={-2} /><circle r={1.5} cx={-3} cy={-3} />
        </g>
      )}
    </g>
  );
}
/** The speaker's face in the talk window. */
function Portrait({ p }: { p: Speaker }) {
  const fig = useRecipeFigure(p.recipe);
  return (
    <svg className="grounds-portrait" viewBox="16 6 32 32" width={64} height={64} aria-hidden>
      {fig && <LpcFrame fig="fighter" href={fig.href} facing="down" frame={0} x={0} y={0} scale={1} />}
    </svg>
  );
}

/** The arena lion (H4), pacing in the dark of its pen behind the bars (the bars are drawn over it, in grounds-front). It
 *  stops and watches you when you come near. Art: "LPC animals 2022" by tapatilorenzo (CC-BY 4.0), as in battle. */
const LION = { left: 24, right: 72, y: 92, size: 60, speed: 3 };
const LION_ROW: Record<Facing, number> = { up: 0, left: 1, down: 2, right: 3 };
const Lion = memo(function Lion({ x, facing, frame }: { x: number; facing: Facing; frame: number }) {
  return (
    <svg x={x} y={LION.y} width={LION.size} height={LION.size} viewBox={`${frame * 64} ${LION_ROW[facing] * 64} 64 64`} overflow="hidden" pointerEvents="none" style={{ filter: 'brightness(0.8)' }}>
      <image href={lionUrl} width={320} height={256} style={{ imageRendering: 'pixelated' }} />
    </svg>
  );
});

const KEY_DIR: Record<string, [number, number, Facing]> = {
  ArrowUp: [0, -1, 'up'], ArrowDown: [0, 1, 'down'], ArrowLeft: [-1, 0, 'left'], ArrowRight: [1, 0, 'right'],
  w: [0, -1, 'up'], s: [0, 1, 'down'], a: [-1, 0, 'left'], d: [1, 0, 'right'],
};
const faceToward = (from: Cell, to: Cell): Facing => {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy < 0 ? 'up' : 'down';
};

export function Grounds({ sheet, bouts = 0, onOpen }: { sheet: CharacterSheet; bouts?: number; onOpen: (o: PlaceOpen) => void }) {
  const solid = useMemo(() => solidGrid(), []);
  const [pos, setPos] = useState<Cell>(() => loadPos(solid));
  const [facing, setFacing] = useState<Facing>('up');
  const [walking, setWalking] = useState(false);
  const [tick, setTick] = useState(0);
  const [dialog, setDialog] = useState<Place | null>(null);
  const [talk, setTalk] = useState<{ person: Speaker; line: string } | null>(null);
  const [shown, setShown] = useState(0);
  const talks = useRef<Record<string, number>>({});
  const [hover, setHover] = useState<Place | null>(null);
  const path = useRef<Cell[]>([]);
  const goal = useRef<Place | null>(null);
  const held = useRef(0);
  const last = useRef(0);
  const posRef = useRef(pos); posRef.current = pos;
  const facingRef = useRef(facing); facingRef.current = facing;
  const settings = useMemo(() => loadSettings(), []);
  useGamepad(settings.gamepad);

  // H4: the time of day, the walkers out at that time, the lion
  const time = timeOfDay(bouts), look = TIME_LOOK[time];
  const defs = useMemo(() => walkersFor(time), [time]);
  const [walkers, setWalkers] = useState<WalkerState[]>(() => initWalkers(defs));
  const walkersRef = useRef(walkers); walkersRef.current = walkers;
  const talkRef = useRef(talk); talkRef.current = talk;
  const [anim, setAnim] = useState(0);
  const lion = useRef<{ x: number; facing: Facing; frame: number }>({ x: LION.left, facing: 'right', frame: 0 });
  useEffect(() => setWalkers(initWalkers(defs)), [defs]);
  useEffect(() => {
    const a = setInterval(() => {
      setAnim((n) => n + 1);
      const l = lion.current, [px, py] = posRef.current;
      if (px <= 6 && py <= 8) { l.facing = 'down'; l.frame = 0; return; } // it watches you go by
      if (l.facing !== 'left' && l.facing !== 'right') l.facing = 'right';
      l.x += l.facing === 'right' ? LION.speed : -LION.speed;
      if (l.x >= LION.right) { l.x = LION.right; l.facing = 'left'; }
      if (l.x <= LION.left) { l.x = LION.left; l.facing = 'right'; }
      l.frame = (l.frame + 1) % (l.facing === 'left' || l.facing === 'right' ? 5 : 4);
    }, ANIM_MS);
    const w = setInterval(() => setWalkers((s) => stepWalkers(defs, s, posRef.current, talkRef.current?.person.id)), LIFE_MS);
    return () => { clearInterval(a); clearInterval(w); };
  }, [defs]);
  const walkerOn = (x: number, y: number) => walkerAt(defs, walkersRef.current, x, y);
  const canStep = (x: number, y: number) => isFree(solid, x, y) && !walkerOn(x, y);

  const weaponId = sheet.weapons?.[0]?.id;
  const own = useLpcFigure({ raceId: sheet.raceId, classId: sheet.classId, armorId: sheet.armor?.id, shieldId: sheet.shield?.id, weaponId, seed: sheet.id });
  const fig = lpcFigureFor(sheet.classId) ?? 'fighter';

  useEffect(() => savePos(pos), [pos]);
  useEffect(() => {
    if (!walking) return;
    const i = setInterval(() => setTick((n) => n + 1), 80);
    const stop = setTimeout(() => setWalking(false), STEP_MS + 60);
    return () => { clearInterval(i); clearTimeout(stop); };
  }, [walking, pos]);

  /** Uses a place: a talk window (its people greet you in turn), or straight to its one screen when nobody is there. */
  const use = (p: Place) => {
    if (p.face) setFacing(p.face);
    const n = talks.current[p.id] ?? 0;
    const g = greeting(p.id, n);
    if (g) talks.current[p.id] = n + 1;
    if (!g && !p.say && p.opens?.length === 1) { onOpen(p.opens[0]); return; }
    setTalk(g); setShown(0); setDialog(p);
  };
  /** Talks to a walker (H4): it stops, turns to you and says its next line. */
  const chat = (w: WalkerDef) => {
    const key = 'walker:' + w.id, n = talks.current[key] ?? 0;
    talks.current[key] = n + 1;
    setTalk({ person: w, line: w.lines[n % w.lines.length] }); setShown(0);
    setDialog({ id: key, name: w.name, zone: [0, 0, 0, 0] });
  };
  // the greeting types itself out, 16-bit style (Enter or a click shows it all)
  const full = talk?.line.length ?? 0;
  useEffect(() => {
    if (!talk || shown >= full) return;
    const t = setTimeout(() => setShown((n) => n + 1), TYPE_MS);
    return () => clearTimeout(t);
  }, [talk, shown, full]);
  const close = () => { setDialog(null); setTalk(null); };
  const stepTo = (c: Cell) => {
    const [x, y] = posRef.current;
    setFacing(c[0] > x ? 'right' : c[0] < x ? 'left' : c[1] > y ? 'down' : 'up');
    setPos(c); setWalking(true); last.current = Date.now();
  };
  // follow a clicked path, one square per step, then use the place it led to; wait for a walker in the way, and after a
  // few steps find a way round it
  useEffect(() => {
    const i = setInterval(() => {
      const next = path.current[0];
      if (next) {
        if (walkerOn(...next)) {
          if (++held.current < 4) return;
          held.current = 0;
          const end = path.current[path.current.length - 1], blocked = solid.map((r) => [...r]);
          blocked[next[1]][next[0]] = true;
          path.current = goal.current ? pathToPlace(blocked, posRef.current, goal.current) : pathTo(blocked, posRef.current, (x, y) => x === end[0] && y === end[1]);
          return;
        }
        held.current = 0;
        path.current.shift(); stepTo(next); return;
      }
      if (goal.current) { const p = goal.current; goal.current = null; use(p); }
    }, STEP_MS);
    return () => clearInterval(i);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
      if (dialog) {
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if ((e.key === 'Enter' || e.key === ' ') && talk && shown < talk.line.length) { e.preventDefault(); setShown(talk.line.length); }
        return;
      }
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const dir = KEY_DIR[k];
      if (dir) {
        e.preventDefault();
        path.current = []; goal.current = null;
        if (Date.now() - last.current < STEP_MS - 10) return;
        const [x, y] = posRef.current, nx = x + dir[0], ny = y + dir[1];
        setFacing(dir[2]);
        if (canStep(nx, ny)) stepTo([nx, ny]);
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        const [x, y] = posRef.current, [dx, dy] = AHEAD[facingRef.current];
        const w = walkerOn(x + dx, y + dy);
        if (w) { e.preventDefault(); chat(w); return; }
        const who = personAt(x + dx, y + dy);
        const p = (who && GROUNDS.places.find((q) => q.id === who.place)) ?? placeAt(x, y);
        if (p) { e.preventDefault(); use(p); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, talk, shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const cellOf = (e: React.MouseEvent<SVGSVGElement>): Cell => {
    const r = e.currentTarget.getBoundingClientRect();
    const [cx, cy] = camAt(posRef.current);
    return [Math.floor((cx + ((e.clientX - r.left) / r.width) * VW) / T), Math.floor((cy + ((e.clientY - r.top) / r.height) * VH) / T)];
  };
  const click = (e: React.MouseEvent<SVGSVGElement>) => {
    if (dialog) return;
    const [x, y] = cellOf(e);
    // a walker next to you: talk to it
    const w = walkerOn(x, y), [px, py] = posRef.current;
    if (w && Math.abs(x - px) + Math.abs(y - py) === 1) { setFacing(faceToward([px, py], [x, y])); chat(w); return; }
    const p = placeClicked(x, y);
    if (p) {
      const here = placeAt(px, py);
      if (here?.id === p.id) { use(p); return; }
      path.current = pathToPlace(solid, posRef.current, p); goal.current = path.current.length ? p : null;
      return;
    }
    path.current = pathTo(solid, posRef.current, (gx, gy) => gx === x && gy === y); goal.current = null;
  };

  const here = placeAt(...pos);
  const frame = walking ? 1 + (tick % 8) : 0;
  const ws = figScale(own?.small), [wx, wy] = figOff(ws);
  // the one you talk to turns to you
  const faceMe = (id: string, at: Cell): Facing | undefined => (talk?.person.id === id ? faceToward(at, pos) : undefined);
  const [camX, camY] = camAt(pos);
  // everyone is drawn from the top row down, so whoever stands lower is in front
  const figures: { y: number; el: JSX.Element }[] = [
    ...PEOPLE.map((p) => ({ y: p.at[1], el: <PersonFigure key={p.id} p={p} facing={faceMe(p.id, p.at)} /> })),
    ...defs.flatMap((d, k) => {
      const s = walkers[k];
      if (!s || s.hidden) return [];
      const at = walkerCell(d, s);
      return [{ y: at[1] + 0.1, el: <WalkerFigure key={d.id} d={d} s={s} anim={anim} facing={faceMe(d.id, at)} /> }];
    }),
    {
      y: pos[1] + 0.05, el: (
        <g key="me" style={{ transform: `translate(${pos[0] * T + wx}px, ${pos[1] * T + wy}px)`, transition: `transform ${STEP_MS}ms linear` }}>
          <LpcFrame fig={fig} href={own?.href} facing={facing} frame={frame} x={0} y={0} scale={ws} />
        </g>
      ),
    },
  ].sort((a, b) => a.y - b.y);
  const l = lion.current;
  return (
    <section className="panel grounds">
      <div className="grounds-view">
        <svg viewBox={`0 0 ${VW} ${VH}`} className="grounds-map" onClick={click}
          onMouseMove={(e) => { const [x, y] = cellOf(e); setHover(placeClicked(x, y) ?? null); }} onMouseLeave={() => setHover(null)}
          role="img" aria-label={`The colosseum grounds, ${time}`}>
          <defs>
            <radialGradient id="grounds-lamp">
              <stop offset="0" stopColor="#ffd27a" stopOpacity={0.9} />
              <stop offset="0.5" stopColor="#ff9a3c" stopOpacity={0.35} />
              <stop offset="1" stopColor="#ff9a3c" stopOpacity={0} />
            </radialGradient>
          </defs>
          <g style={{ transform: `translate(${-camX}px, ${-camY}px)`, transition: `transform ${STEP_MS}ms linear` }}>
            <image href={bgUrl} width={W} height={H} style={{ imageRendering: 'pixelated' }} />
            <Lion x={l.x} facing={l.facing} frame={l.frame} />
            {figures.map((f) => f.el)}
            <image href={frontUrl} width={W} height={H} style={{ imageRendering: 'pixelated' }} pointerEvents="none" />
            {look.tint && <rect className="grounds-tint" width={W} height={H} fill={look.tint} opacity={look.opacity} pointerEvents="none" />}
            {look.lights && LIGHTS.map(([x, y, r], k) => (
              <circle key={k} className="grounds-light" cx={x * T} cy={y * T} r={r * T} fill="url(#grounds-lamp)" opacity={time === 'night' ? 0.75 : 0.4} pointerEvents="none" />
            ))}
            {hover?.area && (
              <text className="grounds-label" x={(hover.area[0] + hover.area[2] / 2) * T} y={Math.max(camY + 14, hover.area[1] * T + 14)} textAnchor="middle">{hover.name}</text>
            )}
          </g>
        </svg>
        <div className="grounds-time" title={look.text}>{TIME_ICON[time]} {time[0].toUpperCase() + time.slice(1)}</div>
        {dialog && (
          <div className={'panel grounds-dialog' + (pos[1] * T - camY > VH / 2 ? ' top' : '')} role="dialog" aria-label={dialog.name}>
            <h3>{dialog.name}</h3>
            {talk ? (
              <div className="grounds-talk" onClick={() => setShown(talk.line.length)}>
                <Portrait p={talk.person} />
                <p><b className="grounds-speaker">{talk.person.name}</b><br />{talk.line.slice(0, shown)}<span className="grounds-rest" aria-hidden>{talk.line.slice(shown)}</span></p>
              </div>
            ) : dialog.say && <p>{dialog.say}</p>}
            <div className="grounds-choices">
              {dialog.opens?.map((o) => <button key={o.label} autoFocus={o === dialog.opens![0]} onClick={() => { close(); onOpen(o); }}>{o.label}</button>)}
              <button className="ghost" autoFocus={!dialog.opens?.length} onClick={close}>Leave</button>
            </div>
          </div>
        )}
      </div>
      <p className="small muted grounds-hint">
        {here ? <>Here: <b>{here.name}</b>. Press Enter or click it to go in.</> : <>{look.text} Walk with the arrow keys or WASD, or click where to go. Step up to a door or a person and press Enter.</>}
      </p>
    </section>
  );
}
