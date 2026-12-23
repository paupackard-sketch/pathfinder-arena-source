// One-use items the forum gladiators carried into the arena (PF1 Core prices).
// Potions reuse the spell engine at the potion's caster level; thrown alchemical items are ranged touch attacks.
export type ConsumableDef =
  | { id: string; name: string; cost: number; kind: 'potion'; spell: string; cl: number; desc: string }
  | { id: string; name: string; cost: number; kind: 'thrown'; effect: 'tanglefoot' | 'fire'; rangeInc: number; desc: string }
  | { id: string; name: string; cost: number; kind: 'smoke'; desc: string }
  /** A scroll (PF1 Core): read by a caster with the spell on their list, of the same kind of magic. `level` is the
   *  spell's level on the scroll (it sets the save DC), `cl` the scroll's caster level. See planning/SCROLLS_PLAN.md. */
  | { id: string; name: string; cost: number; kind: 'scroll'; spell: string; level: number; cl: number; magic: 'arcane' | 'divine'; desc: string }
  /** A wand (PF1 Core, spell trigger): bought with 50 charges at full price (forum ruling, Mechanics thread 2016: no
   *  partly charged wands). Each charge is one copy of the id in the item list, so charges carry over between bouts. */
  | { id: string; name: string; cost: number; kind: 'wand'; spell: string; level: number; cl: number; charges: number; desc: string };

export type ScrollDef = Extract<ConsumableDef, { kind: 'scroll' }>;
export type WandDef = Extract<ConsumableDef, { kind: 'wand' }>;
/** Spell-trigger save DC: as a scroll's (10 + spell level + the minimum ability modifier for that level). */
export const wandDC = (w: WandDef) => 10 + w.level + Math.floor(w.level / 2);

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

const wand = (spell: string, name: string, level: number, who: string, what: string): ConsumableDef => {
  const cl = level <= 1 ? 1 : level * 2 - 1;
  return { id: `wand_${spell}`, name: `Wand of ${name}`, cost: level === 0 ? 375 * cl : 750 * level * cl, kind: 'wand', spell, level, cl, charges: 50,
    desc: `${what} 50 charges, one per use (standard action, provokes like casting) if ${name.toLowerCase()} is on your spell list (${who}), or with Use Magic Device (DC 20). Caster level ${cl}.` };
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
  // Wands (2026-12-23): spells the game has, at the minimum caster level
  wand('cure_light_wounds', 'cure light wounds', 1, 'cleric, oracle, bard, witch', 'Heal 1d8+1.'),
  wand('magic_missile', 'magic missile', 1, 'wizard, magus', 'One missile, 1d4+1 force, never misses.'),
  wand('shield', 'shield', 1, 'wizard, magus', '+4 shield bonus to AC for 1 minute; blocks magic missile.'),
  wand('mage_armor', 'mage armor', 1, 'wizard, witch', '+4 armor bonus to AC for 1 hour.'),
  wand('shield_of_faith', 'shield of faith', 1, 'cleric, oracle', '+2 deflection AC for 1 minute.'),
  wand('enlarge_person', 'enlarge person', 1, 'wizard, magus, witch', 'Large for 1 minute: +2 Str, −2 Dex, reach.'),
  wand('cure_moderate_wounds', 'cure moderate wounds', 2, 'cleric, oracle, bard, witch', 'Heal 2d8+3.'),
  wand('scorching_ray', 'scorching ray', 2, 'wizard, magus', 'One ray, 4d6 fire (ranged touch).'),
  { id: 'tanglefoot_bag', name: 'Tanglefoot bag', cost: 50, kind: 'thrown', effect: 'tanglefoot', rangeInc: 10, desc: 'Ranged touch: entangled 2d4 rounds; Reflex DC 15 or glued to the floor (break free: DC 17).' },
  { id: 'alchemists_fire', name: "Alchemist's fire", cost: 20, kind: 'thrown', effect: 'fire', rangeInc: 10, desc: 'Ranged touch: 1d6 fire, then 1d6 more next round.' },
  { id: 'smokestick', name: 'Smokestick', cost: 20, kind: 'smoke', desc: 'Light it: a 10-ft cube of smoke (concealment) for 1 minute — somewhere to hide.' },
];

export const CONSUMABLES: Record<string, ConsumableDef> = Object.fromEntries(C.map((c) => [c.id, c]));
/** The sell button of a wand (it sells whole, for its charges left), or undefined for other items. */
export const wandSale = (id: string, n: number) => { const it = CONSUMABLES[id]; return it?.kind === 'wand' ? `Sell (${Math.floor((it.cost / 2) * n / it.charges)} gp)` : undefined; };
/** How many of an item a hero has: "×3", or a wand's charges ("12 charges"). */
export const countLabel = (id: string, n: number) => (CONSUMABLES[id]?.kind === 'wand' ? `(${n} charge${n === 1 ? '' : 's'})` : `×${n}`);
