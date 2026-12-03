import type { BonusType, Modifier, StatKey } from './types';

// Bonus types that stack with themselves (PF1 Core: dodge, untyped, circumstance from
// different sources; we let circumstance stack). Everything else: highest bonus wins.
const STACKING: ReadonlySet<BonusType> = new Set(['dodge', 'untyped', 'circumstance']);

/**
 * The single place Pathfinder stacking rules are applied. Every class, feat, spell and item
 * contributes Modifiers; nothing special-cases stacking, so new content can't break it.
 * Penalties always apply in full.
 */
export function sumModifiers(mods: readonly Modifier[], target: StatKey | StatKey[]): number {
  const targets = Array.isArray(target) ? target : [target];
  const best = new Map<BonusType, number>();
  let total = 0;
  for (const m of mods) {
    if (!targets.includes(m.target)) continue;
    if (m.value < 0 || STACKING.has(m.type)) {
      total += m.value;
    } else {
      best.set(m.type, Math.max(best.get(m.type) ?? 0, m.value));
    }
  }
  for (const v of best.values()) total += v;
  return total;
}

export function sumByType(mods: readonly Modifier[], target: StatKey, type: BonusType): number {
  return sumModifiers(mods.filter((m) => m.type === type), target);
}
