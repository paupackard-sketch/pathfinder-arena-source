// T-S3: the "Next unit" key (Tab) and the Sides tags. Pure helpers; no DOM.
import { current, isActive, isConscious, type BattleState, type Combatant } from '../engine/combat';
import { hiddenFoe } from './turnOrder';

/** A figure the player may step to: conscious, in the fight, and not an unseen foe (rule 11). */
export const steppable = (st: BattleState, c: Combatant) => isConscious(c) && isActive(st, c) && !hiddenFoe(c);

/** The next steppable figure in turn order after `fromId` (default: the acting one); wraps round. */
export function nextUnit(st: BattleState, fromId?: string): string | undefined {
  const from = st.combatants[fromId ?? ''] ? fromId! : current(st).id;
  const n = st.order.length;
  const start = Math.max(0, st.order.indexOf(from));
  for (let i = 1; i <= n; i++) {
    const c = st.combatants[st.order[(start + i) % n]];
    if (c && steppable(st, c)) return c.id;
  }
  return undefined;
}

/** "You", "Ally" or "Foe" for a figure, seen from `viewer`'s side (the beast is a foe to everyone). */
export function sideTag(c: Combatant, viewer: Combatant): 'You' | 'Ally' | 'Foe' {
  if (c.id === viewer.id) return 'You';
  return c.team === viewer.team && c.team !== 'beast' ? 'Ally' : 'Foe';
}
