import type { Ability, Modifier } from '../types';

// PF1 Core Rulebook wondrous items and rings (OGL) that the arena market allows. The rules thread caps
// rings of protection, amulets of natural armor and cloaks of resistance at +3 (caster level 12th).
// Body slots: one item per slot (two ring slots by the rules; the game sells only rings of protection, which don't
// stack with each other, so one ring is enough).

export type WornSlot = 'ring' | 'neck' | 'shoulders' | 'belt' | 'head';
export interface WornDef {
  id: string;
  name: string;
  slot: WornSlot;
  cost: number;
  mods: Modifier[];
  desc: string;
  /** Kenney tile for the card/market icon. */
  tile: number;
}

const ab = (a: Ability, v: number, src: string): Modifier => ({ target: `ability:${a}` as Modifier['target'], value: v, type: 'enhancement', source: src });

function tiers(base: { id: string; name: string; slot: WornSlot; tile: number }, costs: number[], mods: (n: number, src: string) => Modifier[], desc: (n: number) => string): WornDef[] {
  return costs.map((cost, i) => {
    const n = i + 1;
    const name = `${base.name} +${n}`;
    return { id: `${base.id}_${n}`, name, slot: base.slot, cost, mods: mods(n, name), desc: desc(n), tile: base.tile };
  });
}

const LIST: WornDef[] = [
  ...tiers({ id: 'ring_of_protection', name: 'Ring of protection', slot: 'ring', tile: 114 }, [2000, 8000, 18000],
    (n, s) => [{ target: 'ac', value: n, type: 'deflection', source: s }, { target: 'cmd', value: n, type: 'deflection', source: s }],
    (n) => `+${n} deflection bonus to AC (counts against touch attacks and when flat-footed, and to CMD).`),
  ...tiers({ id: 'amulet_of_natural_armor', name: 'Amulet of natural armor', slot: 'neck', tile: 114 }, [2000, 8000, 18000],
    (n, s) => [{ target: 'ac', value: n, type: 'naturalEnh', source: s }],
    (n) => `+${n} enhancement bonus to natural armor (toughens your skin: not against touch attacks). Doesn't stack with barkskin.`),
  ...tiers({ id: 'cloak_of_resistance', name: 'Cloak of resistance', slot: 'shoulders', tile: 102 }, [1000, 4000, 9000],
    (n, s) => (['fort', 'ref', 'will'] as const).map((t) => ({ target: t, value: n, type: 'resistance' as const, source: s })),
    (n) => `+${n} resistance bonus on all saving throws. Doesn't stack with resistance (the cantrip).`),
  { id: 'belt_of_giant_strength_2', name: 'Belt of giant strength +2', slot: 'belt', cost: 4000, mods: [ab('str', 2, 'Belt of giant strength +2')], tile: 113,
    desc: '+2 enhancement bonus to Strength: better melee attack and damage, CMB and CMD. Doesn’t stack with bull’s strength.' },
  { id: 'belt_of_incredible_dexterity_2', name: 'Belt of incredible dexterity +2', slot: 'belt', cost: 4000, mods: [ab('dex', 2, 'Belt of incredible dexterity +2')], tile: 113,
    desc: '+2 enhancement bonus to Dexterity: better AC (up to your armor’s max Dex), Reflex, initiative and ranged attacks.' },
  { id: 'belt_of_mighty_constitution_2', name: 'Belt of mighty constitution +2', slot: 'belt', cost: 4000, mods: [ab('con', 2, 'Belt of mighty constitution +2')], tile: 113,
    desc: '+2 enhancement bonus to Constitution: +1 hit point per level and +1 Fortitude.' },
  { id: 'headband_of_vast_intelligence_2', name: 'Headband of vast intelligence +2', slot: 'head', cost: 4000, mods: [ab('int', 2, 'Headband of vast intelligence +2')], tile: 113,
    desc: '+2 enhancement bonus to Intelligence: higher spell DCs and bonus spells for wizards, witches, magi and alchemists.' },
  { id: 'headband_of_inspired_wisdom_2', name: 'Headband of inspired wisdom +2', slot: 'head', cost: 4000, mods: [ab('wis', 2, 'Headband of inspired wisdom +2')], tile: 113,
    desc: '+2 enhancement bonus to Wisdom: +1 Will save, and higher spell DCs and bonus spells for clerics.' },
  { id: 'headband_of_alluring_charisma_2', name: 'Headband of alluring charisma +2', slot: 'head', cost: 4000, mods: [ab('cha', 2, 'Headband of alluring charisma +2')], tile: 113,
    desc: '+2 enhancement bonus to Charisma: higher spell DCs and bonus spells for oracles; more panache for swashbucklers.' },
];

export const WORN: Record<string, WornDef> = Object.fromEntries(LIST.map((w) => [w.id, w]));
export const SLOT_LABEL: Record<WornSlot, string> = { ring: 'Ring', neck: 'Neck', shoulders: 'Shoulders', belt: 'Belt', head: 'Head' };

/** All modifiers from the items a sheet wears (unknown ids are ignored, so old saves keep loading). */
export const wornMods = (ids: string[] | undefined): Modifier[] => (ids ?? []).flatMap((id) => WORN[id]?.mods ?? []);
