// The walkable colosseum grounds (HUB_PLAN H1): walk your gladiator between bouts and step up to a place to open it.
// Arrows / WASD / gamepad walk one square, Enter or Space uses the place you stand at (or the person you face), a click
// walks there. H2: the people of the grounds (people.ts) stand at their places and greet you in the talk window.
// The picture is baked by tools/make-hub-map.cjs from LPC Tile Atlas 1 and 2 (CC-BY-SA 3.0 / GPL 3.0).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CharacterSheet } from '../../engine/types';
import { LpcFrame, lpcFigureFor, type Facing } from '../lpcFigures';
import { useLpcFigure, useRecipeFigure } from '../lpcCompose';
import { useGamepad } from '../gamepad';
import { loadSettings } from '../settings';
import { GROUNDS, greeting, loadPos, pathTo, pathToPlace, personAt, placeAt, placeClicked, savePos, solidGrid, isFree, type Cell, type Place, type PlaceOpen } from './groundsMap';
import { PEOPLE, type Person } from './people';
import bgUrl from '../../../assets/generated/hub/grounds.png?url';
import frontUrl from '../../../assets/generated/hub/grounds-front.png?url';

const T = GROUNDS.tile, W = GROUNDS.cols * T, H = GROUNDS.rows * T;
/** The camera (H3): a 28x20-square window that follows the walker, Chrono Trigger style, kept inside the map. */
const VW = Math.min(W, 28 * T), VH = Math.min(H, 20 * T);
const camAt = (c: Cell): [number, number] => [
  Math.max(0, Math.min(W - VW, c[0] * T + T / 2 - VW / 2)),
  Math.max(0, Math.min(H - VH, c[1] * T + T / 2 - VH / 2)),
];
const STEP_MS = 150;
const TYPE_MS = 18;
/** Where a figure's frame goes in its square: centred, feet on the square; small folk (gnomes, goblins, the imp) at 0.8. */
const figScale = (small?: boolean) => (small ? 0.8 : 1);
const figOff = (s: number): [number, number] => [16 - 32 * s, 34 - 64 * s];
const AHEAD: Record<Facing, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** One of the people, standing at their square (drawn from their recipe; nothing until it is composed). */
function PersonFigure({ p, facing }: { p: Person; facing?: Facing }) {
  const fig = useRecipeFigure(p.recipe);
  if (!fig) return null;
  const s = figScale(fig.small), [ox, oy] = figOff(s);
  return <LpcFrame fig="fighter" href={fig.href} facing={facing ?? p.face} frame={0} x={p.at[0] * T + ox} y={p.at[1] * T + oy} scale={s} />;
}
/** The speaker's face in the talk window. */
function Portrait({ p }: { p: Person }) {
  const fig = useRecipeFigure(p.recipe);
  return (
    <svg className="grounds-portrait" viewBox="16 6 32 32" width={64} height={64} aria-hidden>
      {fig && <LpcFrame fig="fighter" href={fig.href} facing="down" frame={0} x={0} y={0} scale={1} />}
    </svg>
  );
}
const KEY_DIR: Record<string, [number, number, Facing]> = {
  ArrowUp: [0, -1, 'up'], ArrowDown: [0, 1, 'down'], ArrowLeft: [-1, 0, 'left'], ArrowRight: [1, 0, 'right'],
  w: [0, -1, 'up'], s: [0, 1, 'down'], a: [-1, 0, 'left'], d: [1, 0, 'right'],
};

export function Grounds({ sheet, onOpen }: { sheet: CharacterSheet; onOpen: (o: PlaceOpen) => void }) {
  const solid = useMemo(() => solidGrid(), []);
  const [pos, setPos] = useState<Cell>(() => loadPos(solid));
  const [facing, setFacing] = useState<Facing>('up');
  const [walking, setWalking] = useState(false);
  const [tick, setTick] = useState(0);
  const [dialog, setDialog] = useState<Place | null>(null);
  const [talk, setTalk] = useState<{ person: Person; line: string } | null>(null);
  const [shown, setShown] = useState(0);
  const talks = useRef<Record<string, number>>({});
  const [hover, setHover] = useState<Place | null>(null);
  const path = useRef<Cell[]>([]);
  const goal = useRef<Place | null>(null);
  const last = useRef(0);
  const posRef = useRef(pos); posRef.current = pos;
  const facingRef = useRef(facing); facingRef.current = facing;
  const settings = useMemo(() => loadSettings(), []);
  useGamepad(settings.gamepad);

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
  // follow a clicked path, one square per step, then use the place it led to
  useEffect(() => {
    const i = setInterval(() => {
      const next = path.current.shift();
      if (next) { stepTo(next); return; }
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
        if (isFree(solid, nx, ny)) stepTo([nx, ny]);
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        const [x, y] = posRef.current, [dx, dy] = AHEAD[facingRef.current];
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
    const p = placeClicked(x, y);
    if (p) {
      const here = placeAt(...posRef.current);
      if (here?.id === p.id) { use(p); return; }
      path.current = pathToPlace(solid, posRef.current, p); goal.current = path.current.length ? p : null;
      return;
    }
    path.current = pathTo(solid, posRef.current, (gx, gy) => gx === x && gy === y); goal.current = null;
  };

  const here = placeAt(...pos);
  const frame = walking ? 1 + (tick % 8) : 0;
  const ws = figScale(own?.small), [wx, wy] = figOff(ws);
  // people above the walker's row are drawn behind it, the rest in front; the one you talk to turns to you
  const faceMe = (p: Person): Facing | undefined => {
    if (talk?.person.id !== p.id) return undefined;
    const dx = pos[0] - p.at[0], dy = pos[1] - p.at[1];
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy < 0 ? 'up' : 'down';
  };
  const [camX, camY] = camAt(pos);
  const behind = PEOPLE.filter((p) => p.at[1] <= pos[1]), before = PEOPLE.filter((p) => p.at[1] > pos[1]);
  return (
    <section className="panel grounds">
      <div className="grounds-view">
        <svg viewBox={`0 0 ${VW} ${VH}`} className="grounds-map" onClick={click}
          onMouseMove={(e) => { const [x, y] = cellOf(e); setHover(placeClicked(x, y) ?? null); }} onMouseLeave={() => setHover(null)}
          role="img" aria-label="The colosseum grounds">
          <g style={{ transform: `translate(${-camX}px, ${-camY}px)`, transition: `transform ${STEP_MS}ms linear` }}>
          <image href={bgUrl} width={W} height={H} style={{ imageRendering: 'pixelated' }} />
          {behind.map((p) => <PersonFigure key={p.id} p={p} facing={faceMe(p)} />)}
          <g style={{ transform: `translate(${pos[0] * T + wx}px, ${pos[1] * T + wy}px)`, transition: `transform ${STEP_MS}ms linear` }}>
            <LpcFrame fig={fig} href={own?.href} facing={facing} frame={frame} x={0} y={0} scale={ws} />
          </g>
          {before.map((p) => <PersonFigure key={p.id} p={p} facing={faceMe(p)} />)}
          <image href={frontUrl} width={W} height={H} style={{ imageRendering: 'pixelated' }} pointerEvents="none" />
          {hover?.area && (
            <text className="grounds-label" x={(hover.area[0] + hover.area[2] / 2) * T} y={Math.max(camY + 14, hover.area[1] * T + 14)} textAnchor="middle">{hover.name}</text>
          )}
          </g>
        </svg>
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
        {here ? <>Here: <b>{here.name}</b>. Press Enter or click it to go in.</> : 'Walk with the arrow keys or WASD, or click where to go. Step up to a door or a person and press Enter.'}
      </p>
    </section>
  );
}
