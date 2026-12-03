// The new arena tileset (A2): AI-generated (Ideogram), cut to 32x32 and palette-quantized by tools/make-arena-tiles.cjs.
// Files live in assets/generated/tiles/ (relative, so the game works under /games/<id>/).
import { memo } from 'react';

const files = import.meta.glob('../../assets/generated/tiles/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export const ARENA_TILE_NAMES = ['sand_a', 'sand_b', 'sand_pebbles', 'sand_cracked', 'stone_paving', 'water', 'mud', 'wall_top', 'wall_front', 'pillar', 'barricade', 'brazier', 'rubble', 'stairs', 'bush', 'caltrops', 'pit'] as const;
export type ArenaTileName = (typeof ARENA_TILE_NAMES)[number];

export const ARENA_TILE_URL = Object.fromEntries(
  Object.entries(files).map(([p, u]) => [p.replace(/^.*\//, '').replace(/\.png$/, ''), u]),
) as Record<ArenaTileName, string>;

/** One 32x32 tile drawn into an SVG at (x, y), scaled to `size` with hard pixel edges. */
export const ArenaTile = memo(function ArenaTile({ name, x, y, size, opacity }: { name: ArenaTileName; x: number; y: number; size: number; opacity?: number }) {
  return <image href={ARENA_TILE_URL[name]} x={x} y={y} width={size} height={size} opacity={opacity} style={{ imageRendering: 'pixelated' }} pointerEvents="none" />;
});

/** Sand floors: plain sand mostly; cracked sand and pebbles only in clustered patches (about 12 % of squares).
 *  h = per-square hash, patch = hash shared by a 2x2 block of squares, both in [0,1). */
export function sandFloorFor(h: number, patch = 1): ArenaTileName {
  if (patch < 0.16) return h < 0.5 ? 'sand_cracked' : h < 0.8 ? 'sand_pebbles' : 'sand_a';
  return h < 0.7 ? 'sand_a' : 'sand_b';
}
