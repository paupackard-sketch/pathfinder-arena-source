// HOOK: a future "References" section. It would read `pixel art references/sorted/CATALOG.md` (screenshots of RPGs the
// user likes; style reference only, never shipped, never committed) and return one Item per picture.
// Wire it up by returning items here; items.tsx already appends whatever this returns as a "References" section.
import type { Item } from './items';

export function referenceItems(): Item[] {
  return [];
}
