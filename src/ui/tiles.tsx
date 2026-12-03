// Kenney "Tiny Dungeon" (CC0, kenney.nl): 16×16 tiles in a 12×11 packed sheet (no spacing).
// Map terrain and character tokens use it; the code-drawn sprites (sprites.tsx) are the fallback art style.
import { memo } from 'react';
import sheetUrl from '../../assets/kenney/tiny-dungeon/Tilemap/tilemap_packed.png';

export const SHEET = { url: sheetUrl, cols: 12, rows: 11, tile: 16 };

/** Character tiles per class / creature (indices into the packed sheet). */
const CHAR_TILE: Record<string, number> = {
  fighter: 96, barbarian: 87, wizard: 84, cleric: 100, rogue: 85, alchemist: 98, magus: 97, monk: 88, brawler: 86, oracle: 99, swashbuckler: 112, ranger: 99, warrior: 96, commoner: 85,
  lion: 111, beast: 111, toad: 108, rat: 123, weasel: 123, cat: 111, viper: 124,
};
/** Variants so two gladiators of the same class don't look identical (picked by portrait hue). */
const VARIANTS: Record<string, number[]> = { fighter: [96, 97], rogue: [85, 99, 88], cleric: [100, 98], alchemist: [98, 86], barbarian: [87, 112] };

export function charTile(classId?: string, monsterId?: string, hue = 0): number {
  if (monsterId) {
    const m = monsterId.replace(/^familiar_/, '');
    return CHAR_TILE[m] ?? (monsterId.includes('lion') ? CHAR_TILE.lion : CHAR_TILE.beast);
  }
  const v = classId ? VARIANTS[classId] : undefined;
  if (v) return v[Math.floor(hue / 37) % v.length];
  return CHAR_TILE[classId ?? 'fighter'] ?? CHAR_TILE.fighter;
}

/** Terrain tiles by arena style. Floors vary a little by a per-square hash. */
export const TERRAIN_TILE = {
  sand: { floor: [48, 48, 48, 49], wall: 40, stairs: 37, rubble: 24 },
  stone: { floor: [0, 0, 0, 1], wall: 40, stairs: 37, rubble: 25 },
};

/** One tile from the sheet, drawn into an SVG at (x, y) with the given size. */
export const Tile = memo(function Tile({ index, x, y, size, flip, opacity }: { index: number; x: number; y: number; size: number; flip?: boolean; opacity?: number }) {
  const sx = (index % SHEET.cols) * SHEET.tile, sy = Math.floor(index / SHEET.cols) * SHEET.tile;
  return (
    <svg x={x} y={y} width={size} height={size} viewBox={`${sx} ${sy} ${SHEET.tile} ${SHEET.tile}`} opacity={opacity} overflow="hidden" pointerEvents="none">
      <g transform={flip ? `translate(${2 * sx + SHEET.tile} 0) scale(-1 1)` : undefined}>
        <image href={SHEET.url} width={SHEET.cols * SHEET.tile} height={SHEET.rows * SHEET.tile} style={{ imageRendering: 'pixelated' }} />
      </g>
    </svg>
  );
});

/** Draws a tile onto a canvas (victory scene). Resolves once the sheet has loaded. */
let sheetImg: HTMLImageElement | null = null;
export function loadSheet(): Promise<HTMLImageElement> {
  if (sheetImg?.complete) return Promise.resolve(sheetImg);
  sheetImg = new Image();
  sheetImg.src = SHEET.url;
  return sheetImg.decode().then(() => sheetImg!);
}
