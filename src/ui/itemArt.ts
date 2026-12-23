// Item icons (A6): 32 px pixel icons per item id in assets/generated/items/<itemId>.png (AI sheet cut by
// tools/make-item-icons.cjs). Drop in a new <itemId>.png and it shows everywhere item icons show (market, hero page,
// Codex cards, battle Items menu); an item with no file keeps its Kenney tile icon.
// B3 (BATTLE_VISUALS_PLAN): spell icons per spell id in assets/generated/spells/<spellId>.png (three AI sheets cut by the
// same tool, --set 4 to 6), shown in the battle menus and on Codex spell cards with a frame in the spell's school colour.
import { CONSUMABLES } from '../engine/data/consumables';
import { SPELLS } from '../engine/data/spells';
const files = import.meta.glob('../../assets/generated/items/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const BY_ID = new Map<string, string>();
for (const [p, url] of Object.entries(files)) BY_ID.set(p.split('/').pop()!.replace(/\.png$/, ''), url);

/** Items that borrow a similar item's picture until they get their own (B3 gave every item in the game its own). */
const SAME_AS: Record<string, string> = {};

/** Icon URL for an item id ("longsword", "potion_clw", "scroll_shield"), or undefined for the Kenney fallback. */
export function itemArtFor(itemId?: string): string | undefined {
  if (!itemId) return undefined;
  if (BY_ID.has(itemId)) return BY_ID.get(itemId);
  // worn magic items: "worn_ring_of_protection_2" (market card id) or "ring_of_protection_2" share one picture for every +N
  const worn = itemId.replace(/^worn_/, '').replace(/_\d+$/, '');
  if (worn !== itemId && BY_ID.has(worn)) return BY_ID.get(worn);
  if (itemId.startsWith('scroll_')) { const c = CONSUMABLES[itemId], m = c && 'magic' in c ? c.magic : undefined; return BY_ID.get(m === 'divine' ? 'scroll_divine' : m === 'arcane' ? 'scroll_arcane' : 'scroll'); }
  if (itemId.startsWith('wand_')) return BY_ID.get('wand');
  return SAME_AS[itemId] ? BY_ID.get(SAME_AS[itemId]) : undefined;
}

const spellFiles = import.meta.glob('../../assets/generated/spells/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const SPELL_BY_ID = new Map<string, string>();
for (const [p, url] of Object.entries(spellFiles)) SPELL_BY_ID.set(p.split('/').pop()!.replace(/\.png$/, ''), url);

/** The spell id a menu or card id is about ("fireball", a school power "acid_dart" → "school_acid_dart", a variant
 *  "school_grave_touch_fear" → "school_grave_touch"), or undefined. */
function spellKey(id: string): string | undefined {
  for (const k of [id, `school_${id}`, id.replace(/_(fear|dazzle)$/, '')]) if (SPELL_BY_ID.has(k)) return k;
  return undefined;
}

/** Icon URL for a spell id; a spell with no picture of its own gets its tradition's sign (arcane rune, holy symbol,
 *  leaf, note) so a spell added later still shows a fitting icon. */
export function spellArtFor(spellId?: string): string | undefined {
  if (!spellId) return undefined;
  const k = spellKey(spellId);
  if (k) return SPELL_BY_ID.get(k);
  const s = SPELLS[spellId];
  if (!s) return undefined;
  const lists = Object.keys(s.levels ?? {});
  const sign = lists.some((c) => /cleric|oracle|paladin|inquisitor/.test(c)) && !lists.some((c) => /wizard|sorcerer|magus|witch/.test(c)) ? '_divine'
    : lists.length && lists.every((c) => /druid|ranger/.test(c)) ? '_nature' : lists.length && lists.every((c) => /bard|skald/.test(c)) ? '_bard' : '_arcane';
  return SPELL_BY_ID.get(sign);
}

/** The school of a spell (for the icon's frame colour), from a spell id or a school power. */
export function spellSchoolOf(spellId?: string): string | undefined {
  if (!spellId) return undefined;
  const k = spellKey(spellId) ?? spellId;
  return SPELLS[k]?.school ?? SPELLS[spellId]?.school;
}

/** Icon for a Codex card id ("weapon:longsword", "armor:buckler", "item:potion_clw", "spell:fireball"). */
export function itemArtForCard(cardId: string): string | undefined {
  const sp = cardId.match(/^spell:(.+)$/);
  if (sp) return spellArtFor(sp[1]);
  const m = cardId.match(/^(weapon|armor|item):(.+)$/);
  return m ? itemArtFor(m[2]) : undefined;
}

/** The spell a battle-menu entry casts ("cast:fireball:3", "sla:daze", "sc:shield:1", "recall:bless:1", "school:acid_dart"). */
export function menuSpell(menuId: string): string | undefined {
  const m = menuId.match(/^(cast|sla|sc|recall|school):([a-z_0-9]+)/);
  return m ? (m[1] === 'school' ? spellKey(m[2]) : m[2]) : undefined;
}

/** Icon for a battle-menu entry that is about one item, weapon or spell ("item:potion_clw", "draw:javelin",
 *  "attack:longsword", "cast:fireball:3"). */
export function itemArtForMenu(menuId: string): string | undefined {
  const sp = menuSpell(menuId);
  if (sp) return spellArtFor(sp);
  const m = menuId.match(/^(item|draw|pick|attack|full|power|twf|drop):([a-z_0-9]+)/);
  return m ? itemArtFor(m[2]) : undefined;
}

export const ITEM_ART_IDS = [...BY_ID.keys()].sort();
export const SPELL_ART_IDS = [...SPELL_BY_ID.keys()].sort();
