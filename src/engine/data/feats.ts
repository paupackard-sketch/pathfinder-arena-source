import type { ArmorDef, FeatDef } from '../types';
import { CLASSES, casterStatFor } from './classes';

// PF1 Core feats (OGL). `implemented: false` feats are listed for the builder but
// have no engine effect yet; the UI marks them so nobody buys a dead feat by accident.
const F: FeatDef[] = [
  { id: 'power_attack', name: 'Power Attack', combat: true, implemented: true,
    desc: '−1 melee attack / +2 damage per 4 BAB (+50% two-handed, half for secondary natural). Toggle.',
    prereq: (c) => c.abilities.str >= 13 && c.bab >= 1 },
  { id: 'weapon_focus', name: 'Weapon Focus', combat: true, param: 'weapon', implemented: true,
    desc: '+1 attack with the chosen weapon.', prereq: (c) => c.bab >= 1 },
  { id: 'heavy_armor_proficiency', name: 'Heavy Armor Proficiency', implemented: true,
    desc: 'You can wear heavy armor without penalties (needs medium armor proficiency).',
    prereq: (c) => c.classId === undefined || (CLASSES[c.classId]?.armorProf ?? []).includes('medium') },
  { id: 'tower_shield_proficiency', name: 'Tower Shield Proficiency', implemented: true,
    desc: 'You can use a tower shield (needs shield proficiency). Fighters have it already.',
    prereq: (c) => c.classId === undefined || (CLASSES[c.classId]?.armorProf ?? []).includes('shield') },
  { id: 'improved_channel', name: 'Improved Channel', implemented: true,
    desc: '+2 to the DC of your channel energy (needs channel energy).', prereq: (c) => c.classId === undefined || c.classId === 'cleric' },
  { id: 'slashing_grace', name: 'Slashing Grace', combat: true, param: 'weapon', implemented: true,
    desc: 'Chosen one-handed slashing weapon, wielded one-handed (nothing but a buckler in the other hand): it counts as a one-handed piercing weapon for feats and class features (swashbuckler finesse, precise strike), and you may add Dex instead of Str to its damage.',
    prereq: (c) => c.abilities.dex >= 13 && (c.feats.includes('weapon_finesse') || c.classId === 'swashbuckler') && c.feats.includes('weapon_focus') },
  { id: 'channel_smite', name: 'Channel Smite', combat: true, implemented: true,
    desc: 'Swift action, before a melee attack: spend a channel energy use. If the attack hits, the target also takes your channel damage (Will half); negative energy harms the living, positive harms undead. A miss wastes the use.',
    prereq: (c) => c.classId === undefined || c.classId === 'cleric' },
  { id: 'endurance', name: 'Endurance', implemented: true,
    desc: '+4 on checks against suffocation, forced marches, heat and cold (rarely matters in the arena). Needed for Diehard.' },
  { id: 'diehard', name: 'Diehard', implemented: true,
    desc: 'Below 0 HP you stabilize at once and fight on as disabled (staggered: one move or standard action a turn; a standard action costs 1 HP) until your negative HP reach your Con score. Not knocked out by nonlethal damage at 0 (council ruling: use negative Con).',
    prereq: (c) => c.feats.includes('endurance') },
  { id: 'spell_focus', name: 'Spell Focus', param: 'school', implemented: true,
    desc: '+1 to the save DC of your spells from the chosen school.', prereq: (c) => c.classId === undefined || !!casterStatFor(c.classId) },
  { id: 'intensify_spell', name: 'Intensified Spell', implemented: true,
    desc: 'Metamagic: a damage spell whose dice are capped by caster level (shocking grasp, burning hands, fireball…) rolls dice for up to 5 more caster levels. Prepare it in a slot one level higher; the save DC stays the same.',
    prereq: (c) => c.classId === undefined || !!casterStatFor(c.classId) },
  { id: 'shield_focus', name: 'Shield Focus', combat: true, implemented: true,
    desc: '+1 to the AC bonus of any shield you use (not with no shield).',
    prereq: (c) => c.bab >= 1 && (c.classId === undefined || (CLASSES[c.classId]?.armorProf ?? []).includes('shield')) },
  { id: 'weapon_specialization', name: 'Weapon Specialization', combat: true, param: 'weapon', implemented: true,
    desc: '+2 damage with the chosen weapon (Fighter 4).', prereq: (c) => c.fighterLevel >= 4 },
  { id: 'dodge', name: 'Dodge', combat: true, implemented: true, desc: '+1 dodge bonus to AC.',
    prereq: (c) => c.abilities.dex >= 13, modifiers: [{ target: 'ac', value: 1, type: 'dodge', source: 'Dodge' }] },
  { id: 'mobility', name: 'Mobility', combat: true, implemented: true, desc: '+4 dodge AC vs AoOs provoked by moving.',
    prereq: (c) => c.feats.includes('dodge') },
  { id: 'improved_initiative', name: 'Improved Initiative', combat: true, implemented: true, desc: '+4 initiative.',
    modifiers: [{ target: 'init', value: 4, type: 'untyped', source: 'Improved Initiative' }] },
  { id: 'toughness', name: 'Toughness', implemented: true, desc: '+3 HP, +1 per HD above 3.' },
  { id: 'combat_reflexes', name: 'Combat Reflexes', combat: true, implemented: true, desc: 'Extra AoOs per round equal to Dex modifier.' },
  { id: 'weapon_finesse', name: 'Weapon Finesse', combat: true, implemented: true, desc: 'Use Dex for attack with light weapons and rapiers.' },
  { id: 'combat_expertise', name: 'Combat Expertise', combat: true, implemented: true,
    desc: '−1 attack / +1 dodge AC per 4 BAB. Toggle.', prereq: (c) => c.abilities.int >= 13 },
  { id: 'improved_trip', name: 'Improved Trip', combat: true, implemented: true,
    desc: '+2 trip, no AoO when tripping, +2 CMD vs trip.', prereq: (c) => c.abilities.int >= 13 && c.feats.includes('combat_expertise') },
  { id: 'point_blank_shot', name: 'Point-Blank Shot', combat: true, implemented: true, desc: '+1 ranged attack and damage within 30 ft.' },
  { id: 'precise_shot', name: 'Precise Shot', combat: true, implemented: true, desc: 'No −4 for shooting into melee.',
    prereq: (c) => c.feats.includes('point_blank_shot') },
  { id: 'rapid_shot', name: 'Rapid Shot', combat: true, implemented: true, desc: 'Extra ranged attack on a full attack; all at −2.',
    prereq: (c) => c.abilities.dex >= 13 && c.feats.includes('point_blank_shot') },
  { id: 'iron_will', name: 'Iron Will', implemented: true, desc: '+2 Will saves.', modifiers: [{ target: 'will', value: 2, type: 'untyped', source: 'Iron Will' }] },
  { id: 'lightning_reflexes', name: 'Lightning Reflexes', implemented: true, desc: '+2 Reflex saves.', modifiers: [{ target: 'ref', value: 2, type: 'untyped', source: 'Lightning Reflexes' }] },
  { id: 'great_fortitude', name: 'Great Fortitude', implemented: true, desc: '+2 Fortitude saves.', modifiers: [{ target: 'fort', value: 2, type: 'untyped', source: 'Great Fortitude' }] },
  { id: 'improved_unarmed_strike', name: 'Improved Unarmed Strike', combat: true, implemented: true, desc: 'Your unarmed strikes count as armed (no AoO) and deal lethal damage.' },
  { id: 'improved_grapple', name: 'Improved Grapple', combat: true, implemented: true,
    desc: '+2 to grapple checks, +2 CMD vs grapple, no AoO when grappling.', prereq: (c) => c.abilities.dex >= 13 && c.feats.includes('improved_unarmed_strike') },
  { id: 'stunning_fist', name: 'Stunning Fist', combat: true, implemented: true,
    desc: 'Declare before an unarmed attack: on a hit the foe makes a Fort save (DC 10 + ½ level + Wis) or is stunned for 1 round. Uses: 1/day per 4 levels (monks: 1 per monk level).',
    prereq: (c) => c.abilities.dex >= 13 && c.abilities.wis >= 13 && c.feats.includes('improved_unarmed_strike') && c.bab >= 8 },
  { id: 'improved_feint', name: 'Improved Feint', combat: true, implemented: true,
    desc: 'Feint as a move action instead of a standard action.', prereq: (c) => c.abilities.int >= 13 && c.feats.includes('combat_expertise') },
  { id: 'ability_focus', name: 'Ability Focus', implemented: true,
    desc: '+2 to the DC of one special ability (here a witch hex: ability_focus:slumber).', prereq: () => true },
  { id: 'accursed_hex', name: 'Accursed Hex', implemented: true,
    desc: 'Witch: when a foe saves against a hex that can’t target it again that day, you may target it with that hex once more in the next round.',
    prereq: (c) => c.classId === undefined || c.classId === 'witch' },
  { id: 'abundant_revelations', name: 'Abundant Revelations', implemented: true,
    desc: 'Oracle: one revelation with daily uses (here Flicker) gets one more use per day. Take it again with a tag (abundant_revelations:2).',
    prereq: (c) => (c.classId === undefined || c.classId === 'oracle') && c.level >= 1 },
  { id: 'extra_revelation', name: 'Extra Revelation', implemented: true,
    desc: 'Oracle: you gain one more revelation from your mystery (take it more than once with a different tag, e.g. extra_revelation:2).',
    prereq: (c) => c.classId === undefined || c.classId === 'oracle' },
  { id: 'selective_channeling', name: 'Selective Channeling', implemented: true,
    desc: 'When you channel energy, exclude a number of creatures equal to your Cha modifier (enemies from healing, allies from harm).',
    prereq: (c) => c.abilities.cha >= 13 && (c.classId === undefined || c.classId === 'cleric') },
  { id: 'cleave', name: 'Cleave', combat: true, implemented: false, desc: 'Coming soon: extra attack on an adjacent foe.', prereq: (c) => c.feats.includes('power_attack') },
  // Combat maneuver feats: +2 to the check, +2 CMD against it, no AoO when you attempt it.
  ...([
    ['improved_bull_rush', 'Improved Bull Rush', 'str'], ['improved_overrun', 'Improved Overrun', 'str'], ['improved_sunder', 'Improved Sunder', 'str'], ['improved_drag', 'Improved Drag', 'str'],
    ['improved_disarm', 'Improved Disarm', 'int'], ['improved_dirty_trick', 'Improved Dirty Trick', 'int'], ['improved_reposition', 'Improved Reposition', 'int'], ['improved_steal', 'Improved Steal', 'int'],
  ] as const).map(([id, name, stat]): FeatDef => ({
    id, name, combat: true, implemented: true,
    desc: `${name.replace('Improved ', '')}: +2 to the check, +2 CMD against it, and no attack of opportunity.`,
    prereq: stat === 'str' ? (c) => c.abilities.str >= 13 && c.feats.includes('power_attack') : (c) => c.abilities.int >= 13 && c.feats.includes('combat_expertise'),
  })),
  { id: 'two_weapon_fighting', name: 'Two-Weapon Fighting', combat: true, implemented: true,
    desc: 'Two-weapon penalties drop to −4/−4 (−2/−2 with a light off-hand weapon).', prereq: (c) => c.abilities.dex >= 15 },
  { id: 'improved_two_weapon_fighting', name: 'Improved Two-Weapon Fighting', combat: true, implemented: true,
    desc: 'A second off-hand attack at −5.', prereq: (c) => c.abilities.dex >= 17 && c.bab >= 6 && c.feats.includes('two_weapon_fighting') },
];

export const FEATS: Record<string, FeatDef> = Object.fromEntries(F.map((f) => [f.id, f]));

/** Checks a feat's prerequisites. Brawler's Cunning: a brawler's Int counts as 13 for combat feats. */
export function meetsPrereq(def: FeatDef, c: Parameters<NonNullable<FeatDef['prereq']>>[0]): boolean {
  if (!def.prereq) return true;
  // Swashbuckler finesse: Cha in place of Int for combat feat prerequisites.
  const abilities = c.classId === 'brawler' && def.combat ? { ...c.abilities, int: Math.max(13, c.abilities.int) }
    : c.classId === 'swashbuckler' && def.combat ? { ...c.abilities, int: Math.max(c.abilities.int, c.abilities.cha) } : c.abilities;
  return def.prereq({ ...c, abilities });
}

export function featBase(id: string): string {
  return id.split(':')[0];
}
export function featParam(id: string): string | undefined {
  return id.split(':')[1];
}
export function featName(id: string, weaponName?: (w: string) => string): string {
  const def = FEATS[featBase(id)];
  const p = featParam(id);
  return def ? (p ? `${def.name} (${weaponName ? weaponName(p) : p})` : def.name) : id;
}

/** Armor and shield proficiency: the class list plus the armor proficiency feats. */
export function armorProficient(classId: string, feats: string[], a: ArmorDef): boolean {
  const p: string[] = [...(CLASSES[classId]?.armorProf ?? [])];
  if (feats.includes('heavy_armor_proficiency')) p.push('heavy');
  if (feats.includes('tower_shield_proficiency')) p.push('tower');
  if (a.tower) return p.includes('tower');
  return p.includes(a.weight);
}
