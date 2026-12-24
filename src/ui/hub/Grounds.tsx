// The walkable colosseum grounds (HUB_PLAN H1): walk your gladiator between bouts and step up to a place to open it.
// Arrows / WASD / gamepad walk one square, Enter or Space uses the place you stand at (or the person you face), a click
// walks there. H2: the people of the grounds (people.ts) stand at their places and greet you in the talk window.
// H4: life (life.ts): the time of day moves on with every bout (a tint, and lights at the doors after dark), goblins
// sweep, spectators come and go through the south gate, and the arena lion paces behind the bars of its pen.
// H5 (touches.ts): marble statues of the champions from the saves on this computer flank the Hall of Honor door, the
// tavern's scrying screen shows your last bout, and the label over a door says what it opens.
// H7 (hints.ts): everyone mixes hints in with their greetings, some about your hero right now (marked as hints).
// H8 (quests.ts): sidequests. People with a task for you have a "!" over their head (a "?" when you can hand one in); they
// offer it when you talk to them (once each visit), and the tasks you took are in the quest log (the 📜 button, or Q).
// Three people from the forum lore came with H8: the forlorn goblin at the main entrance, a goblin cleaner by the
// gladiator gate and Aeogan Tessavia, host of the Gallery, by the tavern.
// The picture is baked by tools/make-hub-map.cjs from LPC Tile Atlas 1 and 2 (CC-BY-SA 3.0 / GPL 3.0).
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { CharacterSheet } from '../../engine/types';
import type { BoutRecord, CampaignState } from '../../engine/campaign';
import { ARENAS } from '../../engine/data/arenas';
import { figureInputFor, type LpcRecipe } from '../lpcRecipe';
import { LpcFrame, lpcFigureFor, type Facing } from '../lpcFigures';
import { useLpcFigure, useRecipeFigure } from '../lpcCompose';
import { useGamepad } from '../gamepad';
import { loadSettings } from '../settings';
import { GROUNDS, greeting, loadPos, pathTo, pathToPlace, personAt, personPlace, placeAt, placeClicked, savePos, solidGrid, isFree, type Cell, type Place, type PlaceOpen } from './groundsMap';
import { PEOPLE, type Person } from './people';
import { LIGHTS, TIME_LOOK, initWalkers, stepWalkers, timeOfDay, walkerAt, walkerCell, walkersFor, type TimeOfDay, type WalkerDef, type WalkerState } from './life';
import { PLINTHS, hallText, plaqueText, screenResult, signText, tavernText, type Champion } from './touches';
import { HINT, linesFor, type HintState } from './hints';
import { rewardText, type LogEntry, type QuestDef } from './quests';
import { CONSUMABLES } from '../../engine/data/consumables';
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
/** Where a figure's frame goes in its square: centred, feet on the square; small folk (gnomes, goblins, the imp) at 0.72, the same proportion as on the battle map (user, 2026-12-23). */
const figScale = (small?: boolean) => (small ? 0.72 : 1);
const figOff = (s: number): [number, number] => [16 - 32 * s, 34 - 64 * s];
const AHEAD: Record<Facing, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const TIME_ICON: Record<TimeOfDay, string> = { morning: '🌅', afternoon: '☀️', evening: '🌇', night: '🌙' };

/** Someone who can talk in the talk window: one of the people, or a walker. */
interface Speaker { id: string; name: string; recipe: LpcRecipe }
/** H8: what the people have for you (from the campaign state, quests.ts), and the quest log. */
export interface QuestInfo {
  byGiver: Record<string, { q: QuestDef; state: 'offered' | 'active' | 'complete' } | null>;
  log: LogEntry[];
  level: number;
}
/** A task in the talk window: on offer, ready to hand over (a "bring" task), taken just now, or handed in just now. */
type TalkQuest = { q: QuestDef; kind: 'offer' | 'give' | 'taken' | 'done'; reward?: string };

/** One of the people, standing at their square (drawn from their recipe; nothing until it is composed). */
function PersonFigure({ p, facing, anim = 0, mark }: { p: Person; facing?: Facing; anim?: number; mark?: '!' | '?' }) {
  const fig = useRecipeFigure(p.recipe);
  if (!fig) return null;
  const s = figScale(fig.small), [ox, oy] = figOff(s);
  // H8: the forlorn goblin sweeps the same square, turning side to side, with a little dust
  const sweepFace: Facing | undefined = p.sweeps && !facing ? (Math.floor(anim / 6) % 2 ? 'left' : 'right') : undefined;
  return (
    <g>
      <LpcFrame fig="fighter" href={fig.href} facing={facing ?? sweepFace ?? p.face} frame={0} x={p.at[0] * T + ox} y={p.at[1] * T + oy} scale={s} />
      {sweepFace && (
        <g className="grounds-dust" transform={`translate(${p.at[0] * T + 16 + (sweepFace === 'left' ? -10 : 10)}, ${p.at[1] * T + 30})`}>
          <circle r={2.5} cx={0} cy={0} /><circle r={2} cx={4} cy={-2} /><circle r={1.5} cx={-3} cy={-3} />
        </g>
      )}
      {mark && <text className={'grounds-mark' + (mark === '?' ? ' ready' : '')} x={p.at[0] * T + 16} y={p.at[1] * T + 34 - 64 * s - 2} textAnchor="middle">{mark}</text>}
    </g>
  );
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
// The pen's dark opening in the picture is x 32-95, y 35-160 (the bars' arch). The lion's side view fills its whole 64 px
// frame, so it is drawn at 48 px on the pen floor and clipped to the opening: at each end it walks into the shadow at the
// side of the pen instead of over the wall.
const PEN = { x: 32, y: 34, w: 64, h: 126 };
const LION = { left: 22, right: 58, y: 114, size: 48, speed: 2 };
const LION_ROW: Record<Facing, number> = { up: 0, left: 1, down: 2, right: 3 };
const Lion = memo(function Lion({ x, facing, frame }: { x: number; facing: Facing; frame: number }) {
  return (
    <g clipPath="url(#grounds-pen)" pointerEvents="none">
      <svg x={x} y={LION.y} width={LION.size} height={LION.size} viewBox={`${frame * 64} ${LION_ROW[facing] * 64} 64 64`} overflow="hidden" style={{ filter: 'brightness(0.8)' }}>
        <image href={lionUrl} width={320} height={256} style={{ imageRendering: 'pixelated' }} />
      </svg>
    </g>
  );
});

/** A plinth by the Hall of Honor door (H5), with a champion's statue on it: their own figure, in white marble. */
function Plinth({ at, c }: { at: Cell; c?: Champion }) {
  const x = at[0] * T, y = at[1] * T;
  return (
    <g pointerEvents="none">
      <rect x={x + 4} y={y + 14} width={24} height={18} fill="#cfc8bb" stroke="#5c5548" strokeWidth={1} />
      <rect x={x + 2} y={y + 11} width={28} height={5} fill="#ece6da" stroke="#5c5548" strokeWidth={1} />
      <rect x={x + 9} y={y + 20} width={14} height={6} fill="#b9b1a2" />
      {c && <StatueFigure c={c} at={at} />}
    </g>
  );
}
function StatueFigure({ c, at }: { c: Champion; at: Cell }) {
  const s = c.sheet;
  const fig = useLpcFigure(figureInputFor(s, s.weapons?.[0]?.id));
  if (!fig) return null;
  const sc = figScale(fig.small), [ox, oy] = figOff(sc);
  return (
    <g style={{ filter: 'grayscale(1) brightness(1.35) contrast(0.8)' }}>
      <LpcFrame fig="fighter" href={fig.href} facing="down" frame={0} x={at[0] * T + ox} y={at[1] * T + oy - 12} scale={sc} />
    </g>
  );
}
/** The tavern's scrying screen (H5), by the inn sign: it glows with your last bout's result. */
const SCREEN_LOOK = { won: ['#ffd75e', 'W'], lost: ['#ff6b5e', 'L'], draw: ['#c9d2ff', 'D'] } as const;
function ScryingScreen({ result }: { result: 'won' | 'lost' | 'draw' | null }) {
  if (!result) return null;
  const [color, glyph] = SCREEN_LOOK[result], x = 25 * T + 2, y = 15.7 * T;
  return (
    <g className="grounds-screen" pointerEvents="none">
      <rect x={x - 3} y={y - 3} width={28} height={20} rx={3} fill="#3a2a1a" />
      <rect x={x} y={y} width={22} height={14} rx={2} fill="#14306e" stroke={color} strokeWidth={1.5} />
      <text x={x + 11} y={y + 11} textAnchor="middle" className="grounds-screen-glyph" fill={color}>{glyph}</text>
    </g>
  );
}

/** Online: another player of your team, walking about. */
export interface GroundsFriend { id: string; name: string; sheet: CharacterSheet; at: { x: number; y: number; f: Facing }; emote: string | null }
function NameTag({ name, emote, top, me }: { name: string; emote: string | null; top: number; me?: boolean }) {
  return (
    <>
      <text className={'grounds-friend-name' + (me ? ' me' : '')} x={T / 2} y={top} textAnchor="middle">{name}</text>
      {emote && <text className="grounds-emote" x={T / 2} y={top - 14} textAnchor="middle">{emote}</text>}
    </>
  );
}
function FriendFigure({ f, anim }: { f: GroundsFriend; anim: number }) {
  const own = useLpcFigure(figureInputFor(f.sheet, f.sheet.weapons?.[0]?.id));
  const [walking, setWalking] = useState(false);
  const seen = useRef(`${f.at.x},${f.at.y}`);
  useEffect(() => {
    const here = `${f.at.x},${f.at.y}`;
    if (here === seen.current) return;
    seen.current = here; setWalking(true);
    const t = setTimeout(() => setWalking(false), STEP_MS + 120);
    return () => clearTimeout(t);
  }, [f.at.x, f.at.y]);
  const s = figScale(own?.small), [ox, oy] = figOff(s);
  return (
    <g className="grounds-friend" pointerEvents="none" style={{ transform: `translate(${f.at.x * T}px, ${f.at.y * T}px)`, transition: `transform ${STEP_MS}ms linear` }}>
      <LpcFrame fig={lpcFigureFor(f.sheet.classId) ?? 'fighter'} href={own?.href} facing={f.at.f} frame={walking ? 1 + (anim % 8) : 0} x={ox} y={oy} scale={s} />
      <NameTag name={f.name} emote={f.emote} top={oy + (s < 1 ? 14 : 10)} />
    </g>
  );
}

const KEY_DIR: Record<string, [number, number, Facing]> = {
  ArrowUp: [0, -1, 'up'], ArrowDown: [0, 1, 'down'], ArrowLeft: [-1, 0, 'left'], ArrowRight: [1, 0, 'right'],
  w: [0, -1, 'up'], s: [0, 1, 'down'], a: [-1, 0, 'left'], d: [1, 0, 'right'],
};
const faceToward = (from: Cell, to: Cell): Facing => {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy < 0 ? 'up' : 'down';
};

export function Grounds({ sheet, bouts = 0, onOpen, champions = [], history = [], hall, hints = null, quests = null, onTakeQuest, onClaimQuest, friends = [], myTag = null, onWalk }: {
  /** Online: the others of your team on the grounds, your own name tag, and every step you take. */
  friends?: GroundsFriend[]; myTag?: { name: string; emote: string | null } | null; onWalk?: (at: { x: number; y: number; f: Facing }) => void;
  sheet: CharacterSheet; bouts?: number; onOpen: (o: PlaceOpen) => void;
  /** H5: the champions for the statues, your bout history for the tavern screen, the league's retired greats. */
  champions?: Champion[]; history?: BoutRecord[]; hall?: CampaignState['hall'];
  /** H7: your hero right now, for the hints people give. */
  hints?: HintState | null;
  /** H8: the sidequests, and taking / handing in a task (changes the campaign). */
  quests?: QuestInfo | null; onTakeQuest?: (id: string) => void; onClaimQuest?: (id: string) => void;
}) {
  const solid = useMemo(() => solidGrid(), []);
  const [pos, setPos] = useState<Cell>(() => loadPos(solid));
  const [facing, setFacing] = useState<Facing>('up');
  const [walking, setWalking] = useState(false);
  const [tick, setTick] = useState(0);
  const [dialog, setDialog] = useState<Place | null>(null);
  const [talk, setTalk] = useState<{ person: Speaker; line: string; quest?: TalkQuest } | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  /** H8: who has offered a task this visit (each offers once a visit; later talks are greetings until you take it). */
  const offered = useRef<Set<string>>(new Set());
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
  const own = useLpcFigure(figureInputFor(sheet, weaponId));
  const fig = lpcFigureFor(sheet.classId) ?? 'fighter';

  useEffect(() => savePos(pos), [pos]);
  useEffect(() => onWalk?.({ x: pos[0], y: pos[1], f: facing }), [pos, facing, !!onWalk]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!walking) return;
    const i = setInterval(() => setTick((n) => n + 1), 80);
    const stop = setTimeout(() => setWalking(false), STEP_MS + 60);
    return () => { clearInterval(i); clearTimeout(stop); };
  }, [walking, pos]);

  /** H7: the people's lines with their hints (the ones about your hero first, each time you come back to the grounds). */
  // H8: the forlorn goblin tells you his name (Nettle) once you have done his first task
  const named = !!quests?.log.some((e) => e.q.id === 'nettle_night' && e.state === 'claimed');
  const folk = useMemo(() => PEOPLE.map((p) => ({ ...p, name: p.id === 'nettle' && named ? 'Nettle, the forlorn goblin' : p.name, lines: linesFor(p.id, p.lines, hints) })), [hints, named]);
  /** H5: what the Hall of Honor and the tavern say depends on your saves. */
  const sayFor = (p: Place): Place =>
    p.id === 'hall' ? { ...p, say: hallText(champions, hall) }
    : p.id === 'tavern' ? { ...p, say: tavernText(history, (id) => ARENAS[id]?.name ?? id) }
    : p;
  /** A plinth as a place you walk up to (from the square below it) and read. */
  const plinthPlace = (k: number): Place => {
    const [x, y] = PLINTHS[k], c = champions[k];
    return { id: 'plinth' + k, name: c ? 'Statue of ' + c.name : 'Empty plinth', zone: [x, y + 1, 1, 1], face: 'up', say: plaqueText(c) };
  };
  const plinthAt = (x: number, y: number) => PLINTHS.findIndex(([px, py]) => px === x && py === y);
  /** Uses a place: a talk window (its people greet you in turn), or straight to its one screen when nobody is there. */
  const use = (place: Place) => {
    const own = place.id.startsWith('self:') ? folk.find((f) => f.place === place.id) : undefined;
    const p = sayFor(own ? { ...place, name: own.name } : place);
    if (p.face) setFacing(p.face);
    // H8: a task to hand in comes first, then a task on offer (once a visit)
    for (const who of folk.filter((f) => f.place === p.id)) {
      const t = quests?.byGiver[who.id];
      if (!t) continue;
      if (t.state === 'complete' && t.q.bring) {
        setTalk({ person: who, line: `"Is that a ${(CONSUMABLES[t.q.bring]?.name ?? t.q.bring).toLowerCase()} you have there? For me?"`, quest: { q: t.q, kind: 'give' } }); setShown(0); setDialog(p); return;
      }
      if (t.state === 'complete') { claim(who, t.q); setDialog(p); return; }
      if (t.state === 'offered' && !offered.current.has(who.id)) {
        offered.current.add(who.id);
        setTalk({ person: who, line: t.q.ask, quest: { q: t.q, kind: 'offer' } }); setShown(0); setDialog(p); return;
      }
    }
    const n = talks.current[p.id] ?? 0;
    const g = greeting(p.id, n, folk);
    if (g) talks.current[p.id] = n + 1;
    if (!g && !p.say && p.opens?.length === 1) { onOpen(p.opens[0]); return; }
    setTalk(g); setShown(0); setDialog(p);
  };
  /** H8: hands a finished task in; the giver thanks you and the reward is shown. */
  const claim = (who: Speaker, q: QuestDef) => {
    const reward = rewardText(q.reward, quests?.level ?? 1);
    onClaimQuest?.(q.id);
    setTalk({ person: who, line: q.thanks, quest: { q, kind: 'done', reward } }); setShown(0);
  };
  const take = () => {
    if (!talk?.quest) return;
    onTakeQuest?.(talk.quest.q.id);
    setTalk({ ...talk, line: '"Good. Off you go, then."', quest: { ...talk.quest, kind: 'taken' } }); setShown(0);
  };
  /** Talks to a walker (H4): it stops, turns to you and says its next line. */
  const chat = (w: WalkerDef) => {
    const key = 'walker:' + w.id, n = talks.current[key] ?? 0;
    talks.current[key] = n + 1;
    const lines = linesFor(w.id, w.lines, hints);
    setTalk({ person: w, line: lines[n % lines.length] }); setShown(0);
    setDialog({ id: key, name: w.name, zone: [0, 0, 0, 0] });
  };
  /** The latest use() (the click-path timer below is set up once, and must not keep the first render's people and tasks). */
  const useNow = useRef(use); useNow.current = use;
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
      if (goal.current) { const p = goal.current; goal.current = null; useNow.current(p); }
    }, STEP_MS);
    return () => clearInterval(i);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
      if (logOpen && (e.key === 'Escape' || e.key.toLowerCase() === 'q')) { e.preventDefault(); setLogOpen(false); return; }
      if (dialog) {
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if ((e.key === 'Enter' || e.key === ' ') && talk && shown < talk.line.length) { e.preventDefault(); setShown(talk.line.length); }
        return;
      }
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === 'q' && quests) { e.preventDefault(); setLogOpen(true); return; }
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
        const pk = plinthAt(x + dx, y + dy);
        if (pk >= 0) { e.preventDefault(); use(plinthPlace(pk)); return; }
        const who = personAt(x + dx, y + dy);
        const p = (who && personPlace(who)) ?? placeAt(x, y);
        if (p) { e.preventDefault(); use(p); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, talk, shown, logOpen, quests]); // eslint-disable-line react-hooks/exhaustive-deps

  const cellOf = (e: React.MouseEvent<SVGSVGElement>): Cell => {
    const r = e.currentTarget.getBoundingClientRect();
    const [cx, cy] = camAt(posRef.current);
    return [Math.floor((cx + ((e.clientX - r.left) / r.width) * VW) / T), Math.floor((cy + ((e.clientY - r.top) / r.height) * VH) / T)];
  };
  const click = (e: React.MouseEvent<SVGSVGElement>) => {
    if (dialog || logOpen) return;
    const [x, y] = cellOf(e);
    // a walker next to you: talk to it
    const w = walkerOn(x, y), [px, py] = posRef.current;
    if (w && Math.abs(x - px) + Math.abs(y - py) === 1) { setFacing(faceToward([px, py], [x, y])); chat(w); return; }
    const pk = plinthAt(x, y);
    const p = pk >= 0 ? plinthPlace(pk) : placeClicked(x, y);
    if (p) {
      const here = pk >= 0 ? (px === x && py === y + 1 ? p : undefined) : placeAt(px, py);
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
    ...PLINTHS.map((at, k) => ({ y: at[1] - 0.05, el: <Plinth key={'plinth' + k} at={at} c={champions[k]} /> })),
    ...PEOPLE.map((p) => {
      const t = quests?.byGiver[p.id];
      const mark = t?.state === 'complete' ? '?' : t?.state === 'offered' ? '!' : undefined;
      return { y: p.at[1], el: <PersonFigure key={p.id} p={p} facing={faceMe(p.id, p.at)} anim={anim} mark={mark} /> };
    }),
    ...defs.flatMap((d, k) => {
      const s = walkers[k];
      if (!s || s.hidden) return [];
      const at = walkerCell(d, s);
      return [{ y: at[1] + 0.1, el: <WalkerFigure key={d.id} d={d} s={s} anim={anim} facing={faceMe(d.id, at)} /> }];
    }),
    ...friends.map((f) => ({ y: f.at.y + 0.04, el: <FriendFigure key={'friend' + f.id} f={f} anim={anim} /> })),
    {
      y: pos[1] + 0.05, el: (
        <g key="me" style={{ transform: `translate(${pos[0] * T + wx}px, ${pos[1] * T + wy}px)`, transition: `transform ${STEP_MS}ms linear` }}>
          <LpcFrame fig={fig} href={own?.href} facing={facing} frame={frame} x={0} y={0} scale={ws} />
          {myTag && <g transform={`translate(${-wx}, ${-wy})`}><NameTag me name={myTag.name} emote={myTag.emote} top={wy + (ws < 1 ? 14 : 10)} /></g>}
        </g>
      ),
    },
  ].sort((a, b) => a.y - b.y);
  const l = lion.current;
  // a hint line is tagged in the talk window, not read out with its mark
  const hint = !!talk?.line.startsWith(HINT), said = hint ? talk!.line.slice(HINT.length) : talk?.line ?? '';
  const tq = talk?.quest;
  const openTasks = quests?.log.filter((e) => e.state !== 'claimed').length ?? 0;
  // the sign over a door (H5): the one under the mouse, or the one you stand at
  const label = hover ?? (here && !dialog ? here : null);
  return (
    <section className="panel grounds">
      <div className="grounds-view">
        <svg viewBox={`0 0 ${VW} ${VH}`} className="grounds-map" onClick={click}
          onMouseMove={(e) => { const [x, y] = cellOf(e); const pk = plinthAt(x, y); setHover(pk >= 0 ? { ...plinthPlace(pk), area: [x, y, 1, 1] } : placeClicked(x, y) ?? null); }} onMouseLeave={() => setHover(null)}
          role="img" aria-label={`The colosseum grounds, ${time}`}>
          <defs>
            <clipPath id="grounds-pen"><rect x={PEN.x} y={PEN.y} width={PEN.w} height={PEN.h} /></clipPath>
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
            <ScryingScreen result={screenResult(history)} />
            {look.tint && <rect className="grounds-tint" width={W} height={H} fill={look.tint} opacity={look.opacity} pointerEvents="none" />}
            {look.lights && LIGHTS.map(([x, y, r], k) => (
              <circle key={k} className="grounds-light" cx={x * T} cy={y * T} r={r * T} fill="url(#grounds-lamp)" opacity={time === 'night' ? 0.75 : 0.4} pointerEvents="none" />
            ))}
            {label?.area && (
              <text className="grounds-label" x={(label.area[0] + label.area[2] / 2) * T} y={Math.max(camY + 14, label.area[1] * T + 14)} textAnchor="middle">
                {label.name}
                {signText(label) && <tspan className="grounds-sign" x={(label.area[0] + label.area[2] / 2) * T} dy={15}>{signText(label)}</tspan>}
              </text>
            )}
          </g>
        </svg>
        <div className="grounds-time" title={look.text}>{TIME_ICON[time]} {time[0].toUpperCase() + time.slice(1)}</div>
        {quests && <button className="grounds-log-btn" onClick={() => setLogOpen((o) => !o)} title="Quest log (Q)">📜 Tasks{openTasks ? ` (${openTasks})` : ''}</button>}
        {logOpen && quests && (
          <div className="panel grounds-log" role="dialog" aria-label="Quest log">
            <h3>📜 Tasks</h3>
            {!quests.log.length && <p className="small muted">No tasks yet. People with a <b>!</b> over their head have one for you: walk up and talk to them.</p>}
            <ul>
              {quests.log.map(({ q, state }) => (
                <li key={q.id} className={'grounds-log-' + state}>
                  <b>{q.title}</b> <span className="small muted">from {PEOPLE.find((p) => p.id === q.giver)?.name ?? q.giver}</span>
                  <span className={'grounds-log-state ' + state}>{state === 'complete' ? 'Done: hand it in' : state === 'active' ? 'In progress' : 'Handed in'}</span>
                  {state !== 'claimed' && <div className="small">{q.goal} Reward: {rewardText(q.reward, quests.level)}.</div>}
                </li>
              ))}
            </ul>
            <div className="grounds-choices"><button className="ghost" autoFocus onClick={() => setLogOpen(false)}>Close</button></div>
          </div>
        )}
        {dialog && (
          <div className={'panel grounds-dialog' + (pos[1] * T - camY > VH / 2 ? ' top' : '')} role="dialog" aria-label={dialog.name}>
            <h3>{dialog.name}</h3>
            {talk ? (
              <div className="grounds-talk" onClick={() => setShown(talk.line.length)}>
                <Portrait p={talk.person} />
                <p><b className="grounds-speaker">{talk.person.name}</b>{hint && <span className="grounds-hint-tag">💡 Hint</span>}{tq && <span className="grounds-task-tag">📜 {tq.kind === 'done' ? 'Task done' : 'Task'}: {tq.q.title}</span>}<br />{said.slice(0, shown)}<span className="grounds-rest" aria-hidden>{said.slice(shown)}</span></p>
              </div>
            ) : dialog.say && <p>{dialog.say}</p>}
            {tq?.kind === 'offer' && <p className="small grounds-task">Task: {tq.q.goal} Reward: {rewardText(tq.q.reward, quests?.level ?? 1)}.</p>}
            {tq?.kind === 'taken' && <p className="small grounds-task">Added to your tasks (📜, or press Q): {tq.q.goal}</p>}
            {tq?.kind === 'done' && <p className="small grounds-task">You receive: <b>{tq.reward}</b>.</p>}
            <div className="grounds-choices">
              {tq?.kind === 'offer' && <button autoFocus onClick={take}>Take the task</button>}
              {tq?.kind === 'give' && <button autoFocus onClick={() => claim(talk!.person, tq.q)}>Give the {(CONSUMABLES[tq.q.bring!]?.name ?? '').toLowerCase()}</button>}
              {!tq || tq.kind === 'taken' || tq.kind === 'done' ? dialog.opens?.map((o) => <button key={o.label} autoFocus={o === dialog.opens![0]} onClick={() => { close(); onOpen(o); }}>{o.label}</button>) : null}
              <button className="ghost" autoFocus={!dialog.opens?.length && !(tq?.kind === 'offer' || tq?.kind === 'give')} onClick={close}>{tq?.kind === 'offer' || tq?.kind === 'give' ? 'Not now' : 'Leave'}</button>
            </div>
          </div>
        )}
      </div>
      <p className="small muted grounds-hint">
        {here ? <>Here: <b>{here.name}</b>. Press Enter or click it to go in.</> : <>{look.text} Walk with the arrow keys or WASD, or click where to go. Step up to a door or a person and press Enter.{quests ? ' Q: your tasks.' : ''}</>}
      </p>
    </section>
  );
}
