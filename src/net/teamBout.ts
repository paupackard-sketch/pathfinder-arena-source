// Team bouts (online play, 2026-12-24): the rules, without network or screens. The connection is in team.ts.
//
// Every computer plays the same bout itself: `TeamSetup` holds the seed and everyone's sheets, and the only thing sent
// during the bout is the list of what the PLAYERS did (`Entry`). The computer opponents' turns follow from the state, so
// each computer works them out alone, at its own animation speed. `boutCheck` tells whether two computers still agree.
//
// Everything here that comes from another computer goes through a clean… function first.
import { act, createBattle, current, type Action, type AiIntel, type BattleState } from '../engine/combat';
import { nextAiAction } from '../engine/ai';
import { canUndoMove } from '../engine/undo';
import { ARENAS } from '../engine/data/arenas';
import { ARMORS, WEAPONS } from '../engine/data/items';
import { CLASSES } from '../engine/data/classes';
import { RACES } from '../engine/data/races';
import { CONSUMABLES } from '../engine/data/consumables';
import { HERO_POINTS_PER_BOUT, aidsOn, npcSheet, offerParams, type BoutOffer, type CampaignState } from '../engine/campaign';
import type { Ability, CharacterSheet } from '../engine/types';

export const TEAM_VERSION = 1;
export const TEAM_SEATS = 4;
export const MAX_ENTRIES = 3000;
/** Two computers must run exactly the same rules: the built file's name changes with every version of the game. */
export const BUILD = `${TEAM_VERSION}-${import.meta.url.split('?')[0].split('/').pop()}`;

/** The computer opponent a player brings along, from their own queue and at their own difficulty. */
export interface Rival { sheet: CharacterSheet; ai: AiIntel; hesitate: number; hideHp: boolean }
export interface TeamPlayer { id: string; name: string; sheet: CharacterSheet; heroPoints: number }
export type TeamMode = 'team' | 'duel';
export interface TeamSetup {
  key: string; mode: TeamMode; seed: number; arenaId: string; players: TeamPlayer[]; rivals: Rival[];
  rules: { cdgMaxDamage: boolean; humanRoundCap: number };
}
/** Something a player did, or a gladiator passing to the computer ('ai') and back ('human'). `p` = index in setup.players. */
export type Entry = { act: Action } | { undo: true } | { p: number; to: 'ai' | 'human' };

// ---------------------------------------------------------------- the bout

export const fighterOf = (p: number) => `g${p + 1}`;
export const sideOf = (setup: TeamSetup, p: number): 'A' | 'B' => (setup.mode === 'duel' && p % 2 ? 'B' : 'A');

/** A bout as it stands after some entries. */
export interface Run { st: BattleState; undo: BattleState | null; ai: AiGuard }
export interface AiGuard { turn: string; n: number }

export function openingState(setup: TeamSetup): BattleState {
  return createBattle({
    arenaId: setup.arenaId, seed: setup.seed,
    settings: { lion: false, autoAoO: true, ...setup.rules, hideEnemyHp: setup.rivals.length > 0 && setup.rivals.every((r) => r.hideHp) },
    fighters: [
      ...setup.players.map((p, i) => ({ sheet: structuredClone(p.sheet), team: sideOf(setup, i), controller: 'human' as const, ai: 'tactician' as const, heroPoints: p.heroPoints })),
      ...setup.rivals.map((r) => ({ sheet: structuredClone(r.sheet), team: 'B' as const, controller: 'ai' as const, ai: r.ai, hesitate: r.hesitate })),
    ],
  });
}

/** One action of a computer fighter; both the shared run and the battle screen use it, so they can't differ. */
export function aiStep(st: BattleState, guard: AiGuard): BattleState {
  const turn = `${st.round}-${current(st).id}`;
  if (guard.turn !== turn) { guard.turn = turn; guard.n = 0; }
  const a: Action = ++guard.n > 15 ? { type: 'endTurn' } : nextAiAction(st);
  try { return act(st, a); } catch { return act(st, { type: 'endTurn' }); }
}

/** Lets the computer fighters act until a player has to decide something, or the bout is over. */
export function settle(run: Run): Run {
  for (let k = 0; k < 5000 && !run.st.over && current(run.st).controller === 'ai'; k++) run.st = aiStep(run.st, run.ai);
  return run;
}
export const startRun = (setup: TeamSetup): Run => settle({ st: openingState(setup), undo: null, ai: { turn: '', n: 0 } });

/** The state after one entry, without the computer turns that follow. Throws when the rules don't allow it. */
export function applyEntry(st: BattleState, undo: BattleState | null, e: Entry): { st: BattleState; undo: BattleState | null } {
  if ('undo' in e) {
    if (!undo) throw new Error('Nothing to undo.');
    return { st: undo, undo: null };
  }
  if ('to' in e) {
    const next = structuredClone(st), c = next.combatants[fighterOf(e.p)];
    if (!c) throw new Error('No such player.');
    c.controller = e.to;
    return { st: next, undo: null };
  }
  const next = act(st, e.act);
  return { st: next, undo: canUndoMove(st, next, e.act).ok ? st : e.act.type === 'say' ? undo : null };
}

export function advance(run: Run, e: Entry): Run {
  const r = applyEntry(run.st, run.undo, e);
  return settle({ st: r.st, undo: r.undo, ai: { ...run.ai } });
}
/** Whose decision is it? The index in setup.players, or -1 (over, or only computers left). */
export function deciding(run: Run): number {
  if (run.st.over) return -1;
  const c = current(run.st);
  return c.controller === 'human' ? +c.id.slice(1) - 1 : -1;
}

export function boutCheck(st: BattleState): string {
  const text = JSON.stringify([st.rng, st.round, st.turnIdx, st.over?.winner, Object.values(st.combatants).map((c) => [c.id, c.hp, c.pos.x, c.pos.y, c.controller, c.effects.length])]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// ---------------------------------------------------------------- making a bout

export function rivalFrom(st: CampaignState, offer: BoutOffer): Rival | null {
  const npc = st.ladder.find((n) => n.id === offer.npcIds[0]);
  if (!npc) return null;
  const d = offerParams(st, offer);
  return { sheet: npcSheet(npc, offer.level, d), ai: d.ai, hesitate: d.hesitate ?? 0, hideHp: !d.showSheets };
}
/** What a hero may bring to a team bout: the queue, one opponent each (a team bout is one rival per player). */
export const teamOffers = (st: CampaignState): BoutOffer[] => st.offers.filter((o) => !o.practice).map((o) => ({ ...o, npcIds: o.npcIds.slice(0, 1), lion: false }));
export const heroPointsFor = (st: CampaignState) => (aidsOn(st) ? HERO_POINTS_PER_BOUT : 0);

/** Arenas with room for this many fighters ("tiny" is 7 by 6 squares). */
export const arenaFits = (id: string, fighters: number) => own(ARENAS, id) && (fighters <= 2 || Math.min(ARENAS[id].starts.A.length, ARENAS[id].starts.B.length) >= Math.ceil(fighters / 2));

export function makeSetup(o: { cards: TeamCard[]; mode: TeamMode; arenaId: string; seed: number; rules: TeamSetup['rules'] }): TeamSetup {
  const rivals = o.mode === 'team' ? o.cards.flatMap((c) => (c.rival ? [c.rival] : [])) : [];
  const arenaId = arenaFits(o.arenaId, o.cards.length + rivals.length) ? o.arenaId : 'colosseum';
  // checked and put in order like a received one, so the host's copy is exactly what the others get
  const setup = cleanSetup(JSON.parse(JSON.stringify({
    key: `${o.seed.toString(36)}-${o.cards.map((c) => c.id.slice(0, 4)).join('')}`, mode: o.mode, seed: o.seed, arenaId,
    players: o.cards.map((c) => ({ id: c.id, name: c.name, sheet: c.sheet, heroPoints: c.heroPoints })), rivals, rules: o.rules,
  })));
  if (!setup) throw new Error('This team bout could not be made.');
  return setup;
}

// ---------------------------------------------------------------- cards: what the team knows of each other

export type Doing = 'grounds' | 'solo' | 'team' | 'busy';
export interface TeamCard {
  id: string; build: string; name: string; sheet: CharacterSheet; heroPoints: number;
  /** Ready for this kind of bout (null: not ready). */
  ready: TeamMode | null; rival: Rival | null; arenaId: string; doing: Doing;
}

// ---------------------------------------------------------------- checking what other computers send

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const own = (table: object, id: unknown): id is string => typeof id === 'string' && Object.prototype.hasOwnProperty.call(table, id);
const whole = (n: unknown, lo: number, hi: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi;
const short = (s: unknown, max = 60): s is string => typeof s === 'string' && s.length <= max;

/** A plain copy of JSON data within limits (undefined when it isn't), with the keys in a fixed order (the network may
 *  shuffle them, and every computer must hold the same). Names every object has (`constructor`…) are refused,
 *  because the rules look ids up in tables. */
function plain(x: unknown, depth = 0): unknown {
  if (x === null || typeof x === 'boolean') return x;
  if (typeof x === 'number') return Number.isFinite(x) && Math.abs(x) < 1e9 ? x : undefined;
  if (typeof x === 'string') return x.length <= 400 && !(x in {}) ? x : undefined;
  if (depth > 5) return undefined;
  if (Array.isArray(x)) {
    if (x.length > 200) return undefined;
    const out = x.map((v) => plain(v, depth + 1));
    return out.includes(undefined) ? undefined : out;
  }
  if (!isObj(x)) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (k in {} || k.length > 40) return undefined;
    const c = plain(v, depth + 1);
    if (c === undefined) return undefined;
    out[k] = c;
  }
  return out;
}

const ABILITIES: Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const LISTS = ['feats', 'items', 'worn', 'preBuffs', 'traits', 'levelUps', 'domains', 'exploits', 'hexes', 'revelations', 'discoveries', 'favoredEnemies', 'opposition'];

export function cleanSheet(raw: unknown): CharacterSheet | null {
  const s = plain(raw) as unknown as CharacterSheet | undefined;
  if (!isObj(s) || !short(s.id, 80) || !short(s.name, 60) || !s.name) return null;
  if (!own(RACES, s.raceId) || !own(CLASSES, s.classId) || !whole(s.level, 1, 6)) return null;
  if (!isObj(s.baseAbilities) || !ABILITIES.every((a) => whole(s.baseAbilities[a], 1, 24))) return null;
  if (!isObj(s.portrait) || typeof s.portrait.hue !== 'number' || !short(s.portrait.glyph)) return null;
  const rec = s as unknown as Record<string, unknown>;
  if (!LISTS.every((k) => rec[k] === undefined || (Array.isArray(rec[k]) && (rec[k] as unknown[]).every((v) => short(v, 80))))) return null;
  if (!Array.isArray(s.feats) || !Array.isArray(s.levelUps)) return null;
  const enh = (o: { enh?: unknown }) => o.enh === undefined || whole(o.enh, 0, 5);
  if (!Array.isArray(s.weapons) || s.weapons.length > 12 || !s.weapons.every((w) => isObj(w) && own(WEAPONS, w.id) && enh(w))) return null;
  for (const a of [s.armor, s.shield]) if (a !== undefined && a !== null && !(isObj(a) && own(ARMORS, a.id) && enh(a))) return null;
  if (s.items && (s.items.length > 40 || !s.items.every((i) => own(CONSUMABLES, i)))) return null;
  return s;
}

const AIS: AiIntel[] = ['novice', 'brute', 'tactician', 'mastermind'];
function cleanRival(raw: unknown): Rival | null {
  if (!isObj(raw)) return null;
  const sheet = cleanSheet(raw.sheet);
  if (!sheet || !AIS.includes(raw.ai as AiIntel) || typeof raw.hesitate !== 'number' || !(raw.hesitate >= 0 && raw.hesitate <= 1)) return null;
  return { sheet, ai: raw.ai as AiIntel, hesitate: raw.hesitate, hideHp: !!raw.hideHp };
}
const cleanId = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9]{8,64}$/.test(x);

export function cleanCard(raw: unknown): TeamCard | null {
  if (!isObj(raw) || !cleanId(raw.id) || !short(raw.build, 80) || !short(raw.name, 24)) return null;
  const sheet = cleanSheet(raw.sheet);
  if (!sheet || !own(ARENAS, raw.arenaId)) return null;
  const rival = raw.rival === null ? null : cleanRival(raw.rival);
  return {
    id: raw.id, build: raw.build, name: raw.name || sheet.name.slice(0, 14), sheet, heroPoints: whole(raw.heroPoints, 0, HERO_POINTS_PER_BOUT) ? raw.heroPoints : 0,
    ready: raw.ready === 'team' && rival ? 'team' : raw.ready === 'duel' ? 'duel' : null, rival, arenaId: raw.arenaId,
    doing: (['grounds', 'solo', 'team', 'busy'] as Doing[]).find((d) => d === raw.doing) ?? 'busy',
  };
}

export function cleanSetup(raw: unknown): TeamSetup | null {
  if (!isObj(raw) || !short(raw.key, 80) || !raw.key || !whole(raw.seed, -(2 ** 31), 2 ** 32) || !own(ARENAS, raw.arenaId)) return null;
  if ((raw.mode !== 'team' && raw.mode !== 'duel') || !Array.isArray(raw.players) || !Array.isArray(raw.rivals) || !isObj(raw.rules)) return null;
  if (raw.players.length < 2 || raw.players.length > TEAM_SEATS || raw.rivals.length > TEAM_SEATS) return null;
  const players = raw.players.map((p): TeamPlayer | null => {
    if (!isObj(p) || !cleanId(p.id) || !short(p.name, 24) || !whole(p.heroPoints, 0, HERO_POINTS_PER_BOUT)) return null;
    const sheet = cleanSheet(p.sheet);
    return sheet && { id: p.id, name: p.name, sheet, heroPoints: p.heroPoints };
  });
  const rivals = raw.rivals.map(cleanRival);
  if (players.includes(null) || rivals.includes(null) || (raw.mode === 'team' && !rivals.length)) return null;
  return {
    key: raw.key, mode: raw.mode, seed: raw.seed, arenaId: raw.arenaId, players: players as TeamPlayer[], rivals: rivals as Rival[],
    rules: { cdgMaxDamage: !!raw.rules.cdgMaxDamage, humanRoundCap: whole(raw.rules.humanRoundCap, 0, 1000) ? raw.rules.humanRoundCap : 0 },
  };
}

/** The shape only: whether it is allowed is up to the rules (`act` refuses it). Conceding is for the whole side, so it isn't
 *  possible in a team: you hand your gladiator to the computer instead. */
export function cleanEntry(raw: unknown): Entry | null {
  if (!isObj(raw)) return null;
  if (raw.undo === true) return { undo: true };
  if ('to' in raw) return whole(raw.p, 0, TEAM_SEATS - 1) && (raw.to === 'ai' || raw.to === 'human') ? { p: raw.p, to: raw.to } : null;
  const a = plain(raw.act);
  if (!isObj(a) || !short(a.type, 24) || a.type === 'concede') return null;
  if (a.path !== undefined && !(Array.isArray(a.path) && a.path.every((p) => isObj(p) && whole(p.x, 0, 99) && whole(p.y, 0, 99)))) return null;
  for (const k of ['to', 'point']) if (a[k] !== undefined && !(isObj(a[k]) && whole((a[k] as { x: unknown }).x, 0, 99) && whole((a[k] as { y: unknown }).y, 0, 99))) return null;
  if (a.text !== undefined && !short(a.text, 300)) return null;
  return { act: a as unknown as Action };
}
