import type { ArmorDef, WeaponDef } from '../types';

// PF1 Core Rulebook weapons (OGL). Costs in gp.
const W: WeaponDef[] = [
  { id: 'unarmed', name: 'Unarmed strike', dmg: '1d3', critRange: 20, critMult: 2, kind: 'melee', hands: 'light', prof: 'simple', dtype: 'B', cost: 0 },
  { id: 'dagger', name: 'Dagger', dmg: '1d4', critRange: 19, critMult: 2, kind: 'melee', hands: 'light', prof: 'simple', dtype: 'P/S', cost: 2, rangeInc: 10, group: 'light blades' },
  { id: 'heavy_mace', name: 'Heavy mace', dmg: '1d8', critRange: 20, critMult: 2, kind: 'melee', hands: 'one', prof: 'simple', dtype: 'B', cost: 12, group: 'hammers' },
  { id: 'morningstar', name: 'Morningstar', dmg: '1d8', critRange: 20, critMult: 2, kind: 'melee', hands: 'one', prof: 'simple', dtype: 'B/P', cost: 8, group: 'flails' },
  { id: 'quarterstaff', name: 'Quarterstaff', dmg: '1d6', critRange: 20, critMult: 2, kind: 'melee', hands: 'two', prof: 'simple', dtype: 'B', cost: 0, group: 'close' },
  { id: 'spear', name: 'Spear', dmg: '1d8', critRange: 20, critMult: 3, kind: 'melee', hands: 'two', prof: 'simple', dtype: 'P', cost: 2, group: 'spears' },
  { id: 'longspear', name: 'Longspear', dmg: '1d8', critRange: 20, critMult: 3, kind: 'melee', hands: 'two', prof: 'simple', dtype: 'P', cost: 5, reach: true, group: 'spears' },
  { id: 'short_sword', name: 'Short sword', dmg: '1d6', critRange: 19, critMult: 2, kind: 'melee', hands: 'light', prof: 'martial', dtype: 'P', cost: 10, group: 'light blades' },
  { id: 'rapier', name: 'Rapier', dmg: '1d6', critRange: 18, critMult: 2, kind: 'melee', hands: 'one', prof: 'martial', dtype: 'P', cost: 20, finesse: true, group: 'light blades' },
  { id: 'scimitar', name: 'Scimitar', dmg: '1d6', critRange: 18, critMult: 2, kind: 'melee', hands: 'one', prof: 'martial', dtype: 'S', cost: 15, group: 'heavy blades' },
  { id: 'longsword', name: 'Longsword', dmg: '1d8', critRange: 19, critMult: 2, kind: 'melee', hands: 'one', prof: 'martial', dtype: 'S', cost: 15, group: 'heavy blades' },
  { id: 'battleaxe', name: 'Battleaxe', dmg: '1d8', critRange: 20, critMult: 3, kind: 'melee', hands: 'one', prof: 'martial', dtype: 'S', cost: 10, group: 'axes' },
  { id: 'warhammer', name: 'Warhammer', dmg: '1d8', critRange: 20, critMult: 3, kind: 'melee', hands: 'one', prof: 'martial', dtype: 'B', cost: 12, group: 'hammers' },
  { id: 'falchion', name: 'Falchion', dmg: '2d4', critRange: 18, critMult: 2, kind: 'melee', hands: 'two', prof: 'martial', dtype: 'S', cost: 75, group: 'heavy blades' },
  { id: 'greataxe', name: 'Greataxe', dmg: '1d12', critRange: 20, critMult: 3, kind: 'melee', hands: 'two', prof: 'martial', dtype: 'S', cost: 20, group: 'axes' },
  { id: 'greatsword', name: 'Greatsword', dmg: '2d6', critRange: 19, critMult: 2, kind: 'melee', hands: 'two', prof: 'martial', dtype: 'S', cost: 50, group: 'heavy blades' },
  { id: 'glaive', name: 'Glaive', dmg: '1d10', critRange: 20, critMult: 3, kind: 'melee', hands: 'two', prof: 'martial', dtype: 'S', cost: 8, reach: true, group: 'polearms' },
  { id: 'guisarme', name: 'Guisarme', dmg: '2d4', critRange: 20, critMult: 3, kind: 'melee', hands: 'two', prof: 'martial', dtype: 'S', cost: 9, reach: true, trip: true, group: 'polearms' },
  { id: 'javelin', name: 'Javelin', dmg: '1d6', critRange: 20, critMult: 2, kind: 'thrown', hands: 'one', prof: 'simple', dtype: 'P', cost: 1, rangeInc: 30, group: 'thrown' },
  { id: 'sling', name: 'Sling', dmg: '1d4', critRange: 20, critMult: 2, kind: 'ranged', hands: 'one', prof: 'simple', dtype: 'B', cost: 0, rangeInc: 50, strToDamage: 'full', group: 'thrown' },
  { id: 'light_crossbow', name: 'Light crossbow', dmg: '1d8', critRange: 19, critMult: 2, kind: 'ranged', hands: 'two', prof: 'simple', dtype: 'P', cost: 35, rangeInc: 80, crossbow: true, strToDamage: 'none', group: 'crossbows' },
  { id: 'shortbow', name: 'Shortbow', dmg: '1d6', critRange: 20, critMult: 3, kind: 'ranged', hands: 'two', prof: 'martial', dtype: 'P', cost: 30, rangeInc: 60, strToDamage: 'none', group: 'bows' },
  { id: 'longbow', name: 'Longbow', dmg: '1d8', critRange: 20, critMult: 3, kind: 'ranged', hands: 'two', prof: 'martial', dtype: 'P', cost: 75, rangeInc: 100, strToDamage: 'none', group: 'bows' },
  { id: 'composite_shortbow', name: 'Composite shortbow', dmg: '1d6', critRange: 20, critMult: 3, kind: 'ranged', hands: 'two', prof: 'martial', dtype: 'P', cost: 75, rangeInc: 70, strToDamage: 'composite', group: 'bows' },
  { id: 'composite_longbow', name: 'Composite longbow', dmg: '1d8', critRange: 20, critMult: 3, kind: 'ranged', hands: 'two', prof: 'martial', dtype: 'P', cost: 100, rangeInc: 110, strToDamage: 'composite', group: 'bows' },
  // more Core Rulebook simple and martial weapons (market)
  { id: 'club', name: 'Club', dmg: '1d6', critRange: 20, critMult: 2, kind: 'melee', hands: 'one', prof: 'simple', dtype: 'B', cost: 0, rangeInc: 10, group: 'hammers' },
  { id: 'light_mace', name: 'Light mace', dmg: '1d6', critRange: 20, critMult: 2, kind: 'melee', hands: 'light', prof: 'simple', dtype: 'B', cost: 5, group: 'hammers' },
  { id: 'sickle', name: 'Sickle', dmg: '1d6', critRange: 20, critMult: 2, kind: 'melee', hands: 'light', prof: 'simple', dtype: 'S', cost: 6, trip: true, group: 'light blades' },
  { id: 'handaxe', name: 'Handaxe', dmg: '1d6', critRange: 20, critMult: 3, kind: 'melee', hands: 'light', prof: 'martial', dtype: 'S', cost: 6, group: 'axes' },
  { id: 'light_hammer', name: 'Light hammer', dmg: '1d4', critRange: 20, critMult: 2, kind: 'melee', hands: 'light', prof: 'martial', dtype: 'B', cost: 1, rangeInc: 20, group: 'hammers' },
  { id: 'kukri', name: 'Kukri', dmg: '1d4', critRange: 18, critMult: 2, kind: 'melee', hands: 'light', prof: 'martial', dtype: 'S', cost: 8, group: 'light blades' },
  { id: 'throwing_axe', name: 'Throwing axe', dmg: '1d6', critRange: 20, critMult: 2, kind: 'melee', hands: 'light', prof: 'martial', dtype: 'S', cost: 8, rangeInc: 10, group: 'axes' },
  { id: 'flail', name: 'Flail', dmg: '1d8', critRange: 20, critMult: 2, kind: 'melee', hands: 'one', prof: 'martial', dtype: 'B', cost: 8, trip: true, group: 'flails' },
  { id: 'trident', name: 'Trident', dmg: '1d8', critRange: 20, critMult: 2, kind: 'melee', hands: 'one', prof: 'martial', dtype: 'P', cost: 15, rangeInc: 10, group: 'spears' },
  { id: 'greatclub', name: 'Greatclub', dmg: '1d10', critRange: 20, critMult: 2, kind: 'melee', hands: 'two', prof: 'martial', dtype: 'B', cost: 5, group: 'hammers' },
  { id: 'spiked_gauntlet', name: 'Spiked gauntlet', dmg: '1d4', critRange: 20, critMult: 2, kind: 'melee', hands: 'light', prof: 'simple', dtype: 'P', cost: 5, group: 'close' },
  { id: 'dart', name: 'Darts', dmg: '1d4', critRange: 20, critMult: 2, kind: 'thrown', hands: 'light', prof: 'simple', dtype: 'P', cost: 0.5, rangeInc: 20, group: 'thrown' },
  { id: 'heavy_flail', name: 'Heavy flail', dmg: '1d10', critRange: 19, critMult: 2, kind: 'melee', hands: 'two', prof: 'martial', dtype: 'B', cost: 15, trip: true, group: 'flails' },
  { id: 'halberd', name: 'Halberd', dmg: '1d10', critRange: 20, critMult: 3, kind: 'melee', hands: 'two', prof: 'martial', dtype: 'P/S', cost: 10, trip: true, group: 'polearms' },
  { id: 'ranseur', name: 'Ranseur', dmg: '2d4', critRange: 20, critMult: 3, kind: 'melee', hands: 'two', prof: 'martial', dtype: 'P', cost: 10, reach: true, group: 'polearms' },
  { id: 'scythe', name: 'Scythe', dmg: '2d4', critRange: 20, critMult: 4, kind: 'melee', hands: 'two', prof: 'martial', dtype: 'P/S', cost: 18, trip: true, group: 'heavy blades' },
  // natural attacks (monsters)
  { id: 'bite', name: 'Bite', dmg: '1d6', critRange: 20, critMult: 2, kind: 'melee', hands: 'light', prof: 'natural', dtype: 'B/P/S', cost: 0, natural: 'primary' },
  { id: 'claw', name: 'Claw', dmg: '1d4', critRange: 20, critMult: 2, kind: 'melee', hands: 'light', prof: 'natural', dtype: 'B/S', cost: 0, natural: 'primary' },
];

export const WEAPONS: Record<string, WeaponDef> = Object.fromEntries(W.map((w) => [w.id, w]));

const A: ArmorDef[] = [
  { id: 'padded', name: 'Padded armor', bonus: 1, maxDex: 8, acp: 0, weight: 'light', cost: 5 },
  { id: 'leather', name: 'Leather armor', bonus: 2, maxDex: 6, acp: 0, weight: 'light', cost: 10 },
  { id: 'studded_leather', name: 'Studded leather', bonus: 3, maxDex: 5, acp: -1, weight: 'light', cost: 25 },
  { id: 'chain_shirt', name: 'Chain shirt', bonus: 4, maxDex: 4, acp: -2, weight: 'light', cost: 100 },
  { id: 'hide', name: 'Hide armor', bonus: 4, maxDex: 4, acp: -3, weight: 'medium', cost: 15 },
  { id: 'scale_mail', name: 'Scale mail', bonus: 5, maxDex: 3, acp: -4, weight: 'medium', cost: 50 },
  { id: 'chainmail', name: 'Chainmail', bonus: 6, maxDex: 2, acp: -5, weight: 'medium', cost: 150 },
  { id: 'breastplate', name: 'Breastplate', bonus: 6, maxDex: 3, acp: -4, weight: 'medium', cost: 200 },
  { id: 'splint_mail', name: 'Splint mail', bonus: 7, maxDex: 0, acp: -7, weight: 'heavy', cost: 200 },
  { id: 'banded_mail', name: 'Banded mail', bonus: 7, maxDex: 1, acp: -6, weight: 'heavy', cost: 250 },
  { id: 'half_plate', name: 'Half-plate', bonus: 8, maxDex: 0, acp: -7, weight: 'heavy', cost: 600 },
  { id: 'full_plate', name: 'Full plate', bonus: 9, maxDex: 1, acp: -6, weight: 'heavy', cost: 1500 },
  { id: 'buckler', name: 'Buckler', bonus: 1, maxDex: 99, acp: -1, weight: 'shield', cost: 5 },
  { id: 'light_shield', name: 'Light wooden shield', bonus: 1, maxDex: 99, acp: -1, weight: 'shield', cost: 3 },
  { id: 'heavy_shield', name: 'Heavy wooden shield', bonus: 2, maxDex: 99, acp: -2, weight: 'shield', cost: 7 },
  { id: 'tower_shield', name: 'Tower shield', bonus: 4, maxDex: 2, acp: -10, weight: 'shield', cost: 30, tower: true },
];

export const ARMORS: Record<string, ArmorDef> = Object.fromEntries(A.map((a) => [a.id, a]));

/** Price of an owned weapon/armor following PF1: masterwork +300 (weapons) / +150 (armor); enhancement squared ×2000 / ×1000. */
export function weaponPrice(w: { id: string; enh?: number; mw?: boolean; compositeRating?: number }): number {
  const base = WEAPONS[w.id].cost + (w.compositeRating ? w.compositeRating * 100 : 0);
  if (w.enh) return base + 300 + w.enh * w.enh * 2000;
  return base + (w.mw ? 300 : 0);
}
export function armorPrice(a: { id: string; enh?: number }): number {
  const base = ARMORS[a.id].cost;
  return a.enh ? base + 150 + a.enh * a.enh * 1000 : base;
}
