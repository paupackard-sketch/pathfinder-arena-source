// Item icons (A6): 32 px pixel icons per item id in assets/generated/items/<itemId>.png (AI sheet cut by
// tools/make-item-icons.cjs). Drop in a new <itemId>.png and it shows everywhere item icons show (market, hero page,
// Codex cards, battle Items menu); an item with no file keeps its Kenney tile icon.
const files = import.meta.glob('../../assets/generated/items/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const BY_ID = new Map<string, string>();
for (const [p, url] of Object.entries(files)) BY_ID.set(p.split('/').pop()!.replace(/\.png$/, ''), url);

/** Items that borrow a similar item's picture until they get their own. */
const SAME_AS: Record<string, string> = {
  morningstar: 'heavy_mace', club: 'quarterstaff', warhammer: 'light_mace', spear: 'javelin', longspear: 'javelin',
  longbow: 'shortbow', composite_longbow: 'shortbow', scimitar: 'short_sword', padded: 'leather', hide: 'leather',
  scale_mail: 'chainmail', banded_mail: 'full_plate', splint_mail: 'full_plate', half_plate: 'full_plate',
  potion_enlarge: 'potion_bulls_strength', potion_invisibility: 'potion_mage_armor', potion_vanish: 'potion_mage_armor',
  potion_blur: 'potion_mage_armor', smoke_bomb: 'smokestick',
};

/** Icon URL for an item id ("longsword", "potion_clw", "scroll_shield"), or undefined for the Kenney fallback. */
export function itemArtFor(itemId?: string): string | undefined {
  if (!itemId) return undefined;
  if (BY_ID.has(itemId)) return BY_ID.get(itemId);
  if (itemId.startsWith('scroll_')) return BY_ID.get('scroll');
  return SAME_AS[itemId] ? BY_ID.get(SAME_AS[itemId]) : undefined;
}

/** Icon for a Codex card id ("weapon:longsword", "armor:buckler", "item:potion_clw"). */
export function itemArtForCard(cardId: string): string | undefined {
  const m = cardId.match(/^(weapon|armor|item):(.+)$/);
  return m ? itemArtFor(m[2]) : undefined;
}

/** Icon for a battle-menu entry that is about one item ("item:potion_clw", "draw:javelin", "pick:dagger"). */
export function itemArtForMenu(menuId: string): string | undefined {
  const m = menuId.match(/^(item|draw|pick):([a-z_0-9]+)/);
  return m ? itemArtFor(m[2]) : undefined;
}

export const ITEM_ART_IDS = [...BY_ID.keys()].sort();
