import type { Modifier, SaveVs, TraitStatus } from '../types';
import type { SkillId } from './skills';

// Character traits (PF1 Advanced Player's Guide basic traits; rules text checked against PSRD-Data, which mirrors
// aonprd.com's APG entries). Arena rules (forum creation thread): up to 2 traits, of different types, no drawbacks,
// no Adopted, nothing that gives gold or free items. Picked at level 1 in the creator (user, 2026-11-30).
//
// Each trait says whether it does something in the game ('in'), has no effect in the arena ('flavour': out-of-combat
// skills such as Knowledge or Diplomacy, crafting), or isn't in the game yet ('later').

export type TraitType = 'combat' | 'faith' | 'magic' | 'social';
export const TRAIT_TYPES: Record<TraitType, string> = { combat: 'Combat', faith: 'Faith', magic: 'Magic', social: 'Social' };

export interface TraitDef {
  id: string;
  name: string;
  type: TraitType;
  /** One-line rule text. */
  rule: string;
  status: TraitStatus;
  /** Plain stat bonuses (all trait bonuses: they don't stack with each other, PF1 Core). */
  mods?: Modifier[];
  /** Bonus on saves against some effects. */
  saveVs?: { vs: 'fear' | 'illusion' | 'charm'; value: number }[];
  /** Skills this trait makes class skills (+3 once you have a rank). */
  classSkill?: SkillId[];
  /** Banned by the arena (why). */
  banned?: string;
  /** Note on how the game handles it. */
  note?: string;
}

const T = (t: TraitDef) => t;
const tb = (target: Modifier['target'], value: number, source: string): Modifier => ({ target, value, type: 'trait', source });

const LIST: TraitDef[] = [
  // ---- Combat ----
  T({ id: 'anatomist', name: 'Anatomist', type: 'combat', status: 'in', rule: '+1 trait bonus on all rolls made to confirm critical hits.' }),
  T({ id: 'armor_expert', name: 'Armor Expert', type: 'combat', status: 'in', rule: "When you wear armor of any sort, reduce that suit's armor check penalty by 1 (minimum 0)." }),
  T({ id: 'bullied', name: 'Bullied', type: 'combat', status: 'later', rule: '+1 trait bonus on attacks of opportunity made with unarmed strikes (you still need a way to threaten with them).' }),
  T({ id: 'courageous', name: 'Courageous', type: 'combat', status: 'in', rule: '+2 trait bonus on saving throws against fear effects.', saveVs: [{ vs: 'fear', value: 2 }] }),
  T({ id: 'deft_dodger', name: 'Deft Dodger', type: 'combat', status: 'in', rule: '+1 trait bonus on Reflex saves.', mods: [tb('ref', 1, 'Deft Dodger')] }),
  T({ id: 'dirty_fighter', name: 'Dirty Fighter', type: 'combat', status: 'in', rule: 'When you hit a foe you are flanking, +1 damage (a trait bonus, multiplied on a critical hit).' }),
  T({ id: 'fencer', name: 'Fencer', type: 'combat', status: 'later', rule: '+1 trait bonus on attacks of opportunity made with daggers, swords and similar bladed weapons.' }),
  T({ id: 'killer', name: 'Killer', type: 'combat', status: 'in', rule: "On a critical hit with a weapon, extra damage equal to the weapon's critical multiplier (added once, not multiplied)." }),
  T({ id: 'reactionary', name: 'Reactionary', type: 'combat', status: 'in', rule: '+2 trait bonus on initiative checks.', mods: [tb('init', 2, 'Reactionary')] }),
  T({ id: 'fates_favored', name: "Fate's Favored", type: 'faith', status: 'in', rule: 'Whenever you are under a luck bonus of any kind, that bonus increases by 1.', note: 'In the game it raises Archaeologist’s luck; other luck bonuses are not raised yet.' }),
  T({ id: 'resilient', name: 'Resilient', type: 'combat', status: 'in', rule: '+1 trait bonus on Fortitude saves.', mods: [tb('fort', 1, 'Resilient')] }),
  // ---- Faith ----
  T({ id: 'birthmark', name: 'Birthmark', type: 'faith', status: 'in', rule: 'Your birthmark is a divine focus; +2 trait bonus on saves against charm and compulsion effects.', saveVs: [{ vs: 'charm', value: 2 }] }),
  T({ id: 'caretaker', name: 'Caretaker', type: 'faith', status: 'flavour', rule: '+1 trait bonus on Heal checks; Heal is a class skill.' }),
  T({ id: 'child_of_the_temple', name: 'Child of the Temple', type: 'faith', status: 'flavour', rule: '+1 trait bonus on Knowledge (nobility) and (religion); one is a class skill.' }),
  T({ id: 'devotee_of_the_green', name: 'Devotee of the Green', type: 'faith', status: 'flavour', rule: '+1 trait bonus on Knowledge (geography) and (nature); one is a class skill.' }),
  T({ id: 'ease_of_faith', name: 'Ease of Faith', type: 'faith', status: 'flavour', rule: '+1 bonus on Diplomacy checks; Diplomacy is a class skill.' }),
  T({ id: 'history_of_heresy', name: 'History of Heresy', type: 'faith', status: 'later', rule: '+1 trait bonus on saves against divine spells, as long as you have no levels in a divine spellcasting class.' }),
  T({ id: 'indomitable_faith', name: 'Indomitable Faith', type: 'faith', status: 'in', rule: '+1 trait bonus on Will saves.', mods: [tb('will', 1, 'Indomitable Faith')] }),
  T({ id: 'sacred_conduit', name: 'Sacred Conduit', type: 'faith', status: 'in', rule: '+1 trait bonus to the save DC of your channeled energy.' }),
  T({ id: 'sacred_touch', name: 'Sacred Touch', type: 'faith', status: 'later', rule: 'As a standard action, automatically stabilize a dying creature by touching it.' }),
  T({ id: 'scholar_of_the_great_beyond', name: 'Scholar of the Great Beyond', type: 'faith', status: 'flavour', rule: '+1 trait bonus on Knowledge (history) and (planes); one is a class skill.' }),
  // ---- Magic ----
  T({ id: 'classically_schooled', name: 'Classically Schooled', type: 'magic', status: 'flavour', rule: '+1 trait bonus on Spellcraft checks; Spellcraft is a class skill.' }),
  T({ id: 'dangerously_curious', name: 'Dangerously Curious', type: 'magic', status: 'in', rule: '+1 trait bonus on Use Magic Device checks; Use Magic Device is a class skill.', mods: [tb('skill:useMagicDevice', 1, 'Dangerously Curious')], classSkill: ['useMagicDevice'] }),
  T({ id: 'focused_mind', name: 'Focused Mind', type: 'magic', status: 'in', rule: '+2 trait bonus on concentration checks.' }),
  T({ id: 'gifted_adept', name: 'Gifted Adept', type: 'magic', status: 'later', rule: 'Pick one spell: you cast it at +1 caster level.' }),
  T({ id: 'hedge_magician', name: 'Hedge Magician', type: 'magic', status: 'flavour', rule: 'Crafting a magic item costs 5% less.', note: 'Crafting feats are banned in the arena.' }),
  T({ id: 'magical_knack', name: 'Magical Knack', type: 'magic', status: 'flavour', rule: '+2 caster level in one class, but never above your Hit Dice.', note: 'A single-class gladiator already casts at caster level = Hit Dice, so it adds nothing.' }),
  T({ id: 'magical_lineage', name: 'Magical Lineage', type: 'magic', status: 'later', rule: 'Pick one spell: with metamagic, treat its level as 1 lower for the final spell level.' }),
  T({ id: 'magical_talent', name: 'Magical Talent', type: 'magic', status: 'later', rule: 'Pick a cantrip: cast it once per day as a spell-like ability (Charisma-based DC).' }),
  T({ id: 'skeptic', name: 'Skeptic', type: 'magic', status: 'in', rule: '+2 trait bonus on saving throws against illusions.', saveVs: [{ vs: 'illusion', value: 2 }] }),
  // ---- Social ----
  T({ id: 'adopted', name: 'Adopted', type: 'social', status: 'flavour', rule: 'Take a race trait from your adoptive parents’ race.', banned: 'The arena bans Adopted.' }),
  T({ id: 'bully', name: 'Bully', type: 'social', status: 'flavour', rule: '+1 trait bonus on Intimidate checks; Intimidate is a class skill.' }),
  T({ id: 'canter', name: 'Canter', type: 'social', status: 'flavour', rule: '+5 trait bonus on Sense Motive to intercept secret messages.' }),
  T({ id: 'charming', name: 'Charming', type: 'social', status: 'flavour', rule: '+1 on Bluff and Diplomacy, and +1 DC for language-dependent spells, against creatures attracted to you.' }),
  T({ id: 'child_of_the_streets', name: 'Child of the Streets', type: 'social', status: 'flavour', rule: '+1 trait bonus on Sleight of Hand; it is a class skill.' }),
  T({ id: 'fast_talker', name: 'Fast-Talker', type: 'social', status: 'in', rule: '+1 trait bonus on Bluff checks; Bluff is a class skill.', mods: [tb('skill:bluff', 1, 'Fast-Talker')], classSkill: ['bluff'] }),
  T({ id: 'natural_born_leader', name: 'Natural-Born Leader', type: 'social', status: 'flavour', rule: 'Your followers and summoned creatures get +1 morale on Will saves against mind-affecting effects.' }),
  T({ id: 'poverty_stricken', name: 'Poverty-Stricken', type: 'social', status: 'flavour', rule: '+1 bonus on Survival checks; Survival is a class skill.' }),
  T({ id: 'rich_parents', name: 'Rich Parents', type: 'social', status: 'flavour', rule: 'Your starting cash is 900 gp.', banned: 'The arena bans traits that give gold or free items.' }),
  T({ id: 'suspicious', name: 'Suspicious', type: 'social', status: 'in', rule: '+1 trait bonus on Sense Motive checks; Sense Motive is a class skill.', mods: [tb('skill:senseMotive', 1, 'Suspicious')], classSkill: ['senseMotive'] }),
];

export const TRAITS: Record<string, TraitDef> = Object.fromEntries(LIST.map((t) => [t.id, t]));
export const TRAIT_LIST = LIST;
/** Traits a player may pick in the arena (not banned). */
export const ARENA_TRAITS = LIST.filter((t) => !t.banned);
export const MAX_TRAITS = 2;

/** Why this set of traits isn't legal in the arena, or undefined when it is. */
export function traitProblem(ids: string[]): string | undefined {
  if (ids.length > MAX_TRAITS) return `At most ${MAX_TRAITS} traits.`;
  const defs = ids.map((id) => TRAITS[id]);
  if (defs.some((d) => !d)) return 'Unknown trait.';
  const banned = defs.find((d) => d.banned);
  if (banned) return banned.banned;
  const types = defs.map((d) => d.type);
  if (new Set(types).size < types.length) return 'Two traits must be of different types.';
  return undefined;
}

export const hasTrait = (sheet: { traits?: string[] } | undefined, id: string) => !!sheet?.traits?.includes(id);
export const traitMods = (ids: string[] | undefined): Modifier[] => (ids ?? []).flatMap((id) => TRAITS[id]?.mods ?? []);
export const traitClassSkills = (ids: string[] | undefined): SkillId[] => (ids ?? []).flatMap((id) => TRAITS[id]?.classSkill ?? []);

/** Charm and compulsion spells (Birthmark). The game's enchantments are charms or compulsions; school is enough. */
export function traitSaveBonus(ids: string[] | undefined, vs?: SaveVs): { value: number; source: string } | undefined {
  if (!vs || !ids?.length) return undefined;
  let best: { value: number; source: string } | undefined;
  for (const id of ids) for (const b of TRAITS[id]?.saveVs ?? []) {
    const hit = (b.vs === 'fear' && vs.fear) || (b.vs === 'illusion' && vs.school === 'illusion') || (b.vs === 'charm' && vs.school === 'enchantment');
    if (hit && (!best || b.value > best.value)) best = { value: b.value, source: TRAITS[id].name };
  }
  return best;
}
