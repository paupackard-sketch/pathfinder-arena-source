import type { ClassDef } from '../types';

// The four campaign starter classes. Cleric and Wizard are defined (BAB, HD, saves)
// but stay locked until the spellcasting system lands (roadmap phase 3).
const C: ClassDef[] = [
  {
    id: 'fighter', name: 'Fighter', hd: 10, bab: 'full', goodSaves: ['fort'], weaponProf: 'martial',
    armorProf: ['light', 'medium', 'heavy', 'shield', 'tower'], bonusFeatLevels: [1, 2, 4, 6],
    role: 'Martial', blurb: 'Bonus combat feats every other level, heavy armor, Bravery, Armor Training, Weapon Training.',
    playable: true, primary: ['str', 'con', 'dex', 'wis', 'int', 'cha'],
  },
  {
    id: 'rogue', name: 'Rogue', hd: 8, bab: 'threeQuarter', goodSaves: ['ref'], weaponProf: 'rogue',
    armorProf: ['light'], role: 'Skirmisher', blurb: 'Sneak attack when flanking or vs a foe denied Dex. Evasion, Uncanny Dodge.',
    playable: true, primary: ['dex', 'con', 'str', 'int', 'wis', 'cha'],
  },
  {
    id: 'cleric', name: 'Cleric', hd: 8, bab: 'threeQuarter', goodSaves: ['fort', 'will'], weaponProf: 'cleric',
    armorProf: ['light', 'medium', 'shield'], role: 'Divine caster', blurb: 'Prepared divine spells, two domains (+1 slot per level), channel positive or negative energy.',
    playable: true, primary: ['wis', 'con', 'str', 'dex', 'cha', 'int'],
  },
  {
    id: 'wizard', name: 'Wizard', hd: 6, bab: 'half', goodSaves: ['will'], weaponProf: 'wizard',
    armorProf: [], bonusFeatLevels: [1], role: 'Arcane caster', blurb: 'Prepared arcane spells up to 3rd level. Scribe Scroll is replaced by a bonus feat (arena rule). A familiar, and an arcane school (or none: universalist) with its powers.',
    playable: true, primary: ['int', 'dex', 'con', 'wis', 'cha', 'str'],
  },
  // ---- Campaign unlocks (forum order: Barbarian → Alchemist → Magus → Oracle → Bard → Brawler → Swashbuckler → Inquisitor) ----
  {
    id: 'barbarian', name: 'Barbarian', hd: 12, bab: 'full', goodSaves: ['fort'], weaponProf: 'martial',
    armorProf: ['light', 'medium', 'shield'], role: 'Martial',
    blurb: 'Rage (+4 Str and Con, +2 Will, −2 AC), fast movement, uncanny dodge, rage powers.',
    playable: true, primary: ['str', 'con', 'dex', 'wis', 'cha', 'int'], unlockWins: 3,
  },
  {
    id: 'alchemist', name: 'Alchemist', hd: 8, bab: 'threeQuarter', goodSaves: ['fort', 'ref'], weaponProf: 'simple',
    armorProf: ['light'], role: 'Bomber',
    blurb: 'Bombs (Int-powered splash fire), mutagen, self-only extracts up to 2nd level, discoveries, Throw Anything.',
    playable: true, primary: ['int', 'dex', 'con', 'wis', 'str', 'cha'], unlockWins: 5,
  },
  {
    id: 'magus', name: 'Magus', hd: 8, bab: 'threeQuarter', goodSaves: ['fort', 'will'], weaponProf: 'martial',
    armorProf: ['light'], bonusFeatLevels: [5], role: 'Spellblade',
    blurb: 'Spell combat (attack and cast in one round), spellstrike (touch spells through your blade), an arcane pool to enhance your weapon, spell recall.',
    playable: true, primary: ['str', 'int', 'con', 'dex', 'wis', 'cha'], unlockWins: 7,
  },
  {
    id: 'monk', name: 'Monk', hd: 8, bab: 'threeQuarter', goodSaves: ['fort', 'ref', 'will'], weaponProf: 'monk',
    armorProf: [], bonusFeatLevels: [1, 2, 6], role: 'Martial artist',
    blurb: 'Flurry of blows, hard-hitting unarmed strikes, Wis to AC, Stunning Fist, evasion, fast movement, a ki pool.',
    playable: true, primary: ['wis', 'str', 'dex', 'con', 'int', 'cha'], unlockWins: 9,
  },
  {
    id: 'brawler', name: 'Brawler', hd: 10, bab: 'full', goodSaves: ['fort', 'ref'], weaponProf: 'brawler',
    armorProf: ['light', 'shield'], bonusFeatLevels: [2, 5], role: 'Martial artist',
    blurb: "Martial flexibility (borrow a combat feat), brawler's flurry, hard unarmed strikes, maneuver training, knockout punch.",
    playable: true, primary: ['str', 'dex', 'con', 'wis', 'int', 'cha'], unlockWins: 11,
  },
  {
    id: 'oracle', name: 'Oracle', hd: 8, bab: 'threeQuarter', goodSaves: ['will'], weaponProf: 'simple',
    armorProf: ['light', 'medium', 'shield'], role: 'Divine caster',
    blurb: 'Spontaneous divine spells (Cha) from the cleric list — any spell you know, from any free slot. A mystery with revelations, and a curse.',
    playable: true, primary: ['cha', 'dex', 'con', 'wis', 'str', 'int'], unlockWins: 13,
  },
  {
    id: 'swashbuckler', name: 'Swashbuckler', hd: 10, bab: 'full', goodSaves: ['ref'], weaponProf: 'martial',
    armorProf: ['light'], bonusFeatLevels: [4], role: 'Duelist',
    blurb: 'Panache and deeds: parry and riposte, precise strike, charmed life. Fights with a rapier or other light piercing blade (Dex to hit).',
    playable: true, primary: ['dex', 'cha', 'con', 'str', 'wis', 'int'], unlockWins: 15,
  },
  {
    id: 'ranger', name: 'Ranger', hd: 10, bab: 'full', goodSaves: ['fort', 'ref'], weaponProf: 'martial',
    armorProf: ['light', 'medium', 'shield'], bonusFeatLevels: [2, 6], role: 'Hunter',
    blurb: 'Favored enemy (+2 to hit and damage against one kind of foe), an archery or two-weapon combat style, hunter\'s bond, a few nature spells from 4th.',
    playable: true, primary: ['dex', 'str', 'con', 'wis', 'int', 'cha'], unlockWins: 17,
  },
  {
    id: 'witch', name: 'Witch', hd: 6, bab: 'half', goodSaves: ['will'], weaponProf: 'simple',
    armorProf: [], role: 'Arcane caster',
    blurb: 'Prepared arcane spells (Int) kept in her familiar, and hexes: Slumber, Evil Eye and more — supernatural curses that need no spell slot. A patron adds spells.',
    playable: true, primary: ['int', 'dex', 'con', 'wis', 'cha', 'str'], unlockWins: 19,
  },
  {
    id: 'bard', name: 'Bard', hd: 8, bab: 'threeQuarter', goodSaves: ['ref', 'will'], weaponProf: 'bard',
    armorProf: ['light', 'shield'], role: 'Arcane caster',
    blurb: 'Spontaneous arcane spells (Cha) from the bard list, cast in light armor without spell failure, and a sword at your side. Bardic performance: Inspire Courage, Countersong, Distraction, Fascinate, Inspire Competence (3rd) and Suggestion (6th). The Archaeologist trades performance for Archaeologist’s luck.',
    playable: true, primary: ['cha', 'dex', 'con', 'str', 'wis', 'int'], unlockWins: 21,
  },
  // ---- PF1 Core NPC classes: the arena's trainees on the easiest settings (never offered to players) ----
  {
    id: 'warrior', name: 'Warrior', hd: 10, bab: 'full', goodSaves: ['fort'], weaponProf: 'martial',
    armorProf: ['light', 'medium', 'heavy', 'shield', 'tower'], role: 'NPC trainee', blurb: 'PF1 NPC class: a fighter without bonus feats or class features.',
    playable: true, primary: ['str', 'con', 'dex', 'wis', 'int', 'cha'], npc: true,
  },
  {
    id: 'commoner', name: 'Commoner', hd: 6, bab: 'half', goodSaves: [], weaponProf: 'simple',
    armorProf: [], role: 'NPC trainee', blurb: 'PF1 NPC class: an untrained recruit with a simple weapon and no armor.',
    playable: true, primary: ['str', 'con', 'dex', 'wis', 'int', 'cha'], npc: true,
  },
];

/** The ability score a class prepares spells or extracts with. */
export const casterStatFor = (classId: string): 'int' | 'wis' | 'cha' | undefined =>
  classId === 'cleric' || classId === 'ranger' ? 'wis' : classId === 'wizard' || classId === 'witch' || classId === 'alchemist' || classId === 'magus' ? 'int' : classId === 'oracle' || classId === 'bard' ? 'cha' : undefined;

// ---- Magus (PF1 Ultimate Magic) ----
/** Arcane pool: ½ magus level (minimum 1) + Int modifier. */
export const arcanePoolSize = (level: number, intMod: number) => Math.max(1, Math.max(1, Math.floor(level / 2)) + intMod);
/** Arcane pool weapon bonus: +1 at 1st, +2 at 5th (E6 cap). */
export const arcaneEnhBonus = (level: number) => (level >= 5 ? 2 : 1);

export const CLASSES: Record<string, ClassDef> = Object.fromEntries(C.map((c) => [c.id, c]));
export const STARTER_CLASSES = C.filter((c) => !c.unlockWins && !c.npc).map((c) => c.id);
/** Classes for new heroes in unlock order (one at a time, by total wins across all your gladiators). */
export const CLASS_UNLOCKS = C.filter((c) => c.unlockWins).sort((a, b) => a.unlockWins! - b.unlockWins!).map((c) => ({ classId: c.id, wins: c.unlockWins! }));

// ---- Barbarian (PF1 Core) ----
/** Rage rounds per day: 4 + Con modifier (normal Con) + 2 per level after 1st. */
export const rageRounds = (level: number, conMod: number) => Math.max(1, 4 + conMod + 2 * (level - 1));
/** Rage powers gained at 2nd, 4th and 6th level (auto-picked in this order; the arena caps at 6). */
export const RAGE_POWERS = [
  { id: 'superstition', level: 2, name: 'Superstition', desc: '+2 morale bonus on saving throws against spells and supernatural abilities while raging (+3 at 4th, … ).' },
  { id: 'guarded_stance', level: 4, name: 'Guarded Stance', desc: '+1 dodge bonus to AC while raging (+1 more per 6 levels).' },
  { id: 'knockback', level: 6, name: 'Knockback', desc: 'While raging, bull rush doesn\'t provoke, and a successful one deals Str-bonus damage.' },
];
export const ragePowersAt = (level: number) => RAGE_POWERS.filter((p) => p.level <= level).map((p) => p.id);

export function babFor(c: ClassDef, level: number): number {
  if (c.bab === 'full') return level;
  if (c.bab === 'threeQuarter') return Math.floor((level * 3) / 4);
  return Math.floor(level / 2);
}

export function saveFor(c: ClassDef, save: 'fort' | 'ref' | 'will', level: number): number {
  return c.goodSaves.includes(save) ? 2 + Math.floor(level / 2) : Math.floor(level / 3);
}

const ROGUE_WEAPONS = ['dagger', 'heavy_mace', 'morningstar', 'quarterstaff', 'spear', 'longspear', 'javelin', 'sling', 'light_crossbow', 'rapier', 'short_sword', 'shortbow', 'unarmed'];
const CLERIC_WEAPONS = ['dagger', 'heavy_mace', 'morningstar', 'quarterstaff', 'spear', 'longspear', 'javelin', 'sling', 'light_crossbow', 'unarmed'];
// Bard: simple weapons plus longsword, rapier, sap, short sword, shortbow (composite too), whip (the game has no sap, whip or composite shortbow yet).
const BARD_WEAPONS = ['longsword', 'rapier', 'sap', 'short_sword', 'shortbow', 'composite_shortbow', 'whip'];
const WIZARD_WEAPONS = ['dagger', 'quarterstaff', 'light_crossbow', 'unarmed'];
// Monk: club, crossbows, dagger, handaxe, javelin, kama, nunchaku, quarterstaff, sai, shortspear, short sword, shuriken, siangham, sling, spear.
const MONK_WEAPONS = ['club', 'light_crossbow', 'heavy_crossbow', 'dagger', 'handaxe', 'javelin', 'kama', 'nunchaku', 'quarterstaff', 'sai', 'shortspear', 'short_sword', 'shuriken', 'siangham', 'sling', 'spear', 'unarmed'];
/** Monk weapons qualify for flurry of blows (along with unarmed strikes). */
export const isMonkWeapon = (id: string) => MONK_WEAPONS.includes(id) && !['light_crossbow', 'heavy_crossbow', 'javelin', 'sling', 'shuriken'].includes(id);

// ---- Monk (PF1 Core) ----
/** Unarmed strike damage for a Medium monk: 1d6 (1st–3rd), 1d8 (4th–7th). Size scaling is applied by the weapon code. */
export const monkUnarmedDice = (level: number) => (level >= 4 ? '1d8' : '1d6');
/** AC bonus: Wis bonus + 1 per 4 levels (no armor, no shield). */
export const monkAcBonus = (level: number, wisMod: number) => Math.max(0, wisMod) + Math.floor(level / 4);
// ---- Swashbuckler (PF1 Advanced Class Guide) ----
/** Light or one-handed piercing melee weapons: what swashbuckler finesse, precise strike and weapon training use. */
/** Slashing Grace: the chosen one-handed slashing melee weapon counts as a one-handed piercing weapon. */
export const graceWeapon = (feats: string[] | undefined, w: { kind: string; hands: string; dtype: string; id: string }) => w.kind === 'melee' && w.hands === 'one' && w.dtype.includes('S') && !!feats?.includes(`slashing_grace:${w.id}`);
export const isSwashWeapon = (w: { kind: string; hands: string; dtype: string; id: string }) => w.kind === 'melee' && w.id !== 'unarmed' && (w.hands === 'light' || w.hands === 'one') && w.dtype.includes('P');
/** Panache pool: Cha modifier (minimum 1). */
export const panacheMax = (chaMod: number) => Math.max(1, chaMod);
/** Charmed life uses (2nd: 3/day, +1 per 4 levels after 2nd). */
export const charmedLifeUses = (level: number) => (level >= 2 ? 3 + Math.floor((level - 2) / 4) : 0);

/** Brawler: martial flexibility uses (3 + ½ level), knockout DC. */
export const martialFlexUses = (level: number) => Math.max(1, 3 + Math.floor(level / 2));
/** Combat feats a brawler can borrow with martial flexibility (implemented, no weapon parameter). */
export const FLEX_FEATS = ['power_attack', 'combat_expertise', 'improved_trip', 'improved_grapple', 'improved_disarm', 'improved_dirty_trick', 'improved_bull_rush',
  'improved_overrun', 'improved_steal', 'improved_reposition', 'dodge', 'mobility', 'combat_reflexes', 'improved_feint'];
/** Ki pool (4th): ½ level + Wis. */
export const kiPoolSize = (level: number, wisMod: number) => (level >= 4 ? Math.max(0, Math.floor(level / 2) + wisMod) : 0);

export function isProficient(c: ClassDef, weaponId: string, weaponProf: 'simple' | 'martial' | 'natural'): boolean {
  if (weaponProf === 'natural') return true;
  switch (c.weaponProf) {
    case 'martial': return true;
    case 'simple': return weaponProf === 'simple';
    case 'rogue': return ROGUE_WEAPONS.includes(weaponId);
    case 'cleric': return CLERIC_WEAPONS.includes(weaponId);
    case 'wizard': return WIZARD_WEAPONS.includes(weaponId);
    case 'bard': return weaponProf === 'simple' || BARD_WEAPONS.includes(weaponId);
    case 'monk': return MONK_WEAPONS.includes(weaponId);
    // Brawler: simple weapons, handaxe, short sword, and the close weapon group (cestus, gauntlets, shield bash…).
    case 'brawler': return weaponProf === 'simple' || ['handaxe', 'short_sword', 'cestus', 'spiked_gauntlet', 'punching_dagger', 'unarmed'].includes(weaponId);
  }
}

/** Experience table from the arena rules (E6: level cap 6). */
export const XP_FOR_LEVEL = [0, 0, 1000, 3000, 6000, 10000, 15000];
export const MAX_LEVEL = 6;
