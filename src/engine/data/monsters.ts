import type { MonsterDef } from '../types';

// Arena beasts. The Colosseum lion follows the forum's Arena 15 rules: pounce, full attack,
// targets the closest visible gladiator, switches to whoever attacks it, and scales with
// level (+2 BAB, +1 damage, +10 HP per level above 3). A bite hit grabs (free grapple, +4);
// while grappling it maintains and rakes with its hind claws.
export const LION: MonsterDef = {
  id: 'lion', name: 'Arena Lion', size: 'large', speed: 40, hd: '5d8+10', hp: 32,
  ac: { natural: 3 },
  abilities: { str: 21, dex: 17, con: 15, int: 2, wis: 15, cha: 10 },
  bab: 3,
  saves: { fort: 6, ref: 7, will: 2 },
  attacks: [
    { name: 'Bite', weaponId: 'bite', dmgOverride: '1d8' },
    { name: 'Claw', weaponId: 'claw', dmgOverride: '1d4' },
    { name: 'Claw', weaponId: 'claw', dmgOverride: '1d4' },
  ],
  feats: ['improved_initiative', 'run'],
  flags: { pounce: true, cmdTripBonus: 4, grab: true, rake: true },
  portrait: { hue: 38, glyph: '🦁' },
  blurb: 'Pounces on the closest gladiator; switches to whoever hurts it.',
  creatureType: 'animal',
};

export function scaleLion(level: number): MonsterDef {
  const extra = Math.max(0, level - 3);
  return {
    ...LION,
    bab: LION.bab + 2 * extra,
    hp: LION.hp + 10 * extra,
    attacks: LION.attacks.map((a) => ({ ...a, dmgOverride: extra ? `${a.dmgOverride}+${extra}` : a.dmgOverride })),
  };
}

export const MONSTERS: Record<string, MonsterDef> = { lion: LION };
