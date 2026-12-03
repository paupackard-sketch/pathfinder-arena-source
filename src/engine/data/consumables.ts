// One-use items the forum gladiators carried into the arena (PF1 Core prices).
// Potions reuse the spell engine at the potion's caster level; thrown alchemical items are ranged touch attacks.
export type ConsumableDef =
  | { id: string; name: string; cost: number; kind: 'potion'; spell: string; cl: number; desc: string }
  | { id: string; name: string; cost: number; kind: 'thrown'; effect: 'tanglefoot' | 'fire'; rangeInc: number; desc: string }
  | { id: string; name: string; cost: number; kind: 'smoke'; desc: string }
  /** A scroll (PF1 Core): read by a caster with the spell on their list, of the same kind of magic. `level` is the
   *  spell's level on the scroll (it sets the save DC), `cl` the scroll's caster level. See planning/SCROLLS_PLAN.md. */
  | { id: string; name: string; cost: number; kind: 'scroll'; spell: string; level: number; cl: number; magic: 'arcane' | 'divine'; desc: string };

export type ScrollDef = Extract<ConsumableDef, { kind: 'scroll' }>;

/** Arcane and divine casters who can read scrolls (alchemists can't: extracts aren't spells). Rangers cast from 4th. */
const ARCANE = ['wizard', 'magus', 'witch'];
const DIVINE = ['cleric', 'oracle', 'ranger'];
export const scrollMagicOf = (classId: string, level: number): 'arcane' | 'divine' | undefined =>
  ARCANE.includes(classId) ? 'arcane' : DIVINE.includes(classId) && (classId !== 'ranger' || level >= 4) ? 'divine' : undefined;
/** Scroll save DC: 10 + spell level + the minimum ability modifier needed to cast it (½ the level). */
export const scrollDC = (s: ScrollDef) => 10 + s.level + Math.floor(s.level / 2);

const scroll = (spell: string, name: string, level: number, magic: 'arcane' | 'divine', who: string, what: string): ConsumableDef => {
  const cl = level <= 1 ? 1 : level * 2 - 1;
  return { id: `scroll_${spell}`, name: `Scroll of ${name}`, cost: level === 0 ? 12.5 * cl : 25 * level * cl, kind: 'scroll', spell, level, cl, magic,
    desc: `${what} Read it (standard action, provokes like casting) if ${name.toLowerCase()} is on your spell list (${who}). Caster level ${cl}.` };
};

const C: ConsumableDef[] = [
  scroll('mage_armor', 'mage armor', 1, 'arcane', 'wizard, witch', '+4 armor bonus to AC for 1 hour.'),
  scroll('shield', 'shield', 1, 'arcane', 'wizard, magus', '+4 shield bonus to AC for 1 minute; blocks magic missile.'),
  scroll('enlarge_person', 'enlarge person', 1, 'arcane', 'wizard, magus, witch', 'Large for 1 minute: +2 Str, −2 Dex, reach.'),
  scroll('obscuring_mist', 'obscuring mist', 1, 'arcane', 'wizard, magus, witch', 'A bank of fog around you: concealment.'),
  scroll('mirror_image', 'mirror image', 2, 'arcane', 'wizard, magus', '1d4 + 1 images of you (1 per 3 levels).'),
  scroll('invisibility', 'invisibility', 2, 'arcane', 'wizard, magus', 'Invisible until you attack.'),
  scroll('blur', 'blur', 2, 'arcane', 'wizard, magus', 'Attacks against you have a 20% miss chance.'),
  scroll('cure_light_wounds', 'cure light wounds', 1, 'divine', 'cleric, oracle', 'Heal 1d8 + 1 by touch.'),
  scroll('shield_of_faith', 'shield of faith', 1, 'divine', 'cleric, oracle', '+2 deflection AC for 1 minute.'),
  { id: 'potion_clw', name: 'Potion of cure light wounds', cost: 50, kind: 'potion', spell: 'cure_light_wounds', cl: 1, desc: 'Drink: heal 1d8+1. Standard action, provokes.' },
  { id: 'potion_shield_of_faith', name: 'Potion of shield of faith', cost: 50, kind: 'potion', spell: 'shield_of_faith', cl: 1, desc: '+2 deflection AC for 1 minute.' },
  { id: 'potion_mage_armor', name: 'Potion of mage armor', cost: 50, kind: 'potion', spell: 'mage_armor', cl: 1, desc: '+4 armor bonus to AC for 1 hour. A classic pre-buff.' },
  { id: 'potion_enlarge', name: 'Potion of enlarge person', cost: 50, kind: 'potion', spell: 'enlarge_person', cl: 1, desc: 'Large for 1 minute: +2 Str, −2 Dex, reach.' },
  { id: 'potion_invisibility', name: 'Potion of invisibility', cost: 300, kind: 'potion', spell: 'invisibility', cl: 3, desc: 'Invisible for 3 minutes, until you attack. A classic pre-buff.' },
  { id: 'potion_vanish', name: 'Potion of vanish', cost: 100, kind: 'potion', spell: 'vanish', cl: 2, desc: 'Invisible for 2 rounds, until you attack.' },
  { id: 'potion_blur', name: 'Potion of blur', cost: 300, kind: 'potion', spell: 'blur', cl: 3, desc: 'Blurred for 3 minutes: attacks against you have a 20% miss chance.' },
  { id: 'potion_bulls_strength', name: "Potion of bull's strength", cost: 300, kind: 'potion', spell: 'bulls_strength', cl: 3, desc: '+4 Str for 3 minutes.' },
  { id: 'tanglefoot_bag', name: 'Tanglefoot bag', cost: 50, kind: 'thrown', effect: 'tanglefoot', rangeInc: 10, desc: 'Ranged touch: entangled 2d4 rounds; Reflex DC 15 or glued to the floor (break free: DC 17).' },
  { id: 'alchemists_fire', name: "Alchemist's fire", cost: 20, kind: 'thrown', effect: 'fire', rangeInc: 10, desc: 'Ranged touch: 1d6 fire, then 1d6 more next round.' },
  { id: 'smokestick', name: 'Smokestick', cost: 20, kind: 'smoke', desc: 'Light it: a 10-ft cube of smoke (concealment) for 1 minute — somewhere to hide.' },
];

export const CONSUMABLES: Record<string, ConsumableDef> = Object.fromEntries(C.map((c) => [c.id, c]));
