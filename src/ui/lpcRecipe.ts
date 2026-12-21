// VISUAL_PLAN P1 (2026-12-21): LPC map figures that follow the fighter (race, class, armour, weapon in hand, shield).
// A recipe is a list of Universal LPC Spritesheet Character Generator items; each item (per body type and colour) is one
// pre-baked, recoloured, cropped part image in assets/generated/sprites/lpc-parts/ (made by art-samples/lpc-trial/bake-parts.cjs,
// local). The map draws the parts in z order (lpcCompose.ts). Pure data: no DOM, so tests and the bake tool can use it.
// First subset (user, 2026-12-21): six races and six classes; everyone else keeps their class figure.
import { ARMORS } from '../engine/data/items';

export type LpcBody = 'male' | 'female' | 'muscular';
export interface LpcItem {
  /** "<type_name>:<Name>" as in the generator's sheet definitions. */
  item: string;
  variant?: string;
  color?: string;
  color2?: string;
}
export interface LpcRecipe {
  body: LpcBody;
  skin: string;
  hair: string;
  eyes: string;
  head: string;
  items: LpcItem[];
  /** Small races are drawn smaller on the map. */
  small?: boolean;
  /** The attack animation of the weapon in hand (P2). */
  attack: AttackAnim;
}
/** Attack rows in a figure sheet (P2): a swing, a thrust (spears, staffs, crossbows), a shot (bows, slings), a cast. */
export type AttackAnim = 'slash' | 'thrust' | 'shoot' | 'spellcast';
/** Which attack animation a weapon uses (LPC draws crossbows with the thrust pose). */
export function attackAnimFor(weaponId?: string): AttackAnim {
  switch (weaponId) {
    case 'spear': case 'longspear': case 'javelin': case 'trident': case 'quarterstaff':
    case 'glaive': case 'guisarme': case 'halberd': case 'ranseur': case 'light_crossbow': case 'heavy_crossbow': return 'thrust';
    case 'shortbow': case 'composite_shortbow': case 'longbow': case 'composite_longbow': case 'sling': return 'shoot';
  }
  return 'slash';
}
export interface FigureInput {
  raceId: string;
  classId: string;
  armorId?: string;
  shieldId?: string;
  weaponId?: string;
  /** Stable text (the sheet id) that picks skin and hair among the race's choices. */
  seed?: string;
  /** Fixed skin / hair colour (the bake tool goes through all of them). */
  skin?: string;
  hair?: string;
}

export const RECIPE_RACES = ['human', 'elf', 'dwarf', 'half_orc', 'halfling', 'gnome'];
export const RECIPE_CLASSES = ['fighter', 'wizard', 'cleric', 'rogue', 'barbarian', 'ranger', 'warrior'];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const pick = <T,>(list: T[], seed: string, salt: string): T => list[hash(seed + '|' + salt) % list.length];

interface RaceLook {
  skins: string[];
  hairs: string[];
  head?: { male: string; female: string };
  extra?: (body: LpcBody, skin: string, hair: string) => LpcItem[];
  beard?: string; // male bodies
  /** Helm in heavy armour that keeps the face (and beard) visible. */
  helm?: string;
  small?: boolean;
  eyes?: string[];
}
const RACES: Record<string, RaceLook> = {
  human: { skins: ['light', 'amber', 'olive', 'taupe', 'bronze', 'brown'], hairs: ['black', 'dark_brown', 'chestnut', 'light_brown', 'blonde', 'ginger', 'raven'] },
  elf: { skins: ['light', 'amber'], hairs: ['platinum', 'blonde', 'gold', 'white', 'raven'], extra: (_b, skin) => [{ item: 'ears:Elven ears', color: skin }], eyes: ['green', 'blue', 'purple'] },
  dwarf: { skins: ['light', 'amber', 'taupe', 'bronze'], hairs: ['ginger', 'carrot', 'chestnut', 'dark_brown', 'gray'], head: { male: 'Human Male Plump', female: 'Human Female' }, beard: 'Winter Beard', helm: 'Nasal helm' },
  half_orc: { skins: ['green', 'pale_green', 'dark_green'], hairs: ['black', 'raven', 'dark_brown'], head: { male: 'Orc male', female: 'Orc female' } },
  halfling: { skins: ['light', 'amber', 'olive', 'bronze'], hairs: ['chestnut', 'light_brown', 'sandy', 'dark_brown'], small: true },
  gnome: { skins: ['light', 'amber'], hairs: ['pink', 'green', 'violet', 'carrot', 'blue'], small: true, extra: (_b, skin) => [{ item: 'nose:Big nose', color: skin }, { item: 'ears:Big ears', color: skin }] },
};

interface ClassLook {
  body: LpcBody;
  hairStyle: Record<LpcBody, string>;
  /** Worn under any armour. */
  clothes: LpcItem[];
  /** Headgear when not in heavy armour (heavy armour gets a helm unless `keepHat`). */
  hat?: LpcItem[];
  keepHat?: boolean;
  /** Colours for armour pieces: leather cloth colour, metal colour. */
  leather: string;
  metal: string;
  helm: string;
  cape?: LpcItem;
}
const STYLE = (m: string, f: string): Record<LpcBody, string> => ({ male: m, female: f, muscular: m });
const CLASSES: Record<string, ClassLook> = {
  fighter: {
    body: 'male', hairStyle: STYLE('Parted', 'Ponytail'), leather: 'brown', metal: 'steel', helm: 'Barbuta',
    clothes: [{ item: 'clothes:Longsleeve', color: 'gray' }, { item: 'legs:Pants', color: 'brown' }, { item: 'shoes:Basic Boots', color: 'brown' }],
  },
  wizard: {
    body: 'female', hairStyle: STYLE('Parted', 'Long'), leather: 'blue', metal: 'steel', helm: 'Simple armet', keepHat: true,
    clothes: [{ item: 'clothes:Robe', variant: 'blue' }, { item: 'shoes:Basic Boots', color: 'brown' }],
    hat: [{ item: 'hat:Wizard Hat Base', variant: 'blue' }],
  },
  cleric: {
    body: 'male', hairStyle: STYLE('Buzzcut', 'Bob'), leather: 'white', metal: 'gold', helm: 'Norman helm',
    clothes: [{ item: 'clothes:Longsleeve', color: 'white' }, { item: 'legs:Pants', color: 'white' }, { item: 'shoes:Basic Boots', color: 'brown' }],
    cape: { item: 'cape:Solid', color: 'white' },
  },
  rogue: {
    body: 'female', hairStyle: STYLE('Messy1', 'Long'), leather: 'black', metal: 'iron', helm: 'Simple barbuta',
    clothes: [{ item: 'clothes:Longsleeve', color: 'charcoal' }, { item: 'legs:Pants', color: 'charcoal' }, { item: 'shoes:Basic Boots', color: 'black' }],
    cape: { item: 'cape:Solid', color: 'forest' },
  },
  barbarian: {
    body: 'muscular', hairStyle: STYLE('Long messy', 'Long messy'), leather: 'leather', metal: 'iron', helm: 'Barbarian',
    clothes: [{ item: 'legs:Pants', color: 'leather' }, { item: 'shoes:Basic Boots', color: 'brown' }, { item: 'shoulders:Mantal', color: 'brown' }, { item: 'bracers:Bracers', color: 'cloth:leather' }],
  },
  ranger: {
    body: 'female', hairStyle: STYLE('Parted', 'Ponytail'), leather: 'leather', metal: 'iron', helm: 'Nasal helm', keepHat: true,
    clothes: [{ item: 'clothes:Longsleeve', color: 'tan' }, { item: 'legs:Pants', color: 'brown' }, { item: 'shoes:Basic Boots', color: 'brown' }],
    hat: [{ item: 'hat:Hood', color: 'forest' }],
    cape: { item: 'cape:Solid', color: 'forest' },
  },
};
CLASSES.warrior = CLASSES.fighter;

/** Armour on the figure, by the armour's id (light leather, medium chain or scales, heavy plate). */
function armourItems(armorId: string | undefined, look: ClassLook): LpcItem[] {
  if (!armorId) return [];
  const a = ARMORS[armorId];
  if (!a) return [];
  switch (armorId) {
    case 'padded': return [{ item: 'armour:Leather', color: 'white', color2: 'cloth:white' }];
    case 'leather': return [{ item: 'armour:Leather', color: look.leather, color2: 'cloth:' + look.leather }];
    case 'studded_leather': return [{ item: 'armour:Leather', color: look.leather, color2: look.metal }];
    case 'chain_shirt': return [{ item: 'chainmail:Chainmail' }];
    case 'hide': return [{ item: 'armour:Leather', color: 'brown', color2: 'cloth:brown' }, { item: 'shoulders:Mantal', color: 'brown' }];
    case 'scale_mail': return [{ item: 'armour:Legion', color: 'bronze' }];
    case 'chainmail': return [{ item: 'chainmail:Chainmail' }, { item: 'shoulders:Legion', color: look.metal }];
    case 'breastplate': return [{ item: 'armour:Plate', color: look.metal }];
  }
  if (a.weight === 'heavy') return [{ item: 'armour:Plate', color: look.metal }, { item: 'legs:Armour', color: look.metal }, { item: 'shoes:Armour', color: look.metal }, { item: 'arms:Armour', color: look.metal }];
  return [{ item: 'armour:Leather', color: look.leather, color2: 'cloth:' + look.leather }];
}

/** The weapon in hand, by weapon id (closest LPC drawing). Staffs follow the class (wizards' gnarled staff). */
function weaponItems(weaponId: string | undefined, classId: string): LpcItem[] {
  switch (weaponId) {
    case undefined: case 'unarmed': case 'spiked_gauntlet': case 'bite': case 'claw': case 'dart': return [];
    case 'dagger': case 'kukri': case 'sickle': return [{ item: 'weapon:Dagger' }];
    case 'short_sword': return [{ item: 'weapon:Arming Sword', variant: 'steel' }];
    case 'rapier': return [{ item: 'weapon:Rapier' }];
    case 'scimitar': return [{ item: 'weapon:Scimitar', color: 'steel' }];
    case 'falchion': return [{ item: 'weapon:Saber' }];
    case 'longsword': case 'greatsword': return [{ item: 'weapon:Longsword' }];
    case 'battleaxe': case 'greataxe': return [{ item: 'weapon:Waraxe' }];
    // LPC's tool axe and hammer have no fighting swing: hand axes use the war axe, hammers the mace
    case 'handaxe': case 'throwing_axe': return [{ item: 'weapon:Waraxe' }];
    case 'warhammer': case 'light_hammer':
    case 'heavy_mace': case 'light_mace': case 'club': case 'greatclub': case 'morningstar': return [{ item: 'weapon:Mace' }];
    case 'flail': case 'heavy_flail': return [{ item: 'weapon:Flail' }];
    case 'quarterstaff': return [classId === 'wizard' ? { item: 'weapon:Gnarled staff', variant: 'medium' } : { item: 'weapon:Simple staff' }];
    case 'spear': case 'longspear': case 'javelin': case 'trident': return [{ item: 'weapon:Spear', variant: 'medium' }];
    case 'glaive': case 'guisarme': case 'halberd': case 'ranseur': return [{ item: 'weapon:Halberd' }];
    case 'scythe': return [{ item: 'weapon:Scythe' }];
    case 'shortbow': case 'composite_shortbow': return [{ item: 'weapon:Recurve', variant: 'medium' }];
    case 'longbow': case 'composite_longbow': return [{ item: 'weapon:Great', variant: 'medium' }];
    case 'light_crossbow': case 'heavy_crossbow': return [{ item: 'weapon:Crossbow' }];
    case 'sling': return [{ item: 'weapon:Slingshot' }];
  }
  return [];
}

function shieldItems(shieldId: string | undefined): LpcItem[] {
  switch (shieldId) {
    case 'buckler': return [{ item: 'shield:Round Shield', variant: 'brown' }];
    case 'light_shield': return [{ item: 'shield:Round Shield', variant: 'gold' }];
    case 'heavy_shield': return [{ item: 'shield:Kite', variant: 'kite gray gray' }];
    case 'tower_shield': return [{ item: 'shield:Crusader shield' }];
  }
  return [];
}

/** The recipe for a fighter, or null when the race or class is not in the first subset (the class figure is used). */
export function lpcRecipe(f: FigureInput): LpcRecipe | null {
  const race = RACES[f.raceId], look = CLASSES[f.classId];
  if (!race || !look) return null;
  const seed = f.seed ?? f.raceId + f.classId;
  const heavy = !!f.armorId && ARMORS[f.armorId]?.weight === 'heavy';
  // LPC armour (leather, chain, plate) is not drawn for the muscular body: an armoured barbarian uses the male body
  const body: LpcBody = look.body === 'muscular' && f.armorId && ARMORS[f.armorId] ? 'male' : look.body;
  const skin = f.skin ?? pick(race.skins, seed, 'skin'), hair = f.hair ?? pick(race.hairs, seed, 'hair'), eyes = (race.eyes ?? ['brown'])[0];
  const head = race.head ? (body === 'female' ? race.head.female : race.head.male) : body === 'female' ? 'Human Female' : 'Human Male';
  const items: LpcItem[] = [
    { item: 'body:Body Color', color: skin },
    { item: 'head:' + head, color: skin, color2: eyes },
  ];
  if (!race.head) items.push({ item: 'expression:Neutral', color: skin, color2: eyes });
  items.push(...(race.extra?.(body, skin, hair) ?? []));
  items.push(...look.clothes);
  // a robe under armour pokes out at the legs: wizards in armour wear the robe anyway (it reads as a wizard)
  items.push(...armourItems(f.armorId, look));
  if (look.cape) items.push(look.cape);
  if (race.beard && body !== 'female') items.push({ item: 'beard:' + race.beard, color: hair });
  // no hair under a helm: LPC hair pokes out through the top of it
  const helm = heavy && !look.keepHat;
  if (!helm) items.push({ item: 'hair:' + look.hairStyle[body], color: hair });
  if (helm) items.push({ item: 'hat:' + (race.helm ?? look.helm), color: look.metal });
  else if (look.hat) items.push(...look.hat);
  items.push(...shieldItems(f.shieldId));
  items.push(...weaponItems(f.weaponId, f.classId));
  return { body, skin, hair, eyes, head, items, small: race.small, attack: attackAnimFor(f.weaponId) };
}

/** The file key of one part: body type plus everything that changes its pixels. */
export function partKey(r: { body: LpcBody; head: string }, it: LpcItem): string {
  // an expression is drawn for one head shape: its file depends on the head
  return [r.body + (it.item.startsWith('expression:') ? '@' + r.head : ''), it.item, it.variant ?? '', it.color ?? '', it.color2 ?? ''].join('|');
}
/** A safe file name for a part key (used by the bake tool and the loader). */
export function partFile(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9|]+/g, '_').replace(/\|/g, '~').replace(/_+/g, '_');
}

/** Every recipe the game can ask for (for the bake tool): races × classes × armours × shields × weapons. */
export function allRecipes(): LpcRecipe[] {
  const out: LpcRecipe[] = [];
  const armours = [undefined, ...Object.keys(ARMORS).filter((id) => ARMORS[id].weight !== 'shield')];
  const shields = [undefined, 'buckler', 'light_shield', 'heavy_shield', 'tower_shield'];
  const weapons = [undefined, 'dagger', 'short_sword', 'rapier', 'scimitar', 'falchion', 'longsword', 'battleaxe', 'handaxe', 'warhammer', 'heavy_mace', 'flail', 'quarterstaff', 'spear', 'halberd', 'scythe', 'shortbow', 'longbow', 'light_crossbow', 'sling'];
  for (const raceId of RECIPE_RACES) for (const classId of RECIPE_CLASSES) {
    const race = RACES[raceId];
    for (const skin of race.skins) for (const hair of race.hairs) for (const armorId of armours) {
      const r = lpcRecipe({ raceId, classId, armorId, skin, hair });
      if (r) out.push(r);
    }
    for (const armorId of armours) for (const shieldId of shields) for (const weaponId of weapons) {
      const r = lpcRecipe({ raceId, classId, armorId, shieldId, weaponId, seed: 'w' });
      if (r) out.push(r);
    }
  }
  return out;
}
