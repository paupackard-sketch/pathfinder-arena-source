// The walkable colosseum grounds (HUB_PLAN H1): walk your gladiator between bouts and step up to a place to open it.
// Arrows / WASD / gamepad walk one square, Enter or Space uses the place you stand at, a click walks there.
// The picture is baked by tools/make-hub-map.cjs from LPC Tile Atlas 1 and 2 (CC-BY-SA 3.0 / GPL 3.0).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CharacterSheet } from '../../engine/types';
import { LpcFrame, lpcFigureFor, type Facing } from '../lpcFigures';
import { useLpcFigure } from '../lpcCompose';
import { useGamepad } from '../gamepad';
import { loadSettings } from '../settings';
import { GROUNDS, loadPos, pathTo, pathToPlace, placeAt, placeClicked, savePos, solidGrid, isFree, type Cell, type Place, type PlaceOpen } from './groundsMap';
import bgUrl from '../../../assets/generated/hub/grounds.png?url';
import frontUrl from '../../../assets/generated/hub/grounds-front.png?url';

const T = GROUNDS.tile, W = GROUNDS.cols * T, H = GROUNDS.rows * T;
const STEP_MS = 150;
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
  const [hover, setHover] = useState<Place | null>(null);
  const path = useRef<Cell[]>([]);
  const goal = useRef<Place | null>(null);
  const last = useRef(0);
  const posRef = useRef(pos); posRef.current = pos;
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

  /** Uses a place: a talk window, or straight to its one screen. */
  const use = (p: Place) => {
    if (p.face) setFacing(p.face);
    if (!p.say && p.opens?.length === 1) onOpen(p.opens[0]);
    else setDialog(p);
  };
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
      if (dialog) { if (e.key === 'Escape') { e.preventDefault(); setDialog(null); } return; }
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
        const p = placeAt(...posRef.current);
        if (p) { e.preventDefault(); use(p); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog]); // eslint-disable-line react-hooks/exhaustive-deps

  const cellOf = (e: React.MouseEvent<SVGSVGElement>): Cell => {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.floor(((e.clientX - r.left) / r.width) * W / T), Math.floor(((e.clientY - r.top) / r.height) * H / T)];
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
  return (
    <section className="panel grounds">
      <div className="grounds-view">
        <svg viewBox={`0 0 ${W} ${H}`} className="grounds-map" onClick={click}
          onMouseMove={(e) => { const [x, y] = cellOf(e); setHover(placeClicked(x, y) ?? null); }} onMouseLeave={() => setHover(null)}
          role="img" aria-label="The colosseum grounds">
          <image href={bgUrl} width={W} height={H} style={{ imageRendering: 'pixelated' }} />
          <g style={{ transform: `translate(${pos[0] * T - 16}px, ${pos[1] * T - 30}px)`, transition: `transform ${STEP_MS}ms linear` }}>
            <LpcFrame fig={fig} href={own?.href} facing={facing} frame={frame} x={0} y={0} scale={1} />
          </g>
          <image href={frontUrl} width={W} height={H} style={{ imageRendering: 'pixelated' }} pointerEvents="none" />
          {hover?.area && (
            <text className="grounds-label" x={(hover.area[0] + hover.area[2] / 2) * T} y={Math.max(14, hover.area[1] * T + 14)} textAnchor="middle">{hover.name}</text>
          )}
        </svg>
        {dialog && (
          <div className="panel grounds-dialog" role="dialog" aria-label={dialog.name}>
            <h3>{dialog.name}</h3>
            {dialog.say && <p>{dialog.say}</p>}
            <div className="grounds-choices">
              {dialog.opens?.map((o) => <button key={o.label} autoFocus={o === dialog.opens![0]} onClick={() => { setDialog(null); onOpen(o); }}>{o.label}</button>)}
              <button className="ghost" autoFocus={!dialog.opens?.length} onClick={() => setDialog(null)}>Leave</button>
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
