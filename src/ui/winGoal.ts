import type { BattleState } from '../engine/combat';

/** The one-line goal of a bout, shown at its start (T-H4). A bout with a beast on the field is a last-side-standing fight. */
export function winGoal(st: BattleState): string {
  return Object.values(st.combatants).some((c) => c.team === 'beast')
    ? 'Win: be the last side standing. The lion attacks anyone.'
    : 'Win: bring every foe to 0 HP or below, or make them give up.';
}
