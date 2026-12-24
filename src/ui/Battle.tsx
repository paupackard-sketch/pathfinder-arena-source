import { useEffect, useMemo, useRef, useState } from 'react';
import { DeckView, GameCard, PixelIcon } from './Codex';
import { actionArt } from './art';
import { cardForMenu, menuIcon, type CardData } from './cards';
import { itemArtFor, itemArtForMenu, menuSpell, spellSchoolOf } from './itemArt';
import { actTab, commandTop, DECK_TABS, deckTab, defaultTab, deckView, entryForAction, type DeckTab } from './deck';
import { canUndoMove, UNDOABLE } from '../engine/undo';
import {
  act, arenaOf, bodyOf, current, flankedBy, hpBarForViewer, hpForViewer, profileOf, enemiesOf, has, isConscious, isDead, movementBudget, reachableSquares, runSquares, runPath, runSpeed, threatens, moveCtx,
  IllegalAction, type Action, type BattleState, type Combatant, type LogEntry,
} from '../engine/combat';
import { BattleTour } from './BattleTour';
import { decidingBlow } from '../engine/boutLog';
import { popViews, popHold, type PopView } from './popups';
import { MessageBar, VictoryScene, boutSummary, useFrameQueue, type Frame, type SceneFigure } from './BattleWindows';
import { useLpcFigure } from './lpcCompose';
import { figureInputFor } from './lpcRecipe';
import { LPC_URL, lpcFigureFor } from './lpcFigures';
import { spriteFor } from './sprites';
import { aiStep, applyEntry, type Entry } from '../net/teamBout';
import { actionMenu, type MenuEntry, type TargetPreview } from '../engine/preview';
import type { BombVariant } from '../engine/data/alchemy';
import { canStand, distanceFt, footprint, inside, key, pathTo, rangedCover, terrainAt } from '../engine/grid';
import { anchorFor } from './moveSquares';

/** B4: the action an entry costs, as a short chip in the command menu ("Std", "Full", "Move", "Swift", "Free", "5 ft"). */
const COST_SHORT: Record<string, string> = { standard: 'Std', full: 'Full', move: 'Move', swift: 'Swift', free: 'Free', '5-ft': '5 ft' };
import { Forecast, forecastOf } from './Forecast';
import { squareLabel } from '../engine/data/arenas';
import type { Pos } from '../engine/types';
import type { ManeuverId } from '../engine/maneuvers';
import type { AttackManeuver, ToggleKey } from '../engine/combat';
import { AOO_STANCES, aooProfile } from '../engine/combat';
import { interpret } from '../engine/intent';
import { coach } from '../engine/coach';
import { MapView, type Overlay } from './MapView';
import { keyHints, legendFor, LEGEND_TEXT, promptText } from './keyHints';
import { winGoal } from './winGoal';
import { tileInfo } from './tileInfo';
import { nextUnit, steppable } from './nextUnit';
import { areaCatch, catchNames } from './areaWarn';
import { areaSquares, planSpell, concentrationBonus } from '../engine/magic';
import { SPELLS } from '../engine/data/spells';
import { CombatantPanel } from './Sheet';
import { Portrait } from './Portrait';
import { parseCommand, HELP } from './commands';
import { playSfx } from './audio';
import { useGamepad } from './gamepad';
import { BEAT, IMPACT, animMs, setAnimScale } from './animTime';
import './battleFull.css';
import { threatLines } from './threatLines';
import { actionsSince, addMark, markKey, rewindTo, rewindsLeft, type TurnMark } from './rewind';
import { hasFlag } from '../engine/effects';
import { AI_DELAY, ANIM_SCALE, needsConfirm, type Settings } from './settings';
import { captionFor, endingSoon, turnNumbers } from './turnOrder';
import { latestBanner, type AbilityBanner } from './bannerPick';

type Mode = null | { kind: 'target'; entry: MenuEntry } | { kind: 'square'; entry: MenuEntry };
interface LocalMsg { id: string; text: string; error?: boolean; at: number }

const pct = (x: number) => `${Math.round(x * 100)}%`;
const sgn = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

/** Full-screen battle: the panels that open from the icons at the side of the map, one at a time. */
type SidePanel = 'info' | 'act' | 'coach' | 'log' | 'options';

/** The engine action for a square chosen on a movement card (M2/M3). */
function moveAction(id: string, path: Pos[]): Action {
  if (id === 'withdraw') return { type: 'withdraw', path };
  if (id === 'doubleMove') return { type: 'doubleMove', path };
  if (id === 'run') return { type: 'run', to: path[path.length - 1] };
  return { type: 'move', path };
}

/** P3: the foes `actor` would flank standing at `at` (each with the ally across it), not counting hidden foes. */
function flanks(st: BattleState, actor: Combatant, at: { x: number; y: number }): { at: { x: number; y: number }; ally: string; foe: string }[] {
  const me = at.x === actor.pos.x && at.y === actor.pos.y ? actor : { ...actor, pos: at };
  return enemiesOf(st, actor).filter((e) => !(e.controller !== 'human' && hasFlag(e.effects, 'invisible'))).flatMap((e) => {
    const ally = flankedBy(st, me, e);
    return ally ? [{ at, ally: ally.id, foe: e.id }] : [];
  });
}

/** Online team bout: this screen plays the shared list of entries at its own pace, and adds my own moves to it. */
export interface OnlineBout {
  log: Entry[]; /** Entries already in `initial`. */ from: number;
  /** My gladiator's id and side. */ me: string; side: 'A' | 'B'; duel: boolean;
  /** Sends my move; false when it can't be done (any more). */ act: (e: Entry) => boolean;
  pass: (to: 'ai' | 'human', id?: string) => void;
  /** The player behind a gladiator. */ nameOf: (id: string) => string | undefined;
  /** The host may let the computer play for somebody who doesn't answer. */ canPassOthers: boolean;
}

export function Battle({ online, initial, settings, onSettings, onRematch, onRestart, onExit, onOver, onFinish, onSave, teamNames, aids, rewinds, onRewind, onOpenSettings }: {
  online?: OnlineBout;
  /** The full-screen battle covers the top bar, so it has its own way to the settings. */
  onOpenSettings?: () => void;
  /** Campaign bouts: is beginner help on (decides the 'auto' confirm click)? Undefined elsewhere. */
  aids?: boolean;
  /** Rewinds allowed this bout (rewind.ts rewindCharges; the App decides by mode and difficulty). */
  rewinds?: number;
  /** A rewind took a finished bout back into play (the App puts the battle music back). */
  onRewind?: () => void;
  initial: BattleState; settings: Settings; onSettings: (s: Settings) => void; onRematch: () => void; onExit: () => void;
  onOver?: (humanWon: boolean) => void;
  /** Put the bout back to its very start (round 1 only; the App decides when it is allowed). */
  onRestart?: () => void;
  /** Campaign bouts: hand the finished battle back (rewards are banked by the campaign). */
  onFinish?: (st: BattleState) => void;
  /** T-O1: called with the battle after every change (the App saves it so a reload can resume the bout). */
  onSave?: (st: BattleState) => void;
  /** Hot-seat: who plays each team (shown on the "pass the device" screen). */
  teamNames?: Partial<Record<string, string>>;
}) {
  const [st, setSt] = useState(initial);
  const [mode, setMode] = useState<Mode>(null);
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [hover, setHover] = useState<Pos | null>(null);
  /** Hover changes only when the square under the mouse changes (no re-render on every pixel of mouse movement). */
  const hoverSquare = (p: Pos | null) => { setKb(false); setHover((o) => (o === p || (o && p && o.x === p.x && o.y === p.y) ? o : p)); };
  // keyboard / gamepad cursor (D8 input map): arrows move a cursor square while you pick a square or a target
  const [kb, setKb] = useState(false);
  // "Again": the last action card each of your figures picked, offered at the top of the menu beside it (less menu surfing)
  const lastCard = useRef<Record<string, string>>({});
  useGamepad(settings.gamepad);
  useEffect(() => { if (!mode) setKb(false); }, [mode]);
  // T-S2: hold the "speed up" button (or Shift) to run the other side's turns quickly.
  const [fast, setFast] = useState(false);
  setAnimScale(fast ? 1 : ANIM_SCALE[settings.animSpeed]);
  // T-S3: the Sides view (F)
  const [showSides, setShowSides] = useState(false);
  // P4: flat tactical view: plain squares and round tokens, no tall art (V); remembered for the browser tab
  const [flat, setFlat] = useState(() => { try { return sessionStorage.getItem('pfarena.flatView') === '1'; } catch { return false; } });
  useEffect(() => { try { sessionStorage.setItem('pfarena.flatView', flat ? '1' : '0'); } catch { /* private mode */ } }, [flat]);
  // T-S4: an area spell aimed at a square that would also catch an ally waits for a second click there.
  const [aimSquare, setAimSquare] = useState<Pos | null>(null);
  useEffect(() => { setAimSquare(null); }, [mode]);
  const [pending, setPending] = useState<{ pos: Pos; path: Pos[]; provokes: number } | null>(null);
  const [local, setLocal] = useState<LocalMsg[]>([]);
  const [input, setInput] = useState('');
  const [showResult, setShowResult] = useState(true);
  // Feedback 2026-12-23: the map fills the screen; everything else opens from an icon
  const full = settings.battleLayout === 'full';
  const [panel, setPanel] = useState<SidePanel | null>(null);
  const openPanel = (p: SidePanel) => { setSheetOpen(false); setPanel((o) => (o === p ? null : p)); };
  const [hoverEntry, setHoverEntry] = useState<MenuEntry | null>(null);
  const [interp, setInterp] = useState<{ action: Action; summary: string; text: string } | null>(null);
  const [tab, setTab] = useState<DeckTab>('attack');
  const [showAll, setShowAll] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  // The full log is a setting; with it off, the log button opens it for a look.
  const [logPeek, setLogPeek] = useState(false);
  const logShown = settings.fullLog || logPeek;
  const [ruleCard, setRuleCard] = useState<CardData | null>(null);
  const [deckOpen, setDeckOpen] = useState(false);
  // Two-step targeting: the first click on a lit figure aims (forecast shown), the second click or Confirm acts.
  const [aim, setAim] = useState<string | null>(null);
  // Command menu (plan step 2): the top level is Move · Act ▸ · End turn · Status; Move and Act open the cards.
  const [cmd, setCmd] = useState<'top' | 'move' | 'act'>('top');
  // B1 (playtest 2026-12-17): FFT-style cascading windows beside the figure. 'groups' = the Act groups are open;
  // a tab id = that group's actions are open too. lastFly remembers where Esc returns to after a card was picked.
  const [fly, setFly] = useState<'groups' | DeckTab | null>(null);
  const lastFly = useRef<'groups' | DeckTab | null>(null);
  const [flyHint, setFlyHint] = useState<MenuEntry | null>(null);
  const cascade = settings.floatMenu && settings.cascadeMenu;
  // Undo move: the state from before the last move of this turn, while that move rolled and revealed nothing.
  const [undo, setUndo] = useState<{ snap: BattleState; ok: boolean; reason?: string } | null>(null);
  // Rewind (rewind.ts): the starts of your recent turns, to go back to a few times per bout.
  const charges = settings.rewind ? (rewinds ?? 0) : 0;
  const [marks, setMarks] = useState<TurnMark[]>(() =>
    initial.round === 1 && !initial.log.some((e) => e.kind === 'narration' && e.actor) && current(initial).controller === 'human' ? addMark([], initial) : []);
  const markSeen = useRef(markKey(initial));
  useEffect(() => {
    const k = markKey(st);
    if (k === markSeen.current) return;
    markSeen.current = k;
    if (!st.over && current(st).controller === 'human') setMarks((m) => addMark(m, st));
  }, [st.round, st.turnIdx, !!st.over]); // eslint-disable-line react-hooks/exhaustive-deps
  const [rewindOpen, setRewindOpen] = useState(false);
  // T-H4: the goal banner at the start of a bout. It closes on a click, on the first human action, or after 5 s.
  const [bannerOpen, setBannerOpen] = useState(() => initial.round === 1 && !(initial.pops?.length) && !initial.log.some((e) => e.kind === 'narration' && e.actor)); // only at the real start of a bout, not after Resume
  useEffect(() => {
    if (!bannerOpen) return;
    const t = setTimeout(() => setBannerOpen(false), 5000);
    return () => clearTimeout(t);
  }, [bannerOpen]);
  // After an undo the message window says so (instead of still showing the move that was taken back).
  const [undoFrame, setUndoFrame] = useState<Frame | null>(null);
  const lastSfx = useRef(initial.log.length);
  // Caption over the figure that just acted (action name, about 1.5 s).
  const [caption, setCaption] = useState<{ id: string; text: string; key: number } | null>(null);
  // B6.1: the ability banner over the map (spells and special actions)
  const [banner, setBanner] = useState<AbilityBanner | null>(null);
  const lastBannerLog = useRef(st.log.length);
  useEffect(() => {
    const fresh = st.log.slice(lastBannerLog.current); lastBannerLog.current = st.log.length;
    const b = latestBanner(fresh, st);
    // the same caster using the same thing again (a cantrip every turn) gets no second banner in a row
    if (b) setBanner((prev) => (prev && prev.by === b.by && prev.text === b.text ? prev : b));
  }, [st.log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const aiGuard = useRef<{ turn: string; n: number }>({ turn: '', n: 0 });
  const played = useRef(online?.from ?? 0); // online: how many entries this screen has shown
  const logRef = useRef<HTMLDivElement>(null);

  const actor = current(st);
  const nums = turnNumbers(st);
  const humanTurn = !st.over && actor.controller === 'human' && (!online || actor.id === online.me);
  const friendTurn = !st.over && actor.controller === 'human' && !humanTurn;
  // Odds over each figure that can be aimed at, while a target card is chosen.
  const aimTags: Record<string, string> = {};
  if (humanTurn && mode?.kind === 'target') for (const t of mode.entry.targets ?? []) if (t.ok) {
    const dmg = forecastOf(mode.entry, t, true).dmg;
    aimTags[t.targetId] = `${Math.round(t.hit * 100)}%${full && dmg !== undefined ? ` · ${dmg} dmg` : ''}`;
  }
  const frame = useFrameQueue(st, fast || settings.aiSpeed === 'instant' ? 120 : Math.max(650, AI_DELAY[settings.aiSpeed] * 1.4), online?.side);
  // Map pop-ups: results from the latest step float over the tokens for a moment.
  const popSeen = useRef(initial.popSeq ?? 0);
  const fastRef = useRef(false);
  fastRef.current = fast;
  const [flash, setFlash] = useState<PopView[]>([]);
  useEffect(() => {
    const fresh = (st.pops ?? []).filter((p) => p.id > popSeen.current);
    popSeen.current = st.popSeq ?? 0;
    if (!fresh.length) return;
    setFlash(popViews(fresh).slice(-8));
    const tm = setTimeout(() => setFlash([]), popHold(fastRef.current) + (fastRef.current ? 0 : animMs(IMPACT) + 600));
    return () => clearTimeout(tm);
  }, [st]);
  const menu = useMemo(() => (humanTurn ? actionMenu(st) : []), [st, humanTurn]);
  const hints = keyHints({ humanTurn, cmd, mode: mode ? mode.kind : 'none', aimed: !!aim || !!aimSquare, canUndo: !!undo?.ok, canRewind: rewindsLeft(st, charges) > 0, canAgain: !!(humanTurn && lastCard.current[actor.id] && menu.some((e) => e.id === lastCard.current[actor.id] && e.available)), confirm: settings.confirmTargets === 'always' });
  // The coach thinks with the opponents' own AI on a copy of the state, so it never changes the battle.
  const advice = useMemo(() => (humanTurn && settings.coach ? coach(structuredClone(st)) : null), [st, humanTurn, settings.coach]);
  const arena = arenaOf(st);
  // A new turn opens the deck on the coach's pick (or the first tab with something to do).
  const turnKey = `${st.round}:${actor.id}`;
  useEffect(() => {
    if (!humanTurn) return;
    setTab(defaultTab(menu, advice ? entryForAction(menu, advice.action) : undefined));
    setShowAll(false);
    setCmd('top');
    setFly(null); lastFly.current = null;
  }, [turnKey, humanTurn]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hot-seat: when people on different teams share the screen, hide the board between their turns.
  const hotSeat = useMemo(() => !online && new Set(Object.values(initial.combatants).filter((c) => c.controller === 'human').map((c) => c.team)).size > 1, [initial]);
  const lastHumanTeam = useRef<string | null>(null);
  const [curtain, setCurtain] = useState(false);
  useEffect(() => {
    if (!hotSeat || !humanTurn) return;
    if (lastHumanTeam.current !== actor.team) setCurtain(true);
    lastHumanTeam.current = actor.team;
  }, [turnKey, humanTurn]); // eslint-disable-line react-hooks/exhaustive-deps

  const say = (text: string, error = false) => setLocal((m) => [...m, { id: `${Date.now()}-${Math.random()}`, text, error, at: st.log.length }]);

  const doAct = (a: Action) => {
    setInterp(null);
    if (humanTurn) setBannerOpen(false); // T-H4: the goal banner closes on the first action
    try {
      if (online && a.type === 'concede') return say('In a team you can’t concede for everybody. You can let the computer play for you (⚙ Options).', true);
      const next = act(st, a);
      if (online) {
        if (online.log.length !== played.current || !online.act(JSON.parse(JSON.stringify({ act: a })))) return say('One moment, the others are catching up…', true);
        played.current++;
      }
      setSt(next);
      setUndoFrame(null);
      if (UNDOABLE.has(a.type)) setUndo({ snap: st, ...canUndoMove(st, next, a) });
      else if (a.type !== 'say') setUndo(null);
      if (a.type !== 'toggle' && a.type !== 'say') { setMode(null); setPending(null); setAim(null); setCmd('top'); setFly(null); lastFly.current = null; }
    } catch (e) {
      if (e instanceof IllegalAction) say(e.message, true); else { console.error(e); say(String(e), true); }
    }
  };

  // Sound for new log entries
  useEffect(() => {
    const fresh = st.log.slice(lastSfx.current);
    lastSfx.current = st.log.length;
    // the sound of a blow waits for the blow to land
    const lands = new Set(['hit', 'crit', 'miss', 'down', 'shield']);
    if (settings.sfx > 0) fresh.filter((e) => e.sfx).slice(-3).forEach((e, i) => setTimeout(() => playSfx(e.sfx!), i * 160 + (lands.has(e.sfx!) ? animMs(IMPACT) : 0)));
    const cap = [...fresh].reverse().find((e) => e.kind === 'narration' && e.actor);
    const text = cap ? captionFor(cap) : undefined;
    if (!cap || !text) return;
    setCaption({ id: cap.actor!, text, key: cap.id });
    const tm = setTimeout(() => setCaption(null), 2400);
    return () => clearTimeout(tm);
  }, [st.log.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // T-O1: autosave after every action, AI action and turn change (and once when the bout opens).
  useEffect(() => { onSave?.(st); }, [st]); // eslint-disable-line react-hooks/exhaustive-deps

  // Victory / game-over music
  useEffect(() => {
    if (!st.over) return;
    const humans = Object.values(st.combatants).filter((c) => c.controller === 'human');
    const humanWon = online ? st.over!.winner === online.side : humans.length === 0 ? true : humans.some((c) => c.team === st.over!.winner);
    onOver?.(humanWon);
  }, [!!st.over]); // eslint-disable-line react-hooks/exhaustive-deps

  // Autoscroll log
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [st.log.length, local.length]);

  // AI driver: after an attack or a spell it waits until that could be seen (Settings → Animation speed)
  const cueSeen = useRef(st.cueSeq ?? 0);
  useEffect(() => {
    if (st.over || actor.controller !== 'ai') return;
    const acted = (st.cueSeq ?? 0) > cueSeen.current && settings.animSpeed !== 'fast' && settings.battleFx !== 'off';
    const t = setTimeout(() => {
      cueSeen.current = st.cueSeq ?? 0;
      setSt(aiStep(st, aiGuard.current));
    }, fast ? 0 : settings.aiSpeed !== 'instant' && acted ? Math.max(AI_DELAY[settings.aiSpeed], animMs(BEAT)) : AI_DELAY[settings.aiSpeed]);
    return () => clearTimeout(t);
  }, [st, actor, settings.aiSpeed, fast]);

  // Online: what the other players did (or a gladiator passing to the computer and back), one entry after another.
  const entriesIn = online?.log.length ?? 0;
  useEffect(() => {
    if (!online || st.over || actor.controller !== 'human') return;
    const e = online.log[played.current];
    if (!e) return;
    const acted = (st.cueSeq ?? 0) > cueSeen.current && settings.animSpeed !== 'fast' && settings.battleFx !== 'off';
    const t = setTimeout(() => {
      cueSeen.current = st.cueSeq ?? 0;
      let r;
      try { r = applyEntry(st, undo?.ok ? undo.snap : null, e); } catch (err) { console.error(err); return; }
      played.current++;
      if ('undo' in e) setUndoFrame({ key: `undo-${Date.now()}`, who: actor.sb.name, team: actor.team, what: `${actor.sb.name} takes back the move`, lines: [] });
      else setUndoFrame(null);
      setUndo(r.undo ? { snap: r.undo, ok: true } : null);
      setMode(null); setPending(null); setAim(null);
      setSt(r.st);
    }, fast || 'to' in e ? 0 : acted ? Math.max(AI_DELAY[settings.aiSpeed], animMs(BEAT)) : Math.min(500, AI_DELAY[settings.aiSpeed]));
    return () => clearTimeout(t);
  }, [st, entriesIn, fast]); // eslint-disable-line react-hooks/exhaustive-deps
  // Waiting for somebody for a while: the host may let the computer play for them.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!friendTurn) return;
    const t = setTimeout(() => setSlow(true), 20000);
    return () => clearTimeout(t);
  }, [st, friendTurn]);

  // Hold Shift = hold the speed-up button; it lets go when your turn starts or the bout ends.
  useEffect(() => { if (humanTurn || st.over) setFast(false); }, [humanTurn, st.over]);
  useEffect(() => {
    const down = (ev: KeyboardEvent) => {
      const el = ev.target as HTMLElement | null;
      if (ev.key !== 'Shift' || (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable))) return;
      setFast(true);
    };
    const up = (ev: KeyboardEvent) => { if (ev.key === 'Shift') setFast(false); };
    const off = () => setFast(false);
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', off);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', off); };
  }, []);

  // Overlays for the map
  /** The figure standing on a square (large figures cover 2×2), for hover feedback. */
  const figureAt = (p?: Pos | null) => p ? Object.values(st.combatants).find((c) => { const n = footprint(c.sb.size); return p.x >= c.pos.x && p.x < c.pos.x + n && p.y >= c.pos.y && p.y < c.pos.y + n; })?.id : undefined;
  const overlay: Overlay = useMemo(() => {
    const hoverAt = hover;
    const o: Overlay = { classic: settings.mapColours === 'classic', cb: settings.mapColours === 'colourblind' };
    if (settings.showThreat && !st.over) {
      const th = new Set<string>();
      for (const e of enemiesOf(st, actor)) {
        for (let y = 0; y < arena.height; y++) for (let x = 0; x < arena.width; x++) {
          if (terrainAt(arena, { x, y }) === 'wall') continue;
          if (threatens(e, actor, { x, y })) th.add(key({ x, y }));
        }
      }
      o.threat = th;
    }
    if (mode?.kind === 'square' && mode.entry.id.startsWith('cast:')) {
      const [, spellId] = mode.entry.id.split(':');
      const p = aimSquare ?? pending?.pos ?? hover;
      if (p) {
        o.area = areaSquares(st, actor, SPELLS[spellId], p);
        o.targets = new Set(planSpell(st, actor, spellId, undefined, p).targets.map((t) => t.id));
      }
    } else if (mode?.kind === 'square') {
      const id = mode.entry.id;
      if (id === 'step') {
        const m = new Map<string, { cost: number; provokes: number }>();
        const ctx = moveCtx(st, actor);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const p = { x: actor.pos.x + dx, y: actor.pos.y + dy };
          if ((dx || dy) && canStand(ctx, p, true) && terrainAt(arena, p) !== 'difficult') m.set(key(p), { cost: 5, provokes: 0 });
        }
        o.reach = m;
        o.step = true; // M4
      } else if (id === 'run') {
        o.reach = runSquares(st, actor); // M3: straight lines only
      } else {
        const withdraw = id === 'withdraw';
        o.reach = reachableSquares(st, actor, withdraw || id === 'doubleMove' ? actor.sb.speed * 2 : movementBudget(st, actor), true, withdraw);
        // M2: on the Move card, the squares a double move would add show as a paler band
        if (id === 'move' && menu.some((e) => e.id === 'doubleMove' && e.available)) {
          const far = reachableSquares(st, actor, actor.sb.speed * 2, true, false);
          o.farBand = new Set([...far.keys()].filter((k) => !o.reach!.has(k)));
        }
      }
      // M1: a Large figure's end spaces are lit whole; pointing at any lit square picks the space that covers it
      o.moverSize = footprint(actor.sb.size);
      const hover = hoverAt && o.reach ? anchorFor(o.reach, hoverAt, o.moverSize, actor.pos) : null;
      if (hover && o.reach.has(key(hover)) && id !== 'step') o.path = (id === 'run' ? runPath(actor, hover) : pathTo(o.reach, hover)) ?? undefined;
      if (hover && o.reach.has(key(hover)) && !o.classic) o.cursor = hover;
      // threat lines: foes that get an AoO on the way (red) or can attack you where you stop (amber, dashed)
      if (hover && o.reach.has(key(hover)) && !o.classic && !(hover.x === actor.pos.x && hover.y === actor.pos.y)) {
        const path = id === 'step' ? [actor.pos, hover] : o.path;
        const ctx = moveCtx(st, actor);
        if (path) o.threatLines = threatLines(path, ctx.threat, (p) => enemiesOf(st, actor).filter((e) => threatens(e, actor, p)).map((e) => e.id), id === 'step' || id === 'withdraw')
          .filter((l) => { const f = st.combatants[l.id]; return f && !(f.controller !== 'human' && hasFlag(f.effects, 'invisible')); }); // never reveal a hidden foe
      }
      // P3: foes you would flank from the pointed square (with an ally across them)
      if (hover && o.reach.has(key(hover)) && !o.classic) o.flank = flanks(st, actor, hover);
    }
    if (mode?.kind === 'target') {
      const tps = mode.entry.targets ?? [];
      o.targets = new Set(tps.filter((t) => t.ok).map((t) => t.targetId)); if (aim) o.aimed = aim;
      // D8 phase 2 (B5): targets the card can't be used on stay visible, greyed; the reason shows on hover
      o.blocked = new Set(tps.filter((t) => !t.ok).map((t) => t.targetId));
      // charge: the straight path and the end square for the aimed foe, or the one under the pointer
      const focus = tps.find((t) => t.ok && t.targetId === (aim ?? figureAt(hover)));
      if (focus?.path && focus.dest) { o.path = [actor.pos, ...focus.path]; o.cursor = focus.dest; }
      // M5: a charge shows where it would end for every foe it can reach, not only the one under the pointer
      if (mode.entry.id.startsWith('charge')) { o.chargeEnds = tps.filter((t) => t.ok && t.dest && t !== focus).map((t) => t.dest!); o.moverSize = footprint(actor.sb.size); }
      // ranged weapons: first range increment and maximum range
      const w = actor.sb.weapons.find((x) => x.key === mode.entry.weapon);
      // P3: flanking with the aimed (or pointed) foe, from here or from a charge's end square; cover on ranged targets
      if (!o.classic && focus && (mode.entry.id.startsWith('charge') || (w?.kind === 'melee' && /^(attack|full):/.test(mode.entry.id))))
        o.flank = flanks(st, actor, focus.dest ?? actor.pos).filter((f) => f.foe === focus.targetId);
      if (!o.classic && w && w.kind !== 'melee' && /^(attack|full):/.test(mode.entry.id)) {
        const bodies = Object.values(st.combatants).filter((c) => !isDead(c)).map(bodyOf);
        o.cover = tps.filter((t) => t.ok).flatMap((t) => {
          const tc = st.combatants[t.targetId]; if (!tc) return [];
          const cv = rangedCover(arena, bodyOf(actor), bodyOf(tc), bodies);
          return cv.cover && !cv.total ? [{ id: tc.id, from: actor.pos, soft: cv.soft }] : [];
        });
      }
      if (w && w.kind !== 'melee' && w.rangeInc > 0 && /^(attack|full):/.test(mode.entry.id)) {
        const near = new Set<string>(), far = new Set<string>(), max = w.rangeInc * (w.kind === 'thrown' ? 5 : 10);
        for (let y = 0; y < arena.height; y++) for (let x = 0; x < arena.width; x++) {
          if (terrainAt(arena, { x, y }) === 'wall') continue;
          const d = distanceFt(actor.pos, actor.sb.size, { x, y }, 'medium');
          if (d === 0 || d > max) continue;
          far.add(key({ x, y })); if (d <= w.rangeInc) near.add(key({ x, y }));
        }
        o.range = { near, far };
      }
    }
    if (pending) { o.pending = pending.pos; o.path = pending.path; }
    if (kb && hover && mode) o.kbCursor = hover;
    return o;
  }, [st, mode, hover, pending, aimSquare, aim, kb, settings.showThreat, settings.mapColours]); // eslint-disable-line react-hooks/exhaustive-deps
  // D8 phase 1: the "what to do now" pill and the colour legend for this step.
  const prompt = promptText({
    over: st.over?.reason, humanTurn, actor: actor.sb.name, cmd, mode: mode ? mode.kind : 'none', label: mode?.entry.label,
    aimed: aim ? st.combatants[aim]?.sb.name : aimSquare ? 'square' : undefined,
    targets: mode?.kind === 'target' ? (mode.entry.targets ?? []).filter((t) => t.ok).length : undefined,
    ftLeft: mode?.kind === 'square' && overlay.reach && mode.entry.id !== 'step' && mode.entry.id !== 'withdraw' ? (mode.entry.id === 'run' ? runSpeed(actor) : mode.entry.id === 'doubleMove' ? actor.sb.speed * 2 : movementBudget(st, actor)) : undefined,
    provokePending: !!pending,
  });
  const legend = legendFor({ humanTurn, mode: mode ? mode.kind : 'none', far: !!overlay.farBand?.size, squareKind: overlay.step ? 'step' : overlay.reach ? 'move' : overlay.area ? 'area' : 'other', threat: !!overlay.threat, range: !!overlay.range, blocked: !!overlay.blocked?.size, lines: overlay.threatLines?.length ? { aoo: overlay.threatLines.some((l) => l.kind === 'aoo'), reach: overlay.threatLines.some((l) => l.kind === 'reach') } : undefined });

  /** One step back (Esc, or right-click on the map): rule card → aim → card → menu. False when already at the top. */
  const goBack = (): boolean => {
    if (ruleCard) setRuleCard(null);
    else if (aim) setAim(null);
    else if (aimSquare) setAimSquare(null);
    else if (mode || pending) { setMode(null); setPending(null); if (cascade && cmd === 'act' && lastFly.current) setFly(lastFly.current); }
    else if (fly) { if (fly !== 'groups') setFly('groups'); else { setFly(null); setCmd('top'); } setFlyHint(null); }
    else if (cmd !== 'top') setCmd('top');
    else if (full && (panel || sheetOpen)) { setPanel(null); setSheetOpen(false); }
    else return false;
    return true;
  };
  const onSquare = (p: Pos) => {
    if (mode?.kind === 'square' && mode.entry.id.startsWith('cast:')) {
      const [, spell, level, bonded] = mode.entry.id.split(':');
      // The first click aims (the preview shows who is caught); a second click on the same square casts.
      if (!(aimSquare && key(aimSquare) === key(p))) return setAimSquare(p);
      return doAct({ type: 'cast', spell, level: +level, point: p, ...(bonded ? { bonded: true } : {}) });
    }
    if (mode?.kind === 'square' && mode.entry.id === 'mnv:reposition') {
      // move the foe nearest to the chosen square
      const me = st.combatants[st.turn.actorId];
      const foe = enemiesOf(st, me).filter(isConscious).sort((a, b) => Math.hypot(a.pos.x - p.x, a.pos.y - p.y) - Math.hypot(b.pos.x - p.x, b.pos.y - p.y))[0];
      if (!foe) return say('No foe to reposition.', true);
      return doAct({ type: 'maneuver', maneuver: 'reposition', target: foe.id, to: p });
    }
    if (mode?.kind !== 'square' || !overlay.reach) return;
    p = anchorFor(overlay.reach, p, footprint(st.combatants[st.turn.actorId].sb.size), st.combatants[st.turn.actorId].pos) ?? p; // M1
    const r = overlay.reach.get(key(p));
    if (!r) return;
    const id = mode.entry.id;
    if (id === 'step') return doAct({ type: 'step', to: p });
    const path = id === 'run' ? runPath(st.combatants[st.turn.actorId], p) : pathTo(overlay.reach, p);
    if (!path) return;
    if (r.provokes > 0 && settings.confirmProvoke && !(pending && key(pending.pos) === key(p))) {
      setPending({ pos: p, path, provokes: r.provokes });
      return;
    }
    doAct(moveAction(id, path));
  };

  const onToken = (id: string) => {
    // Aiming at a square (area spells, reposition…): a click on a figure means its square (playtest 2026-11-30).
    if (mode?.kind === 'square' && (mode.entry.id.startsWith('cast:') || mode.entry.id === 'mnv:reposition')) {
      const who = st.combatants[id];
      if (who) return onSquare(who.pos);
    }
    if (mode?.kind === 'target') {
      const t = mode.entry.targets?.find((x) => x.targetId === id);
      if (t?.ok) { if (aim === id || !needsConfirm(settings, aids, t.aooRisk.length > 0)) return runTargeted(mode.entry, t); return setAim(id); }
      if (t) return say(t.reason ?? 'Not a valid target.', true);
    }
    openSheet(id);
  };

  const runTargeted = (entry: MenuEntry, t: TargetPreview) => {
    const [kind, weapon, lvl] = entry.id.split(':');
    const target = t.targetId;
    const a: Action =
      kind === 'cast' ? { type: 'cast', spell: weapon, level: +lvl, target, ...(entry.id.endsWith(':bonded') ? { bonded: true } : {}) } :
      kind === 'attack' ? { type: 'attack', target, weapon } :
      kind === 'full' ? { type: 'fullAttack', target, weapon, ...(lvl ? { maneuvers: [{ at: 0, maneuver: lvl as AttackManeuver }] } : {}) } :
      kind === 'charge' ? { type: 'charge', target, weapon } :
      kind === 'cdg' ? { type: 'coupDeGrace', target, weapon } :
      kind === 'grapple' ? { type: 'grapple', target } :
      kind === 'power' ? { type: 'domainPower', power: weapon, target } :
      kind === 'moon' ? { type: 'moonbeam', target } :
      kind === 'school' ? { type: 'schoolPower', target } :
      kind === 'hex' ? { type: 'hex', hex: weapon, target, option: (lvl || undefined) as 'ac' | 'attack' | 'saves' | undefined } :
      kind === 'wake' ? { type: 'wake', target } :
      kind === 'feint' ? { type: 'feint', target } :
      kind === 'twf' ? { type: 'fullAttack', target, weapon, twf: true } :
      kind === 'mnv' ? { type: 'maneuver', maneuver: weapon as ManeuverId, target } :
      kind === 'item' ? { type: 'useItem', item: weapon, target } :
      kind === 'bomb' ? { type: 'bomb', target, variant: weapon as BombVariant } :
      kind === 'bond' ? { type: 'huntersBond', target } :
      kind === 'perf' ? { type: 'perform', id: weapon as Extract<Action, { type: 'perform' }>['id'], target, skill: lvl || undefined } :
      kind === 'sug' ? { type: 'suggest', target, suggestion: weapon as Extract<Action, { type: 'suggest' }>['suggestion'] } :
      kind === 'flurry' ? { type: 'flurry', target, ki: weapon === 'ki', weapon: (actor.sb.weapons.find((w) => w.key === actor.wielded && w.kind === 'melee') ?? actor.sb.weapons.find((w) => w.weaponId === 'unarmed'))?.key ?? actor.wielded } :
      kind === 'sc' ?{ type: 'spellCombat', target, spell: weapon, level: +lvl, weapon: (actor.sb.weapons.find((w) => w.key === actor.wielded && w.kind === 'melee' && w.weaponId !== 'unarmed') ?? actor.sb.weapons.find((w) => w.kind === 'melee' && w.weaponId !== 'unarmed'))?.key ?? actor.wielded } :
      { type: 'trip', target };
    doAct(a);
  };

  const onMenu = (e: MenuEntry) => {
    setPending(null);
    setAim(null);
    if (!e.available) return say(e.reason ?? 'Not available now.', true);
    if (deckTab(e) !== 'move') lastCard.current[actor.id] = e.id;
    if (e.needs === 'target') return setMode(mode?.kind === 'target' && mode.entry.id === e.id ? null : { kind: 'target', entry: e });
    if (e.needs === 'square') return setMode(mode?.kind === 'square' && mode.entry.id === e.id ? null : { kind: 'square', entry: e });
    if (e.id.startsWith('cast:')) { const [, spell, level, bonded] = e.id.split(':'); return doAct({ type: 'cast', spell, level: +level, ...(bonded ? { bonded: true } : {}) }); }
    if (e.id === 'channel') return doAct({ type: 'channel' });
    if (e.id === 'school:protective_ward') return doAct({ type: 'schoolPower' });
    if (e.id.startsWith('delay:')) return doAct({ type: 'delay', after: e.id.slice(6) });
    if (e.id === 'ready:attack') return doAct({ type: 'ready', what: 'attack' });
    if (e.id.startsWith('ready:spell:')) { const [, , spell, level] = e.id.split(':'); return doAct({ type: 'ready', what: 'spell', spell, level: +level }); }
    if (e.id.startsWith('shake:')) return doAct({ type: 'shakeOff', effect: e.id.slice(6) });
    if (e.id.startsWith('pick:')) { const [, kind, idx] = e.id.split(':'); return doAct({ type: 'pickUp', kind: kind as 'weapon' | 'shield', index: +idx }); }
    if (e.id === 'hide') return doAct({ type: 'hide' });
    if (e.id === 'search') return doAct({ type: 'search' });
    if (e.id.startsWith('item:')) return doAct({ type: 'useItem', item: e.id.slice(5) });
    if (e.id === 'mutagen') return doAct({ type: 'mutagen' });
    if (e.id === 'arcane:enhance') return doAct({ type: 'arcaneEnhance' });
    if (e.id === 'stun:ready') return doAct({ type: 'stunningFist' });
    if (e.id === 'smite:ready') return doAct({ type: 'channelSmite' });
    if (e.id === 'ko:ready') return doAct({ type: 'knockout' });
    if (e.id === 'swash:double') return doAct({ type: 'preciseDouble' });
    if (e.id.startsWith('rev:')) return doAct({ type: 'revelation', id: e.id.slice(4) });
    if (e.id.startsWith('flex:')) return doAct({ type: 'martialFlex', feat: e.id.slice(5) });
    if (e.id === 'ki:dodge') return doAct({ type: 'kiDodge' });
    if (e.id === 'flicker') return doAct({ type: 'flicker' });
    if (e.id.startsWith('recall:')) { const [, spell, level] = e.id.split(':'); return doAct({ type: 'spellRecall', spell, level: +level }); }
    if (e.id === 'rage:on' || e.id === 'rage:off') return doAct({ type: 'rage', on: e.id === 'rage:on' });
    if (e.id === 'perf:end') return doAct({ type: 'endPerformance' });
    if (e.id === 'luck:on' || e.id === 'luck:off') return doAct({ type: 'luck', on: e.id === 'luck:on' });
    if (e.id.startsWith('perf:')) return doAct({ type: 'perform', id: e.id.slice(5) as Extract<Action, { type: 'perform' }>['id'] });
    if (e.id.startsWith('sla:'))return doAct({ type: 'sla', spell: e.id.slice(4) });
    if (e.id.startsWith('edge:')) {
      if (!window.confirm('Cross the death-ward cage? Your magic is dispelled and you take 100 damage (and 100 more each round you stay). This will almost certainly kill your gladiator.')) return;
      const [x, y] = e.id.slice(5).split(',').map(Number);
      return doAct({ type: 'crossEdge', to: { x, y } });
    }
    if (e.id.startsWith('grapple:')) return doAct({ type: 'grappleAction', mode: e.id.slice(8) as 'damage' | 'pin' | 'release' });
    if (e.id === 'escape') return doAct({ type: 'escape' });
    if (e.id === 'totalDefense') return doAct({ type: 'totalDefense' });
    if (e.id === 'standUp') return doAct({ type: 'standUp' });
    if (e.id.startsWith('draw:')) return doAct({ type: 'draw', weapon: e.id.slice(5) });
    if (e.id.startsWith('drop:')) return doAct({ type: 'drop', weapon: e.id.slice(5) });
  };

  const submit = () => {
    const text = input.trim();
    if (!text) return;
    setInput('');
    if (!humanTurn && !text.startsWith('/')) { say(`(You mutter: "${text}")`); return; }
    if (!humanTurn) return say("It's not your turn.", true);
    if (text.startsWith('/')) {
      const r = parseCommand(st, text);
      if (typeof r === 'string') return say(r, !r.startsWith('Commands'));
      return doAct(r);
    }
    // Plain language: interpret, then ask before acting (speech goes straight to the log).
    const it = interpret(st, text);
    if (it.kind === 'speech') return doAct({ type: 'say', text: it.text });
    if (it.kind === 'unclear') return say(it.reason, true);
    setInterp({ action: it.action, summary: it.summary, text });
  };

  // Keep mode entry fresh after state changes
  useEffect(() => {
    if (!mode) return;
    const e = menu.find((m) => m.id === mode.entry.id);
    if (!e || !e.available) setMode(null);
    else if (e !== mode.entry) setMode({ ...mode, entry: e } as Mode);
  }, [menu]); // eslint-disable-line react-hooks/exhaustive-deps

  const viewed = st.combatants[selectedId ?? ''] ?? actor;
  // Forecast strip: the aimed target, else the figure under the pointer.
  const under = hover ? Object.values(st.combatants).filter((c) => inside({ pos: c.pos, size: c.sb.size }, hover)) : [];
  const hoveredId = (under.find(isConscious) ?? under[0])?.id;
  const fcEntry = mode?.kind === 'target' ? mode.entry : undefined;
  // With no card chosen, the figure picked with Tab (or a click) shows in the right-hand panel when the pointer is elsewhere.
  const pickedId = !mode && selectedId && st.combatants[selectedId] && steppable(st, st.combatants[selectedId]) ? selectedId : undefined;
  const fcId = aim ?? hoveredId ?? pickedId;
  const fcTp = fcEntry && fcId ? fcEntry.targets?.find((x) => x.targetId === fcId) : undefined;
  // Area spell aimed at a square: who it would catch (T-S4). The aimed square sticks; otherwise the square under the pointer.
  const areaAt = mode?.kind === 'square' && mode.entry.id.startsWith('cast:') ? aimSquare ?? hover : null;
  const areaAim = areaAt && mode?.kind === 'square' ? (() => {
    const spell = mode.entry.id.split(':')[1];
    const c = areaCatch(st, actor, spell, areaAt);
    return { spell: SPELLS[spell]?.name ?? spell, at: squareLabel(arena, areaAt), foes: catchNames(c.foes, actor), allies: c.harmful ? catchNames(c.allies, actor) : '', aimed: !!aimSquare, reason: c.reason };
  })() : undefined;
  const fcOther = fcId && fcId !== actor.id ? st.combatants[fcId] : undefined;
  const coachId = advice ? entryForAction(menu, advice.action) : undefined;
  const deck = deckView(menu, tab, showAll);
  const top = commandTop(menu, coachId);
  const actTabs = deck.tabs.filter((tb) => tb.total > 0 && (cmd === 'move' ? tb.id === 'move' : tb.id !== 'move'));

  // Keyboard: 1–9 pick a card in the open tab, Enter confirms (first target) or ends the turn, Esc cancels.
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const el = ev.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === 'Escape') { if (rewindOpen) setRewindOpen(false); else goBack(); return; }
      if (rewindOpen) return;
      // T-S3: F = sides, Tab = next unit, Space = back to you (also on the other side's turn).
      if (!st.over && !curtain && !ruleCard && !interp && !settings.battleTour) {
        if (ev.key === 'f' || ev.key === 'F') { ev.preventDefault(); setShowSides((v) => !v); return; }
        if (ev.key === 'v' || ev.key === 'V') { ev.preventDefault(); setFlat((v) => !v); return; }
        if (ev.key === 'Tab' && !ev.shiftKey) { ev.preventDefault(); const id = nextUnit(st, selectedId); setSelectedId(id === actor.id ? undefined : id); return; }
        if (ev.key === ' ' && !(el && el.tagName === 'BUTTON')) { ev.preventDefault(); setSelectedId(undefined); return; }
      }
      if (!humanTurn || curtain || ruleCard || interp || settings.battleTour) return;
      if (ev.key === 'Backspace' && cmd !== 'top' && !mode && !pending) { ev.preventDefault(); setCmd('top'); return; }
      if ((ev.key === 'a' || ev.key === 'A') && cmd === 'top' && !mode && quick) { ev.preventDefault(); quickAttack(); return; }
      if ((ev.key === 'r' || ev.key === 'R') && again && cmd === 'top' && !mode) { ev.preventDefault(); repeatLast(); return; }
      if ((ev.key === 'u' || ev.key === 'U') && undo && cmd === 'top') { ev.preventDefault(); undoMove(); return; }
      if ((ev.key === 't' || ev.key === 'T') && charges > 0 && cmd === 'top' && !mode) { ev.preventDefault(); setRewindOpen((v) => !v); return; }
      if (cmd === 'top' && /^[1-4]$/.test(ev.key)) {
        ev.preventDefault();
        if (ev.key === '1' && top.move.lit) openCmd('move')
        else if (ev.key === '2' && top.act.lit) { if (cascade) { setMode(null); setCmd('act'); setFly('groups'); lastFly.current = 'groups'; } else openCmd('act'); }
        else if (ev.key === '3') doAct({ type: 'endTurn' });
        else if (ev.key === '4') openSheet(actor.id);
        return;
      }
      if (cmd !== 'top' && /^[1-9]$/.test(ev.key)) {
        const e = deck.shown[+ev.key - 1];
        if (e) { ev.preventDefault(); onMenu(e); }
        return;
      }
      // A focused button keeps its own Enter, except the action cards (focus stays on the card you just picked).
      // arrows: move the cursor square (only while picking a square or a target, like FFT's cursor)
      const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[ev.key];
      // [ / ]: cycle the valid targets (nearest first) while aiming; otherwise zoom (the gamepad's shoulder buttons)
      if (ev.key === '[' || ev.key === ']') {
        ev.preventDefault();
        if (mode?.kind === 'target' && !pending) {
          const ids = (mode.entry.targets ?? []).filter((x) => x.ok && x.targetId).map((x) => st.combatants[x.targetId!]).filter(Boolean)
            .sort((a, b) => Math.hypot(a.pos.x - actor.pos.x, a.pos.y - actor.pos.y) - Math.hypot(b.pos.x - actor.pos.x, b.pos.y - actor.pos.y) || a.id.localeCompare(b.id));
          if (!ids.length) return;
          const cur = kb && hover ? figureAt(hover) : undefined;
          const i = ids.findIndex((c) => c.id === cur);
          const next = ids[i < 0 ? (ev.key === ']' ? 0 : ids.length - 1) : (i + (ev.key === ']' ? 1 : -1) + ids.length) % ids.length];
          setHover({ ...next.pos }); setKb(true);
        } else window.dispatchEvent(new KeyboardEvent('keydown', { key: ev.key === ']' ? '+' : '-' }));
        return;
      }
      // up/down with nothing to aim: step through the menu beside the figure, the deck's commands or the cards
      if ((ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && !mode && !pending && humanTurn) {
        const list = [...document.querySelectorAll<HTMLButtonElement>(cmd === 'top' ? '.actor-menu button, .cmd-menu .cmd' : '.action-card')]
          .filter((b) => !b.disabled && b.offsetParent !== null);
        const own = cmd === 'top' && list.some((b) => b.closest('.actor-menu')) ? list.filter((b) => b.closest('.actor-menu')) : list;
        if (own.length) {
          ev.preventDefault();
          const i = own.indexOf(document.activeElement as HTMLButtonElement);
          const next = own[i < 0 ? (ev.key === 'ArrowDown' ? 0 : own.length - 1) : (i + (ev.key === 'ArrowDown' ? 1 : -1) + own.length) % own.length];
          next.focus();
        }
        return;
      }
      if (step && mode && !pending) {
        ev.preventDefault();
        const from = kb && hover ? hover : actor.pos;
        const p = { x: Math.max(0, Math.min(arena.width - 1, from.x + step[0])), y: Math.max(0, Math.min(arena.height - 1, from.y + step[1])) };
        setHover(p); setKb(true);
        return;
      }
      if (ev.key === 'Enter' && pending && !(el && el.tagName === 'BUTTON')) {
        // the provoke warning is showing: Enter = "Move anyway" (Esc = Cancel)
        ev.preventDefault(); doAct(moveAction(mode?.entry.id ?? 'move', pending.path)); return;
      }
      if (ev.key === 'Enter' && kb && hover && mode && !(el && el.tagName === 'BUTTON' && !el.classList.contains('action-card'))) {
        ev.preventDefault();
        if (mode.kind === 'square') onSquare(hover);
        else { const id = figureAt(hover); if (id) onToken(id); else say('No figure on that square.', true); }
        return;
      }
      if (ev.key === 'Enter' && !(el && el.tagName === 'BUTTON' && !el.classList.contains('action-card'))) {
        if (mode?.kind === 'target') {
          const first = (mode.entry.targets ?? []).find((x) => x.ok && (!aim || x.targetId === aim));
          if (first) { ev.preventDefault(); runTargeted(mode.entry, first); }
        } else if (mode?.kind === 'square' && aimSquare && mode.entry.id.startsWith('cast:')) {
          ev.preventDefault(); const [, spell, level, bonded] = mode.entry.id.split(':'); doAct({ type: 'cast', spell, level: +level, point: aimSquare, ...(bonded ? { bonded: true } : {}) });
        } else if (!mode && !pending) { ev.preventDefault(); doAct({ type: 'endTurn' }); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const undoMove = () => {
    if (!undo?.ok) return say(undo?.reason ?? 'Nothing to undo.', true);
    if (online) { if (online.log.length !== played.current || !online.act({ undo: true })) return say('That move can’t be taken back any more.', true); played.current++; }
    setSt(undo.snap); setUndo(null);
    setUndoFrame({ key: `undo-${Date.now()}`, who: actor.sb.name, team: actor.team, what: `${actor.sb.name} takes back the move`, lines: [] }); setMode(null); setPending(null); setAim(null); setCmd('top');
    say('Move undone.');
  };
  const rewindLeft = rewindsLeft(st, charges);
  const doRewind = (k: string) => {
    const r = rewindTo(st, marks, k, charges);
    if (!r) return;
    const who = r.st.combatants[r.st.order[r.st.turnIdx]];
    const wasOver = !!st.over;
    markSeen.current = markKey(r.st);
    setSt(r.st); setMarks(r.marks); setUndo(null); setRewindOpen(false); setShowResult(true);
    setMode(null); setPending(null); setAim(null); setCmd('top');
    setLocal((m) => m.filter((x) => x.at <= r.st.log.length));
    setUndoFrame({ key: `rewind-${Date.now()}`, who: who.sb.name, team: who.team, what: `Time turns back: round ${r.st.round}, ${who.sb.name}’s turn`, lines: [] });
    const left = rewindsLeft(r.st, charges);
    setLocal((m) => [...m, { id: `rw-${Date.now()}`, text: `⟲ Rewound to round ${r.st.round}, ${who.sb.name}’s turn. ${left ? `${left} rewind${left === 1 ? '' : 's'} left this bout.` : 'No rewinds left this bout.'} The dice are the same: the same choices bring the same rolls.`, at: r.st.log.length }]);
    if (wasOver) onRewind?.();
  };
  const openCmd = (to: 'move' | 'act') => {
    setMode(null); setPending(null); setAim(null);
    setTab(to === 'move' ? 'move' : actTab(menu, tab, coachId));
    setShowAll(false);
    setCmd(to);
    // Move lights the blue squares at once (a normal move); the step / withdraw / stand-up cards stay one click away.
    const mv = to === 'move' ? menu.find((e) => e.id === 'move' && e.available && e.needs === 'square') : undefined;
    if (mv) setMode({ kind: 'square', entry: mv });
  };
  // Full-screen battle: a short message (why something can't be done) shows over the map for a moment.
  const [toast, setToast] = useState<LocalMsg | null>(null);
  const lastLocal = local[local.length - 1];
  useEffect(() => {
    if (!lastLocal) return;
    setToast(lastLocal);
    const tm = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(tm);
  }, [lastLocal?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // The result waits a moment, so the last blow and the winner's jump can be seen first.
  const [resultReady, setResultReady] = useState(!!initial.over);
  useEffect(() => {
    if (!st.over) { setResultReady(false); return; }
    const tm = setTimeout(() => setResultReady(true), 2600);
    return () => clearTimeout(tm);
  }, [!!st.over]); // eslint-disable-line react-hooks/exhaustive-deps
  // the turn order scrolls to whoever is acting
  useEffect(() => {
    const li = document.querySelector<HTMLElement>('.battle.full .initiative li.now'), ol = li?.parentElement;
    if (li && ol) ol.scrollLeft = li.offsetLeft - ol.offsetLeft - (ol.clientWidth - li.offsetWidth) / 2;
  }, [st.turn.actorId, st.round]);
  const winner = st.over?.winner ? Object.values(st.combatants).find((c) => c.team === st.over!.winner && isConscious(c)) : undefined;
  const winnerRight = !!winner && winner.pos.x + footprint(winner.sb.size) / 2 > arena.width / 2;
  const openSheet = (id: string) => { setSelectedId(id === actor.id ? undefined : id); setPanel(null); setSheetOpen(true); };
  const t = st.turn;
  // Tile info box (T-S1): seen from the human player's side (the acting human in hot-seat).
  const tileViewer = humanTurn ? actor : online ? st.combatants[online.me] : Object.values(st.combatants).find((c) => c.controller === 'human') ?? actor;
  const tile = hover ? tileInfo(st, hover, tileViewer) : null;
  // a figure the chosen card can't be used on: say why in the tile box (D8 phase 2)
  const blockedWhy = mode?.kind === 'target' && hover ? (mode.entry.targets ?? []).find((t) => !t.ok && t.targetId === figureAt(hover))?.reason : undefined;
  const hoverLabel = hover ? squareLabel(arena, hover) : '';
  const hoverAnchor = hover && overlay.reach ? anchorFor(overlay.reach, hover, footprint(actor.sb.size), actor.pos) : null;
  const hoverReach = hoverAnchor && overlay.reach?.get(key(hoverAnchor));
  const againId = humanTurn ? lastCard.current[actor.id] : undefined;
  const again = againId ? menu.find((e) => e.id === againId && e.available) : undefined;
  const repeatLast = () => { if (!again) return; openCmd('act'); onMenu(again); };
  // D8 phase 4: the same four commands as the deck's menu, beside the acting figure (FFT: the menu opens next to the unit)
  // FFT: Move lights its squares at once with no window in the way; the other movement cards are under Act ▸ Movement
  // Feedback 2026-12-23: Attack is in the first menu. It picks the weapon in hand (else a weapon that can reach a foe now) and lights the foes.
  const canHit = (e: MenuEntry) => !!e.targets?.some((x) => x.ok);
  const attacks = humanTurn ? menu.filter((e) => e.available && e.needs === 'target' && e.id.startsWith('attack:')) : [];
  const inHand = attacks.find((e) => e.id === `attack:${actor.wielded}`);
  const quick = (inHand && canHit(inHand) ? inHand : undefined) ?? attacks.find(canHit) ?? inHand ?? attacks[0];
  const quickAttack = () => { if (!quick) return; setFly(null); lastFly.current = null; setCmd('act'); setTab('attack'); onMenu(quick); };
  const chargeNow = humanTurn ? menu.find((e) => e.available && e.id === `charge:${actor.wielded}` && canHit(e)) ?? menu.find((e) => e.available && e.id.startsWith('charge:') && canHit(e)) : undefined;
  const flyShown = cascade && !!fly && !mode;
  const flyEntries = fly && fly !== 'groups' ? menu.filter((e) => deckTab(e) === fly && (e.available || e.pinned)).sort((x, y) => +x.id.startsWith('ready') - +y.id.startsWith('ready')) : []; // readying comes after doing it now
  const pickFly = (e: MenuEntry) => {
    setFlyHint(null);
    setFly(null); setCmd('act'); setTab(deckTab(e));
    onMenu(e);
  };
  // phones: there is no room beside the figure, so the menu sits at the bottom of the screen, one window at a time
  const [narrow, setNarrow] = useState(() => window.matchMedia?.('(max-width: 760px)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.('(max-width: 760px)'); if (!mq) return;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const dock = full && narrow, inCards = flyShown && !!fly && fly !== 'groups';
  const flyBack = <button onClick={() => { setFlyHint(null); if (inCards) { setFly('groups'); lastFly.current = 'groups'; } else { setFly(null); lastFly.current = null; setCmd('top'); } }}>◂ Back</button>;
  const floatMenu = settings.floatMenu && humanTurn && !st.over && !mode && !pending && !curtain && !settings.battleTour ? (
    <div className="actor-menu-row">
      {!(dock && flyShown) && <nav className="actor-menu" aria-label={`${actor.sb.name}: commands`}>
        <div className="am-title">{actor.sb.name}</div>
        {again && again.id !== quick?.id && <button className="again" title={`Pick “${again.label}” again`} onClick={repeatLast}>↻ {again.label} <kbd>R</kbd></button>}
        <button disabled={!quick} title={quick ? 'Lights the foes you can hit; click one to attack it' : 'No attack left this turn'} onClick={quickAttack}>⚔ Attack <kbd>A</kbd></button>
        <button disabled={!top.move.lit} title={top.move.reason ?? 'Move, 5-foot step, withdraw, stand up'} onClick={() => openCmd('move')}>Move <kbd>1</kbd>{!top.move.lit && <small>{top.move.reason}</small>}</button>
        <button disabled={!top.act.lit} title={top.act.reason ?? 'Attack, maneuvers, magic, items and more'} className={fly ? 'hot' : ''} onClick={() => { if (cascade) { setMode(null); setPending(null); setAim(null); setCmd('act'); setFly('groups'); lastFly.current = 'groups'; } else openCmd('act'); }}>Act ▸ <kbd>2</kbd>{!top.act.lit && <small>{top.act.reason}</small>}</button>
        <button className={!top.move.lit && !top.act.lit ? 'hot' : ''} onClick={() => doAct({ type: 'endTurn' })}>End turn <kbd>3</kbd></button>
        <button onClick={() => openSheet(actor.id)}>Status <kbd>4</kbd></button>
        {undo?.ok && <button onClick={undoMove}>↶ Undo move <kbd>U</kbd></button>}
        {charges > 0 && <button className="rewind" disabled={!rewindLeft} title={rewindLeft ? 'Go back to the start of one of your recent turns' : 'No rewinds left this bout'} onClick={() => setRewindOpen(true)}>⟲ Rewind {rewindLeft}/{charges} <kbd>T</kbd></button>}
      </nav>}
      {flyShown && !(dock && inCards) && (
        <nav className="actor-menu am-groups" aria-label="Act: groups">
          <div className="am-title">Act</div>
          {deck.tabs.filter((tb) => tb.total > 0).map((tb) => (
            <button key={tb.id} className={fly === tb.id ? 'hot' : ''} disabled={!tb.lit} onClick={() => { setFly(tb.id); lastFly.current = tb.id; }} onMouseEnter={() => settings.hoverMenus && tb.lit && fly !== tb.id && (setFly(tb.id), lastFly.current = tb.id)}>
              {tb.icon} {tb.id === 'move' ? 'Movement' : tb.label} <kbd>{tb.lit}</kbd>
            </button>
          ))}
          {dock && flyBack}
        </nav>
      )}
      {flyShown && fly && fly !== 'groups' && (
        <nav className="actor-menu am-cards" aria-label={`${fly}: actions`}>
          <div className="am-title">{fly === 'move' ? 'Movement' : DECK_TABS.find((x) => x.id === fly)?.label}</div>
          <div className="am-list">
            {flyEntries.map((e) => (
              <button key={e.id} className="am-card" disabled={!e.available} onClick={() => pickFly(e)} onMouseEnter={() => setFlyHint(e)} onFocus={() => setFlyHint(e)}>
                {/* B4: the action's own icon (spell, weapon, item or action picture), the name, and the action it costs */}
                <span className="am-icon" aria-hidden>{entryIcon(e, 20)}</span>
                <span className="am-label">{e.label}</span>
                <span className={`am-cost cost-${e.cost}`}>{COST_SHORT[e.cost] ?? e.cost}</span>
                {!e.available && e.reason && <small>{e.reason}</small>}
              </button>
            ))}
            {!flyEntries.length && <div className="small muted">Nothing here right now.</div>}
          </div>
          {/* always there and always the same height, so pointing at an action never moves the menu */}
          <div className="am-desc">{flyHint && flyEntries.includes(flyHint) ? flyHint.hint : 'Point at an action to read what it does. Click to use it.'}</div>
          {dock && flyBack}
        </nav>
      )}
    </div>
  ) : null;
  const flyCols = !flyShown ? 1 : fly === 'groups' ? 2 : 3;
  /** The picture for one menu entry: its spell, weapon or item icon, else its action picture, else a Kenney tile. */
  function entryIcon(e: MenuEntry, size: number) {
    const sp = menuSpell(e.id);
    // attacks, charges and draws name a weapon slot ("attack:w0"): show that weapon's picture
    const slot = /^(attack|full|charge|draw|twf|pick|drop):([a-z0-9_]+)/.exec(e.id);
    const wid = slot ? profileOf(actor, slot[2])?.weaponId : undefined;
    const it = (wid ? itemArtFor(wid) : undefined) ?? itemArtForMenu(e.id);
    if (it) return <img className={`item-icon${sp ? ` spell-icon school-${spellSchoolOf(sp)}` : ''}`} src={it} width={size} height={size} alt="" style={{ imageRendering: 'pixelated' }} />;
    const a = actionArt(e.id);
    if (a) return <img className="am-art" src={a} width={size} height={size} alt="" />;
    return <PixelIcon tile={menuIcon(e.id, e.group)} size={size} />;
  }

  const panelHead = (title: string) => <div className="hud-head"><b>{title}</b><button type="button" className="ghost small" aria-label="Close this panel" onClick={() => setPanel(null)}>✕</button></div>;
  const provokeBar = pending && (
    <div className="confirm-bar">
      ⚠ Moving to {squareLabel(arena, pending.pos)} leaves a threatened square — you will provoke {pending.provokes > 1 ? 'attacks' : 'an attack'} of opportunity.
      <button className="danger" onClick={() => doAct(moveAction(mode?.entry.id ?? 'move', pending.path))}>Move anyway</button>
      <button className="ghost" onClick={() => setPending(null)}>Cancel</button>
    </div>
  );
  // While a card is chosen, a small window in the corner of the map stands in for the menu: what to do, and a way back.
  const lit = mode?.kind === 'target' ? (mode.entry.targets ?? []).filter((x) => x.ok).length : 0;
  const isAttack = mode?.kind === 'target' && mode.entry.id.startsWith('attack:');
  const pickWindow = settings.floatMenu && humanTurn && mode && !pending && !curtain ? (
    <div className="pick-window actor-menu" role="group" aria-label={mode.entry.label}>
      <div className="am-title">{mode.entry.label}</div>
      <div className="pick-say">{mode.kind === 'target'
        ? lit ? (aim ? `${mode.entry.targets?.find((x) => x.targetId === aim)?.aooRisk.length ? '⚠ This gives a foe a free attack on you. ' : ''}Click ${st.combatants[aim]?.sb.name} again to go ahead.` : isAttack ? 'Click a marked foe to attack.' : 'Click a marked figure.') : isAttack ? 'No foe is within reach.' : 'Nobody can be targeted now.'
        : mode.entry.id.startsWith('cast:') ? (aimSquare ? 'Click the square again to cast.' : 'Click a square to aim.') : 'Click a lit square.'}</div>
      {isAttack && !lit && chargeNow && <button onClick={() => onMenu(chargeNow)}>{'🐎'} Charge a foe</button>}
      {isAttack && !lit && top.move.lit > 0 && <button onClick={() => openCmd('move')}>👣 Move closer</button>}
      {isAttack && attacks.length > 1 && <button onClick={() => { setMode(null); setAim(null); setCmd('act'); setFly('attack'); lastFly.current = 'attack'; }}>⚔ Other attacks ▸</button>}
      {mode.entry.id === 'move' && cascade && <button onClick={() => { setMode(null); setCmd('act'); setFly('move'); lastFly.current = 'move'; }}>👣 Other ways to move ▸</button>}
      <button onClick={goBack}>◂ Back <kbd>Esc</kbd></button>
    </div>
  ) : null;

  // Interleave local feedback (errors, /help) at the point in the log where it happened.
  const entries: ({ type: 'log'; e: LogEntry } | { type: 'local'; m: LocalMsg })[] = [];
  let li = 0;
  st.log.forEach((e, i) => {
    while (li < local.length && local[li].at <= i) entries.push({ type: 'local', m: local[li++] });
    entries.push({ type: 'log', e });
  });
  while (li < local.length) entries.push({ type: 'local', m: local[li++] });

  return (
    <main className={`battle ${full ? 'full' : ''}`}>
      <aside className="initiative panel" aria-label="Initiative order">
        <span className="round-badge">Round {st.round}</span>
        <ol>
          {st.order.map((id) => {
            const c = st.combatants[id];
            const dormant = c.dormantUntilRound && st.round < c.dormantUntilRound;
            return (
              <li key={id} className={`${id === actor.id && !st.over ? 'now' : ''} team-${c.team} ${!isConscious(c) ? 'out' : ''} ${sheetOpen && viewed.id === id ? 'viewing' : ''}`}
                onClick={() => openSheet(id)} title={`${c.sb.name}: initiative ${c.initiative}. Click for the sheet.`}>
                <span className={`tn ${c.team === actor.team ? 'ally' : 'foe'}`}>{nums[c.id] ?? '–'}</span>
                <Portrait hue={c.sb.portrait.hue} glyph={c.sb.portrait.glyph} who={c.sheet} size={28} down={!isConscious(c)} />
                <span className="ini-text"><span className="ini-name">{c.sb.name}{online?.nameOf(c.id) && <small className="ini-player"> {online.nameOf(c.id)}{c.controller === 'ai' ? ' 🤖' : ''}</small>}</span><span className="small muted">{dormant ? '(caged)' : hpForViewer(st, c)}</span>
                  {!dormant && <span className="ini-hp" aria-hidden><i style={{ width: `${hpBarForViewer(st, c) * 100}%` }} className={hpBarForViewer(st, c) > 0.5 ? 'ok' : hpBarForViewer(st, c) > 0.25 ? 'mid' : 'low'} /></span>/* B4: a small HP bar under the name */}</span>
                <span className="init">{c.initiative}</span>
              </li>
            );
          })}
        </ol>
        {!st.over && endingSoon(st).map((l) => <div key={l.id} className="ends small">{l.text}</div>)}
        {!full && <><span className="spacer" />
        <span className="small muted arena-note">Arena {arena.number}: {arena.name}</span>
        <label className="check small" title="Shade the squares foes threaten (moving out of them provokes)"><input type="checkbox" checked={settings.showThreat} onChange={(e) => onSettings({ ...settings, showThreat: e.target.checked })} /> Threat</label>
        <label className="check small" title="Show the dice behind every roll in the log"><input type="checkbox" checked={settings.showDice} onChange={(e) => onSettings({ ...settings, showDice: e.target.checked })} /> Dice</label>
        <button className="ghost small" onClick={() => (sheetOpen ? setSheetOpen(false) : openSheet(actor.id))}>📜 Sheet</button>
        {humanTurn && !online && <button className="ghost small" onClick={() => doAct({ type: 'concede' })}>Concede</button>}
        {onRestart && st.round === 1 && !st.over && <button className="ghost small restart-btn" onClick={() => { if (window.confirm('Start this bout again from the beginning?')) onRestart(); }}>↺ Restart bout</button>}</>}
        {full ? (st.over && !showResult && <button className="primary small" onClick={() => (onFinish ? onFinish(st) : setShowResult(true))}>{onFinish ? 'Collect rewards' : 'Result'}</button>) : onFinish ? (st.over && <button className="primary small" onClick={() => onFinish(st)}>Collect rewards</button>)
          : <button className="ghost small" onClick={onExit}>Leave arena</button>}
      </aside>

      <section className="map-wrap panel">
        <div className={`map-stage${fast ? ' pops-fast' : ''}`}>
        <div className="map-status">
          <span className="arena-plate" title="The arena you are fighting in">🏟 Arena {arena.number}: {arena.name}</span>
          {settings.promptPill ? <span className={`prompt-pill${st.over ? ' over' : humanTurn ? ' mine' : ''}`} role="status" aria-live="polite">{prompt}</span>
            : st.over ? <b>{st.over.reason}</b> : humanTurn ? <span><b>{actor.sb.name}</b>, your turn.{mode ? ` ${mode.entry.label}: ${mode.kind === 'target' ? 'click a highlighted foe.' : 'click a square.'}` : ''}</span> : <span><b>{actor.sb.name}</b> is acting…</span>}
          <span className="spacer" />
          <button type="button" className={`ghost small sides-btn${showSides ? ' on' : ''}`} aria-pressed={showSides} onClick={() => setShowSides((v) => !v)} title="Show whose side each figure is on (F)">Sides</button>
          <button type="button" className={`ghost small sides-btn${flat ? ' on' : ''}`} aria-pressed={flat} onClick={() => setFlat((v) => !v)} title="Flat view: plain squares and round tokens, nothing tall hides anything (V)">Flat</button>
          <button type="button" className="ghost small sides-btn" onClick={() => { const id = nextUnit(st, selectedId); setSelectedId(id === actor.id ? undefined : id); }} title="Look at the next figure (Tab)">Next</button>
          {hover && <span className="small muted">{hoverLabel}{hoverReach ? ` · ${hoverReach.cost} ft${hoverReach.provokes ? ` · ⚠ provokes` : ''}` : ''}</span>}
          {!bannerOpen && st.round === 1 && !st.over && <span className="small muted win-goal-line">{winGoal(st)}</span>}
        </div>
        {bannerOpen && st.round === 1 && !st.over && (
          <div className="win-banner" role="button" title="Close" onClick={() => setBannerOpen(false)}>
            <b>{arena.name}</b>
            <span>{winGoal(st)}</span>
          </div>
        )}
        {!humanTurn && !st.over && (
          <button type="button" className={`fast-btn${fast ? ' on' : ''}`} aria-pressed={fast} title="Hold to speed up (or hold Shift)"
            onPointerDown={() => setFast(true)} onPointerUp={() => setFast(false)} onPointerLeave={() => setFast(false)} onPointerCancel={() => setFast(false)}
            onContextMenu={(e) => e.preventDefault()}>⏩ Hold to speed up</button>
        )}
        <MapView st={st} overlay={overlay} selectedId={selectedId} onSquare={onSquare} onToken={onToken} onHover={hoverSquare} onBack={goBack} actorMenu={dock ? null : floatMenu} actorMenuCols={flyCols} flash={settings.mapLabels ? flash : []} labels={settings.mapLabels} art={flat ? 'drawn' : settings.artStyle} figures={flat ? 'kenney' : settings.figures} hover={hover} nums={nums} aimTags={aimTags} caption={settings.mapLabels ? caption : null} banner={banner} sides={showSides ? { me: tileViewer.id } : null} statusPlates={settings.statusWords} fx={settings.battleFx} fill={full} />
        {dock && floatMenu && <div className="menu-dock">{floatMenu}</div>}
        {pickWindow}
        {online && !st.over && (friendTurn || st.combatants[online.me]?.controller === 'ai') && (
          <div className="online-strip panel" role="status">
            {friendTurn && <span>⏳ {online.nameOf(actor.id)}’s turn ({actor.sb.name})</span>}
            {friendTurn && slow && online.canPassOthers && <button className="small" onClick={() => online.pass('ai', actor.id)}>🤖 Let the computer play for {online.nameOf(actor.id)}</button>}
            {st.combatants[online.me]?.controller === 'ai' && <button className="small primary" onClick={() => online.pass('human')}>🎮 Play my gladiator myself</button>}
          </div>
        )}
        {full && toast && panel !== 'log' && <div className={`hud-toast${toast.error ? ' error' : ''}`} role="status">{toast.text}</div>}
        {full && pending && provokeBar}
        {!full && <div className="map-under">
          {(hints.length > 0 || legend.length > 0) && <div className={`key-hints${settings.mapColours === 'colourblind' ? ' cb' : ''}`}>{settings.mapColours !== 'classic' && legend.map((l) => <span key={l} className="legend"><i className={`sw sw-${l}`} aria-hidden />{LEGEND_TEXT[l]}</span>)}{hints.map((h) => <span key={h}>{h}</span>)}</div>}
          {/* Always present, fixed size: if it appeared only on hover, the map box would shrink under the mouse and
              the map would rescale and jitter (C7, 2026-12-14). */}
          <div className={`tile-info${tile ? '' : ' empty'}`} aria-live="polite">
            {tile ? <><b>{tile.name}</b>{blockedWhy && <span className="blocked-why">✗ {blockedWhy}</span>}{(() => {
              const tl = overlay.threatLines ?? []; const nm = (k: 'aoo' | 'reach') => tl.filter((l) => l.kind === k).map((l) => st.combatants[l.id]?.sb.name).filter(Boolean).join(', ');
              const a = nm('aoo'), r = nm('reach');
              return <>{a && <span className="blocked-why">⚔ Free attack on the way: {a}</span>}{r && <span>In reach there: {r}</span>}</>;
            })()}{hover && (() => { const ft = distanceFt(actor.pos, actor.sb.size, hover, 'medium'); return ft > 0 ? <span title="Distance from the acting figure (1 square = 5 ft)">{ft / 5} sq · {ft} ft away</span> : null; })()}{tile.lines.map((l) => <span key={l}>{l}</span>)}</> : <span className="muted">Point at a square to see what's there. 1 square = 5 ft.</span>}
          </div>
        </div>}
        </div>
        {(!full || panel === 'info') && <div className="map-side" aria-label="Fighters and odds">
        {full && panelHead('Fighters and odds')}
        {humanTurn && !curtain && (
          <Forecast st={st} actor={actor} other={fcOther} entry={fcEntry ?? (mode?.kind === 'square' && mode.entry.id.startsWith('cast:') ? mode.entry : undefined)} tp={fcTp} aimed={!!aim && aim === fcId} area={areaAim}
            onBack={() => (aim ? setAim(null) : aimSquare ? setAimSquare(null) : (setMode(null), setPending(null)))}
            onConfirm={() => { if (areaAim && mode?.kind === 'square' && aimSquare) { const [, spell, level] = mode.entry.id.split(':'); return doAct({ type: 'cast', spell, level: +level, point: aimSquare }); } if (!fcEntry || !fcTp?.ok) return; if (aim === fcTp.targetId) runTargeted(fcEntry, fcTp); else setAim(fcTp.targetId); }} />
        )}
        {settings.messageWindows && <MessageBar st={st} frame={undoFrame ?? frame} side={online?.side} />}
        {!full && pending && provokeBar}
        {full && <>
          {tile && <div className="tile-info"><b>{tile.name}</b>{tile.lines.map((l) => <span key={l}>{l}</span>)}</div>}
          {(hints.length > 0 || legend.length > 0) && <div className={`key-hints${settings.mapColours === 'colourblind' ? ' cb' : ''}`}>{settings.mapColours !== 'classic' && legend.map((l) => <span key={l} className="legend"><i className={`sw sw-${l}`} aria-hidden />{LEGEND_TEXT[l]}</span>)}{hints.map((h) => <span key={h}>{h}</span>)}</div>}
        </>}
        </div>}
      </section>

      {full && (
        <nav className="hud-rail" aria-label="Battle panels">
          {([['info', '🎯', 'Fighters and odds'], ['act', '🎴', 'All your actions'], ...(settings.coach ? [['coach', '🧭', 'Coach: a suggested move']] : []), ['log', '📖', 'Battle log and typed commands'], ['options', '☰', 'View, options and leaving']] as [SidePanel, string, string][]).map(([id, icon, label]) => (
            <button key={id} type="button" className={panel === id ? 'on' : ''} aria-pressed={panel === id} aria-label={label} title={label} onClick={() => openPanel(id)}>{icon}</button>
          ))}
          <button type="button" className={sheetOpen ? 'on' : ''} aria-pressed={sheetOpen} aria-label="Character sheet" title="Character sheet" onClick={() => (sheetOpen ? setSheetOpen(false) : openSheet(actor.id))}>📜</button>
        </nav>
      )}
      {full && panel === 'coach' && (
        <aside className="hud-panel panel" aria-label="Coach">
          {panelHead('Coach')}
          {advice ? <div className="coach"><div className="grow"><div>{advice.say}</div><div className="small muted">💡 {advice.tip}</div></div><button className="primary small" onClick={() => doAct(advice.action)}>Do it</button></div>
            : <p className="small muted">The coach speaks on your turn.</p>}
        </aside>
      )}
      {full && panel === 'options' && (
        <aside className="hud-panel panel" aria-label="View and options">
          {panelHead(`Arena ${arena.number}: ${arena.name}`)}
          <p className="small muted">{winGoal(st)}</p>
          <label className="check"><input type="checkbox" checked={settings.showThreat} onChange={(e) => onSettings({ ...settings, showThreat: e.target.checked })} /> Show the squares foes threaten</label>
          <label className="check"><input type="checkbox" checked={showSides} onChange={(e) => setShowSides(e.target.checked)} /> Show whose side each figure is on (F)</label>
          <label className="check"><input type="checkbox" checked={flat} onChange={(e) => setFlat(e.target.checked)} /> Flat view (V)</label>
          <label className="check"><input type="checkbox" checked={settings.showDice} onChange={(e) => onSettings({ ...settings, showDice: e.target.checked })} /> Show the dice in the log</label>
          <div className="hud-buttons">
            {onOpenSettings && <button onClick={onOpenSettings}>⚙ Settings</button>}
            {onRestart && st.round === 1 && !st.over && <button onClick={() => { if (window.confirm('Start this bout again from the beginning?')) onRestart(); }}>↺ Restart bout</button>}
            {online && !st.over && <button onClick={() => online.pass(st.combatants[online.me].controller === 'ai' ? 'human' : 'ai')}>{st.combatants[online.me].controller === 'ai' ? '🎮 Play my gladiator myself' : '🤖 Let the computer play for me'}</button>}
            {online && !st.over && <button className="ghost" onClick={onExit}>↩ Back to the grounds (the computer plays for you)</button>}
            {humanTurn && !online && <button className="danger" onClick={() => { if (window.confirm('Concede this bout? It counts as a loss.')) doAct({ type: 'concede' }); }}>🏳 Concede</button>}
            {!onFinish && <button className="ghost" onClick={onExit}>Leave arena</button>}
          </div>
        </aside>
      )}

      {sheetOpen && (
        <aside className="sheet panel drawer" aria-label={`${viewed.sb.name}'s sheet`}>
          <div className="drawer-head">
            {viewed.id !== actor.id && <button className="ghost small" onClick={() => setSelectedId(undefined)}>Back to {actor.sb.name}</button>}
            <span className="spacer" />
            {viewed.sheet && viewed.controller === 'human' && <button className={`ghost small ${deckOpen ? 'on' : ''}`} onClick={() => setDeckOpen(!deckOpen)}>{deckOpen ? 'Sheet' : '🂠 Deck'}</button>}
            <button className="ghost small" onClick={() => setSheetOpen(false)} aria-label="Close the sheet">✕</button>
          </div>
          {deckOpen && viewed.sheet && viewed.controller === 'human' ? <DeckView sheet={viewed.sheet} /> : <CombatantPanel st={st} c={viewed} />}
        </aside>
      )}

      {humanTurn && settings.battleTour && !curtain && <BattleTour onDone={() => onSettings({ ...settings, battleTour: false })} />}

      {ruleCard && (
        <div className="rule-card-pop" role="dialog" aria-label={ruleCard.title} onClick={() => setRuleCard(null)}>
          <div onClick={(ev) => ev.stopPropagation()}>
            <GameCard card={ruleCard} big />
            <button className="small" onClick={() => setRuleCard(null)}>Close</button>
          </div>
        </div>
      )}

      {(!full || panel === 'act') && <section className="actions deck panel" aria-label="Your actions">
        {full && panelHead('Your actions')}
        {humanTurn ? (
          <>
            <div className="economy">
              <span className="economy-label small">Actions left:</span>
              <Chip on={t.standard} label="Standard" title="Standard action: attack once, cast most spells or use an item." />
              <Chip on={t.move || (t.standard && !t.limited)} label="Move" title="Move action: walk up to your speed, stand up or draw a weapon." />
              <Chip on={!t.stepped && t.movedFt === 0} label="5-ft step" title="5-foot step: move one square without provoking attacks of opportunity, if you don't otherwise move this turn." />
              <Chip on={t.swift} label="Swift" title="Swift action: a quick extra action some abilities use, once per turn." />
              {!!t.free?.length && <span className="chip on free" title="Free actions taken this turn (dropping an item, drawing with a move at BAB +1).">Free: {t.free.join(', ')}</span>}
              {t.limited && <span className="warn small">Disabled: one action only</span>}
              <span className="spacer" />
              <Toggles st={st} onToggle={(k, v) => doAct({ type: 'toggle', key: k, value: v })} />
              {(actor.heroPoints ?? 0) > 0 && (
                <span className="hero-points" title="Hero points (Pathfinder Advanced Player's Guide optional rule): a beginner aid for this bout.">
                  ⭐×{actor.heroPoints}
                  <button className="small" disabled={actor.effects.some((e) => e.id === 'hero_bonus')} onClick={() => doAct({ type: 'heroPoint', use: 'bonus' })}>+8 next roll</button>
                  <button className="small" disabled={t.standard} onClick={() => doAct({ type: 'heroPoint', use: 'action' })}>Extra action</button>
                </span>
              )}
            </div>
            {advice && !full && (
              <div className="coach">
                <span className="coach-badge" aria-hidden>🧭</span>
                <div className="grow">
                  <div><b>Coach:</b> {advice.say}</div>
                  <div className="small muted">💡 {advice.tip}</div>
                </div>
                <button className="primary small" onClick={() => doAct(advice.action)}>Do it</button>
              </div>
            )}
            {cmd === 'top' ? (
              <nav className="cmd-menu" aria-label={`${actor.sb.name}'s turn`}>
                <div className="cmd-title">{actor.sb.name}'s turn</div>
                <button className={`cmd ${top.move.suggested ? 'suggested' : ''}`} disabled={!top.move.lit} title={top.move.reason ?? 'Move, 5-foot step, withdraw, stand up'} onClick={() => openCmd('move')}>
                  <span aria-hidden>👣</span> Move <kbd aria-hidden>1</kbd>{!top.move.lit && <span className="cmd-why">{top.move.reason}</span>}
                </button>
                <button className={`cmd ${top.act.suggested ? 'suggested' : ''}`} disabled={!top.act.lit} title={top.act.reason ?? 'Attack, maneuvers, magic, items and more'} onClick={() => openCmd('act')}>
                  <span aria-hidden>⚔️</span> Act ▸ <kbd aria-hidden>2</kbd>{!top.act.lit && <span className="cmd-why">{top.act.reason}</span>}
                </button>
                <button className="cmd primary" onClick={() => doAct({ type: 'endTurn' })}><span aria-hidden>⏹</span> End turn <kbd aria-hidden>3</kbd></button>
                <button className="cmd" onClick={() => openSheet(actor.id)}><span aria-hidden>📜</span> Status <kbd aria-hidden>4</kbd></button>
                {undo && (
                  <button className="cmd undo ghost" disabled={!undo.ok} title={undo.ok ? 'Take back your last move (nothing was rolled or revealed)' : undo.reason} onClick={undoMove}>
                    ↶ Undo move <kbd aria-hidden>U</kbd>{!undo.ok && <span className="cmd-why">{undo.reason}</span>}
                  </button>
                )}
                {charges > 0 && (
                  <button className="cmd rewind ghost" disabled={!rewindLeft} title={rewindLeft ? 'Go back to the start of one of your recent turns (the dice stay the same)' : 'No rewinds left this bout'} onClick={() => setRewindOpen(true)}>
                    <span aria-hidden>⟲</span> Rewind <span className="rw-left">{rewindLeft}/{charges}</span> <kbd aria-hidden>T</kbd>
                  </button>
                )}
              </nav>
            ) : (
            <>
            <div className="cmd-back">
              <button className="ghost small" onClick={() => { setMode(null); setPending(null); setAim(null); setCmd('top'); }}>◂ Back</button>
              <b className="small">{cmd === 'move' ? 'Move' : 'Act'}</b>
              <span className="spacer" />
              <button className="primary small" onClick={() => doAct({ type: 'endTurn' })}>End turn ⏎</button>
            </div>
            <nav className="deck-tabs" role="tablist" aria-label="Action types">
              {actTabs.length > 1 && actTabs.map((tb) => (
                <button key={tb.id} role="tab" aria-selected={tab === tb.id} className={`${tab === tb.id ? 'on' : ''} ${tb.lit ? '' : 'dim'}`} onClick={() => setTab(tb.id)}
                  title={`${tb.label}: ${tb.lit} possible now${tb.total > tb.lit ? `, ${tb.total - tb.lit} not` : ''}`}>
                  <span aria-hidden>{tb.icon}</span> {tb.label} <span className="tab-count">{tb.lit}</span>
                </button>
              ))}
            </nav>
            <div className="deck-body">
              <div className="deck-cards">
                {deck.shown.length === 0 && <p className="small muted">Nothing of this kind is possible right now{deck.hidden ? '' : ''}. Try another tab, or End turn.</p>}
                {deck.shown.map((e, i) => (
                  <button key={e.id}
                    className={`action-card ${e.available ? '' : 'disabled'} ${mode?.entry.id === e.id ? 'active' : ''} ${e.group === 'spell' ? 'spell' : ''} ${coachId === e.id ? 'suggested' : ''}`}
                    onClick={() => onMenu(e)} onContextMenu={(ev) => { ev.preventDefault(); setRuleCard(cardForMenu(e.id)); }} onMouseEnter={() => setHoverEntry(e)} onMouseLeave={() => setHoverEntry(null)}
                    title={`${e.available ? e.hint : `Not now: ${e.reason ?? ''}`}\nRight-click: the full rule card`}>
                    {itemArtForMenu(e.id) ? <img className={`ac-art item-icon${menuSpell(e.id) ? ` spell-icon school-${spellSchoolOf(menuSpell(e.id))}` : ''}`} src={itemArtForMenu(e.id)} alt="" style={{ imageRendering: 'pixelated' }} /> : actionArt(e.id) ? <img className="ac-art" src={actionArt(e.id)} alt="" /> : <PixelIcon tile={menuIcon(e.id, e.group)} size={28} />}
                    <span className="ac-text">
                      <span className="ac-label">{e.label}</span>
                      <span className="ac-hint">{e.available ? e.hint : `Not now: ${e.reason ?? ''}`}</span>
                    </span>
                    <span className={`cost cost-${e.cost}`}>{e.cost}</span>
                    {i < 9 && <kbd className="ac-key" aria-hidden>{i + 1}</kbd>}
                  </button>
                ))}
                {(deck.hidden > 0 || showAll) && (
                  <button className="ghost small show-all" onClick={() => setShowAll(!showAll)}>
                    {showAll ? 'Hide what isn’t possible' : `Show ${deck.hidden} not possible now`}
                  </button>
                )}
              </div>
              <div className="preview">
                {mode?.kind === 'target' && <TargetList entry={mode.entry} onGo={(tp) => runTargeted(mode.entry, tp)} />}
                {mode?.kind === 'square' && <p className="small">{mode.entry.hint}{mode.entry.id.startsWith('cast:') ? ' — click a square to aim; the orange area shows who is caught (allies too!).' : ' — click a lit square on the map.'}</p>}
                {!mode && hoverEntry && <p className="small">{hoverEntry.hint}</p>}
                {!mode && !hoverEntry && <p className="small muted">Pick a card to see your odds; the map lights who or where you can target. Click a portrait or token for its sheet. Type <code>/help</code> for commands.</p>}
              </div>
            </div>
            </>
            )}
          </>
        ) : (
          <div className="waiting">{st.over ? 'The bout is over.' : `${actor.sb.name} (${actor.controller === 'ai' ? `AI · ${actor.ai}` : 'player'}) is taking their turn…`}</div>
        )}
      </section>}

      {(!full || panel === 'log') && <section className={`log panel ${logShown || full ? '' : 'log-collapsed'} ${logOpen ? 'log-open' : ''}`}>
        {full && panelHead('Battle log')}
        {!full && <button className="ghost small log-toggle" onClick={() => (settings.fullLog ? setLogOpen(!logOpen) : setLogPeek(!logPeek))} aria-expanded={settings.fullLog ? logOpen : logPeek} title={settings.fullLog ? undefined : 'The scrolling battle log is hidden: open it here, or turn it on in Settings → Full battle log.'}>{settings.fullLog ? (logOpen ? '▾ Shrink log' : '▴ Full log') : (logPeek ? '▾ Hide battle log' : '▴ Battle log')}</button>}
        {logShown || full ? (
          <div className="log-scroll" ref={logRef} aria-live="polite">
            {entries.map((x) => x.type === 'log' ? <LogLine key={`l${x.e.id}`} e={x.e} st={st} showDice={settings.showDice} /> : (
              <div key={x.m.id} className={`log-local ${x.m.error ? 'error' : ''}`}>{x.m.text}</div>
            ))}
            {st.over && <div className="log-summary">{boutSummary(st).map((l, i) => <div key={i}>{l}</div>)}</div>}
          </div>
        ) : (local.length > 0 || st.over) ? (
          <div className="log-scroll log-mini">
            {local.slice(-3).map((m) => <div key={m.id} className={`log-local ${m.error ? 'error' : ''}`}>{m.text}</div>)}
            {st.over && <div className="log-summary">{boutSummary(st).map((l, i) => <div key={i}>{l}</div>)}</div>}
          </div>
        ) : null}
        {interp && (
          <div className="confirm-bar">
            Did you mean: <b>{interp.summary}</b>?
            <button className="primary small" onClick={() => { const a = interp.action; setInterp(null); doAct(a); }}>Do it</button>
            <button className="ghost small" onClick={() => { const text = interp.text; setInterp(null); doAct({ type: 'say', text }); }}>No — just say it</button>
            <button className="ghost small" onClick={() => setInterp(null)}>Cancel</button>
          </div>
        )}
        <form className="command" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={humanTurn ? 'Describe your action ("I charge Brakka with my axe"), speak in "quotes", or /help…' : 'Say something…'} aria-label="Command or dialogue" />
          <button type="submit">Send</button>
        </form>
      </section>}

      {curtain && humanTurn && (
        <div className="curtain" role="dialog" aria-label="Pass the device">
          <div className="curtain-card panel">
            <Portrait hue={actor.sb.portrait.hue} glyph={actor.sb.portrait.glyph} who={actor.sheet} size={96} />
            <h2>{teamNames?.[actor.team] ? `Pass to ${teamNames[actor.team]}` : 'Next player'}</h2>
            <p>It's <b>{actor.sb.name}</b>'s turn (round {st.round}). No peeking at each other's plans!</p>
            <button className="primary" autoFocus onClick={() => setCurtain(false)}>I'm ready ⚔</button>
          </div>
        </div>
      )}
      {st.over && showResult && (settings.victoryScene || resultReady) && <Result st={st} online={online} side={settings.victoryScene ? undefined : winnerRight ? 'left' : 'right'} scene={settings.victoryScene} figures={settings.figures} onRematch={onRematch} onExit={onExit} onClose={() => { setShowResult(false); if (full) { setSheetOpen(false); setPanel('log'); } }} onFinish={onFinish ? () => onFinish(st) : undefined}
        onRewind={charges > 0 && marks.length ? () => setRewindOpen(true) : undefined} rewindLeft={rewindLeft} />}
      {rewindOpen && <RewindPanel st={st} marks={marks} left={rewindLeft} charges={charges} onPick={doRewind} onClose={() => setRewindOpen(false)} />}
    </main>
  );
}

function Chip({ on, label, title }: { on: boolean; label: string; title?: string }) {
  const tip = title ? `${title} ${on ? 'Still available.' : 'Already used this turn.'}` : undefined;
  return <span className={`chip ${on ? 'on' : 'off'}`} title={tip}>{label}{on ? '' : ' · used'}</span>;
}

function Toggles({ st, onToggle }: { st: BattleState; onToggle: (k: ToggleKey, v: boolean) => void }) {
  const c = current(st);
  const steps = 1 + Math.floor(c.sb.bab / 4);
  return (
    <span className="toggles">
      {c.slots.length > 0 && <label className="check small" title={`When threatened, cast with a concentration check (d20 + ${concentrationBonus(c)} vs 15 + 2 × spell level) instead of provoking. Failure loses the spell.`}><input type="checkbox" checked={c.toggles.castDefensively} onChange={(e) => onToggle('castDefensively', e.target.checked)} /> Cast defensively</label>}
      {c.sb.feats.includes('power_attack') && <label className="check small" title={`−${steps} melee attack, +${steps * 2} damage (+${steps * 3} two-handed)`}><input type="checkbox" checked={c.toggles.powerAttack} onChange={(e) => onToggle('powerAttack', e.target.checked)} /> Power Attack</label>}
      {c.sb.feats.includes('combat_expertise') && <label className="check small" title={`−${steps} attack, +${steps} dodge AC`}><input type="checkbox" checked={c.toggles.combatExpertise} onChange={(e) => onToggle('combatExpertise', e.target.checked)} /> Combat Expertise</label>}
      {c.sheet?.classId === 'swashbuckler' && <label className="check small" title="Opportune parry: when a foe swings at you in melee, spend 1 panache and an attack of opportunity to parry (decided before their roll). Keeps your last panache point for precise strike unless the blow looks dangerous."><input type="checkbox" checked={c.toggles.parry !== false} onChange={(e) => onToggle('parry', e.target.checked)} /> Auto-parry ({c.panache ?? 0} panache)</label>}
      {c.reservoir !== undefined && <label className="check small" title="Exploiter wizard: when you cast a spell at a foe, spend 1 reservoir point for +1 save DC (or +1 caster level on a damage spell whose dice still grow). +2 with Potent Magic. Off saves the points."><input type="checkbox" checked={c.toggles.reservoir !== false} onChange={(e) => onToggle('reservoir', e.target.checked)} /> Arcane reservoir ({c.reservoir} left)</label>}
      {c.sb.bab >= 1 && aooProfile(c) && (
        <label className="check small" title={`What your attacks of opportunity do (forum council ruling: a trip, disarm or sunder may replace any melee attack). A foe tripped while moving stops there, prone; a disarmed one drops its weapon; a sundered weapon takes the blow's damage.${c.sb.flags.improvedTrip ? ' Improved Trip: +2, no AoO back.' : ''} Without the matching Improved feat each attempt provokes an AoO from that foe.`}>
          AoOs:{' '}
          <select value={c.toggles.aooTrip ? 'aooTrip' : c.toggles.aooDisarm ? 'aooDisarm' : c.toggles.aooSunder ? 'aooSunder' : ''} onChange={(e) => {
            const v = e.target.value as ToggleKey | '';
            if (v) onToggle(v, true);
            else for (const k of AOO_STANCES) if (c.toggles[k]) onToggle(k, false);
          }}>
            <option value="">attack</option>
            <option value="aooTrip">trip</option>
            <option value="aooDisarm">disarm</option>
            <option value="aooSunder">sunder</option>
          </select>
        </label>
      )}
      <label className="check small" title="−4 attack, +2 dodge AC until your next turn"><input type="checkbox" checked={c.toggles.fightingDefensively} onChange={(e) => onToggle('fightingDefensively', e.target.checked)} /> Fight defensively</label>
    </span>
  );
}

function TargetList({ entry, onGo }: { entry: MenuEntry; onGo: (t: TargetPreview) => void }) {
  const ts = entry.targets ?? [];
  if (!ts.length) return <p className="small muted">No valid targets.</p>;
  return (
    <div className="targets">
      <p className="small muted">{entry.hint}</p>
      {ts.map((t) => (
        <div key={t.targetId} className={`target-card ${t.ok ? '' : 'disabled'}`}>
          <div className="tc-head">
            <b>{t.targetName}</b>
            {t.ok ? <span className="odds">{entry.group === 'spell' && !t.ac ? (t.hit < 1 ? `${pct(t.hit)} fails save` : 'auto') : `${pct(t.hit)} ${entry.id === 'trip' || entry.group === 'maneuver' || entry.id === 'feint' ? 'success' : 'to hit'}`}</span> : <span className="warn small">{t.reason}</span>}
          </div>
          {t.ok && (
            <>
              <div className="small">
                {entry.id === 'trip' || entry.group === 'maneuver' || entry.id === 'feint' ? <>Need {t.needed}+ on d20 (CMB/Bluff {sgn(t.bonus)} vs {t.ac}) · {t.dmg}</>
                  : entry.group === 'spell' ? <>{t.ac ? `Need ${t.needed}+ (d20${sgn(t.bonus)} vs touch AC ${t.ac}) · ` : ''}{t.dmg}{t.expected > 0 ? <> · <b>expected {t.expected.toFixed(1)}</b></> : null}</>
                  : <>Need {t.needed}+ (d20{sgn(t.bonus)} vs AC {t.ac}) · {t.dmg}{t.crit > 0 ? ` · crit ${pct(t.crit)}` : ''} · <b>expected {t.expected.toFixed(1)}</b></>}
              </div>
              {t.notes.length > 0 && <div className="small muted">{t.notes.join(' · ')}</div>}
              {t.parts.length > 0 && <details className="small"><summary>Breakdown</summary>
                <div>Attack: {t.parts.map((p) => `${p.label} ${sgn(p.value)}`).join(', ')}</div>
                {t.acParts.length > 0 && <div>AC: {t.acParts.map((p) => `${p.label} ${sgn(p.value)}`).join(', ')}</div>}
              </details>}
              {t.aooRisk.length > 0 && <div className="small warn">⚠ AoO risk: {t.aooRisk.join('; ')}</div>}
              <button className="primary small" onClick={() => onGo(t)}>{entry.group === 'spell' ? `Cast on ${t.targetName}` : `${entry.label.split(' — ')[0]} ${t.targetName}`}</button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function LogLine({ e, st, showDice }: { e: LogEntry; st: BattleState; showDice: boolean }) {
  const c = e.actor ? st.combatants[e.actor] : undefined;
  const color = c ? (c.team === 'A' ? 'var(--blue)' : c.team === 'B' ? 'var(--red)' : 'var(--gold)') : undefined;
  if (e.kind === 'round') return <div className="log-round">— {e.text} —</div>;
  if (e.kind === 'say') return <div className="log-say"><b style={{ color }}>{c?.sb.name ?? '—'}:</b> “{e.text}”</div>;
  return (
    <div className={`log-entry ${e.kind}`}>
      <div className="log-text">{c && e.text.startsWith(c.sb.name) ? <><b style={{ color }}>{c.sb.name}</b><span>{e.text.slice(c.sb.name.length)}</span></> : <span style={c ? { borderLeft: `3px solid ${color}`, paddingLeft: 6 } : undefined}>{e.text}</span>}</div>
      {showDice && e.mech && <pre className="mech">{e.mech.join('\n')}</pre>}
    </div>
  );
}

function Result({ online, side, st, scene, figures, onRematch, onExit, onClose, onFinish, onRewind, rewindLeft = 0 }: { online?: OnlineBout; /** Beside the map instead of over it, away from the winner, who celebrates there. */ side?: 'left' | 'right'; st: BattleState; scene: boolean; figures: Settings['figures']; onRematch: () => void; onExit: () => void; onClose: () => void; onFinish?: () => void; onRewind?: () => void; rewindLeft?: number }) {
  const gladiators = Object.values(st.combatants).filter((c) => c.team !== 'beast' && c.sheet);
  const humans = Object.values(st.combatants).filter((c) => c.controller === 'human' && !c.companionOf);
  const outcome: 'victory' | 'defeat' | 'draw' = !st.over?.winner ? 'draw' : online ? (st.over.winner === online.side ? 'victory' : 'defeat') : humans.length && !humans.some((c) => c.team === st.over?.winner) ? 'defeat' : 'victory';
  const hero = online ? st.combatants[online.me] : humans.find((c) => c.team === st.over?.winner) ?? humans[0] ?? Object.values(st.combatants).find((c) => c.team === st.over?.winner);
  // the hero's own map figure in the pixel scene (Kenney tokens keep the old knight)
  const hs = hero?.sheet;
  const own = useLpcFigure(scene && figures === 'lpc' && hs && !hero?.monster ? figureInputFor(hs, hero?.sb.weapons.find((w) => w.key === hero.wielded)?.weaponId) : null);
  const cls = figures !== 'kenney' ? lpcFigureFor(hs?.classId, hero?.monster?.id) : null;
  const sceneFig: SceneFigure | null = own ? { url: own.href, built: true } : cls ? { url: LPC_URL[cls], built: false } : null;
  return (
    <div className={side ? `result-side on-${side}` : 'modal-backdrop'} onClick={side ? undefined : onClose}>
      <div className="modal result" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Bout result">
        {scene && <VictoryScene outcome={outcome} hue={hero?.sb.portrait.hue ?? 210} kind={spriteFor(hero?.sheet?.classId, hero?.monster?.id)} team={hero?.team ?? 'A'} figure={sceneFig} />}
        <h2>{outcome === 'draw' ? 'A draw' : outcome === 'defeat' ? 'Defeat' : 'Victory!'}</h2>
        <p>{st.over?.reason} ({st.round} round{st.round === 1 ? '' : 's'})</p>
        {(() => {
          // B3: name the blow that decided it (an AoO gets its reason), with the moments before it
          const d = decidingBlow(st);
          if (!d) return null;
          return (
            <div className="deciding">
              <div className="deciding-head">{d.aoo ? '⚡ Decided by an attack of opportunity' : 'How it ended'}</div>
              {d.aoo && <div className="deciding-why">{d.aoo}</div>}
              <div className="deciding-line">{d.line}</div>
              {d.after.map((l, i) => <div key={i} className="deciding-line">{l}</div>)}
              {d.before.length > 0 && <details><summary>Just before</summary>{d.before.map((l, i) => <div key={i} className="small muted">{l}</div>)}</details>}
            </div>
          );
        })()}
        {!online?.duel && <table className="rewards">
          <thead><tr><th>Gladiator</th><th>Result</th><th>XP</th><th>Gold</th></tr></thead>
          <tbody>
            {gladiators.map((c) => {
              const won = st.over?.winner === c.team;
              const lvl = c.sheet!.level;
              const gold = lvl >= 6 ? (won ? 3000 : 1200) : (won ? 500 : 200) * lvl;
              return <tr key={c.id}><td>{c.sb.name}</td><td>{won ? 'Win' : st.over?.winner ? 'Loss' : 'Tie'}</td><td>+{won ? 1000 : 500}</td><td>+{gold.toLocaleString()} gp</td></tr>;
            })}
          </tbody>
        </table>}
        <p className="small muted">{online?.duel ? 'A friendly duel: no XP, gold or record change.' : online ? 'Everybody keeps their own gladiator’s rewards.' : <>Arena rewards per the forum rules. In the campaign these are banked to your gladiator; in Sandbox they're just for show.</>}</p>
        <div className="modal-actions">
          <button className="ghost" onClick={onClose}>Read the log</button>
          {onRewind && outcome !== 'victory' && <button className="rewind" disabled={!rewindLeft} title={rewindLeft ? 'Go back to one of your recent turns and try something else' : 'No rewinds left this bout'} onClick={onRewind}>⟲ Rewind ({rewindLeft} left)</button>}
          {onFinish ? <button className="primary" onClick={onFinish}>{online?.duel ? 'Back to the grounds' : 'Collect rewards'}</button> : <>
            <button onClick={onExit}>New setup</button>
            <button className="primary" onClick={onRematch}>Rematch ⚔</button>
          </>}
        </div>
      </div>
    </div>
  );
}

/** Rewind: pick one of your recent turn starts to go back to (newest first). */
function RewindPanel({ st, marks, left, charges, onPick, onClose }: { st: BattleState; marks: TurnMark[]; left: number; charges: number; onPick: (key: string) => void; onClose: () => void }) {
  const list = [...marks].reverse();
  const now = markKey(st);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal rewind-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Rewind">
        <h2>⟲ Rewind</h2>
        <p className="small">Go back to the start of one of your recent turns. <b>{left} of {charges}</b> rewind{charges === 1 ? '' : 's'} left this bout.</p>
        <p className="small muted">The dice stay the same: make the same choices and the same rolls come up. Choose differently to change what happens.</p>
        {!list.length && <p className="small muted">No turn to go back to yet{st.round > 1 ? ' (turns from before the bout was resumed aren’t kept)' : ''}.</p>}
        <ol className="rewind-list">
          {list.map((m, i) => {
            const who = m.snap.combatants[m.actorId];
            const n = actionsSince(st, m);
            const mine = Object.values(m.snap.combatants).filter((c) => c.team === who.team && c.controller === 'human');
            return (
              <li key={m.key}>
                <button autoFocus={i === 0} disabled={!left} onClick={() => onPick(m.key)}>
                  <b>Round {m.round} · {who.sb.name}</b>{m.key === now && !st.over ? ' (this turn)' : ''}
                  <span className="small muted"> — {mine.map((c) => `${c.sb.name} ${c.hp}/${c.sb.hpMax} HP`).join(', ')} · takes back {n} action{n === 1 ? '' : 's'}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="modal-actions"><button className="ghost" onClick={onClose}>Cancel <kbd>Esc</kbd></button></div>
      </div>
    </div>
  );
}

export { HELP, has };
