import type { Modifier, Size } from './types';

/**
 * Anything temporary on a creature — buffs, debuffs, conditions — is an ActiveEffect.
 * Numbers go through Modifiers (so PF stacking applies); special rules are flags the engine reads.
 * Durations count down at the END of the affected creature's turn.
 */
export interface EffectFlags {
  helpless?: boolean; // paralyzed, asleep, color-spray unconscious
  noActions?: boolean; // dazed, stunned, paralyzed, asleep, command: halt
  limited?: boolean; // staggered: one move OR standard
  moveOnly?: boolean; // nauseated
  deniedDex?: boolean; // stunned, blinded
  blind?: boolean; // attacks have 50% miss chance; immune to patterns (color spray)
  concealment?: number; // blur 20, displacement 50
  wakeOnDamage?: boolean; // sleep
  saveEachRound?: 'fort' | 'ref' | 'will'; // hold person, glitterdust
  saveDC?: number;
  /** What the repeated save is against (racial bonuses: Elven immunities vs Hold Person, for example). */
  saveVs?: import('./types').SaveVs;
  mustFlee?: boolean; // frightened (AI flees)
  haste?: boolean; // extra attack on full attack
  trueStrike?: boolean; // ignores concealment and mirror images
  dischargeOnAttack?: boolean; // true strike, guidance
  dischargeOnSave?: boolean; // guidance
  halfSpeed?: boolean;
  noAoO?: boolean;
  invisible?: boolean; // invisibility: total concealment, +2 attack and foe denied Dex; ends when you attack
  stuck?: boolean; // web: can't move until it breaks free
  hidden?: boolean; // Stealth: unseen (also sets invisible) until spotted or exposed
  removableByMove?: boolean; // dirty trick: a move action ends it
  raging?: boolean; // barbarian rage: no spellcasting or concentration
  noCharge?: boolean; // fatigued: can't charge or run
  knockback?: boolean; // rage power: bull rush without AoO, deals Str damage
  performing?: boolean; // bardic performance running (counts a round per turn)
  fascinated?: boolean; // bardic fascinate: no actions, -4 Perception; ends with the performance
  breaksOnThreat?: boolean; // fascinate / suggestion: any hostile act against the creature ends it
  songSave?: 'fort' | 'ref' | 'will'; // a sonic/language/pattern/figment effect: countersong / distraction give a new save each round (uses saveDC, saveVs)
}

export interface ActiveEffect {
  id: string; // spell or condition id
  name: string;
  source: string; // who/what applied it
  mods: Modifier[];
  rounds: number; // remaining; Infinity = rest of the bout
  total: number;
  flags?: EffectFlags;
  sizeStep?: number; // enlarge +1 / reduce −1
  images?: number; // mirror image
  tempHp?: number;
  dot?: { dice: string; energy: string }; // acid arrow
  spellLevel?: number; // for dispel magic
  cl?: number;
  harmful?: boolean;
  /** "1 round" effects: end when this creature's next turn begins (instead of counting down). */
  untilTurnOf?: string;
  /** Spiritual weapon: the creature it is attacking. */
  weaponTarget?: string;
  /** Hidden: the Stealth result searchers must beat. */
  check?: number;
  /** Ranger hunter's bond (companions): + bonus to attack and damage against one marked foe. */
  favoredShare?: { target: string; bonus: number };
  /** Feats this effect grants for its duration (brawler martial flexibility). */
  grantFeats?: string[];
  /** A held touch spell (magus spellstrike): discharged by the caster's next melee weapon hit. */
  heldSpell?: { id: string; level: number; cl: number; dc: number; meta?: 'intensify' };
  /** Bonus on saves against some kinds of effect (Inspire Courage: morale vs fear and charm). */
  saveBonusVs?: { fear?: boolean; charm?: boolean; value: number; source: string };
  /** Bardic performance marker: this round's Perform check, and the chosen target / skill (Inspire Competence). */
  perf?: { check?: number; target?: string; skill?: string };
}

const pen = (target: Modifier['target'], value: number, source: string): Modifier => ({ target, value, type: 'untyped', source });
const saves = (v: number, s: string): Modifier[] => [pen('fort', v, s), pen('ref', v, s), pen('will', v, s)];

export type ConditionId =
  | 'shaken' | 'frightened' | 'sickened' | 'dazed' | 'stunned' | 'paralyzed' | 'asleep' | 'staggered'
  | 'nauseated' | 'blinded' | 'dazzled' | 'entangled' | 'unconsciousFx' | 'halted';

/** PF1 conditions (Core Rulebook appendix 2) as effects. */
export function condition(id: ConditionId, rounds: number, source: string, extra: Partial<ActiveEffect> = {}): ActiveEffect {
  const base = { id, source, rounds, total: rounds, harmful: true, ...extra };
  switch (id) {
    case 'shaken': return { ...base, name: 'Shaken', mods: [pen('attack', -2, 'shaken'), ...saves(-2, 'shaken')] };
    case 'frightened': return { ...base, name: 'Frightened', mods: [pen('attack', -2, 'frightened'), ...saves(-2, 'frightened')], flags: { mustFlee: true } };
    case 'sickened': return { ...base, name: 'Sickened', mods: [pen('attack', -2, 'sickened'), pen('damage', -2, 'sickened'), ...saves(-2, 'sickened')] };
    case 'dazed': return { ...base, name: 'Dazed', mods: [], flags: { noActions: true } };
    case 'halted': return { ...base, name: 'Command: Halt', mods: [], flags: { noActions: true } };
    case 'stunned': return { ...base, name: 'Stunned', mods: [pen('ac', -2, 'stunned')], flags: { noActions: true, deniedDex: true, noAoO: true } };
    case 'paralyzed': return { ...base, name: 'Paralyzed', mods: [], flags: { helpless: true, noActions: true, noAoO: true, ...extra.flags } };
    case 'asleep': return { ...base, name: 'Asleep', mods: [], flags: { helpless: true, noActions: true, wakeOnDamage: true, noAoO: true } };
    case 'unconsciousFx': return { ...base, name: 'Unconscious (color spray)', mods: [], flags: { helpless: true, noActions: true, noAoO: true } };
    case 'staggered': return { ...base, name: 'Staggered', mods: [], flags: { limited: true } };
    case 'nauseated': return { ...base, name: 'Nauseated', mods: [], flags: { moveOnly: true, noAoO: true } };
    case 'blinded': return { ...base, name: 'Blinded', mods: [pen('ac', -2, 'blinded')], flags: { blind: true, deniedDex: true, ...extra.flags } };
    case 'dazzled': return { ...base, name: 'Dazzled', mods: [pen('attack', -1, 'dazzled')] };
    case 'entangled': return { ...base, name: 'Entangled', mods: [pen('attack', -2, 'entangled'), pen('ability:dex', -4, 'entangled')], flags: { halfSpeed: true } };
  }
}

export const hasFlag = (effects: ActiveEffect[], f: keyof EffectFlags) => effects.some((e) => e.flags?.[f]);
export const maxFlag = (effects: ActiveEffect[], f: 'concealment') => Math.max(0, ...effects.map((e) => e.flags?.[f] ?? 0));
export const effectMods = (effects: ActiveEffect[]) => effects.flatMap((e) => e.mods);
const SIZES: Size[] = ['tiny', 'small', 'medium', 'large'];
export function shiftSize(base: Size, effects: ActiveEffect[]): Size {
  const step = effects.reduce((s, e) => s + (e.sizeStep ?? 0), 0);
  return SIZES[Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(base) + step))];
}
