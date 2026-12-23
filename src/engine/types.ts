import type { Dice } from './dice';

export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export const ABILITIES: Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export type Size = 'tiny' | 'small' | 'medium' | 'large';
export const SIZE_MOD: Record<Size, number> = { tiny: 2, small: 1, medium: 0, large: -1 }; // attack & AC
export const SIZE_CMB: Record<Size, number> = { tiny: -2, small: -1, medium: 0, large: 1 };

export type BonusType =
  | 'armor' | 'shield' | 'natural' | 'deflection' | 'dodge' | 'enhancement' | 'morale' | 'luck'
  | 'insight' | 'competence' | 'size' | 'circumstance' | 'sacred' | 'profane' | 'resistance'
  | 'racial' | 'trait' | 'alchemical' | 'untyped'
  /** Enhancement bonus to natural armor (barkskin): adds to natural armor, never to touch AC. */
  | 'naturalEnh';

export type StatKey =
  | 'ac' | 'attack' | 'meleeAttack' | 'rangedAttack' | 'damage' | 'meleeDamage' | 'cmb' | 'cmd'
  | 'fort' | 'ref' | 'will' | 'init' | 'speed' | 'hp' | 'cmdTrip' | 'cmdBullRush'
  | 'weaponEnh' | 'armorEnh' | 'touchAttack'
  /** Arcane pool (magus): stacks with the weapon's own enhancement, to a total of +5. */
  | 'weaponEnhPool'
  /** Gravity Bow / Lead Blades: ranged / melee weapons deal damage as one size larger (doesn't stack). */
  | 'weaponSizeRanged' | 'weaponSizeMelee'
  | `ability:${Ability}`
  | `skill:${'acrobatics' | 'bluff' | 'perception' | 'senseMotive' | 'stealth' | 'useMagicDevice'}`;

export interface Modifier {
  target: StatKey;
  value: number;
  type: BonusType;
  source: string;
}

export interface Pos { x: number; y: number }

// ---------- content definitions ----------

export interface WeaponDef {
  id: string;
  name: string;
  dmg: string; // Medium damage dice
  critRange: number; // lowest natural roll that threatens (20, 19, 18)
  critMult: number;
  kind: 'melee' | 'ranged' | 'thrown';
  hands: 'light' | 'one' | 'two';
  prof: 'simple' | 'martial' | 'natural';
  dtype: string;
  cost: number;
  reach?: boolean;
  rangeInc?: number; // ft
  finesse?: boolean;
  trip?: boolean;
  crossbow?: boolean;
  natural?: 'primary' | 'secondary';
  /** For bows: composite bows add Str (rating) to damage; plain bows add none. */
  strToDamage?: 'full' | 'none' | 'composite';
  group?: string;
}

export interface ArmorDef {
  id: string; name: string; bonus: number; maxDex: number; acp: number;
  weight: 'light' | 'medium' | 'heavy' | 'shield'; cost: number;
  /** Tower shield: needs Tower Shield Proficiency; −2 attack, max Dex +2. */
  tower?: boolean;
}

/** How the arena treats a racial trait: `in` = works in the game; `flavour` = no effect in an arena bout; `later` = not in the game yet. */
export type TraitStatus = 'in' | 'flavour' | 'later';
export interface RacialTrait { name: string; text: string; status: TraitStatus; note?: string }
/** What a saving throw is against, for racial save bonuses. */
export type SaveVsKind = 'spells' | 'enchantment' | 'illusion' | 'poison' | 'fear';
export interface SaveVs {
  spell?: boolean; school?: string; poison?: boolean; fear?: boolean; charm?: boolean;
  /** Descriptors (bard: countersong, distraction, well-versed). `performance` = a bardic performance's own effect. */
  sonic?: boolean; language?: boolean; pattern?: boolean; figment?: boolean; performance?: boolean;
}

export interface RaceDef {
  id: string;
  name: string;
  size: Size;
  speed: number;
  abilityMods: Partial<Record<Ability, number>>;
  /** Human / half-elf / half-orc: +2 to one ability of choice. */
  flexibleBonus?: boolean;
  modifiers?: Modifier[];
  bonusFeat?: boolean;
  /** Every standard racial trait (aonprd.com), with whether the arena uses it. Shown on race cards and in the Codex. */
  traits: RacialTrait[];
  /** Weapon Familiarity: weapon ids this race is always proficient with. */
  weaponFamiliarity?: string[];
  /** Racial save bonuses against a kind of effect (Hardy, Elven Immunities, Illusion Resistance, Fearless…). */
  saveVs?: { vs: SaveVsKind; value: number; source: string }[];
  /** Hatred: +1 on attack rolls against these creature types (`humanoid:orc`…, as in data/ranger.ts). */
  hatred?: string[];
  /** Gnome Magic: + to the DC of spells of one school the gladiator casts. */
  spellDcBonus?: { school: string; value: number };
  /** Elven Magic: + on caster level checks to overcome spell resistance (nobody has SR in the arena yet). */
  srCheckBonus?: number;
  flags?: { ferocity?: boolean; stability?: boolean; noArmorSlow?: boolean };
  /** Energy resistance (e.g. tiefling fire 5): subtracted from each instance of that energy damage. */
  resist?: Record<string, number>;
  /** Condition ids this race is immune to (duergar: paralysis). */
  immune?: string[];
  /** Creature type when not humanoid (Hold Person, Daze, Charm Person… only affect humanoids). */
  creatureType?: CreatureType;
  /** Damage reduction against weapon and natural attacks (gathlain: 1/cold iron; the game has no cold iron weapons yet). */
  dr?: { amount: number; by: string };
  /** Racial spell-like abilities usable once per day on yourself, caster level = character level. */
  spellLike?: string[];
  /** Dazzled in bright light (sunlit arenas). */
  lightSensitive?: boolean;
  /** Campaign: total wins (across your gladiators) needed to unlock; undefined = core race. */
  unlockWins?: number;
  playable: boolean;
}

export interface ClassDef {
  id: string;
  name: string;
  hd: number;
  bab: 'full' | 'threeQuarter' | 'half';
  goodSaves: ('fort' | 'ref' | 'will')[];
  weaponProf: 'simple' | 'martial' | 'rogue' | 'wizard' | 'cleric' | 'monk' | 'brawler' | 'bard';
  armorProf: ('light' | 'medium' | 'heavy' | 'shield' | 'tower')[];
  bonusFeatLevels?: number[];
  role: string;
  blurb: string;
  /** False until the class's signature systems (e.g. spells) exist in the engine. */
  playable: boolean;
  primary: Ability[]; // stat priority for the random generator
  /** Campaign: total wins (across your gladiators) needed to unlock; undefined = starter class. */
  unlockWins?: number;
  /** PF1 NPC class (warrior, commoner): opponents only. */
  npc?: boolean;
}

export interface FeatDef {
  id: string;
  name: string;
  desc: string;
  /** Parameterized feats (Weapon Focus) store the parameter after a colon: "weapon_focus:longsword". */
  param?: 'weapon' | 'school';
  combat?: boolean;
  prereq?: (c: { abilities: Record<Ability, number>; bab: number; feats: string[]; fighterLevel: number; level: number; classId?: string }) => boolean;
  modifiers?: Modifier[];
  /** Implemented in the engine (as opposed to listed-but-not-yet-functional). */
  implemented: boolean;
}

// ---------- characters ----------

/** In-bout state of a carried item (sunder / disarm). The arena restores everything after the match. */
export interface ItemState { dropped?: Pos; broken?: boolean; destroyed?: boolean; damage?: number }
export interface OwnedWeapon extends ItemState { id: string; enh?: number; mw?: boolean; compositeRating?: number;
  /** Wield a one-handed melee weapon in two hands (1½ × Str and two-handed Power Attack); ignored with a shield. */
  twoHand?: boolean }
export interface OwnedArmor extends ItemState { id: string; enh?: number }

/** A skill id (data/skills.ts SkillId); kept as a string here so types.ts doesn't import data files. */
export type SkillIdLike = 'acrobatics' | 'bluff' | 'perception' | 'senseMotive' | 'stealth' | 'useMagicDevice';

export interface CharacterSheet {
  id: string;
  name: string;
  raceId: string;
  flexibleAbility?: Ability;
  classId: string;
  level: number;
  baseAbilities: Record<Ability, number>; // point-buy values
  levelUps: Ability[]; // +1 at level 4 (index 0), 8, ...
  feats: string[];
  weapons: OwnedWeapon[];
  armor?: OwnedArmor;
  shield?: OwnedArmor;
  gold: number;
  portrait: { hue: number; glyph: string };
  /** The map figure's body (B5 part two, hero page): unset = the class's usual figure. Looks only. */
  figureBody?: 'male' | 'female';
  entrance?: string; // the forum-style entrance line
  /** Prepared spells: index = spell level, entries = spell ids (repeats = multiple slots). Level 0 = at-will. */
  spells?: string[][];
  domains?: string[]; // cleric
  channel?: 'positive' | 'negative'; // cleric
  /** Spells cast in the pre-buff rounds (−4 … 0), in order. Max 5, duration ≥ 1 minute (arena rule). */
  preBuffs?: string[];
  /** Wizard arcane bond: familiar id (data/familiars.ts). */
  familiar?: string;
  /** Exploiter wizard: arcanist exploits taken (data/archetypes.ts EXPLOITS), e.g. 'potent_magic', 'familiar'. */
  exploits?: string[];
  /** Witch: hexes (in the order taken) and patron. */
  hexes?: string[];
  patron?: string;
  /** Animal companion (oracle Primal Companion): kind, its name and its armor bonus (Calisto: masterwork studded leather, +3). */
  companion?: { id: string; name?: string; armor?: number };
  /** Wizard arcane bond as a bonded object instead of a familiar: index (into weapons) of the bonded weapon or staff,
   *  which must be masterwork (bought: the arena bans free items). */
  bondedWeapon?: number;
  /** Wizard spellbook: the spell lists chosen in Training (the bonded object casts any of them once a bout). */
  spellbook?: string[][];
  /** Wizard arcane school (data/schools.ts; undefined = universalist), its two opposition schools, and the power's
   *  own choice: Abjuration's resisted energy or Transmutation's enhanced ability. */
  school?: string;
  opposition?: string[];
  schoolOption?: string;
  /** Favored class bonus taken at each level (PF1 Core p.31): +1 hit point (default) or +1 skill rank. */
  favoredBonus?: 'hp' | 'skill';
  /** Cleric: the deity's favored weapon (clerics are proficient with it). */
  favoredWeapon?: string;
  /** One-use items carried into the bout (consumable ids; repeats = several). */
  items?: string[];
  /** Worn magic items (data/worn.ts ids): rings, amulets, cloaks, belts, headbands. One per body slot. */
  worn?: string[];
  /** Two-weapon fighting: index (into weapons) of the off-hand weapon. */
  offHand?: number;
  /** Class archetype id (data/archetypes.ts), e.g. 'grenadier'. */
  archetype?: string;
  /** One extra martial weapon proficiency (grenadier alchemist; Martial Weapon Proficiency). */
  martialWeapon?: string;
  /** Ranger: favored enemies in order (1st, 5th), the one raised at 5th, and the combat style. */
  favoredEnemies?: string[];
  favoredBoost?: string;
  combatStyle?: 'archery' | 'twf';
  /** Spontaneous casters (oracle): spells known per spell level, in priority order (trimmed to the table). */
  spellsKnown?: string[][];
  /** Oracle: mystery, curse, and revelations in priority order (one at 1st, another at 3rd). */
  mystery?: string;
  curse?: string;
  revelations?: string[];
  /** Brawler maneuver training (3rd): the maneuver that gets +1 CMB and CMD (e.g. 'grapple', 'trip'). */
  maneuverTraining?: string;
  /** Alchemist: discoveries in priority order (one gained at 2nd, 4th and 6th level). */
  discoveries?: string[];
  /** Alchemist: the physical score the mutagen boosts. */
  mutagen?: 'str' | 'dex' | 'con';
  /** Character traits (data/traits.ts ids): up to 2, of different types (arena rule). */
  traits?: string[];
  /** Alignment, e.g. 'LG', 'N', 'CE' (undefined: not chosen yet). */
  alignment?: string;
  /** Skills the player trains (one rank per level each, like the automatic choice). Undefined: chosen automatically. */
  trainedSkills?: SkillIdLike[];
  /** Creator choices left for later ("Choose later"): made for free in Training. See engine/creation.ts. */
  open?: string[];
  /** Required choices filled from the recommended build; free to change until the first bout. */
  recommended?: string[];
  xp: number;
  record: { wins: number; losses: number };
}

/** A monster or NPC beast with a fixed stat block (no class build). */
/** PF1 creature types in the game (PCs: humanoid unless the race says otherwise: tiefling/aasimar/oread are native outsiders, gathlain fey). */
export type CreatureType = 'animal' | 'humanoid' | 'magical beast' | 'undead' | 'outsider' | 'fey';

export interface MonsterDef {
  id: string;
  name: string;
  size: Size;
  speed: number;
  hd: string;
  hp: number;
  ac: { armor?: number; natural: number; deflection?: number };
  abilities: Record<Ability, number>;
  bab: number;
  saves: { fort: number; ref: number; will: number };
  attacks: { name: string; weaponId: string; bonusOverride?: number; dmgOverride?: string }[];
  feats: string[];
  flags?: { pounce?: boolean; cmdTripBonus?: number; grab?: boolean; rake?: boolean };
  portrait: { hue: number; glyph: string };
  blurb: string;
  creatureType: CreatureType;
}

// ---------- derived stat block ----------

export interface AttackProfile {
  key: string; // stable key: weapon index or natural attack name
  name: string;
  weaponId: string;
  bonus: number; // full-BAB attack bonus, no situational modifiers
  dmg: Dice; // size-adjusted dice + static damage bonuses
  critRange: number;
  critMult: number;
  kind: 'melee' | 'ranged' | 'thrown';
  reach: number; // ft (melee)
  reachOnly: boolean; // reach weapon: can't hit adjacent
  rangeInc: number; // ft (ranged/thrown); 0 for melee
  twoHanded: boolean;
  light: boolean;
  natural?: 'primary' | 'secondary';
  trip: boolean;
  crossbow: boolean;
  /** Power Attack per step: attack penalty and damage gain per 4 BAB. */
  paDamagePerStep: number;
  /** Sneak attack die size with this attack (Knife Master: 8 with knives, 4 otherwise); 6 when absent. */
  sneakSides?: number;
  /** Deals nonlethal damage (unarmed strike without Improved Unarmed Strike, saps…). */
  nonlethal?: boolean;
}

export interface StatBlock {
  name: string;
  size: Size;
  speed: number;
  hpMax: number;
  abilities: Record<Ability, number>;
  mod: Record<Ability, number>;
  bab: number;
  ac: { base: number; dex: number; dodge: number; touchBase: number; armor: number; shield: number; natural: number };
  cmb: number;
  cmdBase: number; // 10 + BAB + Str + size + misc (no Dex, no dodge)
  cmdTripBonus: number;
  saves: { fort: number; ref: number; will: number };
  init: number;
  weapons: AttackProfile[];
  naturals: AttackProfile[];
  /** Two-weapon fighting: the off-hand attack (half Str to damage), if a usable off-hand weapon is set. */
  offHand?: AttackProfile;
  feats: string[];
  sneakDice: number;
  /** Skill bonuses (ranks + ability + class skill + size + armor check penalty + modifiers). */
  skills: Record<SkillIdLike, number>;
  /** Skills with ranks (trained-only skills such as Use Magic Device need them). */
  trainedSkills?: SkillIdLike[];
  flags: { evasion?: boolean; uncannyDodge?: boolean; improvedUncannyDodge?: boolean; pounce?: boolean; ferocity?: boolean; diehard?: boolean; combatReflexes?: boolean; mobility?: boolean; precise?: boolean; pointBlank?: boolean; improvedTrip?: boolean; rapidShot?: boolean };
  summary: string; // e.g. "Human Fighter 2"
  portrait: { hue: number; glyph: string };
  conScore: number;
  hd: number;
  creatureType: CreatureType;
  /** Touch attack bonuses (for touch spells and rays). */
  touch: { melee: number; ranged: number };
  /** Spellcasting, if any. */
  caster?: { classId: string; cl: number; stat: Ability; statMod: number; maxLevel: number };
  metalArmor: boolean;
}
