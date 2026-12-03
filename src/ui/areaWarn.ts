// T-S4: who an area spell aimed at a square would catch. Pure; no DOM.
import { hostile, type BattleState, type Combatant } from '../engine/combat';
import { hasFlag } from '../engine/effects';
import { planSpell } from '../engine/magic';
import { SPELLS } from '../engine/data/spells';
import type { Pos } from '../engine/types';

export interface AreaCatch {
  /** Foes in the area that the player can see (an invisible or hidden foe is left out, rule 11). */
  foes: Combatant[];
  /** Allies in the area; the caster counts as one. */
  allies: Combatant[];
  /** True when the spell is meant for foes, so catching an ally is a mistake worth a warning. */
  harmful: boolean;
  /** Why the spell can't be aimed there (out of range, no line of effect), when it can't. */
  reason?: string;
}

export function areaCatch(st: BattleState, actor: Combatant, spellId: string, p: Pos): AreaCatch {
  const spell = SPELLS[spellId];
  const plan = planSpell(st, actor, spellId, undefined, p);
  const foes: Combatant[] = [], allies: Combatant[] = [];
  if (spell && plan.ok) {
    for (const t of plan.targets) {
      if (hostile(actor, t)) { if (!(t.controller !== 'human' && hasFlag(t.effects, 'invisible')) && !hasFlag(t.effects, 'hidden')) foes.push(t); }
      else allies.push(t);
    }
  }
  return { foes, allies, harmful: spell?.who === 'enemy', ...(spell && !plan.ok ? { reason: plan.reason } : {}) };
}

/** "Ada, you" style list: the caster is shown as "you". */
export const catchNames = (list: Combatant[], actor: Combatant) => list.map((c) => (c.id === actor.id ? 'you' : c.sb.name)).join(', ');
