// Magus (PF1 Ultimate Magic): arcane pool, spell combat, spellstrike (in magic.ts castSpell), spell recall.
import { arcaneEnhBonus } from './data/classes';
import { SPELLS } from './data/spells';
import { WEAPONS } from './data/items';
import { inReach } from './grid';
import { addEffect, castSpell, findSlot, planSpell, removeEffect } from './magic';
import type { AttackProfile, Pos } from './types';
import type { Rng } from './rng';
import { fullAttack, isConscious, pushLog, type BattleState, type Combatant } from './combat';

export const isMagus = (c: Combatant) => c.sheet?.classId === 'magus';

/** Swift action, 1 pool point: +1 (+2 at 5th) enhancement on your melee weapon for 1 minute, stacking to +5. */
export function arcaneEnhance(st: BattleState, c: Combatant) {
  const bonus = arcaneEnhBonus(c.sheet?.level ?? 1);
  c.arcanePool = (c.arcanePool ?? 0) - 1;
  addEffect(st, c, { id: 'arcane_enhance', name: `Arcane pool (+${bonus} weapon)`, source: c.sb.name, rounds: 10, total: 10,
    mods: [{ target: 'weaponEnhPool', value: bonus, type: 'untyped', source: 'arcane pool' }] });
  pushLog(st, { kind: 'narration', actor: c.id, sfx: 'shield', text: `${c.sb.name} runs a hand along the blade — it hums with arcane power.`,
    mech: [`Arcane pool (swift action): +${bonus} enhancement to your weapon for 1 minute. ${c.arcanePool} point${c.arcanePool === 1 ? '' : 's'} left.`] });
}

/** Can the magus use spell combat with this weapon, spell and target right now? */
export function canSpellCombat(_st: BattleState, c: Combatant, tgt: Combatant | undefined, p: AttackProfile | undefined, spellId: string, level: number): { ok: boolean; reason?: string } {
  if (!isMagus(c)) return { ok: false, reason: 'Only a magus can use spell combat.' };
  if (!p || p.kind !== 'melee' || p.weaponId === 'unarmed') return { ok: false, reason: 'Spell combat needs a melee weapon.' };
  if (WEAPONS[p.weaponId]?.hands === 'two') return { ok: false, reason: 'Spell combat needs a one-handed or light weapon (the other hand casts).' };
  if (c.sheet?.shield && !c.sheet.shield.dropped && !c.sheet.shield.destroyed) return { ok: false, reason: 'Your casting hand must be free (no shield).' };
  if (c.effects.some((e) => e.id === 'rage')) return { ok: false, reason: "You can't cast while raging." };
  const spell = SPELLS[spellId];
  if (!spell) return { ok: false, reason: 'Unknown spell.' };
  if (spell.cast !== 'standard') return { ok: false, reason: `${spell.name} takes a full round to cast — too slow for spell combat.` };
  if (!findSlot(c, spellId, level)) return { ok: false, reason: 'No prepared slot left for that spell.' };
  if (!tgt || !isConscious(tgt)) return { ok: false, reason: 'Pick a conscious foe to attack.' };
  if (!inReach(c.pos, c.sb.size, tgt.pos, tgt.sb.size, p.reach, p.reachOnly)) return { ok: false, reason: 'The foe must be within your reach.' };
  return { ok: true };
}

/**
 * Spell combat: like fighting with two weapons — every attack at −2 — plus a spell cast with the free hand. The spell
 * goes first; a touch spell is delivered by spellstrike (a free weapon attack). Then the full attack follows.
 */
export function spellCombat(st: BattleState, rng: Rng, c: Combatant, tgt: Combatant, p: AttackProfile, spellId: string, level: number, spellTarget?: string, point?: Pos) {
  const spell = SPELLS[spellId];
  const penalty = { id: 'spell_combat', name: 'Spell combat (−2 attacks)', source: c.sb.name, rounds: 1, total: 1, mods: [{ target: 'attack' as const, value: -2, type: 'untyped' as const, source: 'spell combat' }] };
  addEffect(st, c, penalty);
  pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} weaves a spell with one hand and swings with the other — spell combat!`, mech: ['Spell combat (full-round): cast a spell and make all your attacks, each at −2.'] });
  const who = spellTarget ?? (spell.who === 'self' || spell.range === 'personal' ? c.id : spell.who === 'ally' ? c.id : tgt.id);
  const plan = planSpell(st, c, spellId, spell.area ? undefined : who, point);
  if (plan.ok) castSpell(st, rng, c, spellId, level, spell.area ? undefined : who, point);
  else pushLog(st, { kind: 'system', actor: c.id, text: `${c.sb.name} can't cast ${spell.name} there (${plan.reason}); the attacks go ahead.` });
  if (isConscious(c) && isConscious(tgt)) fullAttack(st, rng, c, tgt, p, false);
  const e = c.effects.find((x) => x.id === 'spell_combat');
  if (e) removeEffect(st, c, e);
}

/** Spell recall (4th): swift action, spend pool points equal to the spell's level to prepare a cast spell again. */
export function spellRecall(st: BattleState, c: Combatant, spellId: string, level: number) {
  if (!isMagus(c) || (c.sheet?.level ?? 0) < 4) throw new Error('Spell recall needs a 4th-level magus.');
  if (level < 1) throw new Error('Cantrips never run out.');
  if ((c.arcanePool ?? 0) < level) throw new Error(`Spell recall costs ${level} pool point${level > 1 ? 's' : ''}.`);
  const slot = c.slots.find((s) => s.spell === spellId && s.level === level && s.used);
  if (!slot) throw new Error('You have no cast copy of that spell to recall.');
  slot.used = false;
  c.arcanePool = (c.arcanePool ?? 0) - level;
  pushLog(st, { kind: 'narration', actor: c.id, sfx: 'shield', text: `${c.sb.name} recalls ${SPELLS[spellId].name} from the arcane pool.`,
    mech: [`Spell recall (swift): ${level} pool point${level > 1 ? 's' : ''}; ${c.arcanePool} left.`] });
}
