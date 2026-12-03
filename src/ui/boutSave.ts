// T-O1: the bout in progress, saved after every change so a reload can resume it (planning/BOUT_AUTOSAVE_PLAN.md).
// One key, one bout per player. Pure helpers: every function takes the storage to use (localStorage in the game).
import { normalOrEasier } from './restart';
import { current, type BattleState, type FighterSetup } from '../engine/combat';
import { ARENAS } from '../engine/data/arenas';
import { offerParams, type BoutOffer, type CampaignState } from '../engine/campaign';

export const BOUT_KEY = 'pfarena.bout.v1';

/** The same shape as Setup's `SetupResult` (kept here so this file needs no React import). */
export interface SandboxSetup { arenaId: string; lion: boolean; fighters: FighterSetup[] }

export type BoutContext =
  | { kind: 'sandbox'; setup: SandboxSetup }
  | { kind: 'campaign'; slotId: string; offer: BoutOffer; fingerprint: string };

export interface SavedBout {
  version: 1;
  playerId: string;
  savedAt: number;
  context: BoutContext;
  state: BattleState;
  /** The bout as it began, for "Restart bout"; only kept during round 1. */
  start: BattleState | null;
}

interface Store { version: 1; bouts: Record<string, SavedBout> }

/** The part of `Storage` used here (tests pass a small fake). */
export type KeyValue = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

// ---------- JSON that keeps Infinity, -Infinity and NaN ----------

const TAG = '$num';
export function encode(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (typeof x === 'number' && !Number.isFinite(x) ? { [TAG]: String(x) } : x));
}
export function decode(text: string): unknown {
  return JSON.parse(text, (_k, x) => {
    if (x && typeof x === 'object' && !Array.isArray(x)) {
      const keys = Object.keys(x);
      if (keys.length === 1 && keys[0] === TAG) {
        const s = (x as Record<string, unknown>)[TAG];
        if (s === 'Infinity') return Infinity;
        if (s === '-Infinity') return -Infinity;
        if (s === 'NaN') return NaN;
      }
    }
    return x;
  });
}

// ---------- checks ----------

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Does this look like a battle the engine can carry on with? */
export function validBattle(x: unknown): x is BattleState {
  if (!isObj(x)) return false;
  const s = x as Partial<BattleState>;
  if (typeof s.arenaId !== 'string' || !ARENAS[s.arenaId]) return false;
  if (!isObj(s.combatants) || !Array.isArray(s.order) || s.order.length === 0) return false;
  if (!s.order.every((id) => typeof id === 'string' && isObj(s.combatants![id]))) return false;
  if (typeof s.turnIdx !== 'number' || !Number.isInteger(s.turnIdx) || s.turnIdx < 0 || s.turnIdx >= s.order.length) return false;
  if (typeof s.round !== 'number' || typeof s.rng !== 'number' || typeof s.seed !== 'number') return false;
  if (!isObj(s.turn) || !Array.isArray(s.log) || !isObj(s.settings)) return false;
  try { return !!current(s as BattleState); } catch { return false; }
}

function validContext(c: unknown): c is BoutContext {
  if (!isObj(c)) return false;
  if (c.kind === 'sandbox') {
    const s = c.setup;
    return isObj(s) && typeof s.arenaId === 'string' && !!ARENAS[s.arenaId] && Array.isArray(s.fighters);
  }
  if (c.kind === 'campaign') {
    const o = c.offer;
    return typeof c.slotId === 'string' && typeof c.fingerprint === 'string' && isObj(o) && Array.isArray(o.npcIds) && typeof o.level === 'number';
  }
  return false;
}

function validRecord(r: unknown, playerId: string): r is SavedBout {
  if (!isObj(r) || r.version !== 1 || r.playerId !== playerId) return false;
  return validContext(r.context) && validBattle(r.state) && (r.start === null || validBattle(r.start));
}

// ---------- the store ----------

function readStore(storage: KeyValue): Store {
  try {
    const raw = storage.getItem(BOUT_KEY);
    if (raw) {
      const s = decode(raw);
      if (isObj(s) && s.version === 1 && isObj(s.bouts)) return s as unknown as Store;
    }
  } catch { /* corrupt or unavailable: start empty */ }
  return { version: 1, bouts: {} };
}

function writeStore(storage: KeyValue, s: Store) {
  if (Object.keys(s.bouts).length === 0) storage.removeItem(BOUT_KEY);
  else storage.setItem(BOUT_KEY, encode(s));
}

/** This player's saved bout, or null when there is none or it can't be trusted. */
export function readBout(playerId: string, storage: KeyValue): SavedBout | null {
  const r = readStore(storage).bouts[playerId];
  return validRecord(r, playerId) ? r : null;
}

/** Save (replace) this player's bout. If the write fails, the old record is removed so no stale turn is resumed. */
export function writeBout(b: SavedBout, storage: KeyValue): boolean {
  const s = readStore(storage);
  try {
    writeStore(storage, { version: 1, bouts: { ...s.bouts, [b.playerId]: b } });
    return true;
  } catch {
    clearBout(b.playerId, storage);
    return false;
  }
}

/** Forget this player's bout (other players' bouts stay). */
export function clearBout(playerId: string, storage: KeyValue) {
  try {
    const s = readStore(storage);
    if (!(playerId in s.bouts)) return;
    const { [playerId]: _gone, ...rest } = s.bouts;
    writeStore(storage, { version: 1, bouts: rest });
  } catch {
    try { storage.removeItem(BOUT_KEY); } catch { /* storage unavailable */ }
  }
}

// ---------- the App's rules ----------

/** A short hash of a hero's campaign state (FNV-1a over its JSON): any change to the hero changes it. */
export function campaignFingerprint(c: CampaignState): string {
  const text = JSON.stringify(c);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `${(h >>> 0).toString(36)}-${text.length.toString(36)}`;
}

/** What to do after the battle changed: a finished Sandbox bout leaves nothing; a campaign one waits for its rewards. */
export function afterChange(ctx: BoutContext, st: BattleState): 'save' | 'clear' {
  return ctx.kind === 'sandbox' && st.over ? 'clear' : 'save';
}

/** Can this campaign bout be resumed into this hero? Only if the hero is exactly as it was when the bout began. */
export function campaignResumable(ctx: Extract<BoutContext, { kind: 'campaign' }>, slots: Record<string, CampaignState>): boolean {
  const hero = slots[ctx.slotId];
  return !!hero && campaignFingerprint(hero) === ctx.fingerprint;
}

/** The record to save for this moment of the bout. */
export function boutRecord(playerId: string, context: BoutContext, state: BattleState, start: BattleState | null, now = Date.now()): SavedBout {
  return { version: 1, playerId, savedAt: now, context, state, start: state.round === 1 ? start : null };
}

/** One line for the menu: "Sandbox · Arena 1: Tiny · round 3". */
export function resumeLabel(b: SavedBout): string {
  const a = ARENAS[b.state.arenaId];
  const arena = a ? `Arena ${a.number}: ${a.name}` : b.state.arenaId;
  const kind = b.context.kind === 'campaign' ? 'Campaign bout' : 'Sandbox';
  return `${kind} · ${arena} · ${b.state.over ? 'finished' : `round ${b.state.round}`}`;
}

/**
 * How a saved bout may be set aside from the menu (user's decision 2026-12-01, QUESTIONS 0d):
 * - `free`: "Throw it away" banks nothing (Sandbox, practice bouts, and campaign bouts at Normal or easier).
 * - `giveUp`: "Give up" banks the bout as a loss (or, if it already finished, its real result), with the usual
 *   experience and gold. Offered for campaign bouts; at harder levels it is the only way to set one aside.
 */
export function discardChoices(b: SavedBout, slots: Record<string, CampaignState>): { free: boolean; giveUp: boolean } {
  const ctx = b.context;
  if (ctx.kind !== 'campaign') return { free: true, giveUp: false };
  const hero = slots[ctx.slotId];
  if (!hero || ctx.offer.practice) return { free: true, giveUp: false };
  const easy = normalOrEasier(offerParams(hero, ctx.offer));
  // A finished bout is normally collected with Resume; Give up is only needed when it can't be resumed any more.
  if (b.state.over) return { free: easy, giveUp: !easy && !campaignResumable(ctx, slots) };
  return { free: easy, giveUp: true };
}
