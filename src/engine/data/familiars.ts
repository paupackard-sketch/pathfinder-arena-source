import type { Modifier, MonsterDef } from '../types';

// Wizard familiars (PF1 Core: arcane bond → familiar; base creatures from the Bestiary, OGL).
// Arena use (forum): the familiar is on the field, acts on its master's initiative, can wake a sleeping master,
// and may be targeted. It isn't a gladiator: the bout is decided by the masters alone.
export interface FamiliarDef {
  id: string;
  name: string;
  /** Special master bonus while the familiar lives (most skill bonuses aren't modelled yet). */
  masterMods: Modifier[];
  masterBonus: string;
  base: Pick<MonsterDef, 'speed' | 'abilities' | 'attacks' | 'portrait'>;
  baseSaves: { fort: number; ref: number; will: number };
}

const m = (target: Modifier['target'], value: number, source: string): Modifier => ({ target, value, type: 'untyped', source });

/** Who has a familiar: wizards (arcane bond) and witches, and a magus from 3rd level with the Familiar magus arcana
 *  (Ultimate Magic: magus level counts as wizard level). The forum's magus arcana is a 3rd-level choice. */
export function hasFamiliar(sheet: { classId: string; level: number; familiar?: string; archetype?: string; exploits?: string[] }): boolean {
  if (!sheet.familiar || !FAMILIARS[sheet.familiar]) return false;
  // A wizard with a bonded object has no familiar (one arcane bond).
  if (sheet.classId === 'wizard' && (sheet as { bondedWeapon?: number }).bondedWeapon !== undefined && sheet.archetype !== 'exploiter') return false;
  // Exploiter wizard: no arcane bond, so only with the Familiar exploit.
  if (sheet.classId === 'wizard' && sheet.archetype === 'exploiter') return !!sheet.exploits?.includes('familiar');
  return sheet.classId === 'wizard' || sheet.classId === 'witch' || (sheet.classId === 'magus' && sheet.level >= 3);
}

export const FAMILIARS: Record<string, FamiliarDef> = {
  toad: {
    id: 'toad', name: 'Toad', masterMods: [m('hp', 3, 'Toad familiar')], masterBonus: '+3 hit points',
    base: { speed: 5, abilities: { str: 1, dex: 12, con: 6, int: 1, wis: 15, cha: 4 }, attacks: [], portrait: { hue: 110, glyph: '🐸' } },
    baseSaves: { fort: 2, ref: 2, will: 0 },
  },
  rat: {
    id: 'rat', name: 'Rat', masterMods: [m('fort', 2, 'Rat familiar')], masterBonus: '+2 Fortitude saves',
    base: { speed: 15, abilities: { str: 2, dex: 15, con: 11, int: 2, wis: 13, cha: 2 }, attacks: [{ name: 'Bite', weaponId: 'bite', dmgOverride: '1d3' }], portrait: { hue: 30, glyph: '🐀' } },
    baseSaves: { fort: 2, ref: 2, will: 1 },
  },
  weasel: {
    id: 'weasel', name: 'Weasel', masterMods: [m('ref', 2, 'Weasel familiar')], masterBonus: '+2 Reflex saves',
    base: { speed: 20, abilities: { str: 3, dex: 15, con: 10, int: 2, wis: 12, cha: 5 }, attacks: [{ name: 'Bite', weaponId: 'bite', dmgOverride: '1d3' }], portrait: { hue: 25, glyph: '🦦' } },
    baseSaves: { fort: 2, ref: 2, will: 1 },
  },
  cat: {
    id: 'cat', name: 'Cat', masterMods: [m('skill:stealth', 3, 'Cat familiar')], masterBonus: '+3 Stealth',
    base: { speed: 30, abilities: { str: 3, dex: 15, con: 8, int: 2, wis: 12, cha: 7 }, attacks: [{ name: 'Claw', weaponId: 'claw', dmgOverride: '1d2' }, { name: 'Claw', weaponId: 'claw', dmgOverride: '1d2' }, { name: 'Bite', weaponId: 'bite', dmgOverride: '1d3' }], portrait: { hue: 40, glyph: '🐈' } },
    baseSaves: { fort: 2, ref: 4, will: 1 },
  },
  compsognathus: {
    // Bestiary 6 / Ultimate Wilderness dinosaur familiar (Baba Yaga's): the master gains +4 on initiative checks.
    id: 'compsognathus', name: 'Compsognathus', masterMods: [m('init', 4, 'Compsognathus familiar')], masterBonus: '+4 initiative',
    base: { speed: 40, abilities: { str: 7, dex: 17, con: 12, int: 2, wis: 12, cha: 6 }, attacks: [{ name: 'Bite', weaponId: 'bite', dmgOverride: '1d3' }], portrait: { hue: 100, glyph: '🦖' } },
    baseSaves: { fort: 2, ref: 2, will: 1 },
  },
  viper: {
    id: 'viper', name: 'Viper', masterMods: [m('skill:bluff', 3, 'Viper familiar')], masterBonus: '+3 Bluff',
    base: { speed: 20, abilities: { str: 4, dex: 17, con: 8, int: 1, wis: 13, cha: 2 }, attacks: [{ name: 'Bite', weaponId: 'bite', dmgOverride: '1d2' }], portrait: { hue: 90, glyph: '🐍' } },
    baseSaves: { fort: 2, ref: 5, will: 1 },
  },
};

/**
 * The familiar's stat block for a master: half the master's max HP, the master's BAB, the better of its own or the
 * master's base saves, natural armor +1 per two master levels, Tiny, Weapon Finesse.
 * Simplification: Tiny creatures attack adjacent squares but don't threaten (no AoOs) — stands in for 0-ft reach.
 */
export function familiarMonster(f: FamiliarDef, master: { name: string; level: number; hpMax: number; bab: number; baseSaves: { fort: number; ref: number; will: number } }): MonsterDef {
  const mod = (s: number) => Math.floor((s - 10) / 2);
  const a = f.base.abilities;
  const finesse = master.bab + mod(a.dex) + 2; // Weapon Finesse, Tiny +2
  return {
    id: `familiar_${f.id}`, name: `${master.name}'s ${f.name.toLowerCase()}`, size: 'tiny', speed: f.base.speed, hd: `${master.level}d8`,
    hp: Math.max(1, Math.floor(master.hpMax / 2)),
    ac: { natural: Math.ceil(master.level / 2) },
    abilities: { ...a, int: Math.max(a.int, 5 + Math.ceil(master.level / 2)) },
    bab: master.bab,
    saves: {
      fort: Math.max(f.baseSaves.fort, master.baseSaves.fort) + mod(a.con),
      ref: Math.max(f.baseSaves.ref, master.baseSaves.ref) + mod(a.dex),
      will: Math.max(f.baseSaves.will, master.baseSaves.will) + mod(a.wis),
    },
    attacks: f.base.attacks.map((x) => ({ ...x, bonusOverride: finesse })),
    feats: ['weapon_finesse'],
    portrait: f.base.portrait,
    blurb: `Familiar. Master bonus: ${f.masterBonus}.`,
    creatureType: 'magical beast',
  };
}
