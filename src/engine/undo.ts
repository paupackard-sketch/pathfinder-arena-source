// Undo move (BATTLE_UI_TACTICS_PLAN.md, build step 2; user's OK 2026-12-01).
// A move may be taken back only while it taught the player nothing and rolled nothing: no die was rolled (no attack
// of opportunity, no save for grease or web), no extra log line appeared (an enemy choosing not to take an attack of
// opportunity, a hidden creature revealed), and nobody else changed. Then undo simply restores the state from before
// the move. This is a convenience for misclicks; PF1 itself has no take-backs, so anything that rolled stands.
import type { Action, BattleState } from './combat';

export const UNDOABLE: ReadonlySet<Action['type']> = new Set(['move', 'withdraw', 'step']);

const effectKey = (st: BattleState, id: string) => st.combatants[id].effects.map((e) => `${e.id}:${e.rounds ?? ''}`).join('|');

/** Can the step from `before` to `after` (by action `a`) be taken back? */
export function canUndoMove(before: BattleState, after: BattleState, a: Action): { ok: boolean; reason?: string } {
  if (!UNDOABLE.has(a.type)) return { ok: false, reason: 'Only a move can be undone.' };
  if (after.rng !== before.rng) return { ok: false, reason: 'Dice were rolled during the move, so it stands.' };
  if (after.turnIdx !== before.turnIdx || after.round !== before.round || after.over) return { ok: false, reason: 'The turn has ended.' };
  const fresh = after.log.slice(before.log.length);
  if (fresh.length !== 1 || fresh[0].kind !== 'narration') return { ok: false, reason: 'Something happened during the move, so it stands.' };
  const mover = before.order[before.turnIdx];
  for (const id of Object.keys(before.combatants)) {
    const b = before.combatants[id], x = after.combatants[id];
    if (!x || x.hp !== b.hp || effectKey(before, id) !== effectKey(after, id)) return { ok: false, reason: 'Something changed during the move, so it stands.' };
    if (id !== mover && (x.pos.x !== b.pos.x || x.pos.y !== b.pos.y)) return { ok: false, reason: 'Something changed during the move, so it stands.' };
  }
  return { ok: true };
}
