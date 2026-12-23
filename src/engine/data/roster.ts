import { generateGladiator, type GenOptions } from '../generator';
import type { AiIntel } from '../combat';
import type { CharacterSheet } from '../types';

// Playtest gladiators rebuilt from the RPG Crossing arena's profiler sheets (reference/sheets/, harvested 2026-11-27).
// Other players' characters are renamed; only the DM's own characters (Ate, Xaphan, Clymene, Artemisa, Corleth, Ganon, Baba Yaga) keep their names.
// Ability templates are the sheets' base scores (racial mods removed); the generator scales them to the mode's point
// buy, so the shape of the build is kept, not the exact numbers. Content the game doesn't have yet gets the closest
// stand-in, named in the notes ("not in the game yet: …").
export interface ForumGladiator {
  id: string;
  name: string;
  /** "Alex1983" for the DM's own characters; "forum build" for renamed builds inspired by other players. */
  origin: string;
  level: number;
  classId: 'fighter' | 'rogue' | 'cleric' | 'wizard' | 'barbarian' | 'alchemist' | 'magus' | 'monk' | 'brawler' | 'oracle' | 'swashbuckler' | 'ranger' | 'witch' | 'bard';
  raceId: string;
  styleId: string;
  ai: AiIntel;
  notes: string;
  /** Profiler sheet id in reference/sheets/ (undefined: no matching sheet was found). */
  sheet?: number;
  override?: GenOptions['styleOverride'];
}

export const FORUM_ROSTER: ForumGladiator[] = [
  // ---- fighters ----
  { id: 'hals', name: 'Hals Brandt', origin: 'forum NPC build', level: 1, classId: 'fighter', raceId: 'human', styleId: 'sword_board', ai: 'tactician', sheet: 60765,
    notes: 'The arena’s “versatile human fighter” NPC: masterwork flail and tower shield, a sling, alchemist’s fire. Not in the game yet: Defiant Luck.',
    override: { abilities: { str: 14, dex: 14, con: 16, int: 12, wis: 14, cha: 10 }, weapons: [{ id: 'flail', mw: true }, { id: 'sling' }],
      armorPrefs: ['chainmail', 'scale_mail'], shield: 'tower_shield', feats: ['iron_will', 'lightning_reflexes'], items: ['alchemists_fire'] } },
  { id: 'grimbold', name: 'Grimbold Stonegut', origin: 'forum NPC build', level: 1, classId: 'fighter', raceId: 'duergar', styleId: 'axe', ai: 'brute', sheet: 60743,
    notes: 'The “offensive two-handed duergar fighter” NPC: enlarges himself before the bout, masterwork greataxe, splint mail, tanglefoot bags and a smokestick — smash or get smashed. Not in the game yet: Giant Steps.',
    override: { abilities: { str: 18, dex: 10, con: 16, int: 10, wis: 14, cha: 10 }, weapons: [{ id: 'greataxe', mw: true }],
      armorPrefs: ['splint_mail', 'scale_mail'], feats: ['power_attack'], items: ['tanglefoot_bag', 'tanglefoot_bag', 'smokestick'] } },
  { id: 'obrecht', name: 'Obrecht', origin: 'forum build', level: 2, classId: 'fighter', raceId: 'human', styleId: 'sword_board', ai: 'tactician', sheet: 61181,
    notes: 'Sword-and-board fighter: masterwork longsword, chain shirt, heavy shield; Dodge, Improved Initiative, Lightning Reflexes, Shield Focus.',
    override: { abilities: { str: 15, dex: 16, con: 16, int: 13, wis: 12, cha: 10 }, weapons: [{ id: 'longsword', mw: true }],
      armorPrefs: ['chain_shirt'], shield: 'heavy_shield', feats: ['dodge', 'improved_initiative', 'lightning_reflexes', 'shield_focus'], items: ['potion_shield_of_faith'] } },
  { id: 'brannoc', name: 'Brannoc', origin: 'forum build', level: 3, classId: 'fighter', raceId: 'human', styleId: 'brute', ai: 'brute', sheet: 61574,
    notes: 'Greatsword on the shoulder, half-plate; charges straight in. Weapon Focus, Power Attack, Toughness. Human stands in for nagaji.',
    override: { abilities: { str: 18, dex: 11, con: 16, int: 11, wis: 12, cha: 10 }, weapons: [{ id: 'greatsword' }],
      armorPrefs: ['half_plate', 'scale_mail'], feats: ['weapon_focus:greatsword', 'power_attack', 'toughness'] } },
  { id: 'skarr', name: 'Skarr', origin: 'forum build', level: 3, classId: 'fighter', raceId: 'half_orc', styleId: 'brute', ai: 'brute', sheet: 56534,
    notes: 'Two-Handed Fighter: masterwork greatsword, masterwork full plate, a potion of bull’s strength. Half-orc stands in for half-lizardman. Not in the game yet: Shattering Strike, Overhand Chop, Furious Focus, poison.',
    override: { abilities: { str: 16, dex: 12, con: 18, int: 11, wis: 12, cha: 10 }, weapons: [{ id: 'greatsword', mw: true }],
      armorPrefs: ['full_plate', 'half_plate', 'scale_mail'], feats: ['weapon_focus:greatsword', 'dodge', 'improved_initiative', 'power_attack'],
      items: ['potion_bulls_strength'], preBuffs: ['item:potion_bulls_strength'] } },
  { id: 'marcus', name: 'Marcus the Unbroken', origin: 'forum build', level: 3, classId: 'fighter', raceId: 'human', styleId: 'brute', ai: 'tactician', sheet: 57048,
    notes: 'Unbreakable fighter who keeps limping on deep into fights: greatsword and full plate; Power Attack, Weapon Focus, Dodge, and the Unbreakable archetype’s Endurance and Diehard: he fights on below 0 HP. Not in the game yet: Furious Focus, Unflinching (+1 Will vs mind-affecting).',
    override: { abilities: { str: 18, dex: 13, con: 16, int: 10, wis: 12, cha: 10 }, weapons: [{ id: 'greatsword' }],
      armorPrefs: ['full_plate', 'half_plate', 'scale_mail'], feats: ['power_attack', 'endurance', 'diehard', 'weapon_focus:greatsword', 'dodge'] } },
  { id: 'shinkicker', name: 'Shinkicker', origin: 'forum build', level: 3, classId: 'fighter', raceId: 'goblin', styleId: 'sword_board', ai: 'tactician',
    notes: 'Goblin fighter who climbs walls to reach foes. No matching sheet was found; built from the match threads.' },
  // ---- rogues ----
  { id: 'grubling', name: 'Grubling', origin: 'forum build', level: 1, classId: 'rogue', raceId: 'goblin', styleId: 'skulker', ai: 'tactician', sheet: 85041,
    notes: 'Timid little goblin rogue (a Knife Master on the sheet) who hides behind boulders and waits for an opening: dagger and shortbow, leather. Two potions of vanish. Knife Master: his sneak attack is 1d8 with the dagger (1d4 with the shortbow). Finesse Training is the unchained rogue’s free Weapon Finesse. Not in the game yet: the unchained rogue’s later features (the core rogue stands in; at 1st level they match), his masterwork buckler (no masterwork shields yet).',
    override: { abilities: { str: 10, dex: 18, con: 12, int: 13, wis: 10, cha: 16 }, weapons: [{ id: 'dagger' }, { id: 'shortbow' }],
      armorPrefs: ['leather'], shield: undefined, feats: ['weapon_finesse', 'combat_expertise'], archetype: 'knife_master', items: ['potion_vanish', 'potion_vanish'] } },
  { id: 'xavi', name: 'Xavi Vell', origin: 'forum build', level: 3, classId: 'rogue', raceId: 'human', styleId: 'sniper', ai: 'tactician',
    notes: 'Crossbow rogue: shoots from cover, then hides again. No matching sheet was found; built from the match threads.' },
  // ---- clerics ----
  { id: 'aldric', name: 'Aldric', origin: 'forum build', level: 3, classId: 'cleric', raceId: 'aasimar', styleId: 'battle_priest', ai: 'tactician', sheet: 55397,
    notes: 'Crusader cleric of Iomedae: a blue-white spiritual longsword fights beside him while he parries with his own. Scale mail and a heavy steel shield. Crusader: War is his one domain, Weapon Focus (longsword) is his 1st-level crusader bonus feat, and he prepares one fewer spell of each level.',
    override: { abilities: { str: 16, dex: 10, con: 14, int: 12, wis: 16, cha: 14 }, weapons: [{ id: 'longsword' }, { id: 'light_crossbow' }], favoredWeapon: 'longsword',
      armorPrefs: ['scale_mail'], shield: 'heavy_shield', domains: ['war'], archetype: 'crusader',
      feats: ['lightning_reflexes', 'weapon_focus:longsword', 'selective_channeling'],
      spells: [['guidance', 'resistance', 'virtue'], ['magic_weapon', 'divine_favor', 'shield_of_faith', 'bless'], ['spiritual_weapon', 'hold_person']],
      preBuffs: ['shield_of_faith', 'magic_weapon', 'divine_favor'] } },
  { id: 'kesra', name: 'Kesra', origin: 'forum build', level: 4, classId: 'cleric', raceId: 'human', styleId: 'dark_channeler', ai: 'tactician', sheet: 44230,
    notes: 'True-neutral negative-energy cleric of Trickery and Love: morningstar, breastplate, heavy shield. Human stands in for dhampir. Channel Smite and Improved Channel.',
    override: { abilities: { str: 14, dex: 14, con: 14, int: 10, wis: 14, cha: 16 }, weapons: [{ id: 'morningstar' }, { id: 'javelin' }],
      armorPrefs: ['breastplate'], shield: 'heavy_shield', feats: ['channel_smite', 'improved_channel'], domains: ['trickery', 'love'], channel: 'negative',
      spells: [['guidance', 'resistance', 'virtue'], ['divine_favor', 'magic_weapon', 'shield_of_faith', 'cause_fear', 'command', 'doom', 'bless'], ['hold_person', 'bulls_strength']],
      preBuffs: ['shield_of_faith', 'bulls_strength', 'divine_favor'] } },
  { id: 'ate', name: 'Ate', origin: 'Alex1983', level: 4, classId: 'cleric', raceId: 'duergar', styleId: 'battle_priest', ai: 'mastermind', sheet: 62370,
    notes: '"They call me Ate, or Ruin." Duergar cleric of Lyvalia (profiler sheet 62370, Scoreboard 4-2): Trickery and Love domains, a two-handed spear in a spiked breastplate. Copycat throws up an illusory double; Adoration turns aside a blow. Enlarges herself (racial) before the bell.',
    override: { abilities: { str: 14, dex: 12, con: 15, int: 11, wis: 18, cha: 10 }, levelUp: 'con', weapons: [{ id: 'spear' }, { id: 'longspear' }, { id: 'sling' }],
      armorPrefs: ['breastplate'], shield: undefined, feats: ['improved_initiative'], domains: ['trickery', 'love'], channel: 'negative',
      spells: [['guidance', 'resistance', 'virtue'], ['shield_of_faith', 'divine_favor', 'bless', 'magic_weapon', 'command', 'cause_fear', 'inflict_light_wounds'],
        ['spiritual_weapon', 'hold_person', 'bulls_strength']],
      preBuffs: ['sla:enlarge_person', 'shield_of_faith', 'bulls_strength', 'divine_favor'], items: ['tanglefoot_bag'] } },
  { id: 'perrine', name: 'Perrine', origin: 'forum NPC build', level: 5, classId: 'cleric', raceId: 'human', styleId: 'dark_channeler', ai: 'tactician', sheet: 61091,
    notes: 'The “offensive/defensive cleric” NPC: +1 morningstar, +1 full plate, +1 heavy steel shield, negative channeling. Human stands in for dhampir. Liberation domain: she moves freely through paralysis, webs and slow for 5 rounds a day, and prepares Remove Fear and Remove Paralysis. Crusader: one domain and one fewer spell of each level; Heavy Armor Proficiency and Shield Focus are her crusader bonus feats (1st and 5th). Not in the game yet: Shatter Resolve, Siphon Channel, Remove Curse.',
    override: { abilities: { str: 14, dex: 12, con: 14, int: 10, wis: 14, cha: 18 }, weapons: [{ id: 'morningstar', enh: 1 }],
      armorPrefs: ['full_plate', 'half_plate', 'breastplate'], shield: 'heavy_shield', feats: ['heavy_armor_proficiency', 'shield_focus', 'improved_channel'], domains: ['liberation'], archetype: 'crusader', channel: 'negative',
      preBuffs: ['shield_of_faith', 'divine_favor'] } },
  // ---- alchemists ----
  { id: 'xaphan', name: 'Xaphan', origin: 'Alex1983', level: 5, classId: 'alchemist', raceId: 'tiefling', styleId: 'smoker', ai: 'mastermind', sheet: 59213,
    notes: 'Grenadier alchemist (profiler sheet 59213, Scoreboard 10-8): the bearded tiefling with the prehensile tail. Dex mutagen, Shield and a mage armor potion, a longbow in one hand and bombs in the other; stink bombs to fill the room, tanglefoot bombs for anyone who casts, acid bombs at 5th. Not in the game yet: Splash Weapon Mastery, his scrolls.',
    override: { abilities: { str: 10, dex: 16, con: 14, int: 18, wis: 12, cha: 10 }, archetype: 'grenadier', martialWeapon: 'longbow', weapons: [{ id: 'longbow' }, { id: 'spiked_gauntlet' }], armorPrefs: [],
      feats: ['iron_will'], mutagen: 'dex',
      discoveries: ['precise_bombs', 'smoke_bomb', 'stink_bomb', 'tanglefoot_bomb', 'acid_bomb'],
      spells: [[], ['shield', 'true_strike', 'reduce_person', 'cure_light_wounds'], ['invisibility', 'cats_grace', 'blur']],
      preBuffs: ['mutagen', 'item:potion_mage_armor', 'shield'], items: ['potion_mage_armor', 'potion_clw', 'potion_clw'] } },
  // ---- oracles ----
  { id: 'nyx', name: 'Nyx', origin: 'Alex1983', level: 3, classId: 'bard', raceId: 'drow', styleId: 'archaeologist', ai: 'mastermind', sheet: 84864,
    notes: 'Nyx (profiler sheet 84864, 3500 XP): drow Archaeologist bard, no bardic performance but Archaeologist’s luck (9 rounds, +2 with Fate’s Favored), uncanny dodge and Clever Explorer. Composite shortbow (+1), longsword, chain shirt and buckler; Point Blank Shot and Rapid Shot; traits Fate’s Favored and Reactionary. Not in the game yet: Haunted Fey Aspect and Night Blindness (Grease and Flare stand in), Detect Magic, Read Magic, Mage Hand, her ioun stone, bloodvine rope, special arrows and scrolls; trap sense.',
    override: { abilities: { str: 13, dex: 16, con: 12, int: 10, wis: 10, cha: 18 }, archetype: 'archaeologist',
      weapons: [{ id: 'composite_shortbow', compositeRating: 1 }, { id: 'longsword' }], armorPrefs: ['chain_shirt'], shield: 'buckler',
      feats: ['point_blank_shot', 'rapid_shot'], traits: ['fates_favored', 'reactionary'],
      spells: [['daze', 'resistance', 'flare'], ['sleep', 'cause_fear', 'vanish', 'grease']], preBuffs: ['resistance'], items: ['potion_clw'] } },
  { id: 'clymene', name: 'Clymene', origin: 'Alex1983', level: 2, classId: 'oracle', raceId: 'drow', styleId: 'mist_oracle', ai: 'mastermind', sheet: 84753,
    notes: 'Clymene the Covetous (profiler sheet 84753): drow oracle of the Waves, Spirit Guide (no archetype effect before 3rd level). Ylimancha’s longbow (proficient by forum ruling as her deity’s favored weapon), masterwork studded leather, Improved Initiative; sees through her own Obscuring Mist (Water Sight).',
    override: { abilities: { str: 14, dex: 17, con: 14, int: 12, wis: 12, cha: 14 }, weapons: [{ id: 'composite_longbow', compositeRating: 2 }], favoredWeapon: 'composite_longbow',
      armorPrefs: ['studded_leather'], feats: ['improved_initiative'], mystery: 'waves', curse: 'covetous', revelations: ['water_sight'], channel: 'positive', archetype: 'spirit_guide',
      spells: [['virtue', 'resistance', 'guidance', 'stabilize'], ['obscuring_mist', 'magic_weapon']], preBuffs: ['magic_weapon'], items: ['potion_clw'] } },
  { id: 'artemisa', name: 'Artemisa', origin: 'Alex1983', level: 2, classId: 'oracle', raceId: 'gathlain', styleId: 'mist_oracle', ai: 'mastermind', sheet: 84865,
    notes: 'Artemisa (profiler sheet 84865, 2-1): gathlain oracle of the Moon, Spirit Guide (no archetype effect before 3rd level), Covetous. Calisto the bear (sheet 84868) fights at her side (Primal Companion); she fires Moonbeam rays (Extra Revelation). Chain shirt, heavy wooden shield, morningstar and sling. Not in the game yet: Shadow Trap, Light, her scrolls and ioun stone, gliding and climbing.',
    override: { abilities: { str: 11, dex: 15, con: 14, int: 10, wis: 12, cha: 18 }, weapons: [{ id: 'morningstar' }, { id: 'sling' }],
      armorPrefs: ['chain_shirt'], shield: 'heavy_shield', feats: ['extra_revelation'], mystery: 'lunar', curse: 'covetous',
      revelations: ['primal_companion', 'moonbeam'], channel: 'positive', archetype: 'spirit_guide', companion: { id: 'bear', name: 'Calisto', armor: 3 },
      spells: [['virtue', 'resistance', 'guidance'], ['bless']], preBuffs: ['bless'], items: ['potion_clw'] } },
  { id: 'corleth', name: 'Corleth', origin: 'Alex1983', level: 3, classId: 'oracle', raceId: 'human', styleId: 'mist_oracle', ai: 'mastermind', sheet: 84653,
    notes: 'Corleth “Ganondorf” (profiler sheet 84653, 2-3): human oracle of Whimsy with the Deep One curse (−5 ft speed), Spirit Guide (Bonded Spirit replaces his 3rd-level revelation). A morningstar in both hands and Power Attack; Flicker (3/day with Abundant Revelations twice) to vanish and strike unseen; a potion of enlarge person before the bell. Not in the game yet: lamellar leather (a chain shirt stands in: same +4, −2), Bonded Spirit’s hex, Ray of Sickening, Faerie Fire, Light, Detect Magic, his scrolls, smoke bullets, ioun stone and quick runner’s shirt.',
    override: { abilities: { str: 17, dex: 12, con: 14, int: 10, wis: 12, cha: 16 }, flexible: 'str', archetype: 'spirit_guide',
      weapons: [{ id: 'morningstar', twoHand: true }, { id: 'javelin' }, { id: 'sling' }], armorPrefs: ['chain_shirt'], shield: undefined,
      feats: ['abundant_revelations', 'power_attack', 'abundant_revelations:2'], mystery: 'whimsy', curse: 'deep_one', revelations: ['flicker'], channel: 'positive',
      spells: [['resistance', 'virtue', 'guidance'], ['doom', 'command']], preBuffs: ['item:potion_enlarge'], items: ['potion_enlarge', 'potion_clw'] } },
  // ---- monks ----
  { id: 'mira', name: 'Mira Stillwater', origin: 'forum build', level: 4, classId: 'monk', raceId: 'drow', styleId: 'open_hand', ai: 'tactician', sheet: 55358,
    notes: 'Drow Core monk (Scoreboard 4-2): flurries and Stunning Fist, Weapon Finesse, Dodge, Weapon Focus (unarmed), high Wis AC; drinks mage armor before the bell. Two potions of blur. Not in the game yet: Deflect Arrows, her poisoned hand crossbow.',
    override: { abilities: { str: 14, dex: 17, con: 12, int: 14, wis: 16, cha: 10 }, weapons: [{ id: 'unarmed' }],
      feats: ['weapon_finesse', 'dodge', 'weapon_focus:unarmed'], items: ['potion_mage_armor', 'potion_blur', 'potion_blur', 'potion_clw'], preBuffs: ['item:potion_mage_armor'] } },
  // ---- rangers ----
  { id: 'corwen', name: 'Corwen Ashwild', origin: 'forum build', level: 4, classId: 'ranger', raceId: 'aasimar', styleId: 'ranger_archer', ai: 'tactician', sheet: 60919,
    notes: 'Archer ranger: +1 longbow, mithral chain shirt; Point Blank Shot, Rapid Shot, Weapon Focus; favored enemy goblinoids. Not in the game yet: Infiltrator and Falconer (no hawk), garuda-blooded aasimar (aasimar stands in).',
    override: { abilities: { str: 10, dex: 18, con: 16, int: 12, wis: 14, cha: 10 }, weapons: [{ id: 'longbow' }, { id: 'longsword' }],
      armorPrefs: ['chain_shirt'], feats: ['point_blank_shot', 'weapon_focus:longbow'], favoredEnemies: ['humanoid:goblinoid'] } },
  // ---- swashbucklers ----
  { id: 'willem', name: 'Willem Buttonhook', origin: 'forum build', level: 4, classId: 'swashbuckler', raceId: 'human', styleId: 'fencer', ai: 'tactician', sheet: 58055,
    notes: 'Swashbuckler: parries, ripostes, precise strikes; chain shirt and buckler. Slashing Grace with his masterwork longsword. Not in the game yet: Step Up, Charmed Life.',
    override: { abilities: { str: 10, dex: 18, con: 14, int: 10, wis: 10, cha: 16 }, levelUp: 'dex', weapons: [{ id: 'longsword', mw: true }, { id: 'dart' }], feats: ['weapon_focus:longsword', 'slashing_grace:longsword', 'dodge'],
      armorPrefs: ['chain_shirt'], shield: 'buckler', items: ['potion_clw'] } },
  // ---- brawlers ----
  { id: 'torvik', name: 'Torvik Bottlebelt', origin: 'forum build', level: 5, classId: 'brawler', raceId: 'human', styleId: 'mauler', ai: 'brute', sheet: 57132,
    notes: 'Mutagenic Mauler (Scoreboard 7-7): strides in with bottles clinking on his belt and cracks his knuckles. Drinks a Strength mutagen before the bell, then trips and pummels. +1 chain shirt and a heavy wooden shield. Not in the game yet: Knockout, Beastmorph.',
    override: { abilities: { str: 18, dex: 14, con: 15, int: 10, wis: 13, cha: 10 }, levelUp: 'con', weapons: [{ id: 'unarmed' }],
      armorPrefs: ['chain_shirt'], shield: 'heavy_shield', feats: ['combat_expertise', 'improved_trip', 'combat_reflexes'], maneuverTraining: 'trip',
      items: ['potion_clw', 'potion_clw', 'potion_enlarge'], preBuffs: ['mutagen'] } },
  // ---- magi ----
  { id: 'ganon', name: 'Ganon', origin: 'Alex1983', level: 4, classId: 'magus', raceId: 'half_orc', styleId: 'spellblade', ai: 'mastermind', sheet: 61074,
    notes: 'Magus (profiler sheet 61074, Scoreboard 5-5), “master of the Forsaken Fortress”. Enlarges himself, puts the arcane pool into his scimitar, and spellstrikes Shocking Grasp. Brought tanglefoot bags and grease against grapplers. Cha 8 “for flavor”: the arena rule lets a score drop below 10 but refunds no points (his 32 points count it as 10). Intensified Spell (taken at 3rd): at his caster level it adds nothing to shocking grasp yet (the cap is 5d6), so he prepares Mirror Image at 2nd as on his sheet; an intensified spell goes in a slot one level up. His compsognathus familiar (Familiar magus arcana, 3rd level) runs at his side and gives him +4 initiative. Scrolls of mirror image, invisibility and obscuring mist (on the magus list), and mage armor and cure light wounds, which he reads with Use Magic Device (a magus class skill; scrolls v2). Not in the game yet: Gifted Adept, his scroll of heightened awareness, the scroll spells the game lacks (long arm, shock shield, resist energy…).',
    override: { abilities: { str: 17, dex: 12, con: 16, int: 14, wis: 12, cha: 8 }, levelUp: 'str', weapons: [{ id: 'scimitar' }, { id: 'sling' }],
      armorPrefs: ['studded_leather'], feats: ['weapon_focus:scimitar', 'intensify_spell'],
      spells: [['ray_of_frost', 'acid_splash', 'daze'], ['shocking_grasp', 'enlarge_person', 'shield', 'color_spray', 'grease', 'true_strike'], ['mirror_image']],
      preBuffs: ['enlarge_person', 'shield', 'mirror_image'], items: ['tanglefoot_bag', 'tanglefoot_bag', 'potion_clw', 'scroll_mirror_image', 'scroll_invisibility', 'scroll_obscuring_mist', 'scroll_mage_armor', 'scroll_cure_light_wounds'], familiar: 'compsognathus' } },
  // ---- witches ----
  { id: 'baba_yaga', name: 'Baba Yaga', origin: 'Alex1983', level: 4, classId: 'witch', raceId: 'elf', styleId: 'hag', ai: 'mastermind', sheet: 61901,
    notes: 'Baba Yaga (profiler sheet 61901, 6-3): elf witch of the Trickery patron with a compsognathus familiar (+4 initiative). Slumber (Ability Focus, Accursed Hex), Flight and Agony; Sleep, Command, Hold Person, Web and Mirror Image. Not in the game yet: her tetsubo (a quarterstaff stands in), Dreamspeaker (+1 DC on sleep effects), Ear-Piercing Scream, Blend, Wave Shield, Undine’s Curse, Web Bolt, Haunting Mists, her scrolls and swarm suit. Agony is a major hex (10th level by RAW): kept as on her sheet (QUESTIONS.md).',
    override: { abilities: { str: 11, dex: 14, con: 15, int: 18, wis: 12, cha: 10 }, levelUp: 'con', weapons: [{ id: 'quarterstaff' }],
      feats: ['ability_focus:slumber', 'accursed_hex'], familiar: 'compsognathus', hexes: ['slumber', 'flight', 'agony'], patron: 'trickery',
      spells: [['guidance', 'resistance'], ['sleep', 'command', 'mage_armor', 'snowball', 'obscuring_mist'], ['hold_person', 'web', 'mirror_image', 'blindness']],
      preBuffs: ['mage_armor', 'mirror_image'], items: [] } },
  // ---- wizards ----
  { id: 'galdor', name: 'Galdor the Novice', origin: 'forum build', level: 1, classId: 'wizard', raceId: 'tiefling', styleId: 'enchanter', ai: 'mastermind', sheet: 57150,
    notes: 'Exploiter wizard: Mage Armor, Grease and Sleep; won a 2-on-1 with a single Sleep. Spell Focus (conjuration). Exploiter wizard: an arcane reservoir (3 points at 1st) for +1 DC on Sleep, and the Familiar exploit for his bat. Not in the game yet: False Focus, the bat itself and its Protector archetype (a toad stands in).',
    override: { abilities: { str: 10, dex: 18, con: 12, int: 17, wis: 10, cha: 10 }, feats: ['spell_focus:conjuration'], archetype: 'exploiter', exploits: ['familiar'],
      spells: [['ray_of_frost', 'acid_splash', 'resistance'], ['sleep', 'mage_armor', 'grease']], preBuffs: ['mage_armor'], familiar: 'toad' } },
  { id: 'lysandra', name: 'Lysandra', origin: 'forum build', level: 2, classId: 'wizard', raceId: 'elf', styleId: 'evoker', ai: 'mastermind', sheet: 62556,
    notes: 'Exploiter wizard with a snowball behind Mage Armor and Shield, and Spell Focus (conjuration); Grease and Sleep as backup. Her sheet’s Int 21 is capped at the point buy’s 18 + 2. Exploiter wizard with Potent Magic: a reservoir point gives +2 DC or +2 caster level (4 points at 2nd; her sheet’s “3/3” undercounts the 3 + ½ level of the rules). Not in the game yet: the crossblooded sorcerer level and its claws, False Focus.',
    override: { abilities: { str: 10, dex: 14, con: 14, int: 18, wis: 14, cha: 12 }, weapons: [{ id: 'longspear' }], feats: ['spell_focus:conjuration'], archetype: 'exploiter', exploits: ['potent_magic'],
      spells: [['daze', 'ray_of_frost'], ['snowball', 'mage_armor', 'shield', 'grease', 'sleep']], preBuffs: ['mage_armor', 'shield'], familiar: undefined } },
  { id: 'velsyr', name: 'Velsyr', origin: 'forum build', level: 3, classId: 'wizard', raceId: 'elf', styleId: 'evoker', ai: 'mastermind', sheet: 62475,
    notes: 'Snowball diviner behind Mage Armor, Shield and Shield of Faith, high Reflex, “ready to decapitate another foe with a well-slung snowball”. The sheet is a wizard/sorcerer/paladin multiclass; the game makes her a wizard 3 on the wizard template (her Int 13 couldn’t cast 2nd-level spells as a wizard 3). Her greensting scorpion becomes a viper.',
    override: {
      spells: [['acid_splash', 'resistance', 'daze'], ['snowball', 'snowball', 'mage_armor', 'shield', 'true_strike'], ['mirror_image', 'scorching_ray', 'glitterdust']], preBuffs: ['mage_armor', 'shield', 'mirror_image'], familiar: 'viper' } },
];

/** Builds a roster gladiator's sheet (deterministic: same sheet every time). */
export function forumSheet(id: string, pointBuy = 32, level?: number, wealthFactor = 1): CharacterSheet {
  const g = FORUM_ROSTER.find((x) => x.id === id);
  if (!g) throw new Error(`Unknown forum gladiator ${id}`);
  const seed = [...g.id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7);
  const sheet = generateGladiator({ level: level ?? g.level, classId: g.classId, styleId: g.styleId, raceId: g.raceId, pointBuy, seed, name: g.name, styleOverride: g.override, wealthFactor });
  return { ...sheet, id: `forum-${g.id}` };
}
