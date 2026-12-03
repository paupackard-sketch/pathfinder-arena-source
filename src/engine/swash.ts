// Swashbuckler (PF1 Advanced Class Guide) to 6th level: panache and deeds.
// Forum rulings (Mechanics thread): parry/riposte and dodging panache also work against combat maneuvers that replace a
// melee attack; you may parry as often as panache and attacks of opportunity allow; the parry is declared BEFORE the
// attacker's roll is known.
import { graceWeapon, isSwashWeapon, panacheMax } from './data/classes';
import { WEAPONS } from './data/items';
import { inReach } from './grid';
import type { AttackProfile } from './types';
import type { Rng } from './rng';
import { isConscious, pushLog, rollAttack, type BattleState, type Combatant } from './combat';

export const isSwash = (c: Combatant) => c.sheet?.classId === 'swashbuckler';
const lvl = (c: Combatant) => c.sheet?.level ?? 1;

/** A light or one-handed piercing melee weapon in a swashbuckler's hand (no shield but a buckler, no off-hand weapon). */
export function swashWeapon(c: Combatant, p?: AttackProfile): AttackProfile | undefined {
  if (!isSwash(c)) return undefined;
  const w = p ?? c.sb.weapons.find((x) => x.key === c.wielded);
  const def = w ? WEAPONS[w.weaponId] : undefined;
  if (!w || !def || !(isSwashWeapon(def) || graceWeapon(c.sheet?.feats, def)) || w.key === 'oh') return undefined;
  if (c.sheet?.shield && !c.sheet.shield.dropped && !c.sheet.shield.destroyed && c.sheet.shield.id !== 'buckler') return undefined;
  return w;
}

export const swashMax = (c: Combatant) => panacheMax(c.sb.mod.cha);

/** Regain 1 panache (confirmed crit or killing blow with a swashbuckler weapon), up to the pool's maximum. */
export function regainPanache(st: BattleState, c: Combatant, why: string, mech: string[]) {
  if (!isSwash(c) || (c.panache ?? 0) >= swashMax(c)) return;
  c.panache = (c.panache ?? 0) + 1;
  mech.push(`  ↳ ${why}: +1 panache (${c.panache}/${swashMax(c)})`);
  void st;
}

/** Precise strike (3rd): + swashbuckler level precision damage while she has panache (not multiplied on a crit). */
export function preciseStrike(c: Combatant, p: AttackProfile): { bonus: number; doubled: boolean } {
  if (!isSwash(c) || lvl(c) < 3 || (c.panache ?? 0) < 1 || !swashWeapon(c, p)) return { bonus: 0, doubled: false };
  const doubled = c.effects.some((e) => e.id === 'precise_double');
  return { bonus: lvl(c) * (doubled ? 2 : 1), doubled };
}

/** The immediate action is used for this round (one per round: riposte, charmed life…). */
export const immediateFree = (st: BattleState, c: Combatant) => c.immediateRound !== st.round;

/**
 * Should the swashbuckler declare a parry against this melee attack? (Declared before the roll — forum ruling.)
 * Policy: she needs a swashbuckler weapon, an AoO left and panache; she keeps her last point for precise strike from
 * 3rd level unless the attacker is dangerous (a two-handed weapon or a natural attack routine).
 */
export function willParry(st: BattleState, _att: Combatant, tgt: Combatant, p: AttackProfile): boolean {
  if (!isSwash(tgt) || !isConscious(tgt) || tgt.aooLeft <= 0 || (tgt.panache ?? 0) <= 0) return false;
  if (!swashWeapon(tgt) || tgt.effects.some((e) => e.flags?.helpless || e.flags?.noActions)) return false;
  if (p.kind !== 'melee' || p.weaponId === 'spell') return false;
  if (tgt.toggles.parry === false) return false;
  const keep = lvl(tgt) >= 3 ? 1 : 0;
  const dangerous = p.twoHanded || !!p.natural || p.critMult >= 3;
  void st;
  return (tgt.panache ?? 0) > keep || dangerous;
}

const SIZE_RANK: Record<string, number> = { tiny: 0, small: 1, medium: 2, large: 3 };

/**
 * Opportune parry: spend 1 panache and an AoO; an attack roll as if making an AoO (−2 per size category the attacker
 * is larger). If it beats the attacker's roll, the attack misses. Returns true when parried.
 */
export function resolveParry(_st: BattleState, rng: Rng, att: Combatant, tgt: Combatant, attackTotal: number, mech: string[]): boolean {
  const w = swashWeapon(tgt)!;
  tgt.panache = (tgt.panache ?? 0) - 1;
  tgt.aooLeft -= 1;
  const sizePen = -2 * Math.max(0, SIZE_RANK[att.sb.size] - SIZE_RANK[tgt.sb.size]);
  const r = rng.die(20);
  const total = r + w.bonus + sizePen;
  const ok = total > attackTotal;
  mech.push(`  ↳ ${tgt.sb.name} parries (1 panache, an AoO): d20+${w.bonus + sizePen} → (${r}) = ${total} vs ${attackTotal} ${ok ? '✔ PARRIED' : '✘'}`);
  return ok;
}

/** Riposte: after a successful parry, an immediate-action attack on the attacker if it's within reach. */
export function riposte(st: BattleState, rng: Rng, tgt: Combatant, att: Combatant) {
  if (!immediateFree(st, tgt) || !isConscious(tgt) || !isConscious(att)) return;
  const w = swashWeapon(tgt);
  if (!w || !inReach(tgt.pos, tgt.sb.size, att.pos, att.sb.size, w.reach, w.reachOnly)) return;
  tgt.immediateRound = st.round;
  const r = rollAttack(st, rng, tgt, att, w, {}, `${w.name} (riposte)`);
  pushLog(st, { kind: 'narration', actor: tgt.id, text: r.hit ? `${tgt.sb.name} turns the parry into a riposte — and the blade finds its mark!` : `${tgt.sb.name} ripostes, but ${att.sb.name} twists away.`, mech: r.mech, sfx: r.crit ? 'crit' : r.hit ? 'hit' : 'miss' });
}

/** Charmed life (2nd): immediate action before a save, + Cha modifier. Used when the save looks likely to fail. */
export function charmedLifeBonus(st: BattleState, c: Combatant, saveBonus: number, dc: number): number {
  if (!isSwash(c) || (c.charmedLeft ?? 0) <= 0 || !immediateFree(st, c) || c.sb.mod.cha <= 0) return 0;
  if (dc - saveBonus <= 9) return 0; // already likely to succeed
  c.charmedLeft = (c.charmedLeft ?? 0) - 1;
  c.immediateRound = st.round;
  return c.sb.mod.cha;
}
