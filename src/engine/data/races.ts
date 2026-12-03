import type { RaceDef, RacialTrait, SaveVs, TraitStatus } from '../types';

// PF1 races (OGL). Every standard racial trait is listed, paraphrased from the race pages on aonprd.com (read
// 2026-12-01), with its status in the arena: `in` (works in the game), `flavour` (no effect in an arena bout) or
// `later` (not in the game yet). Traits that matter in a fight are implemented as modifiers, flags or the fields below.
const T = (name: string, text: string, status: TraitStatus = 'in', note?: string): RacialTrait => ({ name, text, status, ...(note ? { note } : {}) });
const NO_SR = 'Nobody in the arena has spell resistance yet.';
const LANG = (text: string) => T('Languages', text, 'flavour', 'Languages have no effect in an arena bout.');
const LOW_LIGHT = T('Low-light vision', 'Sees twice as far as a human in dim light.', 'flavour', 'Every arena is lit, so it has no effect here.');
const DARK60 = T('Darkvision 60 ft', 'Sees in the dark up to 60 feet, in black and white.', 'flavour', 'Every arena is lit, so it has no effect here.');
const SMALL = T('Small', '+1 size bonus to AC and attack rolls, −1 to CMB and CMD, +4 on Stealth checks.');
const MEDIUM = T('Medium', 'No bonuses or penalties for size.');
const SPEED30 = T('Normal speed', 'Base speed 30 feet.');
const SLOW20 = T('Slow speed', 'Base speed 20 feet.');
const STEADY = T('Slow and steady', 'Base speed 20 feet, but armor and encumbrance never slow them down.');
const STABILITY = T('Stability', '+4 to CMD against bull rush and trip while standing on the ground.');
const KEEN = T('Keen senses', '+2 racial bonus on Perception checks.');
const ELF_IMM = T('Elven immunities', 'Immune to magic sleep effects; +2 racial bonus on saves against enchantment spells and effects.');
const DEF_TRAINING = T('Defensive training', '+4 dodge bonus to AC against giants.', 'flavour', 'No giants fight in the arena.');

const R: RaceDef[] = [
  {
    id: 'human', name: 'Human', size: 'medium', speed: 30, abilityMods: {}, flexibleBonus: true, bonusFeat: true,
    traits: [
      T('+2 to one ability score', 'Choose one ability score at creation to get +2.'), MEDIUM, SPEED30,
      T('Bonus feat', 'One extra feat at 1st level.'),
      T('Skilled', 'One extra skill rank at 1st level and at every level after.'),
      LANG('Common plus an ethnic language; high Intelligence adds any language (no secret ones).'),
    ],
    playable: true,
  },
  {
    id: 'dwarf', name: 'Dwarf', size: 'medium', speed: 20, abilityMods: { con: 2, wis: 2, cha: -2 },
    traits: [
      T('+2 Con, +2 Wis, −2 Cha', 'Tough and wise, but gruff.'), MEDIUM, STEADY, DARK60, DEF_TRAINING,
      T('Greed', '+2 on Appraise checks for nonmagical goods with precious metals or gems.', 'flavour', 'No Appraise in the arena.'),
      T('Hatred', '+1 on attack rolls against humanoids of the orc and goblinoid subtypes (half-orcs, goblins, hobgoblins).'),
      T('Hardy', '+2 racial bonus on saves against poison, spells and spell-like abilities.'),
      STABILITY,
      T('Stonecunning', '+2 Perception to notice unusual stonework such as traps and hidden doors.', 'flavour', 'The arena has no hidden stonework.'),
      T('Weapon familiarity', 'Proficient with battleaxes, heavy picks and warhammers; any weapon with "dwarven" in its name counts as martial.', 'in',
        'Heavy picks and dwarven weapons aren’t in the market yet.'),
      LANG('Common and Dwarven; high Intelligence adds Giant, Gnome, Goblin, Orc, Terran, Undercommon.'),
    ],
    modifiers: [
      { target: 'cmdTrip', value: 4, type: 'racial', source: 'Stability' },
      { target: 'cmdBullRush', value: 4, type: 'racial', source: 'Stability' },
    ],
    weaponFamiliarity: ['battleaxe', 'warhammer', 'heavy_pick'],
    saveVs: [{ vs: 'spells', value: 2, source: 'Hardy' }, { vs: 'poison', value: 2, source: 'Hardy' }],
    hatred: ['humanoid:orc', 'humanoid:goblinoid'],
    flags: { stability: true, noArmorSlow: true }, playable: true,
  },
  {
    id: 'elf', name: 'Elf', size: 'medium', speed: 30, abilityMods: { dex: 2, int: 2, con: -2 },
    traits: [
      T('+2 Dex, +2 Int, −2 Con', 'Nimble in body and mind, but frail.'), MEDIUM, SPEED30, LOW_LIGHT, ELF_IMM,
      T('Elven magic', '+2 on caster level checks to overcome spell resistance; +2 Spellcraft to identify magic items.', 'later', NO_SR),
      KEEN,
      T('Weapon familiarity', 'Proficient with longbows, longswords, rapiers and shortbows (composite ones too); any weapon with "elven" in its name counts as martial.', 'in',
        'Elven weapons aren’t in the market yet.'),
      LANG('Common and Elven; high Intelligence adds Celestial, Draconic, Gnoll, Gnome, Goblin, Orc, Sylvan.'),
    ],
    immune: ['asleep'], playable: true,
    modifiers: [{ target: 'skill:perception', value: 2, type: 'racial', source: 'Keen senses' }],
    weaponFamiliarity: ['longbow', 'composite_longbow', 'longsword', 'rapier', 'shortbow', 'composite_shortbow'],
    saveVs: [{ vs: 'enchantment', value: 2, source: 'Elven immunities' }],
    srCheckBonus: 2,
  },
  {
    id: 'half_orc', name: 'Half-orc', size: 'medium', speed: 30, abilityMods: {}, flexibleBonus: true,
    traits: [
      T('+2 to one ability score', 'Choose one ability score at creation to get +2.'), MEDIUM, SPEED30, DARK60,
      T('Intimidating', '+2 racial bonus on Intimidate checks.', 'later', 'Intimidate (demoralize) isn’t in the game yet.'),
      T('Orc blood', 'Counts as both human and orc for any effect related to race (a ranger’s favored enemy, for example).'),
      T('Orc ferocity', 'Once a day, when brought below 0 HP but not killed, fights on for one more round as if disabled.'),
      T('Weapon familiarity', 'Proficient with greataxes and falchions; any weapon with "orc" in its name counts as martial.', 'in',
        'Orc weapons aren’t in the market yet.'),
      LANG('Common and Orc; high Intelligence adds Abyssal, Draconic, Giant, Gnoll, Goblin.'),
    ],
    weaponFamiliarity: ['greataxe', 'falchion'],
    flags: { ferocity: true }, playable: true,
  },
  {
    id: 'half_elf', name: 'Half-elf', size: 'medium', speed: 30, abilityMods: {}, flexibleBonus: true,
    traits: [
      T('+2 to one ability score', 'Choose one ability score at creation to get +2.'), MEDIUM, SPEED30, LOW_LIGHT,
      T('Adaptability', 'Skill Focus as a bonus feat at 1st level.', 'later', 'Skill Focus isn’t in the game yet.'),
      T('Elf blood', 'Counts as both elf and human for any effect related to race.'),
      ELF_IMM, KEEN,
      T('Multitalented', 'Two favored classes: +1 hit point or skill rank for each level in either.', 'flavour',
        'Gladiators keep one class, so the second favored class has no use here.'),
      LANG('Common and Elven; high Intelligence adds any language (no secret ones).'),
    ],
    immune: ['asleep'], playable: true,
    modifiers: [{ target: 'skill:perception', value: 2, type: 'racial', source: 'Keen senses' }],
    saveVs: [{ vs: 'enchantment', value: 2, source: 'Elven immunities' }],
  },
  {
    id: 'halfling', name: 'Halfling', size: 'small', speed: 20, abilityMods: { dex: 2, cha: 2, str: -2 },
    traits: [
      T('+2 Dex, +2 Cha, −2 Str', 'Nimble and charming, but small and weak.'), SMALL, SLOW20,
      T('Fearless', '+2 racial bonus on saves against fear (stacks with Halfling luck).'),
      T('Halfling luck', '+1 racial bonus on all saving throws.'),
      KEEN,
      T('Sure-footed', '+2 racial bonus on Acrobatics and Climb checks.', 'in', 'Climb isn’t in the game; the Acrobatics part works.'),
      T('Weapon familiarity', 'Proficient with slings; any weapon with "halfling" in its name counts as martial.', 'in', 'Halfling weapons aren’t in the market yet.'),
      LANG('Common and Halfling; high Intelligence adds Dwarven, Elven, Gnome, Goblin.'),
    ],
    modifiers: [
      { target: 'skill:acrobatics', value: 2, type: 'racial', source: 'Sure-footed' },
      { target: 'skill:perception', value: 2, type: 'racial', source: 'Keen senses' },
      { target: 'fort', value: 1, type: 'racial', source: 'Halfling luck' },
      { target: 'ref', value: 1, type: 'racial', source: 'Halfling luck' },
      { target: 'will', value: 1, type: 'racial', source: 'Halfling luck' },
    ],
    weaponFamiliarity: ['sling'],
    saveVs: [{ vs: 'fear', value: 2, source: 'Fearless' }],
    playable: true,
  },
  {
    id: 'gnome', name: 'Gnome', size: 'small', speed: 20, abilityMods: { con: 2, cha: 2, str: -2 },
    traits: [
      T('+2 Con, +2 Cha, −2 Str', 'Hardy and likeable, but small and weak.'), SMALL, SLOW20, LOW_LIGHT, DEF_TRAINING,
      T('Gnome magic', '+1 to the DC of illusion spells they cast. With Cha 11+: dancing lights, ghost sound, prestidigitation and speak with animals once a day each.',
        'in', 'The +1 illusion DC works; the four little spell-like abilities aren’t in the game yet.'),
      T('Hatred', '+1 on attack rolls against humanoids of the reptilian and goblinoid subtypes (goblins, hobgoblins).'),
      T('Illusion resistance', '+2 racial bonus on saves against illusion spells and effects.'),
      KEEN,
      T('Obsessive', '+2 on one Craft or Profession skill.', 'flavour', 'No Craft or Profession in the arena.'),
      T('Weapon familiarity', 'Any weapon with "gnome" in its name counts as martial.', 'flavour', 'Gnome weapons aren’t in the market yet.'),
      LANG('Common, Gnome and Sylvan; high Intelligence adds Draconic, Dwarven, Elven, Giant, Goblin, Orc.'),
    ],
    playable: true,
    modifiers: [{ target: 'skill:perception', value: 2, type: 'racial', source: 'Keen senses' }],
    saveVs: [{ vs: 'illusion', value: 2, source: 'Illusion resistance' }],
    hatred: ['humanoid:reptilian', 'humanoid:goblinoid'],
    spellDcBonus: { school: 'illusion', value: 1 },
  },

  // ---- Forum races (PF1 Advanced Race Guide / Bestiary, all within the forum's 15 RP cap). ----
  // Campaign unlocks: one at a time, by total wins (see FORUM_RACE_UNLOCKS). In Sandbox they're always available.
  {
    id: 'tiefling', name: 'Tiefling', size: 'medium', speed: 30, abilityMods: { dex: 2, int: 2, cha: -2 },
    traits: [
      T('+2 Dex, +2 Int, −2 Cha', 'Quick and clever, but unsettling.'),
      T('Native outsider', 'An outsider, not a humanoid: Hold Person, Charm Person and Daze don’t affect them.'),
      MEDIUM, SPEED30, DARK60,
      T('Skilled', '+2 racial bonus on Bluff and Stealth checks.'),
      T('Spell-like ability', 'Darkness once a day (caster level = character level).', 'later', 'Darkness isn’t in the game yet.'),
      T('Fiendish resistance', 'Resistance 5 to cold, electricity and fire.'),
      T('Fiendish sorcery', 'Abyssal or Infernal bloodline sorcerers treat Charisma as 2 higher for class abilities.', 'flavour', 'No sorcerers in the arena yet.'),
      LANG('Common plus Abyssal or Infernal; high Intelligence adds Draconic, Dwarven, Elven, Gnome, Goblin, Halfling, Orc and the other fiendish tongue.'),
    ],
    modifiers: [{ target: 'skill:bluff', value: 2, type: 'racial', source: 'Skilled' }, { target: 'skill:stealth', value: 2, type: 'racial', source: 'Skilled' }],
    resist: { cold: 5, electricity: 5, fire: 5 }, creatureType: 'outsider', playable: true, unlockWins: 2,
  },
  {
    id: 'aasimar', name: 'Aasimar', size: 'medium', speed: 30, abilityMods: { wis: 2, cha: 2 },
    traits: [
      T('+2 Wis, +2 Cha', 'Insightful and radiant.'),
      T('Native outsider', 'An outsider, not a humanoid: Hold Person, Charm Person and Daze don’t affect them.'),
      MEDIUM, SPEED30, DARK60,
      T('Skilled', '+2 racial bonus on Diplomacy and Perception checks.', 'in', 'Diplomacy isn’t in the game; the Perception part works.'),
      T('Spell-like ability', 'Daylight once a day (caster level = character level).', 'later', 'Daylight isn’t in the game yet.'),
      T('Celestial resistance', 'Resistance 5 to acid, cold and electricity.'),
      LANG('Common and Celestial; high Intelligence adds Draconic, Dwarven, Elven, Gnome, Halfling, Sylvan.'),
    ],
    modifiers: [{ target: 'skill:perception', value: 2, type: 'racial', source: 'Skilled' }],
    resist: { acid: 5, cold: 5, electricity: 5 }, creatureType: 'outsider', playable: true, unlockWins: 4,
  },
  {
    id: 'goblin', name: 'Goblin', size: 'small', speed: 30, abilityMods: { dex: 4, str: -2, cha: -2 },
    traits: [
      T('+4 Dex, −2 Str, −2 Cha', 'Very quick, but weak and unpleasant.'),
      T('Goblinoid', 'A humanoid of the goblinoid subtype (dwarves’ and gnomes’ Hatred applies).'),
      SMALL, T('Fast', 'Base speed 30 feet, fast for a Small creature.'), DARK60,
      T('Skilled', '+4 racial bonus on Ride and Stealth checks.', 'in', 'Ride isn’t in the game; the Stealth part works.'),
      LANG('Goblin; high Intelligence adds Common, Draconic, Dwarven, Gnoll, Gnome, Halfling, Orc.'),
    ],
    modifiers: [{ target: 'skill:stealth', value: 4, type: 'racial', source: 'Skilled' }], playable: true, unlockWins: 6,
  },
  {
    id: 'hobgoblin', name: 'Hobgoblin', size: 'medium', speed: 30, abilityMods: { dex: 2, con: 2 },
    traits: [
      T('+2 Dex, +2 Con', 'Quick and tough.'),
      T('Goblinoid', 'A humanoid of the goblinoid subtype (dwarves’ and gnomes’ Hatred applies).'),
      MEDIUM, SPEED30, DARK60,
      T('Sneaky', '+4 racial bonus on Stealth checks.'),
      LANG('Common and Goblin; high Intelligence adds Draconic, Dwarven, Infernal, Giant, Orc.'),
    ],
    modifiers: [{ target: 'skill:stealth', value: 4, type: 'racial', source: 'Sneaky' }], playable: true, unlockWins: 8,
  },
  {
    id: 'duergar', name: 'Duergar', size: 'medium', speed: 20, abilityMods: { con: 2, wis: 2, cha: -4 },
    traits: [
      T('+2 Con, +2 Wis, −4 Cha', 'Tough and wise, but grim.'),
      T('Dwarf subtype', 'Counts as a dwarf for effects related to race.'),
      MEDIUM, STEADY,
      T('Superior darkvision 120 ft', 'Sees in the dark up to 120 feet.', 'flavour', 'Every arena is lit, so it has no effect here.'),
      T('Duergar immunities', 'Immune to paralysis, phantasms and poison; +2 racial bonus on saves against spells and spell-like abilities.', 'in',
        'Phantasms aren’t in the game yet.'),
      STABILITY,
      T('Spell-like abilities', 'Enlarge person and invisibility on themselves, once a day each (caster level = character level).'),
      T('Light sensitivity', 'Dazzled in bright light (sunlit arenas).'),
      LANG('Common, Dwarven and Undercommon; high Intelligence adds Aklo, Draconic, Giant, Goblin, Orc, Terran.'),
    ],
    modifiers: [{ target: 'cmdTrip', value: 4, type: 'racial', source: 'Stability' }, { target: 'cmdBullRush', value: 4, type: 'racial', source: 'Stability' }],
    flags: { stability: true, noArmorSlow: true }, immune: ['paralyzed', 'poison'], spellLike: ['enlarge_person', 'invisibility'], lightSensitive: true,
    saveVs: [{ vs: 'spells', value: 2, source: 'Duergar immunities' }],
    playable: true, unlockWins: 10,
  },
  {
    id: 'oread', name: 'Oread', size: 'medium', speed: 20, abilityMods: { str: 2, wis: 2, cha: -2 },
    traits: [
      T('+2 Str, +2 Wis, −2 Cha', 'Strong and steady, but stolid.'),
      T('Native outsider', 'An outsider, not a humanoid: Hold Person, Charm Person and Daze don’t affect them.'),
      MEDIUM, SLOW20, DARK60,
      T('Spell-like ability', 'Magic stone once a day (caster level = character level).', 'later', 'Magic Stone isn’t in the game yet.'),
      T('Energy resistance', 'Resistance 5 to acid.'),
      T('Earth affinity', 'Earth-bloodline sorcerers treat Charisma as 2 higher; Earth-domain clerics cast domain spells and powers at +1 caster level.', 'flavour',
        'No sorcerers or Earth domain in the arena yet.'),
      LANG('Common and Terran; high Intelligence adds Aquan, Auran, Dwarven, Elven, Gnome, Halfling, Ignan, Undercommon.'),
    ],
    resist: { acid: 5 }, creatureType: 'outsider', playable: true, unlockWins: 12,
  },
  {
    // PF1 ARG drow (14 RP; the forum allowed it, e.g. Clymene and Nyx). Light blindness is approximated by light sensitivity.
    id: 'drow', name: 'Drow', size: 'medium', speed: 30, abilityMods: { dex: 2, cha: 2, con: -2 },
    traits: [
      T('+2 Dex, +2 Cha, −2 Con', 'Graceful and commanding, but frail.'),
      T('Elf subtype', 'Counts as an elf for effects related to race.'),
      MEDIUM, SPEED30,
      T('Superior darkvision 120 ft', 'Sees in the dark up to 120 feet.', 'flavour', 'Every arena is lit, so it has no effect here.'),
      T('Drow immunities', 'Immune to magic sleep effects; +2 racial bonus on saves against enchantment spells and effects.'),
      KEEN,
      T('Poison use', 'Never poisons themselves by accident when using poison.', 'flavour', 'Weapon poisons aren’t in the game yet.'),
      T('Spell resistance', 'Spell resistance 6 + character level.', 'later', 'Spell resistance isn’t in the game yet.'),
      T('Spell-like abilities', 'Dancing lights, darkness and faerie fire, once a day each.', 'later', 'Not in the game yet.'),
      T('Light blindness', 'Blinded for 1 round by sudden bright light, then dazzled while in it.', 'in', 'Here: dazzled in sunlit arenas.'),
      T('Weapon familiarity', 'Proficient with hand crossbows, rapiers and short swords.', 'in', 'Hand crossbows aren’t in the market yet.'),
      LANG('Elven and Undercommon; high Intelligence adds Abyssal, Aklo, Aquan, Common, Draconic, Gnome, Goblin, Sakvroth.'),
    ],
    modifiers: [{ target: 'skill:perception', value: 2, type: 'racial', source: 'Keen senses' }],
    weaponFamiliarity: ['hand_crossbow', 'rapier', 'short_sword'],
    saveVs: [{ vs: 'enchantment', value: 2, source: 'Drow immunities' }],
    immune: ['asleep'], lightSensitive: true, playable: true, unlockWins: 14,
  },
  {
    // PF1 gathlain (Bestiary 6 / Ancestral Anthology, as on Artemisa's sheet 84865) with her alternate traits: Fey
    // Resilience (replaces the spell-like abilities), Photosynthetic Vision (replaces low-light vision) and Sticky
    // Tendrils (replaces the fly speed).
    id: 'gathlain', name: 'Gathlain', size: 'small', speed: 30, abilityMods: { dex: 2, cha: 2, con: -2 },
    traits: [
      T('+2 Dex, +2 Cha, −2 Con', 'Quick and charming, but frail.'),
      T('Fey', 'A fey, not a humanoid: Hold Person, Daze and other humanoid-only spells don’t affect them.'),
      SMALL, SPEED30,
      T('Natural armor', '+1 natural armor bonus to AC.'),
      T('Fey resilience (alternate)', 'DR 1/cold iron. Replaces the entangle and feather step spell-like abilities.', 'in', 'No cold iron weapons in the arena yet.'),
      T('Photosynthetic vision (alternate)', '+2 Perception. Replaces low-light vision.'),
      T('Sticky tendrils (alternate)', 'Climbs like spider climb and falls like feather fall. Replaces the 40-ft fly speed.', 'later', 'Climbing and falling aren’t in the game yet.'),
      LANG('Common and Sylvan; high Intelligence adds Draconic, Elven, Goblin, Halfling, Orc.'),
    ],
    modifiers: [{ target: 'ac', value: 1, type: 'natural', source: 'Gathlain natural armor' }, { target: 'skill:perception', value: 2, type: 'racial', source: 'Photosynthetic vision' }],
    creatureType: 'fey', dr: { amount: 1, by: 'cold iron' }, playable: true, unlockWins: 16,
  },
];

export const RACES: Record<string, RaceDef> = Object.fromEntries(R.map((r) => [r.id, r]));
export const CORE_RACES = R.filter((r) => !r.unlockWins).map((r) => r.id);
/** Forum races in unlock order (one at a time, by total wins across all your gladiators). */
export const FORUM_RACE_UNLOCKS = R.filter((r) => r.unlockWins).sort((a, b) => a.unlockWins! - b.unlockWins!).map((r) => ({ raceId: r.id, wins: r.unlockWins! }));

/** Short trait names for one-line summaries (sheets, hero page): the ones that work or matter, not languages. */
export const traitNames = (raceId: string) => (RACES[raceId]?.traits ?? []).filter((t) => t.status !== 'flavour').map((t) => t.name);

/** Weapon Familiarity: is this race proficient with the weapon? */
export const raceProficient = (raceId: string | undefined, weaponId: string) => !!raceId && !!RACES[raceId]?.weaponFamiliarity?.includes(weaponId);

/**
 * The best racial save bonus against an effect. Racial bonuses don't stack with each other (Hardy counts once against
 * a poison spell), except Fearless, which the rules say stacks with Halfling luck (already in the base saves).
 */
export function racialSaveBonus(raceId: string | undefined, vs?: SaveVs): { value: number; source: string } | undefined {
  const list = (raceId && vs && RACES[raceId]?.saveVs) || [];
  let best: { value: number; source: string } | undefined;
  for (const b of list) {
    const hit = (b.vs === 'spells' && vs!.spell) || (b.vs === 'poison' && vs!.poison) || (b.vs === 'fear' && vs!.fear)
      || ((b.vs === 'enchantment' || b.vs === 'illusion') && vs!.school === b.vs);
    if (hit && (!best || b.value > best.value)) best = { value: b.value, source: b.source };
  }
  return best;
}
