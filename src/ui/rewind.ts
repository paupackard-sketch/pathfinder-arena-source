// Rewind (2026-12-16, from the Perplexity review: Tactics Ogre's Chariot Tarot, Fire Emblem's Divine Pulse).
// Go back to the start of one of your recent turns, a few times per bout. Pure; no DOM.
// The dice are part of the battle state (BattleState.rng), so a rewind brings the dice back too: the same choices
// bring the same rolls. Only a different choice changes what happens. PF1 has no take-backs, so this is a
// difficulty-ladder aid like hero points and rematches: generous on the easy modes, rare on Hard, none above.
import type { BattleState } from '../engine/combat';
import type { DifficultyParams } from '../engine/campaign';

/** How many turn starts are kept to go back to (the latest first). */
export const REWIND_KEEP = 6;

/** Rewinds per bout. One human playing alone only (never family PvP or hot-seat); then by difficulty. */
export function rewindCharges(o: { humans: number; family: boolean; campaign: boolean; practice?: boolean; aids?: boolean; params?: DifficultyParams }): number {
  if (o.family || o.humans !== 1) return 0;
  if (!o.campaign || o.practice || o.aids) return 3;
  if (!o.params) return 0;
  if (o.params.ai === 'novice') return 3;
  if (o.params.ai === 'brute') return 1;
  return 0;
}

/** The start of one of your figures' turns, kept so the bout can go back to it. */
export interface TurnMark { key: string; round: number; actorId: string; snap: BattleState }

export const markKey = (st: BattleState) => `${st.round}:${st.turnIdx}`;

/** Add the start of a turn (the latest last), dropping the oldest past REWIND_KEEP. A turn already kept isn't added twice. */
export function addMark(marks: TurnMark[], st: BattleState): TurnMark[] {
  const k = markKey(st);
  if (marks.some((m) => m.key === k)) return marks;
  return [...marks, { key: k, round: st.round, actorId: st.order[st.turnIdx], snap: st }].slice(-REWIND_KEEP);
}

/** Rewinds spent this bout (kept in the battle state so a reload can't refill them). */
export const rewindsUsed = (st: BattleState) => st.rewindsUsed ?? 0;
export const rewindsLeft = (st: BattleState, charges: number) => Math.max(0, charges - rewindsUsed(st));

/**
 * Go back to a kept turn start. Returns the battle as it was then (with one more rewind spent) and the marks still
 * kept (that turn and the ones before it). Null when no rewind is left or the mark is unknown.
 */
export function rewindTo(st: BattleState, marks: TurnMark[], key: string, charges: number): { st: BattleState; marks: TurnMark[] } | null {
  const i = marks.findIndex((m) => m.key === key);
  if (i < 0 || rewindsLeft(st, charges) <= 0) return null;
  return { st: { ...structuredClone(marks[i].snap), rewindsUsed: rewindsUsed(st) + 1 }, marks: marks.slice(0, i + 1) };
}

/** What a rewind to this mark takes back: the actions taken since (log lines naming who acted). */
export function actionsSince(st: BattleState, m: TurnMark): number {
  return st.log.slice(m.snap.log.length).filter((e) => e.kind === 'narration' && e.actor).length;
}
