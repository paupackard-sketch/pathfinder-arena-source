import { isConscious, type BattleState, type Combatant, type LogEntry } from '../engine/combat';
import { hasFlag } from '../engine/effects';

const isDormant = (st: BattleState, c: Combatant) => !!c.dormantUntilRound && st.round < c.dormantUntilRound;

/** A foe the player must not learn about (the same rule MapView uses for pop-ups). */
export const hiddenFoe = (c: Combatant) => c.controller !== 'human' && hasFlag(c.effects, 'invisible');

/** 1, 2, 3… in turn order starting with the acting fighter. Fallen and caged fighters get no number. */
export function turnNumbers(st: BattleState): Record<string, number> {
  const out: Record<string, number> = {};
  const n = st.order.length;
  let k = 0;
  for (let i = 0; i < n; i++) {
    const c = st.combatants[st.order[(st.turnIdx + i) % n]];
    if (!c || !isConscious(c) || isDormant(st, c)) continue;
    out[c.id] = ++k;
  }
  return out;
}

/** Effects that end after their owner's next turn (rounds === 1), as one line each. */
export function endingSoon(st: BattleState): { id: string; text: string }[] {
  const out: { id: string; text: string }[] = [];
  for (const id of st.order) {
    const c = st.combatants[id];
    if (!c || !isConscious(c) || hiddenFoe(c)) continue;
    for (const e of c.effects) {
      if (e.rounds !== 1 || e.id.endsWith('_immune')) continue;
      out.push({ id: `${c.id}:${e.id}`, text: `${e.name} ends on ${c.sb.name} after their turn` });
    }
  }
  return out;
}

/** Short action name for the caption over a figure ("Attack", "Move", "Full attack"), from the first mech line of a narration. */
export function captionFor(e: LogEntry): string | undefined {
  if (e.kind !== 'narration') return undefined;
  // Skip the concentration checks that come before the spell itself ("Cast defensively: …", "Concentration …").
  const mech = e.mech ?? [];
  let i = 0;
  while (i < mech.length && /^(Cast defensively|Concentration|⚡)/.test(mech[i])) i++; // ⚡: the AoO reason has its own banner
  const line = mech[i];
  if (!line || /^\s/.test(line)) return undefined; // indented lines are details, not an action name
  const head = line.split(/[:(]/)[0].trim().replace(/[.,;]+$/, '');
  if (!head) return undefined;
  const words = head.split(/\s+/);
  return words.length > 3 ? words.slice(0, 2).join(' ') : head;
}
