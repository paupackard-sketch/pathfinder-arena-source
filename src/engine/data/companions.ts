import type { Ability, MonsterDef, Size } from '../types';

// PF1 Core Rulebook animal companions (OGL), used by the Lunar oracle's Primal Companion revelation ("functions as a
// druid's animal companion, using your oracle level as your effective druid level"). E6: levels 1–6 only.
// Arena use: like a familiar, the companion acts on its master's initiative and doesn't decide the bout.

export interface CompanionDef {
  id: string;
  name: string;
  size: Size;
  speed: number;
  natural: number; // starting natural armor bonus
  abilities: Record<Ability, number>;
  attacks: { name: string; weaponId: 'bite' | 'claw'; dmg: string }[];
  /** 4th-level advancement (size, attacks, ability changes). */
  adv4: { size: Size; attacks: { name: string; weaponId: 'bite' | 'claw'; dmg: string }[]; abilities: Partial<Record<Ability, number>> };
  glyph: string;
  hue: number;
}

export const COMPANIONS: Record<string, CompanionDef> = {
  bear: {
    id: 'bear', name: 'Bear', size: 'small', speed: 40, natural: 1,
    abilities: { str: 15, dex: 15, con: 13, int: 2, wis: 12, cha: 6 },
    attacks: [{ name: 'Bite', weaponId: 'bite', dmg: '1d4' }, { name: 'Claw', weaponId: 'claw', dmg: '1d3' }, { name: 'Claw', weaponId: 'claw', dmg: '1d3' }],
    adv4: { size: 'medium', attacks: [{ name: 'Bite', weaponId: 'bite', dmg: '1d6' }, { name: 'Claw', weaponId: 'claw', dmg: '1d4' }, { name: 'Claw', weaponId: 'claw', dmg: '1d4' }], abilities: { str: 4, dex: -2, con: 2 } },
    glyph: '🐻', hue: 28,
  },
};

/** PF1 Table 4-? (animal companion base statistics), effective druid levels 1–6. */
const TABLE = [
  // hd, bab, good save, poor save, feats, natural armor bonus, Str/Dex bonus, ability score increases
  null,
  { hd: 2, bab: 1, good: 3, poor: 0, feats: 1, nat: 0, sd: 0, inc: 0 },
  { hd: 3, bab: 2, good: 3, poor: 1, feats: 2, nat: 0, sd: 0, inc: 0 },
  { hd: 3, bab: 2, good: 3, poor: 1, feats: 2, nat: 2, sd: 1, inc: 0 },
  { hd: 4, bab: 3, good: 4, poor: 1, feats: 2, nat: 2, sd: 1, inc: 1 },
  { hd: 5, bab: 3, good: 4, poor: 1, feats: 3, nat: 2, sd: 1, inc: 1 },
  { hd: 6, bab: 4, good: 5, poor: 2, feats: 3, nat: 4, sd: 2, inc: 1 },
] as const;

/** Feats in the order a companion takes them (Power Attack and Improved Initiative, as Calisto's sheet has). */
const FEAT_ORDER = ['power_attack', 'improved_initiative', 'toughness'];

export interface CompanionGear { armor?: number; name?: string }

/**
 * The companion's stat block for a master of `level` (effective druid level).
 * HP: 4 + Con modifier per HD (the arena sheets' "(4+1)×3"), Fort/Ref good, Will poor. Not modelled: evasion (2nd),
 * tricks, link, share spells, devotion (6th), multiattack (no secondary attacks on the bear).
 */
export function companionMonster(def: CompanionDef, master: { name: string; level: number }, gear: CompanionGear = {}): MonsterDef {
  const lvl = Math.max(1, Math.min(6, master.level));
  const row = TABLE[lvl]!;
  const adv = lvl >= 4;
  const abilities = { ...def.abilities };
  if (adv) for (const [a, v] of Object.entries(def.adv4.abilities)) abilities[a as Ability] += v!;
  abilities.str += row.sd + row.inc; // the ability increase goes to Str
  abilities.dex += row.sd;
  const mod = (s: number) => Math.floor((s - 10) / 2);
  const feats = FEAT_ORDER.slice(0, row.feats);
  const hp = row.hd * (4 + mod(abilities.con)) + (feats.includes('toughness') ? Math.max(3, row.hd) : 0);
  return {
    id: `companion_${def.id}`, name: gear.name ?? `${master.name}'s ${def.name.toLowerCase()}`,
    size: adv ? def.adv4.size : def.size, speed: def.speed, hd: `${row.hd}d8`, hp: Math.max(1, hp),
    ac: { armor: gear.armor, natural: def.natural + row.nat },
    abilities, bab: row.bab,
    saves: { fort: row.good + mod(abilities.con), ref: row.good + mod(abilities.dex), will: row.poor + mod(abilities.wis) },
    attacks: (adv ? def.adv4.attacks : def.attacks).map((x) => ({ name: x.name, weaponId: x.weaponId, dmgOverride: x.dmg })),
    feats,
    portrait: { hue: def.hue, glyph: def.glyph },
    blurb: `Animal companion (effective druid level ${lvl}).`,
    creatureType: 'animal',
  };
}
