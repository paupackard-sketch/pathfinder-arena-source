import { pointCost } from './character';
import { CLASSES, casterStatFor } from './data/classes';
import { isSpontaneous, oracleKnown } from './data/oracle';
import { COMBAT_STYLES } from './data/ranger';
import { FEATS, armorProficient, featBase, meetsPrereq } from './data/feats';
import { ARMORS, WEAPONS, armorPrice, weaponPrice } from './data/items';
import { RACES } from './data/races';
import { CONSUMABLES } from './data/consumables';
import { Rng } from './rng';
import { DOMAINS, SPELLS, bonusSpells, parsePrepared, spellsPerDay } from './data/spells';
import { ABILITIES, type Ability, type CharacterSheet, type OwnedArmor, type OwnedWeapon } from './types';

/** Gear budget by level: 500 gp start plus typical arena winnings (500×level per win, 200×level per loss). */
export const WEALTH_BY_LEVEL = [0, 500, 1500, 3500, 7000, 12000, 18000];

interface Style {
  id: string;
  label: string;
  classId: string;
  abilities: Record<Ability, number>; // 32-point template
  weapons: OwnedWeapon[];
  armorPrefs: string[]; // best first
  shield?: string;
  feats: string[];
  races: string[];
  /** Casters: spell priorities per spell level (cycled to fill slots), domains, channel, pre-buff order. */
  spells?: string[][];
  domains?: string[];
  channel?: 'positive' | 'negative';
  preBuffs?: string[];
  /** Character traits (data/traits.ts), for forum sheets that list them. */
  traits?: string[];
  familiar?: string; // wizard arcane bond
  exploits?: string[]; // exploiter wizard
  favoredWeapon?: string; // cleric: deity's favored weapon (proficient)
  /** Consumables to buy, in priority order (default: two potions of cure light wounds). */
  items?: string[];
  /** Two-weapon fighting: index into `weapons` of the off-hand weapon. */
  offHand?: number;
  /** Alchemist: discoveries in priority order, and the mutagen's physical score. */
  discoveries?: string[];
  mutagen?: 'str' | 'dex' | 'con';
  /** Class archetype (e.g. grenadier) and its extra martial weapon proficiency. */
  archetype?: string;
  martialWeapon?: string;
  /** Which ability gets a human/half-orc/half-elf's flexible +2 (default: the class's primary ability). */
  flexible?: Ability;
  /** Which ability gets the 4th-level +1 (default: the class's primary ability). */
  levelUp?: Ability;
  /** Brawler: the combat maneuver with maneuver training. */
  maneuverTraining?: string;
  /** Ranger: favored enemies (in order) and combat style. */
  favoredEnemies?: string[];
  combatStyle?: 'archery' | 'twf';
  /** Oracle: mystery, curse, revelations in priority order (spells = spells-known priority lists). */
  mystery?: string;
  curse?: string;
  revelations?: string[];
  /** Witch: hexes in priority order and patron. */
  hexes?: string[];
  patron?: string;
  /** Oracle (Primal Companion): the animal companion. */
  companion?: CharacterSheet['companion'];
}

/** Forum NPC guideline: "recommended usable wealth" for consumables by level (6 extrapolated). */
const USABLE_WEALTH = [0, 100, 250, 500, 1000, 1500, 2000];

const STYLES: Style[] = [
  { id: 'brute', label: 'Two-handed brute', classId: 'fighter', abilities: { str: 18, dex: 13, con: 15, int: 10, wis: 12, cha: 10 },
    weapons: [{ id: 'greatsword' }, { id: 'javelin' }], armorPrefs: ['full_plate', 'banded_mail', 'breastplate', 'chainmail', 'scale_mail', 'hide'],
    feats: ['power_attack', 'weapon_focus:greatsword', 'improved_initiative', 'weapon_specialization:greatsword', 'toughness', 'dodge', 'iron_will', 'great_fortitude', 'combat_reflexes'],
    races: ['human', 'half_orc', 'dwarf'] },
  { id: 'axe', label: 'Greataxe reaver', classId: 'fighter', abilities: { str: 18, dex: 13, con: 15, int: 10, wis: 12, cha: 10 },
    weapons: [{ id: 'greataxe' }, { id: 'javelin' }], armorPrefs: ['full_plate', 'banded_mail', 'breastplate', 'chainmail', 'scale_mail', 'hide'],
    feats: ['power_attack', 'weapon_focus:greataxe', 'improved_initiative', 'weapon_specialization:greataxe', 'toughness', 'dodge', 'iron_will', 'great_fortitude'],
    races: ['half_orc', 'human', 'dwarf'] },
  { id: 'tripper', label: 'Reach tripper', classId: 'fighter', abilities: { str: 17, dex: 14, con: 14, int: 13, wis: 12, cha: 10 },
    weapons: [{ id: 'guisarme' }, { id: 'longsword' }], armorPrefs: ['full_plate', 'banded_mail', 'breastplate', 'chainmail', 'scale_mail'],
    feats: ['combat_expertise', 'improved_trip', 'power_attack', 'improved_disarm', 'combat_reflexes', 'weapon_focus:guisarme', 'weapon_specialization:guisarme', 'dodge', 'iron_will'],
    races: ['human', 'half_elf', 'dwarf'] },
  { id: 'sword_board', label: 'Sword and board', classId: 'fighter', abilities: { str: 17, dex: 14, con: 14, int: 10, wis: 14, cha: 10 },
    weapons: [{ id: 'longsword' }, { id: 'composite_longbow', compositeRating: 2 }], armorPrefs: ['full_plate', 'banded_mail', 'breastplate', 'chainmail', 'scale_mail'], shield: 'heavy_shield',
    feats: ['power_attack', 'weapon_focus:longsword', 'dodge', 'weapon_specialization:longsword', 'improved_initiative', 'iron_will', 'mobility', 'toughness'],
    races: ['human', 'dwarf', 'half_elf'] },
  { id: 'archer', label: 'Archer', classId: 'fighter', abilities: { str: 14, dex: 18, con: 14, int: 10, wis: 12, cha: 10 },
    weapons: [{ id: 'composite_longbow', compositeRating: 2 }, { id: 'longsword' }], armorPrefs: ['chain_shirt', 'breastplate', 'studded_leather', 'leather'],
    feats: ['point_blank_shot', 'precise_shot', 'rapid_shot', 'weapon_focus:composite_longbow', 'improved_initiative', 'weapon_specialization:composite_longbow', 'dodge', 'iron_will'],
    races: ['elf', 'human', 'half_elf'] },
  { id: 'wrestler', label: 'Pit wrestler', classId: 'fighter', abilities: { str: 18, dex: 13, con: 15, int: 10, wis: 12, cha: 10 },
    weapons: [{ id: 'unarmed' }, { id: 'javelin' }], armorPrefs: ['breastplate', 'chainmail', 'scale_mail', 'hide'],
    feats: ['improved_unarmed_strike', 'improved_grapple', 'power_attack', 'improved_initiative', 'toughness', 'dodge', 'iron_will', 'great_fortitude'],
    races: ['half_orc', 'human', 'dwarf'] },
  { id: 'duelist', label: 'Feinting duelist', classId: 'rogue', abilities: { str: 10, dex: 18, con: 14, int: 13, wis: 10, cha: 14 },
    weapons: [{ id: 'rapier' }, { id: 'shortbow' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'], shield: 'buckler',
    feats: ['weapon_finesse', 'combat_expertise', 'improved_feint', 'dodge', 'weapon_focus:rapier', 'mobility', 'improved_initiative', 'toughness'],
    races: ['human', 'half_elf', 'halfling', 'elf'], items: ['potion_clw', 'potion_invisibility', 'potion_clw'], preBuffs: ['item:potion_invisibility'] },
  { id: 'knife', label: 'Knife fighter', classId: 'rogue', abilities: { str: 12, dex: 18, con: 14, int: 12, wis: 12, cha: 11 },
    weapons: [{ id: 'short_sword' }, { id: 'light_crossbow' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'],
    feats: ['weapon_finesse', 'improved_initiative', 'weapon_focus:short_sword', 'dodge', 'toughness', 'combat_reflexes', 'iron_will'],
    races: ['halfling', 'gnome', 'human', 'half_orc'], items: ['alchemists_fire', 'tanglefoot_bag', 'potion_clw', 'potion_invisibility'], preBuffs: ['item:potion_invisibility'] },
  { id: 'twin_blades', label: 'Twin blades', classId: 'rogue', abilities: { str: 12, dex: 18, con: 14, int: 12, wis: 10, cha: 10 },
    weapons: [{ id: 'short_sword' }, { id: 'short_sword' }, { id: 'shortbow' }], offHand: 1, armorPrefs: ['chain_shirt', 'studded_leather', 'leather'],
    feats: ['weapon_finesse', 'two_weapon_fighting', 'improved_initiative', 'dodge', 'weapon_focus:short_sword', 'toughness'],
    races: ['human', 'half_elf', 'elf', 'halfling'], items: ['potion_clw', 'potion_invisibility'], preBuffs: ['item:potion_invisibility'] },
  { id: 'skulker', label: 'Skulker', classId: 'rogue', abilities: { str: 10, dex: 18, con: 14, int: 12, wis: 14, cha: 10 },
    weapons: [{ id: 'short_sword' }, { id: 'light_crossbow' }], armorPrefs: ['studded_leather', 'leather'],
    feats: ['weapon_finesse', 'improved_initiative', 'dodge', 'toughness', 'weapon_focus:short_sword', 'iron_will'],
    races: ['halfling', 'gnome', 'elf'], items: ['smokestick', 'smokestick', 'tanglefoot_bag', 'potion_invisibility', 'potion_clw'], preBuffs: ['item:potion_invisibility'] },
  { id: 'sniper', label: 'Crossbow sniper', classId: 'rogue', abilities: { str: 10, dex: 18, con: 14, int: 12, wis: 14, cha: 10 },
    weapons: [{ id: 'light_crossbow' }, { id: 'short_sword' }], armorPrefs: ['studded_leather', 'leather', 'chain_shirt'],
    feats: ['point_blank_shot', 'precise_shot', 'improved_initiative', 'weapon_finesse', 'dodge', 'toughness'],
    races: ['human', 'halfling', 'elf', 'gnome'], items: ['smokestick', 'smokestick', 'tanglefoot_bag', 'smokestick', 'potion_clw'] },
  { id: 'berserker', label: 'Berserker', classId: 'barbarian', abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
    weapons: [{ id: 'greataxe' }, { id: 'javelin' }], armorPrefs: ['breastplate', 'scale_mail', 'hide'],
    feats: ['power_attack', 'cleave', 'toughness', 'iron_will', 'improved_initiative', 'great_fortitude'],
    races: ['half_orc', 'human', 'dwarf', 'duergar', 'hobgoblin'], items: ['potion_clw', 'potion_clw'] },
  { id: 'reaver', label: 'Great-sword reaver', classId: 'barbarian', abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
    weapons: [{ id: 'greatsword' }, { id: 'javelin' }], armorPrefs: ['breastplate', 'hide'],
    feats: ['power_attack', 'cleave', 'improved_initiative', 'toughness', 'weapon_focus:greatsword', 'iron_will'],
    races: ['human', 'half_orc', 'half_elf', 'tiefling'], items: ['potion_clw'] },
  { id: 'bomber', label: 'Bomber', classId: 'alchemist', abilities: { str: 10, dex: 16, con: 14, int: 18, wis: 10, cha: 10 },
    weapons: [{ id: 'light_crossbow' }, { id: 'morningstar' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'],
    feats: ['point_blank_shot', 'precise_shot', 'improved_initiative', 'toughness', 'dodge', 'iron_will'],
    races: ['human', 'half_elf', 'gnome', 'elf', 'tiefling'], items: ['potion_clw', 'potion_clw'],
    discoveries: ['tanglefoot_bomb', 'precise_bombs', 'acid_bomb'], mutagen: 'dex',
    spells: [[], ['shield', 'true_strike', 'cure_light_wounds'], ['barkskin', 'cats_grace', 'false_life', 'invisibility']],
    preBuffs: ['mutagen', 'shield', 'barkskin', 'cats_grace', 'false_life'] },
  { id: 'smoker', label: 'Smoke-and-stink bomber', classId: 'alchemist', abilities: { str: 10, dex: 16, con: 14, int: 18, wis: 10, cha: 10 },
    weapons: [{ id: 'light_crossbow' }, { id: 'morningstar' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'],
    feats: ['point_blank_shot', 'improved_initiative', 'precise_shot', 'toughness', 'iron_will', 'dodge'],
    races: ['tiefling', 'human', 'half_elf', 'goblin'], items: ['potion_clw', 'tanglefoot_bag'],
    discoveries: ['smoke_bomb', 'stink_bomb', 'tanglefoot_bomb'], mutagen: 'dex',
    spells: [[], ['shield', 'true_strike', 'reduce_person'], ['invisibility', 'barkskin', 'cats_grace']],
    preBuffs: ['mutagen', 'shield', 'barkskin', 'cats_grace'] },
  { id: 'mutagenic', label: 'Mutagen brawler', classId: 'alchemist', abilities: { str: 16, dex: 14, con: 14, int: 16, wis: 10, cha: 10 },
    weapons: [{ id: 'morningstar' }, { id: 'light_crossbow' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'],
    feats: ['power_attack', 'toughness', 'improved_initiative', 'iron_will', 'dodge', 'great_fortitude'],
    races: ['half_orc', 'human', 'dwarf', 'hobgoblin'], items: ['potion_clw', 'potion_clw'],
    discoveries: ['acid_bomb', 'precise_bombs', 'tanglefoot_bomb'], mutagen: 'str',
    spells: [[], ['enlarge_person', 'shield', 'cure_light_wounds'], ['bulls_strength', 'barkskin', 'bears_endurance']],
    preBuffs: ['mutagen', 'enlarge_person', 'shield', 'barkskin', 'bulls_strength'] },
  { id: 'spellblade', label: 'Spellblade', classId: 'magus', abilities: { str: 16, dex: 14, con: 12, int: 16, wis: 10, cha: 10 },
    weapons: [{ id: 'scimitar' }, { id: 'longbow' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'],
    feats: ['weapon_focus:scimitar', 'power_attack', 'improved_initiative', 'toughness', 'combat_reflexes', 'dodge'],
    races: ['human', 'half_orc', 'half_elf', 'elf', 'tiefling'], items: ['potion_clw', 'potion_clw'],
    spells: [['ray_of_frost', 'acid_splash', 'daze', 'flare'], ['shocking_grasp', 'shield', 'shocking_grasp', 'enlarge_person', 'true_strike'],
      ['mirror_image', 'blur', 'scorching_ray', 'bulls_strength']],
    preBuffs: ['shield', 'enlarge_person', 'mirror_image', 'blur'] },
  { id: 'open_hand', label: 'Open hand', classId: 'monk', abilities: { str: 16, dex: 14, con: 12, int: 10, wis: 16, cha: 10 },
    weapons: [{ id: 'unarmed' }, { id: 'sling' }], armorPrefs: [],
    feats: ['dodge', 'combat_reflexes', 'improved_initiative', 'weapon_focus:unarmed', 'mobility', 'toughness', 'improved_grapple', 'iron_will'],
    races: ['human', 'half_orc', 'dwarf', 'elf', 'hobgoblin'], items: ['potion_clw', 'potion_clw', 'potion_shield_of_faith'], preBuffs: ['item:potion_shield_of_faith'] },
  { id: 'staff_monk', label: 'Quarterstaff monk', classId: 'monk', abilities: { str: 16, dex: 14, con: 12, int: 10, wis: 16, cha: 10 },
    weapons: [{ id: 'quarterstaff' }, { id: 'unarmed' }, { id: 'javelin' }], armorPrefs: [],
    feats: ['dodge', 'combat_reflexes', 'power_attack', 'improved_initiative', 'weapon_focus:quarterstaff', 'mobility', 'toughness'],
    races: ['human', 'half_elf', 'elf', 'aasimar'], items: ['potion_clw', 'potion_clw'] },
  { id: 'pit_fighter', label: 'Pit fighter', classId: 'brawler', abilities: { str: 17, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
    weapons: [{ id: 'unarmed' }, { id: 'javelin' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'],
    feats: ['power_attack', 'improved_grapple', 'combat_reflexes', 'improved_initiative', 'dodge', 'weapon_focus:unarmed', 'toughness', 'iron_will'],
    races: ['human', 'half_orc', 'dwarf', 'hobgoblin'], items: ['potion_clw', 'potion_bulls_strength'], preBuffs: ['item:potion_bulls_strength'], maneuverTraining: 'grapple' },
  { id: 'mauler', label: 'Mutagenic mauler', classId: 'brawler', abilities: { str: 17, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
    weapons: [{ id: 'unarmed' }, { id: 'javelin' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'],
    feats: ['power_attack', 'dodge', 'improved_initiative', 'improved_grapple', 'weapon_focus:unarmed', 'toughness', 'great_fortitude'],
    races: ['human', 'half_orc', 'hobgoblin', 'tiefling'], items: ['potion_clw', 'potion_clw'], preBuffs: ['mutagen'],
    archetype: 'mutagenic_mauler', mutagen: 'str', maneuverTraining: 'grapple' },
  { id: 'tide_oracle', label: 'Tide oracle', classId: 'oracle', abilities: { str: 12, dex: 14, con: 14, int: 10, wis: 10, cha: 17 },
    weapons: [{ id: 'morningstar' }, { id: 'light_crossbow' }], armorPrefs: ['breastplate', 'chain_shirt', 'scale_mail'], shield: 'heavy_shield',
    feats: ['toughness', 'improved_initiative', 'iron_will', 'dodge', 'great_fortitude'],
    races: ['human', 'half_elf', 'aasimar', 'dwarf', 'oread'], items: ['potion_clw'], channel: 'positive',
    mystery: 'waves', curse: 'tongues', revelations: ['ice_armor', 'fluid_nature', 'water_sight'],
    spells: [['guidance', 'resistance', 'virtue', 'stabilize'], ['bless', 'shield_of_faith', 'divine_favor', 'command', 'doom'],
      ['spiritual_weapon', 'hold_person', 'bulls_strength', 'aid'], ['searing_light', 'prayer']],
    preBuffs: ['ice_armor', 'shield_of_faith', 'bless', 'divine_favor'] },
  { id: 'mist_oracle', label: 'Mist-walker oracle', classId: 'oracle', abilities: { str: 10, dex: 16, con: 14, int: 10, wis: 10, cha: 17 },
    weapons: [{ id: 'light_crossbow' }, { id: 'morningstar' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'],
    feats: ['point_blank_shot', 'precise_shot', 'improved_initiative', 'toughness', 'dodge'],
    races: ['human', 'half_elf', 'elf', 'tiefling'], items: ['potion_clw', 'tanglefoot_bag'], channel: 'positive',
    mystery: 'waves', curse: 'tongues', revelations: ['water_sight', 'ice_armor'],
    spells: [['guidance', 'resistance', 'virtue', 'stabilize'], ['obscuring_mist', 'shield_of_faith', 'bless', 'doom'],
      ['hold_person', 'spiritual_weapon', 'aid'], ['searing_light', 'blindness']],
    preBuffs: ['shield_of_faith', 'bless'] },
  { id: 'warsinger', label: 'Warsinger', classId: 'bard', abilities: { str: 12, dex: 14, con: 12, int: 10, wis: 10, cha: 17 },
    weapons: [{ id: 'rapier' }, { id: 'shortbow' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'], shield: 'buckler',
    feats: ['weapon_finesse', 'dodge', 'improved_initiative', 'toughness', 'iron_will', 'weapon_focus:rapier'],
    races: ['human', 'half_elf', 'elf', 'drow', 'tiefling', 'aasimar'], items: ['potion_clw', 'potion_clw'],
    spells: [['daze', 'resistance', 'flare'], ['cure_light_wounds', 'cause_fear', 'sleep', 'vanish', 'expeditious_retreat'],
      ['heroism', 'mirror_image', 'hold_person', 'cats_grace', 'blur'], []],
    preBuffs: ['resistance', 'heroism', 'cats_grace'] },
  { id: 'enchanter_bard', label: 'Enchanter bard', classId: 'bard', abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 10, cha: 18 },
    weapons: [{ id: 'light_crossbow' }, { id: 'rapier' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'],
    feats: ['dodge', 'improved_initiative', 'toughness', 'iron_will', 'point_blank_shot'],
    races: ['human', 'half_elf', 'elf', 'drow', 'tiefling'], items: ['potion_clw', 'potion_clw'],
    spells: [['daze', 'resistance', 'flare'], ['sleep', 'cause_fear', 'cure_light_wounds', 'grease', 'vanish'],
      ['hold_person', 'glitterdust', 'heroism', 'mirror_image', 'blindness', 'blur'], []],
    preBuffs: ['resistance', 'heroism'] },
  // Archaeologist bard (Nyx's build, sheet 84864): a shortbow archer with Archaeologist's luck instead of performances.
  { id: 'archaeologist', label: 'Archaeologist', classId: 'bard', archetype: 'archaeologist', abilities: { str: 13, dex: 16, con: 12, int: 10, wis: 10, cha: 16 },
    weapons: [{ id: 'shortbow' }, { id: 'longsword' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'], shield: 'buckler',
    feats: ['point_blank_shot', 'rapid_shot', 'precise_shot', 'dodge', 'toughness'],
    races: ['drow', 'human', 'half_elf', 'elf'], items: ['potion_clw', 'potion_clw'],
    spells: [['daze', 'resistance', 'flare'], ['sleep', 'cause_fear', 'vanish', 'cure_light_wounds', 'grease'],
      ['mirror_image', 'blur', 'heroism', 'cats_grace', 'glitterdust'], []],
    preBuffs: ['resistance'] },
  { id: 'fencer', label: 'Fencer', classId: 'swashbuckler', abilities: { str: 10, dex: 17, con: 14, int: 10, wis: 10, cha: 16 },
    weapons: [{ id: 'rapier' }, { id: 'light_crossbow' }], armorPrefs: ['studded_leather', 'leather'],
    feats: ['dodge', 'weapon_focus:rapier', 'combat_reflexes', 'improved_initiative', 'mobility', 'toughness'],
    races: ['human', 'half_elf', 'elf', 'tiefling', 'aasimar'], items: ['potion_clw', 'potion_clw'] },
  { id: 'knife_dancer', label: 'Knife dancer', classId: 'swashbuckler', abilities: { str: 12, dex: 17, con: 14, int: 10, wis: 10, cha: 15 },
    weapons: [{ id: 'short_sword' }, { id: 'dagger' }], armorPrefs: ['studded_leather', 'leather'],
    feats: ['combat_reflexes', 'dodge', 'weapon_focus:short_sword', 'improved_initiative', 'mobility', 'iron_will'],
    races: ['halfling', 'gnome', 'goblin', 'human', 'half_elf'], items: ['potion_clw', 'tanglefoot_bag'] },
  { id: 'ranger_archer', label: 'Ranger archer', classId: 'ranger', abilities: { str: 14, dex: 17, con: 14, int: 10, wis: 13, cha: 10 },
    weapons: [{ id: 'composite_longbow', compositeRating: 2 }, { id: 'longsword' }], armorPrefs: ['chain_shirt', 'studded_leather', 'leather'],
    feats: ['point_blank_shot', 'precise_shot', 'weapon_focus:composite_longbow', 'improved_initiative', 'rapid_shot', 'dodge', 'toughness'],
    races: ['human', 'elf', 'half_elf', 'half_orc'], items: ['potion_clw', 'potion_clw'], combatStyle: 'archery', favoredEnemies: ['humanoid:human', 'humanoid:elf'],
    spells: [[], ['gravity_bow', 'longstrider']], preBuffs: ['gravity_bow', 'longstrider'] },
  { id: 'ranger_twin', label: 'Twin-blade ranger', classId: 'ranger', abilities: { str: 15, dex: 17, con: 14, int: 10, wis: 12, cha: 10 },
    weapons: [{ id: 'short_sword' }, { id: 'short_sword' }, { id: 'longbow' }], offHand: 1, armorPrefs: ['chain_shirt', 'studded_leather', 'leather'],
    feats: ['two_weapon_fighting', 'weapon_focus:short_sword', 'improved_initiative', 'power_attack', 'dodge', 'toughness'],
    races: ['human', 'half_orc', 'half_elf', 'dwarf'], items: ['potion_clw', 'potion_clw'], combatStyle: 'twf', favoredEnemies: ['humanoid:human', 'humanoid:orc'],
    spells: [[], ['lead_blades', 'longstrider']], preBuffs: ['lead_blades', 'longstrider'] },
  { id: 'battle_priest', label: 'Battle priest', classId: 'cleric', abilities: { str: 16, dex: 10, con: 14, int: 10, wis: 16, cha: 12 },
    weapons: [{ id: 'heavy_mace' }, { id: 'light_crossbow' }], armorPrefs: ['breastplate', 'chainmail', 'scale_mail', 'hide'], shield: 'heavy_shield',
    feats: ['power_attack', 'weapon_focus:heavy_mace', 'improved_initiative', 'toughness', 'iron_will', 'great_fortitude'],
    races: ['human', 'dwarf', 'half_orc'], domains: ['strength', 'war'], channel: 'positive',
    spells: [['guidance', 'resistance', 'virtue', 'stabilize'], ['divine_favor', 'shield_of_faith', 'bless', 'command', 'cure_light_wounds'],
      ['bulls_strength', 'spiritual_weapon', 'aid', 'hold_person', 'cure_moderate_wounds'], ['magic_vestment', 'prayer', 'searing_light', 'cure_serious_wounds']],
    preBuffs: ['magic_vestment', 'enlarge_person', 'bulls_strength', 'shield_of_faith', 'divine_favor'] },
  { id: 'dark_channeler', label: 'Dark channeler', classId: 'cleric', abilities: { str: 14, dex: 12, con: 14, int: 10, wis: 16, cha: 14 },
    weapons: [{ id: 'morningstar' }, { id: 'javelin' }], armorPrefs: ['breastplate', 'chainmail', 'scale_mail'], shield: 'heavy_shield',
    feats: ['selective_channeling', 'improved_initiative', 'toughness', 'iron_will', 'great_fortitude', 'dodge'],
    races: ['half_orc', 'human', 'half_elf'], domains: ['destruction', 'war'], channel: 'negative',
    spells: [['guidance', 'resistance', 'virtue', 'stabilize'], ['doom', 'cause_fear', 'command', 'inflict_light_wounds', 'shield_of_faith'],
      ['spiritual_weapon', 'hold_person', 'inflict_moderate_wounds', 'bulls_strength'], ['searing_light', 'blindness', 'prayer', 'magic_vestment']],
    preBuffs: ['magic_vestment', 'shield_of_faith', 'bulls_strength', 'aid'] },
  { id: 'evoker', label: 'Battle evoker', classId: 'wizard', abilities: { str: 10, dex: 14, con: 14, int: 18, wis: 12, cha: 10 },
    weapons: [{ id: 'light_crossbow' }, { id: 'quarterstaff' }], armorPrefs: [],
    feats: ['toughness', 'improved_initiative', 'point_blank_shot', 'precise_shot', 'dodge', 'iron_will'],
    races: ['elf', 'human', 'gnome', 'half_elf'],
    spells: [['ray_of_frost', 'acid_splash', 'daze', 'resistance'], ['magic_missile', 'snowball', 'shield', 'mage_armor', 'shocking_grasp', 'burning_hands'],
      ['scorching_ray', 'mirror_image', 'false_life', 'acid_arrow'], ['fireball', 'haste', 'lightning_bolt', 'displacement']],
    preBuffs: ['mage_armor', 'false_life', 'mirror_image', 'shield', 'resistance'], familiar: 'toad' },
  { id: 'hag', label: 'Hexing witch', classId: 'witch', abilities: { str: 10, dex: 14, con: 14, int: 18, wis: 12, cha: 10 },
    weapons: [{ id: 'quarterstaff' }, { id: 'light_crossbow' }], armorPrefs: [], feats: ['ability_focus:slumber', 'improved_initiative', 'accursed_hex', 'toughness'],
    races: ['human', 'elf', 'half_elf', 'tiefling'], familiar: 'toad', hexes: ['slumber', 'evil_eye', 'flight'], patron: 'trickery',
    spells: [['daze', 'resistance', 'guidance'], ['sleep', 'mage_armor', 'command', 'obscuring_mist'], ['hold_person', 'web', 'mirror_image'], ['stinking_cloud', 'lightning_bolt']],
    preBuffs: ['mage_armor', 'mirror_image'], items: ['potion_clw', 'potion_clw'] },
  { id: 'enchanter', label: 'Control mage', classId: 'wizard', abilities: { str: 10, dex: 14, con: 14, int: 18, wis: 12, cha: 10 },
    weapons: [{ id: 'light_crossbow' }, { id: 'dagger' }], armorPrefs: [],
    feats: ['toughness', 'improved_initiative', 'iron_will', 'dodge', 'lightning_reflexes'],
    races: ['human', 'half_elf', 'elf', 'gnome'],
    spells: [['daze', 'ray_of_frost', 'flare', 'resistance'], ['color_spray', 'mage_armor', 'sleep', 'grease', 'shield', 'ray_of_enfeeblement'],
      ['glitterdust', 'web', 'mirror_image', 'blindness', 'false_life'], ['hold_person', 'stinking_cloud', 'slow', 'haste']],
    preBuffs: ['mage_armor', 'false_life', 'mirror_image', 'shield'], familiar: 'weasel' },
];

// Styles of a class that is still hidden (not playable yet, e.g. the bard) are not offered to the campaign or league.
export const STYLE_LIST = STYLES.filter((s) => CLASSES[s.classId].playable).map((s) => ({ id: s.id, label: s.label, classId: s.classId }));

/** Styles a player can start from (campaign creator): the full template for a style id. */
export function styleTemplate(id: string) {
  const s = STYLES.find((x) => x.id === id);
  return s ? { ...s, abilities: { ...s.abilities }, weapons: s.weapons.map((w) => ({ ...w })), spells: s.spells?.map((l) => [...l]) } : undefined;
}

/** Fill prepared slots: base slots + bonus spells (+1 domain slot per level for clerics, +1 school slot for specialist
 *  wizards), cycling the priority list. A specialist's opposition-school spell takes two slots (Core p.79). */
export function prepareFromPriority(classId: string, level: number, statMod: number, priority: string[][], domains?: string[], archetype?: string, school?: { id?: string; opposition?: string[] }): string[][] {
  return prepareSpells({ spells: priority, domains, archetype, school } as Style & { school?: { id?: string; opposition?: string[] } }, classId, level, statMod) ?? [];
}

/** The Exploiter wizard has no arcane school. */
const archetypeOk = (archetype?: string) => archetype !== 'exploiter';

function prepareSpells(style: Style, classId: string, level: number, statMod: number): string[][] | undefined {
  if (!style.spells) return undefined;
  const perDay = spellsPerDay(classId, level, style.archetype);
  return perDay.map((base, L) => {
    const pri = style.spells![L] ?? [];
    const count = base + bonusSpells(statMod, L);
    const out: string[] = [];
    const sch = classId === 'wizard' && archetypeOk(style.archetype) ? (style as { school?: { id?: string; opposition?: string[] } }).school : undefined;
    const specialist = !!sch?.id && sch.id !== 'universalist';
    const opp = specialist ? sch!.opposition ?? [] : [];
    const cost = (id: string) => (L > 0 && opp.includes(SPELLS[parsePrepared(id).spell]?.school ?? '') ? 2 : 1);
    let used = 0;
    // Cycle the priority list; an opposition spell that no longer fits is skipped.
    for (let i = 0; pri.length && used < count && i < pri.length * (count + 1); i++) {
      const id = pri[i % pri.length];
      if (used + cost(id) > count) continue;
      out.push(id); used += cost(id);
    }
    // Specialist: one more slot per spell level (1st and up) for a spell of the school, the first one in the list.
    if (specialist && L > 0 && base > 0) {
      const own = pri.find((id) => SPELLS[parsePrepared(id).spell]?.school === sch!.id);
      if (own) out.push(own);
    }
    if (classId === 'cleric' && L > 0 && style.domains) {
      const dom = style.domains.map((d) => DOMAINS[d]?.spells[L - 1]).find((id) => !!id && !!SPELLS[id]);
      if (dom) out.push(dom);
    }
    return out;
  });
}

const SYL1 = ['Bra', 'Kor', 'Vel', 'Ys', 'Thal', 'Mor', 'Gar', 'Ser', 'Lu', 'Dra', 'Ka', 'Ren', 'Os', 'Zar', 'Hel', 'Tor', 'Ai', 'Ves', 'Ul', 'Fen'];
const SYL2 = ['kka', 'ric', 'ena', 'mir', 'dor', 'ath', 'gan', 'ius', 'ra', 'veth', 'lia', 'rok', 'mund', 'ys', 'thar', 'wen', 'ix', 'ona', 'grim', 'ael'];
const EPITHETS = ['the Red', 'Ironhide', 'of the Sands', 'Twice-Risen', 'the Quick', 'Bonebreaker', 'the Unbowed', 'Shieldbiter', 'the Grinning', 'Lionsbane', 'Ashfoot', 'the Patient'];
const ENTRANCES: Record<string, string[]> = {
  fighter: [
    'The gate grinds open. {n} strides onto the sand, rolls their shoulders, and lifts their weapon to the stands.',
    '{n} enters to a wall of noise, armor ringing with every step. "Let\'s get this over with."',
    'A figure in battered steel walks in without hurry. The crowd chants the name: {n}!',
  ],
  cleric: [
    '{n} walks in murmuring a prayer, holy symbol raised to the stands. "May the gods watch closely."',
    'Incense trails behind {n} as they enter. The crowd quiets for a heartbeat, then roars.',
  ],
  wizard: [
    '{n} steps through the gate, sparks crawling along their fingers. "Do try to make this interesting."',
    'Robes snapping in a wind no one else feels, {n} takes their place and opens a battered spellbook.',
  ],
  brawler: [
    '{n} vaults the barrier instead of using the gate, lands in a crouch, and grins. "Who\'s first?"',
    'Taped knuckles, a broken nose, and a crowd that loves them: {n} is here to brawl.',
  ],
  ranger: [
    '{n} slips in quietly, scanning the crowd as if counting the exits, an arrow already nocked.',
    'Muddy boots, a weathered cloak, and a hunter\'s patience: {n} has tracked bigger prey than you.',
  ],
  swashbuckler: [
    '{n} vaults onto the barrier, sweeps a feathered hat to the stands, and drops lightly onto the sand. "En garde!"',
    'A flourish of the blade, a wink to the crowd: {n} has arrived, and knows it.',
  ],
  bard: [
    '{n} strides in humming, tunes a lute no one else could afford, and bows to every corner of the stands.',
    'A flourish of the cloak and a rhyme for the crowd: {n} is here to make the arena sing.',
  ],
  oracle: [
    '{n} drifts in, eyes unfocused, murmuring to a voice no one else can hear. The air turns damp and cold.',
    'Salt spray seems to follow {n} onto the sand. "The tide told me you would lose today."',
  ],
  monk: [
    '{n} walks in barefoot, bows once to each side of the stands, and waits in perfect stillness.',
    'Wrapped fists and a calm smile: {n} cracks their knuckles. "Shall we begin?"',
  ],
  magus: [
    '{n} enters with blade in one hand and the other crackling with sparks. "Steel or sorcery? Why choose?"',
    'Arcane runes flare along {n}\'s sword as they salute the stands.',
  ],
  alchemist: [
    '{n} strolls in, bandolier clinking with vials. Something in one of them is still bubbling.',
    'A whiff of sulphur arrives a moment before {n} does. "Stand still — this will only sting a lot."',
  ],
  barbarian: [
    '{n} kicks the gate open and bellows at the stands until they bellow back.',
    'Scarred and grinning, {n} drags a huge weapon across the sand, leaving a long furrow.',
  ],
  rogue: [
    'Nobody sees {n} arrive — one moment the gate is empty, the next they are leaning against it, grinning.',
    '{n} slips into the arena, flicking a coin to the goblin caretaker. "For the cleanup."',
    'Light on their feet, {n} bows theatrically to the stands, blades already loose in their hands.',
  ],
};

export interface GenOptions {
  level: number; classId?: string; styleId?: string; raceId?: string; pointBuy?: number; seed?: number; name?: string;
  /** Fraction of the level's wealth to spend (PvE difficulty; 1 = the arena's normal wealth by level). */
  wealthFactor?: number;
  /** Replace parts of the build style (forum roster: specific weapons, feats, spells, domains, familiar). */
  styleOverride?: Partial<Omit<Style, 'id' | 'classId'>>;
}

export function generateGladiator(o: GenOptions): CharacterSheet {
  const rng = new Rng(o.seed ?? ((Math.random() * 2 ** 31) | 0));
  const pool = STYLES.filter((s) => (!o.classId || s.classId === o.classId) && CLASSES[s.classId].playable);
  const picked = (o.styleId && STYLES.find((s) => s.id === o.styleId)) || rng.pick(pool);
  const style: Style = o.styleOverride ? { ...picked, ...o.styleOverride } : picked;
  const raceId = o.raceId ?? rng.pick(style.races);
  const race = RACES[raceId];
  const level = Math.max(1, Math.min(6, o.level));
  const cls = CLASSES[style.classId];

  // Abilities: template scaled to the point-buy budget.
  const base = scaleToPointBuy(style.abilities, o.pointBuy ?? 32, cls.primary);
  const flexibleAbility = race.flexibleBonus ? style.flexible ?? cls.primary[0] : undefined;
  const levelUps: Ability[] = [style.levelUp ?? cls.primary[0]];

  // Feats
  const generalCount = Math.ceil(level / 2) + (race.bonusFeat ? 1 : 0);
  const bonusCount = (cls.bonusFeatLevels ?? []).filter((l) => l <= level).length;
  const feats: string[] = [];
  // Ranger combat style (2nd, 6th): bonus feats from the style list, ignoring prerequisites.
  if (cls.id === 'ranger') {
    const cs = COMBAT_STYLES[style.combatStyle ?? 'archery'];
    for (const [l, list] of [[2, cs.l2], [6, cs.l6]] as const) {
      if (level < l) continue;
      const f = list.find((x) => !feats.includes(x));
      if (f) feats.push(f);
    }
  }
  const abil = { ...base };
  for (const a of ABILITIES) abil[a] += race.abilityMods[a] ?? 0;
  if (flexibleAbility) abil[flexibleAbility] += 2;
  const bab = cls.bab === 'full' ? level : cls.bab === 'threeQuarter' ? Math.floor((level * 3) / 4) : Math.floor(level / 2);
  for (const f of style.feats) {
    if (feats.length >= generalCount + bonusCount) break;
    if (feats.includes(f)) continue;
    const def = FEATS[featBase(f)];
    if (!def) continue;
    // Class features count for prerequisites (monk/brawler: Improved Unarmed Strike).
    const have = [...feats.map(featBase), ...(cls.id === 'monk' || cls.id === 'brawler' ? ['improved_unarmed_strike'] : [])];
    const ok = meetsPrereq(def, { abilities: abil, bab, feats: have, fighterLevel: cls.id === 'fighter' ? level : 0, level, classId: cls.id });
    if (ok) feats.push(f);
  }

  // Gear
  let gold = Math.floor(WEALTH_BY_LEVEL[level] * (o.wealthFactor ?? 1));
  const weapons: OwnedWeapon[] = style.weapons.map((w) => ({ ...w }));
  gold -= weapons.reduce((s, w) => s + weaponPrice(w), 0);
  let armor: OwnedArmor | undefined;
  for (const id of style.armorPrefs) {
    const a = ARMORS[id];
    if (!armorProficient(cls.id, feats, a)) continue;
    if (armorPrice({ id }) <= gold - 20) { armor = { id }; gold -= armorPrice(armor); break; }
  }
  let shield: OwnedArmor | undefined;
  if (style.shield && armorProficient(cls.id, feats, ARMORS[style.shield])) { shield = { id: style.shield }; gold -= armorPrice(shield); }
  else if (style.shield === 'buckler') { shield = undefined; }
  // Consumables: the forum NPC guideline's "recommended usable wealth" by level, bought in the style's order.
  const items: string[] = [];
  let pocket = Math.min(gold, USABLE_WEALTH[level]);
  for (const id of style.items ?? ['potion_clw', 'potion_clw']) {
    const it = CONSUMABLES[id];
    if (it && it.cost <= pocket) { items.push(id); pocket -= it.cost; gold -= it.cost; }
  }
  // Upgrades: masterwork → +1 weapon → +1 armor → +2 weapon → +2 armor
  const upgrades: (() => number)[] = [
    () => (weapons[0].mw || weapons[0].enh ? 0 : 300),
    () => upgradeWeaponCost(weapons[0], 1),
    () => (armor ? upgradeArmorCost(armor, 1) : 0),
    () => upgradeWeaponCost(weapons[0], 2),
    () => (armor ? upgradeArmorCost(armor, 2) : 0),
  ];
  const apply = [
    () => { weapons[0].mw = true; },
    () => { weapons[0].enh = 1; },
    () => { armor!.enh = 1; },
    () => { weapons[0].enh = 2; },
    () => { armor!.enh = 2; },
  ];
  upgrades.forEach((cost, i) => {
    const c = cost();
    if (c > 0 && c <= gold) { gold -= c; apply[i](); }
  });

  const name = o.name ?? `${rng.pick(SYL1)}${rng.pick(SYL2)} ${rng.pick(EPITHETS)}`;
  const castStat: Ability | undefined = casterStatFor(cls.id);
  const statMod = castStat ? Math.floor((abil[castStat] + (level >= 4 && levelUps[0] === castStat ? 1 : 0) - 10) / 2) : 0;
  const spontaneous = isSpontaneous(cls.id);
  const spells = castStat && !spontaneous ? prepareSpells(style, cls.id, level, statMod) : undefined;
  // Spontaneous casters: the style's lists are spells-known priorities (trimmed to the table, plus free cure spells).
  const spellsKnown = spontaneous ? style.spells?.map((l) => [...l]) : undefined;
  const knownIds = spontaneous ? oracleKnown({ classId: cls.id, level, spellsKnown, channel: style.channel } as CharacterSheet).flat() : [];
  const preparedIds = new Set([...(spells ?? []).flat(), ...knownIds]);
  const revelations = cls.id === 'oracle' ? [...(style.revelations ?? [])] : undefined;
  // Racial spell-like buffs go first (duergar: enlarge person before a melee bout, as the forum's duergar did).
  const slaBuffs = (race.spellLike ?? []).filter((s) => s === 'enlarge_person' && style.weapons.some((w) => WEAPONS[w.id]?.kind === 'melee' && w.id !== 'unarmed') && style.classId !== 'wizard').map((s) => `sla:${s}`);
  const preBuffs = [...slaBuffs, ...(style.preBuffs ?? []).filter((id) => (id === 'mutagen' && (cls.id === 'alchemist' || style.archetype === 'mutagenic_mauler'))
    || (id === 'ice_armor' && (revelations ?? []).slice(0, level >= 3 ? 2 : 1).includes('ice_armor')) || preparedIds.has(id) || (id.startsWith('item:') && items.includes(id.slice(5))))]
    .filter((id) => !(id === 'enlarge_person' && slaBuffs.length)).slice(0, 5);
  return {
    id: `pc-${Math.floor(rng.next() * 1e9).toString(36)}`,
    name,
    raceId,
    flexibleAbility,
    classId: cls.id,
    level,
    baseAbilities: base,
    levelUps,
    feats,
    weapons,
    armor,
    shield,
    gold: Math.max(0, gold),
    portrait: { hue: Math.floor(rng.next() * 360), glyph: cls.id === 'rogue' ? 'dagger' : style.id === 'archer' ? 'bow' : cls.id === 'cleric' ? 'sun' : cls.id === 'wizard' ? 'staff' : cls.id === 'alchemist' ? 'flask' : cls.id === 'barbarian' ? 'axe' : cls.id === 'magus' ? 'staff' : 'sword' },
    entrance: rng.pick(ENTRANCES[cls.id] ?? ENTRANCES.fighter).replace('{n}', name),
    spells,
    domains: style.domains,
    channel: style.channel,
    preBuffs,
    familiar: cls.id === 'wizard' || cls.id === 'witch' || cls.id === 'magus' ? style.familiar : undefined,
    hexes: cls.id === 'witch' ? [...(style.hexes ?? ['slumber', 'evil_eye'])] : undefined,
    patron: cls.id === 'witch' ? style.patron ?? 'trickery' : undefined,
    favoredWeapon: cls.id === 'cleric' ? style.favoredWeapon : undefined,
    items,
    offHand: style.offHand,
    discoveries: cls.id === 'alchemist' ? [...(style.discoveries ?? [])] : undefined,
    mutagen: cls.id === 'alchemist' || style.archetype === 'mutagenic_mauler' ? style.mutagen ?? 'str' : undefined,
    maneuverTraining: cls.id === 'brawler' ? style.maneuverTraining ?? 'grapple' : undefined,
    archetype: style.archetype,
    ...(style.traits ? { traits: [...style.traits] } : {}),
    exploits: cls.id === 'wizard' && style.archetype === 'exploiter' ? [...(style.exploits ?? [])] : undefined,
    martialWeapon: style.martialWeapon,
    spellsKnown,
    favoredEnemies: cls.id === 'ranger' ? [...(style.favoredEnemies ?? ['humanoid:human', 'humanoid:orc'])] : undefined,
    combatStyle: cls.id === 'ranger' ? style.combatStyle ?? 'archery' : undefined,
    mystery: cls.id === 'oracle' ? style.mystery ?? 'waves' : undefined,
    curse: cls.id === 'oracle' ? style.curse ?? 'tongues' : undefined,
    revelations,
    companion: cls.id === 'oracle' ? style.companion : undefined,
    xp: [0, 0, 1000, 3000, 6000, 10000, 15000][level],
    record: { wins: 0, losses: 0 },
  };
}

function upgradeWeaponCost(w: OwnedWeapon, to: number): number {
  if ((w.enh ?? 0) >= to) return 0;
  return weaponPrice({ ...w, enh: to, mw: true }) - weaponPrice(w);
}
function upgradeArmorCost(a: OwnedArmor, to: number): number {
  if ((a.enh ?? 0) >= to) return 0;
  return armorPrice({ ...a, enh: to }) - armorPrice(a);
}

/** Scales a 32-point template to another point-buy budget, cutting/adding in priority order. */
export function scaleToPointBuy(t: Record<Ability, number>, budget: number, priority: Ability[]): Record<Ability, number> {
  const out = { ...t };
  const cost = () => ABILITIES.reduce((s, a) => s + pointCost(out[a]), 0);
  const low = [...priority].reverse();
  let guard = 0;
  while (cost() > budget && guard++ < 100) {
    const a = low.find((x) => out[x] > 10) ?? priority[0];
    out[a]--;
  }
  while (guard++ < 200) {
    const a = priority.find((x) => out[x] < 18 && cost() - pointCost(out[x]) + pointCost(out[x] + 1) <= budget);
    if (!a || cost() >= budget) break;
    out[a]++;
  }
  return out;
}

export const WEAPON_NAME = (id: string) => WEAPONS[id]?.name ?? id;
